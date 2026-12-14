"use strict";

const { HttpsError, onCall } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");

const { requireAdminCallable } = require("../auth/requireAdmin");
const { ensureAuthUser } = require("../auth/authUsers");
const { toHttpsError } = require("../shared/errors");
const { writeAuditLog } = require("../shared/auditLog");
const { now } = require("../shared/timestamps");
const {
  sendgridApiKey,
} = require("../email/sendgridSecret");
const {
  sendParentEnrolmentAcceptedEmail,
} = require("../../lib/email_functions");
const {
  validateAcceptEnrolmentInput,
} = require("./enrolmentSchemas");
const { acceptedFields } = require("./enrolmentFactory");
const { buildUserDoc } = require("../users/userFactory");
const { buildStudentDoc } = require("../students/studentFactory");
const { COURSE_NAMES } = require("../shared/courses");
const {
  hasPermanentRoom,
  planPermanentAttendanceSync,
} = require("../attendance/permanentEnrolmentCapacity");
const {
  addEnrolmentToReferral,
  claimedReferrer,
  newReferralDoc,
  referralDocId,
} = require("../referrals/referralRecords");

/**
 * Idempotent enrolment acceptance.
 *
 * Replaces the original onRequest `acceptPendingEnrolment` (which was not
 * idempotent and returned plain text). Behavior matches PLAN.md §5:
 *
 *  - If the enrolment is already `accepted`, return the existing
 *    `createdParentId` / `createdStudentId` — no duplicate student.
 *  - Otherwise, ensure the Firebase Auth parent user (create-or-reuse),
 *    create the student doc, link both ways, enrol into selected classes,
 *    add the student to FUTURE attendance docs that have a free seat, and
 *    update the enrolment lifecycle fields (status=accepted, archived=true,
 *    acceptedAt/By, createdParentId/StudentId).
 *  - A class with no permanent place left refuses the acceptance (AWP-28).
 *    A class with a place can still have a full week: a one-off booking or a
 *    rescheduled lesson holds a seat for that week without being on the
 *    roster. Those weeks are skipped, never overbooked, and reported back so
 *    the admin can tell the family when the student actually starts.
 *  - Always send the enrolment-accepted email. The parent welcome email is sent
 *    earlier by the enrolment-created trigger when the website form is submitted.
 *  - If the enrolment came through a referral link (`referrerParentId`, set by
 *    the website), record a pending referral in the same transaction, so a
 *    referral exists exactly when the acceptance does.
 *
 * Caveat: enrolments accepted by the OLD onRequest function never had their
 * `status` field set. Re-running this function against such a record would
 * create a duplicate student. We accept that risk because the old function
 * was only called once per enrolment in practice; the live UI now uses this
 * callable and writes the lifecycle fields.
 */

async function sendAcceptedEmailSafe(email, studentName, classes, subjects) {
  try {
    await sendParentEnrolmentAcceptedEmail(email, studentName, classes, subjects);
    return { sent: true };
  } catch (err) {
    logger.warn("[adminAcceptEnrolment] accepted email send failed (continuing)", {
      email,
      errorMessage: err?.message,
    });
    return { sent: false, reason: "send-failed", error: err };
  }
}

// A Year 11 or 12 enrolment saves course codes ("advmath11"), which the parent
// reads by name.
function subjectsText(subjects) {
  return subjects
    .filter(Boolean)
    .map((s) => COURSE_NAMES[s.toLowerCase()] || s)
    .join(", ");
}

function buildClassesSummary(classesArr) {
  if (!Array.isArray(classesArr)) return "";
  return classesArr
    .map((c) => `${c?.day || "?"} @ ${c?.startTime || "?"}`)
    .join(", ");
}

function classLabel(classData, classId) {
  const day = classData?.day || "";
  const time = classData?.startTime || "";
  return `${day} ${time}`.trim() || classId;
}

/**
 * Why a class cannot take one more permanent student, or null when it can.
 *
 * A class with no usable capacity is refused too. Reading a missing number as
 * "no limit" is how a roll ends up with more students than chairs, and the
 * fix is one field on the Classes page.
 */
function permanentPlaceProblem(classData, classId, studentId) {
  const label = classLabel(classData, classId);
  const capacity = classData?.capacity;
  if (!Number.isFinite(capacity) || capacity < 1) {
    return `${label} has no class size set. Set it on the Classes page, then accept`;
  }
  const enrolledStudents = Array.isArray(classData.enrolledStudents)
    ? classData.enrolledStudents
    : [];
  if (hasPermanentRoom({ capacity, enrolledStudents, studentId })) return null;
  return `${label} is full (${enrolledStudents.length} of ${capacity} places). Choose another class for this enrolment, then accept`;
}

function fullClassError(problems) {
  return new HttpsError("failed-precondition", `${problems.join(". ")}.`);
}

function sessionStart(data) {
  const raw = data?.date;
  const date = raw && typeof raw.toDate === "function" ? raw.toDate() : raw;
  return date instanceof Date && Number.isFinite(date.getTime()) ? date : null;
}

/**
 * Pre-query each selected class's future-attendance docs OUTSIDE the txn so
 * the txn body only does reads on specific document refs. Firestore txns
 * cannot run collection queries.
 */
async function gatherClassEnrolmentTargets(db, classIds, clock) {
  const cutoff = now(clock);
  const out = [];
  for (const classId of classIds) {
    const classRef = db.collection("classes").doc(classId);
    const futureSnap = await classRef
      .collection("attendance")
      .where("date", ">=", cutoff)
      .get();
    out.push({
      classId,
      classRef,
      attendanceRefs: futureSnap.docs.map((d) => d.ref),
    });
  }
  return out;
}

async function acceptEnrolmentImpl({ payload, actor, deps }) {
  const {
    admin: adminSdk,
    db,
    clock,
    sendAcceptedEmail = sendAcceptedEmailSafe,
  } = deps;
  if (!adminSdk || !db) {
    throw new TypeError("acceptEnrolmentImpl requires admin/db deps");
  }
  if (!actor?.uid) {
    throw new TypeError("acceptEnrolmentImpl requires actor.uid");
  }

  const { enrolmentId } = payload;
  const enrolmentRef = db.collection("enrolments").doc(enrolmentId);
  const snap = await enrolmentRef.get();
  if (!snap.exists) {
    throw new HttpsError("not-found", `Enrolment not found: ${enrolmentId}`);
  }
  const data = snap.data() || {};

  if (data.status === "accepted" && data.createdParentId && data.createdStudentId) {
    return {
      idempotent: true,
      enrolmentId,
      parentId: data.createdParentId,
      studentId: data.createdStudentId,
      classIds: (data.classes || []).map((c) => c?.id).filter(Boolean),
      sessionsSkipped: Array.isArray(data.acceptedSessionsSkipped)
        ? data.acceptedSessionsSkipped
        : [],
      firstSessions: Array.isArray(data.acceptedFirstSessions)
        ? data.acceptedFirstSessions
        : [],
      welcomeEmail: { sent: false, reason: "already-accepted" },
      acceptedEmail: { sent: false, reason: "already-accepted" },
    };
  }
  if (data.status === "deleted") {
    throw new HttpsError("failed-precondition", "Enrolment has been deleted");
  }

  const parentInput = {
    role: "parent",
    firstName: data.carerFirstName || "",
    lastName: data.carerLastName || "",
    email: String(data.carerEmail || "").trim().toLowerCase(),
    phone: data.carerPhone || "",
  };
  if (!parentInput.email) {
    throw new HttpsError(
      "failed-precondition",
      "Enrolment is missing carerEmail"
    );
  }

  const subjects = Array.isArray(data.studentSubjects)
    ? data.studentSubjects.map((s) => (typeof s === "string" ? s.trim() : ""))
    : [];
  const studentInput = {
    firstName: data.studentFirstName || "",
    lastName: data.studentLastName || "",
    grade: data.studentYear || "",
    subjects,
  };

  const classIds = Array.isArray(data.classes)
    ? data.classes.map((c) => c?.id).filter(Boolean)
    : [];

  // Refuse a full class before anything is created. The transaction below
  // checks again, because a place can be taken between here and the write;
  // this early check only keeps a refused acceptance from leaving a parent
  // login behind.
  const earlyProblems = [];
  for (const classId of classIds) {
    const classSnap = await db.collection("classes").doc(classId).get();
    if (!classSnap.exists) {
      throw new HttpsError(
        "failed-precondition",
        "A class on this enrolment no longer exists. Choose another class, then accept."
      );
    }
    const problem = permanentPlaceProblem(classSnap.data() || {}, classId, null);
    if (problem) earlyProblems.push(problem);
  }
  if (earlyProblems.length) throw fullClassError(earlyProblems);

  const { uid: parentUid, created: authUserCreated } = await ensureAuthUser(
    {
      email: parentInput.email,
      firstName: parentInput.firstName,
      lastName: parentInput.lastName,
    },
    { admin: adminSdk }
  );

  const studentRef = db.collection("students").doc();
  const studentId = studentRef.id;
  const targets = await gatherClassEnrolmentTargets(db, classIds, clock);
  const referrerParentId = claimedReferrer(data, parentUid);
  let referralId = null;
  // What the capacity rule decided, reported to the admin. Set inside the
  // transaction, which can run more than once, so each run starts them again.
  let sessionsSkipped = [];
  let firstSessions = [];

  const totalOps =
    2 + // parent + enrolment
    1 + // student
    (referrerParentId ? 1 : 0) +
    targets.length +
    targets.reduce((sum, t) => sum + t.attendanceRefs.length, 0);
  if (totalOps > 450) {
    throw new HttpsError(
      "resource-exhausted",
      `Acceptance would require ${totalOps} writes; please reduce scope first.`
    );
  }

  await db.runTransaction(async (txn) => {
    const fresh = await txn.get(enrolmentRef);
    if (!fresh.exists) {
      throw new HttpsError("not-found", "Enrolment vanished during accept");
    }
    const freshData = fresh.data() || {};
    if (freshData.status === "accepted") {
      // Another admin won the race. Abort so the caller retries and hits the
      // idempotency short-circuit above.
      throw new HttpsError(
        "aborted",
        "Enrolment was accepted concurrently; please retry"
      );
    }

    const parentRef = db.collection("users").doc(parentUid);
    const parentSnap = await txn.get(parentRef);

    // Transactions need every read before the first write, so the referral
    // reads happen here even though the referral is written last.
    let referrerSnap = null;
    let referralSnap = null;
    let referralRef = null;
    if (referrerParentId) {
      referrerSnap = await txn.get(db.collection("users").doc(referrerParentId));
      referralRef = db
        .collection("referrals")
        .doc(referralDocId(referrerParentId, parentUid));
      referralSnap = await txn.get(referralRef);
    }

    // Capacity is decided on what the transaction itself reads, so a booking
    // or a rescheduled lesson that lands while this runs is either already
    // counted here or forces a retry. Nothing is planned from an older read.
    sessionsSkipped = [];
    firstSessions = [];
    const problems = [];
    const plans = [];
    for (const { classId, classRef, attendanceRefs } of targets) {
      const classSnap = await txn.get(classRef);
      if (!classSnap.exists) {
        throw new HttpsError(
          "failed-precondition",
          "A class on this enrolment no longer exists. Choose another class, then accept."
        );
      }
      const classData = classSnap.data() || {};
      const problem = permanentPlaceProblem(classData, classId, studentId);
      if (problem) {
        problems.push(problem);
        continue;
      }
      const sessionSnaps = attendanceRefs.length
        ? await txn.getAll(...attendanceRefs)
        : [];
      const sessions = sessionSnaps
        .filter((sessionSnap) => sessionSnap.exists)
        .map((sessionSnap) => {
          const sessionData = sessionSnap.data() || {};
          return {
            id: sessionSnap.id,
            ref: sessionSnap.ref,
            startsAt: sessionStart(sessionData),
            cancelled: sessionData.cancelled === true,
            attendance: Array.isArray(sessionData.attendance)
              ? sessionData.attendance
              : [],
          };
        })
        // Date order, so skipped weeks and the first session read in order.
        .sort(
          (a, b) =>
            (a.startsAt ? a.startsAt.getTime() : Infinity) -
            (b.startsAt ? b.startsAt.getTime() : Infinity)
        );
      const plan = planPermanentAttendanceSync({
        sessions,
        capacity: classData.capacity,
        studentId,
      });
      const toAdd = new Set(plan.toAdd);
      const full = new Set(plan.skipped.map((session) => session.id));
      const dateOf = (session) =>
        session.startsAt ? session.startsAt.toISOString() : null;
      sessions
        .filter((session) => full.has(session.id))
        .forEach((session) =>
          sessionsSkipped.push({
            classId,
            sessionId: session.id,
            date: dateOf(session),
          })
        );
      // A cancelled week keeps its roll, so the student still joins it and
      // is there if the week is restored, but no lesson runs that day.
      const first = sessions.find(
        (session) => toAdd.has(session.id) && !session.cancelled
      );
      firstSessions.push({
        classId,
        sessionId: first ? first.id : null,
        date: first ? dateOf(first) : null,
      });
      plans.push({
        classRef,
        sessionRefs: sessions
          .filter((session) => toAdd.has(session.id))
          .map((session) => session.ref),
      });
    }
    if (problems.length) throw fullClassError(problems);

    if (parentSnap.exists) {
      txn.update(parentRef, {
        students: admin.firestore.FieldValue.arrayUnion(studentId),
      });
    } else {
      const parentDoc = buildUserDoc(parentInput, {
        actorUid: actor.uid,
        clock,
      });
      parentDoc.students = [studentId];
      txn.set(parentRef, parentDoc);
    }

    const studentDoc = buildStudentDoc(
      { ...studentInput, parents: [parentUid] },
      { actorUid: actor.uid, clock }
    );
    studentDoc.primaryParentId = parentUid;
    txn.set(studentRef, studentDoc);

    plans.forEach(({ classRef, sessionRefs }) => {
      txn.update(classRef, {
        enrolledStudents: admin.firestore.FieldValue.arrayUnion(studentId),
      });
      sessionRefs.forEach((aref) => {
        txn.update(aref, {
          attendance: admin.firestore.FieldValue.arrayUnion(studentId),
          updatedAt: now(clock),
          updatedBy: actor.uid,
          // Suppresses onAttendanceChangeNotifyAdmins for each future-week
          // write this loop makes — otherwise one enrolment acceptance fans
          // out into one "Student Added" push per remaining week of term.
          notificationAction: {
            type: "bulk_attendance_sync",
            studentId,
          },
        });
      });
    });

    txn.update(enrolmentRef, {
      ...acceptedFields({
        actorUid: actor.uid,
        createdParentId: parentUid,
        createdStudentId: studentId,
        clock,
      }),
      // Kept on the enrolment so the portal can still say, after the toast
      // has gone, which weeks were full and when the student starts.
      acceptedSessionsSkipped: sessionsSkipped,
      acceptedFirstSessions: firstSessions,
    });

    // A referrer that is no longer a parent (deleted, or a code that pointed
    // somewhere odd) is skipped rather than failing the acceptance: the family
    // still gets enrolled, and the admin still sees the referral source.
    referralId = null;
    if (referrerSnap?.exists && (referrerSnap.data() || {}).role === "parent") {
      referralId = referralRef.id;
      if (referralSnap.exists) {
        txn.update(
          referralRef,
          addEnrolmentToReferral({ enrolmentId, actorUid: actor.uid, clock })
        );
      } else {
        txn.set(
          referralRef,
          newReferralDoc({
            referrerParentId,
            newParentId: parentUid,
            enrolmentId,
            referralCode: freshData.referralCode,
            newParentExisted: parentSnap.exists,
            actorUid: actor.uid,
            clock,
          })
        );
      }
    } else if (referrerParentId) {
      logger.warn("[adminAcceptEnrolment] referrer is not a parent; no referral", {
        enrolmentId,
        referrerParentId,
      });
    }
  });

  try {
    await adminSdk.auth().setCustomUserClaims(parentUid, { role: "parent" });
  } catch (err) {
    logger.warn("[adminAcceptEnrolment] setCustomUserClaims failed (continuing)", {
      uid: parentUid,
      errorMessage: err?.message,
    });
  }

  const studentDisplay = `${studentInput.firstName} ${studentInput.lastName}`.trim();
  const acceptedEmail = await sendAcceptedEmail(
    parentInput.email,
    studentDisplay,
    buildClassesSummary(data.classes),
    subjectsText(subjects)
  );

  await writeAuditLog(
    db,
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.claims?.role || actor.role || null,
      action: "enrolment.accept",
      targetType: "enrolment",
      targetId: enrolmentId,
      targetName: studentDisplay || enrolmentId,
      payloadSummary: {
        parentId: parentUid,
        studentId,
        classIds,
        authUserCreated,
        referralId,
        sessionsSkipped,
        firstSessions,
      },
    },
    { logger, clock }
  );

  return {
    idempotent: false,
    enrolmentId,
    parentId: parentUid,
    studentId,
    authUserCreated,
    classIds,
    referralId,
    sessionsSkipped,
    firstSessions,
    welcomeEmail: { sent: false, reason: "sent-on-registration" },
    acceptedEmail,
  };
}

const adminAcceptEnrolment = onCall(
  { region: "us-central1", secrets: [sendgridApiKey] },
  async (request) => {
    const actor = requireAdminCallable(request);
    let payload;
    try {
      payload = validateAcceptEnrolmentInput(request.data);
    } catch (err) {
      throw toHttpsError(err);
    }
    try {
      return await acceptEnrolmentImpl({
        payload,
        actor,
        deps: { admin, db: admin.firestore() },
      });
    } catch (err) {
      logger.error("[adminAcceptEnrolment] failed", {
        errorMessage: err?.message,
        actorUid: actor.uid,
        enrolmentId: payload?.enrolmentId,
      });
      throw toHttpsError(err);
    }
  }
);

module.exports = {
  acceptEnrolmentImpl,
  adminAcceptEnrolment,
  subjectsText,
};

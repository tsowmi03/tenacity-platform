"use strict";

const { displayName, writeAuditLog } = require("../shared/auditLog");
const { now } = require("../shared/timestamps");
const { assertArray, assertString, validateShape } = require("../shared/validation");
const { portalCallable } = require("./callable");
const { pushTo, readDocs } = require("./reach");

/**
 * Remind tutors to write feedback for students who have had none (AWP-35).
 *
 * A student's tutors are the tutors of the classes the student is permanently
 * in. Each tutor gets one push naming all of their students on the list, not
 * one push a student. A student is stamped `feedbackNudgedAt` only when at
 * least one of their tutors was reached, so the portal stops offering the
 * reminder for a week only where a reminder really went out.
 */
function validateFeedbackNudge(input) {
  return validateShape(input || {}, {
    studentIds: (v) =>
      assertArray(v, "studentIds", {
        itemAssert: (item, field) => assertString(item, field, { max: 120 }),
        unique: true,
        min: 1,
        max: 100,
      }),
  });
}

function namesText(names) {
  if (names.length <= 1) return names[0] || "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

async function nudgeTutorFeedbackImpl({ payload, actor, deps }) {
  const { db, messaging, clock, logger } = deps;
  if (!db) throw new TypeError("nudgeTutorFeedbackImpl requires db");
  if (!actor?.uid) throw new TypeError("nudgeTutorFeedbackImpl requires actor.uid");

  const students = await readDocs(db, "students", payload.studentIds);
  // tutor uid -> the students of theirs on the list
  const byTutor = {};
  await Promise.all(
    Object.keys(students).map(async (studentId) => {
      const classes = await db.collection("classes").where("enrolledStudents", "array-contains", studentId).get();
      classes.docs.forEach((doc) => {
        const tutors = Array.isArray(doc.data().tutors) ? doc.data().tutors : [];
        tutors.filter((uid) => typeof uid === "string" && uid).forEach((uid) => {
          byTutor[uid] = byTutor[uid] || new Set();
          byTutor[uid].add(studentId);
        });
      });
    })
  );

  const stamp = (clock ? clock() : new Date()).toISOString();
  const reachedTutors = [];
  const reachedStudents = new Set();
  for (const uid of Object.keys(byTutor).sort()) {
    const theirs = [...byTutor[uid]].sort();
    const names = theirs.map((id) => students[id].firstName || "a student");
    const reached = await pushTo(
      {
        db,
        messaging,
        uid,
        role: "tutor",
        title: "Feedback to write",
        body: `${namesText(names)} ${names.length === 1 ? "has" : "have"} had no feedback for two weeks. Please write some after their next lesson.`,
        data: { type: "feedback_reminder" },
        source: "callable:adminNudgeTutorFeedback",
        eventId: `feedbackNudge:${uid}:${stamp}`,
      },
      { logger, clock }
    );
    if (reached) {
      reachedTutors.push(uid);
      theirs.forEach((id) => reachedStudents.add(id));
    }
  }

  await Promise.all(
    [...reachedStudents].map((id) =>
      db.collection("students").doc(id).update({ feedbackNudgedAt: now(clock), feedbackNudgedBy: actor.uid })
    )
  );
  const results = payload.studentIds.map((studentId) => ({
    studentId,
    found: Boolean(students[studentId]),
    reminded: reachedStudents.has(studentId),
  }));
  if (reachedStudents.size) {
    const first = [...reachedStudents].sort()[0];
    await writeAuditLog(
      db,
      {
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.claims?.role || actor.role || null,
        action: "student.feedback_reminder",
        targetType: "student",
        targetId: first,
        targetName: displayName(students[first], first),
        payloadSummary: { students: reachedStudents.size, tutors: reachedTutors.length },
      },
      { logger, clock }
    );
  }
  return { results, tutorsReminded: reachedTutors.length, studentsReminded: reachedStudents.size };
}

const adminNudgeTutorFeedback = portalCallable("adminNudgeTutorFeedback", {
  validate: validateFeedbackNudge,
  run: nudgeTutorFeedbackImpl,
});

module.exports = { adminNudgeTutorFeedback, nudgeTutorFeedbackImpl, validateFeedbackNudge };

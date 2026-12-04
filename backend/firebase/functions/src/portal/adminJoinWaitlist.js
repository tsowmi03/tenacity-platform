"use strict";

const { HttpsError } = require("firebase-functions/v2/https");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");

const {
  countsTowardWaitlist,
  normalizeWaitlistReason,
  waitlistEntryId,
} = require("../../lib/notifications/waitlist_action");
const { className, displayName, writeAuditLog } = require("../shared/auditLog");
const { assertOptionalString, assertString, validateShape } = require("../shared/validation");
const { portalCallable } = require("./callable");
const { classText, parentOfStudent, pushTo } = require("./reach");

/**
 * An admin puts a student on a class waitlist (AWP-35).
 *
 * `joinWaitlist` only lets a parent add their own child. This writes the same
 * entry, with the same position counter, on the parent's behalf, so the offer
 * and promotion flows treat it exactly like one the parent made. The admins
 * are not notified (one of them did it); the parent is told in the app.
 */
function validateAdminJoinWaitlist(input) {
  const out = validateShape(input || {}, {
    classId: (v) => assertString(v, "classId", { max: 120 }),
    studentId: (v) => assertString(v, "studentId", { max: 120 }),
    fromClassId: (v) => assertOptionalString(v, "fromClassId", { max: 120 }),
    note: (v) => assertOptionalString(v, "note", { max: 500 }),
  });
  let reason = "class_full";
  if (input && input.reason !== undefined && input.reason !== null && input.reason !== "") {
    try {
      reason = normalizeWaitlistReason(input.reason);
    } catch (_err) {
      throw new HttpsError("invalid-argument", "reason must be class_full or class_not_open");
    }
  }
  return { ...out, reason };
}

async function adminJoinWaitlistImpl({ payload, actor, deps }) {
  const { db, messaging, clock, logger } = deps;
  if (!db) throw new TypeError("adminJoinWaitlistImpl requires db");
  if (!actor?.uid) throw new TypeError("adminJoinWaitlistImpl requires actor.uid");

  const { classId, studentId, fromClassId, note, reason } = payload;
  const entryId = waitlistEntryId(classId, studentId);
  const entryRef = db.collection("waitlistEntries").doc(entryId);
  const classRef = db.collection("classes").doc(classId);
  const studentRef = db.collection("students").doc(studentId);

  const result = await db.runTransaction(async (txn) => {
    const [existingSnap, classSnap, studentSnap] = await Promise.all([
      txn.get(entryRef),
      txn.get(classRef),
      txn.get(studentRef),
    ]);
    if (!classSnap.exists) throw new HttpsError("not-found", "Class not found.");
    if (!studentSnap.exists) throw new HttpsError("not-found", "Student not found.");
    const cls = classSnap.data() || {};
    const student = studentSnap.data() || {};
    const parentId = parentOfStudent(student);
    if (!parentId) {
      throw new HttpsError(
        "failed-precondition",
        "This student has no parent account, so nobody could take up the seat. Link a parent first."
      );
    }
    const enrolled = Array.isArray(cls.enrolledStudents) ? cls.enrolledStudents : [];
    if (enrolled.includes(studentId)) {
      throw new HttpsError("failed-precondition", "This student is already in that class.");
    }
    if (existingSnap.exists && countsTowardWaitlist((existingSnap.data() || {}).status)) {
      return { joined: false, parentId, cls, student };
    }
    const position = (cls.waitlistCounter ?? 0) + 1;
    const ts = Timestamp.fromDate(clock ? clock() : new Date());
    const entry = {
      classId,
      studentId,
      parentId,
      classType: cls.type ?? "",
      day: cls.day ?? "",
      startTime: cls.startTime ?? "",
      endTime: cls.endTime ?? "",
      status: "active",
      reason,
      position,
      createdAt: ts,
      updatedAt: ts,
      offeredAt: null,
      offerExpiresAt: null,
      promotedAt: null,
      addedByAdmin: actor.uid,
      // Read by the waitlist triggers, which skip the admin notification
      // for an entry carrying it. Cleared below once the write has landed.
      notificationAction: { type: "join_waitlist", parentId },
    };
    if (fromClassId) entry.fromClassId = fromClassId;
    if (note) entry.note = note;
    txn.set(entryRef, entry);
    txn.update(classRef, { waitlistCounter: position, waitlistCount: FieldValue.increment(1) });
    return { joined: true, parentId, cls, student, position };
  });

  if (!result.joined) return { entryId, joined: false, parentTold: false };

  await entryRef.update({ notificationAction: FieldValue.delete() }).catch((err) => {
    logger?.warn?.("[adminJoinWaitlist] could not clear notificationAction", { errorMessage: err?.message });
  });
  const parentTold = await pushTo(
    {
      db,
      messaging,
      uid: result.parentId,
      role: "parent",
      title: "Added to a waitlist",
      body: `${result.student.firstName || "Your child"} is on the waitlist for ${classText(result.cls)}. We will let you know when a seat opens.`,
      data: { type: "waitlist_joined", classId, studentId },
      source: "callable:adminJoinWaitlist",
      eventId: `adminJoinWaitlist:${entryId}:${result.position}`,
    },
    { logger, clock }
  );
  await writeAuditLog(
    db,
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.claims?.role || actor.role || null,
      action: "waitlist.add",
      targetType: "class",
      targetId: classId,
      targetName: className(result.cls, classId),
      payloadSummary: { studentId, studentName: displayName(result.student, studentId), position: result.position },
    },
    { logger, clock }
  );
  return { entryId, joined: true, position: result.position, parentTold };
}

const adminJoinWaitlist = portalCallable("adminJoinWaitlist", {
  validate: validateAdminJoinWaitlist,
  run: adminJoinWaitlistImpl,
});

module.exports = { adminJoinWaitlist, adminJoinWaitlistImpl, validateAdminJoinWaitlist };

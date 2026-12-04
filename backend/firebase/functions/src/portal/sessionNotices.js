"use strict";

const { HttpsError } = require("firebase-functions/v2/https");

const { className, displayName, writeAuditLog } = require("../shared/auditLog");
const {
  assertBoolean,
  assertEnum,
  assertString,
  validateShape,
} = require("../shared/validation");
const { portalCallable } = require("./callable");
const {
  classText,
  dayText,
  emailTo,
  parentOfStudent,
  plainEmail,
  pushTo,
  readDocs,
} = require("./reach");

/**
 * Telling people about a change to one session, from the portal (AWP-35).
 *
 * Cancelling a week in the portal only sets `cancelled` on the roll: nobody
 * was told, so an admin had to message every family and tutor by hand. These
 * send the message and report who was reached, and name who was not, so the
 * admin knows exactly who still needs a call.
 *
 * Families get a push and an email. Tutors get a push.
 */
const KINDS = ["cancelled", "restored"];

function validateSessionChange(input) {
  const out = validateShape(input || {}, {
    classId: (v) => assertString(v, "classId", { max: 120 }),
    attendanceId: (v) => assertString(v, "attendanceId", { max: 160 }),
    kind: (v) => assertEnum(v, "kind", KINDS),
  });
  const tokenGiven = input && input.tokenGiven !== undefined ? assertBoolean(input.tokenGiven, "tokenGiven") : false;
  return { ...out, tokenGiven };
}

function sessionWords({ kind, cls, date, tokenGiven }) {
  const what = classText(cls);
  const when = dayText(date);
  const on = when ? ` on ${when}` : "";
  if (kind === "cancelled") {
    return {
      title: "Class cancelled",
      body: `${what}${on} is cancelled.${tokenGiven ? " A lesson token has been added to your account." : ""}`,
      tutorBody: `${what}${on} is cancelled. You are not needed for it.`,
      subject: `Class cancelled: ${what}${on}`,
      paragraphs: [
        `${what}${on} has been cancelled. We are sorry for the change.`,
        tokenGiven ? "A lesson token has been added to your account. Use it in the Tenacity app to book another class when it suits you." : "",
        "If you have any questions, reply to this email or call us.",
      ].filter(Boolean),
    };
  }
  return {
    title: "Class is back on",
    body: `${what}${on} is going ahead after all.`,
    tutorBody: `${what}${on} is going ahead after all. You are back on for it.`,
    subject: `Class is back on: ${what}${on}`,
    paragraphs: [
      `${what}${on} is going ahead after all. We are sorry for the confusion.`,
      "If you can no longer make it, mark the absence in the Tenacity app or call us.",
    ],
  };
}

async function notifySessionChangeImpl({ payload, actor, deps }) {
  const { db, messaging, sendEmail, clock, logger } = deps;
  if (!db) throw new TypeError("notifySessionChangeImpl requires db");
  if (!actor?.uid) throw new TypeError("notifySessionChangeImpl requires actor.uid");

  const { classId, attendanceId, kind, tokenGiven } = payload;
  const classRef = db.collection("classes").doc(classId);
  const [classSnap, attSnap] = await Promise.all([
    classRef.get(),
    classRef.collection("attendance").doc(attendanceId).get(),
  ]);
  if (!classSnap.exists) throw new HttpsError("not-found", "Class not found.");
  if (!attSnap.exists) throw new HttpsError("not-found", "That week's roll was not found.");
  const cls = classSnap.data() || {};
  const att = attSnap.data() || {};
  // Say only what is true of the roll right now.
  if ((att.cancelled === true) !== (kind === "cancelled")) {
    throw new HttpsError(
      "failed-precondition",
      kind === "cancelled" ? "This session is not cancelled." : "This session is still cancelled."
    );
  }

  const studentIds = Array.isArray(att.attendance) ? att.attendance : [];
  const students = await readDocs(db, "students", studentIds);
  const parentIds = [...new Set(Object.values(students).map(parentOfStudent).filter(Boolean))].sort();
  const tutorIds = [...new Set((Array.isArray(att.tutors) ? att.tutors : []).filter((id) => typeof id === "string" && id))].sort();
  const people = await readDocs(db, "users", [...parentIds, ...tutorIds]);
  const words = sessionWords({ kind, cls, date: att.date, tokenGiven });
  const source = "callable:adminNotifySessionChange";
  const data = { type: "cancellation", classId, attendanceDocId: attendanceId };

  const families = [];
  for (const uid of parentIds) {
    const parent = people[uid] || {};
    const push = await pushTo(
      { db, messaging, uid, role: "parent", title: words.title, body: words.body, data, source, eventId: `session:${attendanceId}:${kind}:${uid}` },
      { logger, clock }
    );
    const email = await emailTo(
      sendEmail,
      parent.email
        ? plainEmail({ to: parent.email, subject: words.subject, greeting: `Hi ${parent.firstName || "there"},`, paragraphs: words.paragraphs })
        : null,
      logger
    );
    families.push({ uid, name: displayName(parent, "A family"), push, email });
  }
  const tutors = [];
  for (const uid of tutorIds) {
    const push = await pushTo(
      { db, messaging, uid, role: "tutor", title: words.title, body: words.tutorBody, data, source, eventId: `session:${attendanceId}:${kind}:${uid}` },
      { logger, clock }
    );
    tutors.push({ uid, name: displayName(people[uid], "A tutor"), push });
  }

  await writeAuditLog(
    db,
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.claims?.role || actor.role || null,
      action: kind === "cancelled" ? "attendance.cancel_notice" : "attendance.restore_notice",
      targetType: "attendance",
      targetId: `${classId}/${attendanceId}`,
      targetName: className(cls, classId),
      payloadSummary: {
        families: families.length,
        familiesReached: families.filter((f) => f.push || f.email).length,
        tutors: tutors.length,
        tutorsReached: tutors.filter((t) => t.push).length,
      },
    },
    { logger, clock }
  );
  return {
    families,
    tutors,
    missed: [
      ...families.filter((f) => !f.push && !f.email).map((f) => f.name),
      ...tutors.filter((t) => !t.push).map((t) => t.name),
    ],
  };
}

function validateShiftCover(input) {
  return validateShape(input || {}, {
    awayUid: (v) => assertString(v, "awayUid", { max: 120 }),
    coverUid: (v) => assertString(v, "coverUid", { max: 120 }),
    day: (v) => assertString(v, "day", { max: 60 }),
  });
}

/** Tell both tutors that one is covering the other's shifts on a day. */
async function notifyShiftCoverImpl({ payload, actor, deps }) {
  const { db, messaging, clock, logger } = deps;
  if (!db) throw new TypeError("notifyShiftCoverImpl requires db");
  if (!actor?.uid) throw new TypeError("notifyShiftCoverImpl requires actor.uid");
  const { awayUid, coverUid, day } = payload;
  if (awayUid === coverUid) throw new HttpsError("invalid-argument", "A tutor cannot cover themselves.");
  const people = await readDocs(db, "users", [awayUid, coverUid]);
  if (!people[awayUid] || !people[coverUid]) throw new HttpsError("not-found", "Tutor not found.");
  const away = people[awayUid].firstName || displayName(people[awayUid], "A tutor");
  const cover = people[coverUid].firstName || displayName(people[coverUid], "A tutor");
  const stamp = (clock ? clock() : new Date()).toISOString();
  const send = (uid, body) =>
    pushTo(
      { db, messaging, uid, role: "tutor", title: "Roster change", body, data: { type: "shift_reminder" }, source: "callable:adminNotifyShiftCover", eventId: `cover:${awayUid}:${coverUid}:${uid}:${stamp}` },
      { logger, clock }
    );
  const coverTold = await send(coverUid, `You are covering ${away}'s shifts on ${day}. Check your classes in the app.`);
  const awayTold = await send(awayUid, `${cover} is covering your shifts on ${day}.`);
  return { coverTold, awayTold };
}

const adminNotifySessionChange = portalCallable("adminNotifySessionChange", {
  validate: validateSessionChange,
  run: notifySessionChangeImpl,
  email: true,
});
const adminNotifyShiftCover = portalCallable("adminNotifyShiftCover", {
  validate: validateShiftCover,
  run: notifyShiftCoverImpl,
});

module.exports = {
  adminNotifySessionChange,
  adminNotifyShiftCover,
  notifySessionChangeImpl,
  notifyShiftCoverImpl,
  sessionWords,
  validateSessionChange,
  validateShiftCover,
};

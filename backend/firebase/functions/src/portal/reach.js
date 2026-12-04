"use strict";

/**
 * Reaching one person from the admin portal (AWP-35): their devices for a
 * push, their address for an email, and one plain email layout.
 *
 * Every portal message reports back what actually went out, per person, so
 * the portal never says "sent" for somebody with no device and no address.
 * Nothing here throws for a failed send: the caller records the miss.
 */

const { sendAndRecord } = require("../notifications/send");

const FROM = { email: "no-reply@tenacitytutoring.com", name: "Tenacity Tutoring" };

/** The device tokens registered to one user. */
async function tokensFor(db, uid) {
  if (!uid) return [];
  const snap = await db.collection("userTokens").doc(uid).collection("tokens").get();
  return snap.docs.map((d) => d.data().token).filter((t) => typeof t === "string" && t);
}

/** The parent a student belongs to: the primary one, else the first listed. */
function parentOfStudent(student) {
  if (!student) return null;
  if (typeof student.primaryParentId === "string" && student.primaryParentId) {
    return student.primaryParentId;
  }
  const parents = Array.isArray(student.parents) ? student.parents : [];
  return parents.find((id) => typeof id === "string" && id) || null;
}

async function readDocs(db, collection, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  const snaps = await Promise.all(unique.map((id) => db.collection(collection).doc(id).get()));
  const out = {};
  snaps.forEach((snap) => {
    if (snap.exists) out[snap.id] = snap.data() || {};
  });
  return out;
}

const escapeHtml = (value) =>
  String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** One plain, readable email: a greeting, a few paragraphs and a sign-off. */
function plainEmail({ to, subject, greeting, paragraphs }) {
  const lines = [greeting, ...paragraphs, "Tenacity Tutoring"].filter(Boolean);
  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1f2933;max-width:560px">',
    ...lines.map((line) => `<p style="margin:0 0 16px">${escapeHtml(line)}</p>`),
    "</div>",
  ].join("");
  return { to, from: FROM, subject, text: lines.join("\n\n"), html };
}

/**
 * Push one message to one person. Returns true only when at least one of
 * their devices took it.
 */
async function pushTo({ db, messaging, uid, role, title, body, data, source, eventId }, opts) {
  const tokens = await tokensFor(db, uid);
  if (!tokens.length) return false;
  const out = await sendAndRecord(
    { messaging, db, recipients: [{ uid, role, tokens }], title, body, data, source, eventId },
    opts
  );
  return out.successCount > 0;
}

/** Email one message. Returns true only when the provider accepted it. */
async function emailTo(sendEmail, message, logger = console) {
  if (!sendEmail || !message || !message.to) return false;
  try {
    const out = await sendEmail(message);
    return out !== false;
  } catch (err) {
    logger.warn?.("[portal] email failed", { errorMessage: err?.message });
    return false;
  }
}

/** "4:00pm" from "16:00". */
function clockText(hhmm) {
  const [h, m] = String(hhmm || "").split(":").map(Number);
  if (!Number.isFinite(h)) return "";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m || 0).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** "Year 9 Maths, Tuesday 4:00pm" for a class document. */
function classText(cls) {
  if (!cls) return "your class";
  const name = cls.type || cls.name || "Class";
  const when = [cls.day, clockText(cls.startTime)].filter(Boolean).join(" ");
  return when ? `${name}, ${when}` : name;
}

/** "Tuesday 8 December" in Sydney for a Firestore timestamp or a Date. */
function dayText(value) {
  const date = value && typeof value.toDate === "function" ? value.toDate() : value;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

const money = (amount) => {
  const n = Number(amount);
  if (!Number.isFinite(n)) return "";
  return `$${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}`;
};

module.exports = {
  classText,
  clockText,
  dayText,
  emailTo,
  money,
  parentOfStudent,
  plainEmail,
  pushTo,
  readDocs,
  tokensFor,
};

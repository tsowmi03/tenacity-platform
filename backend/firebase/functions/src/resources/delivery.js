"use strict";

/*
 * RES-141. Emailing a finished resource.
 *
 * A long booklet takes up to 45 minutes to generate, so a tutor can name who
 * it should go to when they submit it, and be told themselves when it is
 * ready. The same send is available on any finished resource.
 *
 * Everything here is opt-in: a job with no `delivery` block is never touched.
 *
 *   delivery.status   pending   waiting for the resource (and its PDF)
 *                     sending   claimed by one worker; never claimed twice
 *                     sent      emailed to the recipient
 *                     notified  no recipient; the tutor was told it is ready
 *                     failed    the email could not be sent; the job says why
 *
 * A send is at most once. If a worker dies between claiming and sending, the
 * sweep marks the delivery failed and tells the tutor, who can send it again
 * from the portal. It is never retried blind: the email may have gone out.
 */

const { randomUUID } = require("node:crypto");
const { HttpsError } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const { ValidationError, assertBoolean, assertEmail, assertEnum, assertString, isPlainObject } = require("../shared/validation");

const SENDER_EMAIL = "resources@tenacitytutoring.com";
const PORTAL_URL = "https://resources.tenacitytutoring.com";
const STAFF_ROLES = ["admin", "tutor"];
const RECIPIENT_KINDS = ["parent", "staff", "custom"];
const MAX_NOTE_LENGTH = 600;
const MAX_NAME_LENGTH = 80;
// SendGrid takes 30 MB a message and base64 adds a third. The largest
// booklet printed in November 2026 was 1.7 MB.
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const DAILY_SEND_LIMIT = 30;
const MAX_REMEMBERED = 5;
const MAX_SEND_HISTORY = 20;
// How long a finished resource waits for its PDF before the Word file goes
// instead, and how long a claimed send may run before it counts as lost.
const PDF_WAIT_MS = 15 * 60 * 1000;
const SENDING_STALE_MS = 10 * 60 * 1000;
const CLARIFICATION_CODE = "RESOURCE_SCOPE_CLARIFICATION";

const RESOURCE_TYPE_LABELS = {
  "worksheet": "Worksheet",
  "topic-booklet": "Topic booklet",
  "study-guide": "Study guide",
  "practice-paper": "Practice paper",
  "mixed-review": "Mixed review",
  "diagnostic-test": "Diagnostic test",
  "essay-scaffold": "Essay scaffold",
  "annotation-task": "Annotation task",
  "custom": "Resource",
};

const fullName = (first, last) => [first, last].map((part) => String(part || "").trim()).filter(Boolean).join(" ");
const userName = (user) => user?.displayName || fullName(user?.firstName, user?.lastName) || "";
const firstWord = (name) => String(name || "").trim().split(/\s+/)[0] || "";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]));
}

// --- the request ------------------------------------------------------------

/**
 * The `delivery` block of a submission, or of an "Email this" request. Returns
 * null when nothing was asked for. A parent or staff recipient is named by
 * uid and looked up on the server; only a typed address comes from the form.
 */
function validateDeliveryRequest(input, { field = "delivery", requireRecipient = false } = {}) {
  if (input === undefined || input === null) {
    if (requireRecipient) throw new ValidationError(`${field}.recipient is required`, { field: `${field}.recipient` });
    return null;
  }
  if (!isPlainObject(input)) throw new ValidationError(`${field} must be an object`, { field });
  const recipient = validateRecipientRequest(input.recipient, `${field}.recipient`);
  if (requireRecipient && !recipient) throw new ValidationError(`${field}.recipient is required`, { field: `${field}.recipient` });
  const note = input.note === undefined || input.note === null || String(input.note).trim() === ""
    ? null
    : assertString(input.note, `${field}.note`, { max: MAX_NOTE_LENGTH });
  const notifyTutor = input.notifyTutor === undefined || input.notifyTutor === null
    ? false
    : assertBoolean(input.notifyTutor, `${field}.notifyTutor`);
  if (!recipient && !notifyTutor) return null;
  return { recipient, note: recipient ? note : null, notifyTutor };
}

function validateRecipientRequest(input, field) {
  if (input === undefined || input === null) return null;
  if (!isPlainObject(input)) throw new ValidationError(`${field} must be an object`, { field });
  const kind = assertEnum(input.kind, `${field}.kind`, RECIPIENT_KINDS);
  if (kind === "custom") {
    const name = input.name === undefined || input.name === null || String(input.name).trim() === ""
      ? null
      : assertString(input.name, `${field}.name`, { max: MAX_NAME_LENGTH });
    return { kind, email: assertEmail(input.email, `${field}.email`), name };
  }
  return { kind, uid: assertString(input.uid, `${field}.uid`, { max: 160 }) };
}

/** The uids of a student's parents, from the student record. */
function parentIdsOf(studentData) {
  const ids = [...(Array.isArray(studentData?.parents) ? studentData.parents : []), studentData?.primaryParentId];
  return [...new Set(ids.filter((id) => typeof id === "string" && id))];
}

/**
 * Turns a requested recipient into a name and an address. A parent must
 * belong to the resource's student, and a staff member must be staff, so a
 * request can never be pointed at an arbitrary account's email.
 */
async function resolveRecipient({ db, request, studentData }) {
  if (!request) return null;
  if (request.kind === "custom") return { kind: "custom", uid: null, email: request.email, name: request.name || null };
  const snap = await db.collection("users").doc(request.uid).get();
  const user = snap.exists ? snap.data() || {} : null;
  const allowed = user && (request.kind === "parent"
    ? parentIdsOf(studentData).includes(request.uid)
    : STAFF_ROLES.includes(user.role));
  if (!allowed) {
    throw new HttpsError("invalid-argument", request.kind === "parent"
      ? "That parent is not linked to this student."
      : "That person is not a tutor or admin.");
  }
  let email;
  try {
    email = assertEmail(user.email, "email");
  } catch {
    throw new HttpsError("failed-precondition", "That person has no email address on record.");
  }
  return { kind: request.kind, uid: request.uid, email, name: userName(user) || null };
}

/** The delivery block stored on a new job. */
function buildDeliveryBlock({ request, recipient, tutorEmail }) {
  return {
    recipient: recipient || null,
    note: request.note || null,
    notifyTutor: Boolean(request.notifyTutor),
    tutorEmail: tutorEmail || null,
    status: "pending",
    attemptId: null,
    claimedAt: null,
    sentAt: null,
    error: null,
    failureNoticeRunId: null,
  };
}

/**
 * Called from job submission: resolves the recipient, remembers a typed
 * address for the student, and returns the block to store on the job.
 */
async function prepareDelivery({ db, request, actor, actorUserData, studentId, studentData, clock = () => new Date() }) {
  if (!request) return null;
  const recipient = await resolveRecipient({ db, request: request.recipient, studentData });
  if (recipient?.kind === "custom") {
    await rememberStudentContact({ db, studentId, recipient, actor, clock });
  }
  return buildDeliveryBlock({ request, recipient, tutorEmail: actor?.email || actorUserData?.email || null });
}

// --- who a resource can go to -------------------------------------------------

const contactsRef = (db, studentId) => db.collection("resourceStudentContacts").doc(studentId);

/**
 * A typed address is kept for the student, for the resource generator only,
 * and offered next time. Never fatal: a resource is not held up by it.
 */
async function rememberStudentContact({ db, studentId, recipient, actor, clock = () => new Date() }) {
  if (!studentId || !recipient?.email) return;
  try {
    await db.runTransaction(async (tx) => {
      const ref = contactsRef(db, studentId);
      const snap = await tx.get(ref);
      const existing = snap.exists && Array.isArray(snap.data()?.contacts) ? snap.data().contacts : [];
      const previous = existing.find((c) => c.email === recipient.email);
      const entry = { email: recipient.email, name: recipient.name || previous?.name || null, addedBy: previous?.addedBy || actor?.uid || null, lastUsedAt: clock() };
      const contacts = [entry, ...existing.filter((c) => c.email !== recipient.email)].slice(0, MAX_REMEMBERED);
      tx.set(ref, { studentId, contacts, updatedAt: clock() });
    });
  } catch (err) {
    logger.warn("[resourceDelivery] could not remember a student contact", { studentId, errorMessage: err?.message });
  }
}

// --- correcting a saved address -------------------------------------------------

const CONTACT_EDIT_ACTIONS = ["update", "remove", "restore"];
const offered = (contacts) => contacts.map((c) => ({ email: c.email, name: c.name || null }));

/**
 * RES-147. A change to one of a student's saved addresses: `update` corrects
 * it in place, `remove` takes it off the list, and `restore` puts back one
 * that was just removed, where it was.
 */
function validateContactEdit(input, field = "request") {
  if (!isPlainObject(input)) throw new ValidationError(`${field} must be an object`, { field });
  const action = assertEnum(input.action, `${field}.action`, CONTACT_EDIT_ACTIONS);
  const email = assertEmail(input.email, `${field}.email`);
  const name = input.name === undefined || input.name === null || String(input.name).trim() === ""
    ? null
    : assertString(input.name, `${field}.name`, { max: MAX_NAME_LENGTH });
  if (action === "update") return { action, email, newEmail: assertEmail(input.newEmail, `${field}.newEmail`), name };
  if (action === "remove") return { action, email };
  const index = input.index === undefined || input.index === null ? null : Number(input.index);
  if (index !== null && (!Number.isInteger(index) || index < 0 || index >= MAX_REMEMBERED)) {
    throw new ValidationError(`${field}.index must be a position in the list`, { field: `${field}.index` });
  }
  return { action, email, name, index };
}

/**
 * Applies one edit and returns the list as the portal offers it. Removing an
 * address that is already gone, or restoring one that is already there, is
 * not an error: two tutors may have the same student open. `index` is where
 * a removed address sat, so that an undo can put it back there.
 */
async function editStudentContact({ db, studentId, edit, actor, clock = () => new Date() }) {
  const studentSnap = await db.collection("students").doc(studentId).get();
  if (!studentSnap.exists) throw new HttpsError("not-found", `Student not found: ${studentId}`);
  return db.runTransaction(async (tx) => {
    const ref = contactsRef(db, studentId);
    const snap = await tx.get(ref);
    const existing = snap.exists && Array.isArray(snap.data()?.contacts) ? snap.data().contacts : [];
    const at = existing.findIndex((c) => c.email === edit.email);
    let contacts = existing;
    let index = null;
    if (edit.action === "update") {
      if (at < 0) throw new HttpsError("not-found", "That address is no longer saved for this student.");
      // The corrected address keeps its place. If it is already on the list
      // as another entry, the two become one.
      contacts = existing
        .map((c, i) => (i === at ? { ...c, email: edit.newEmail, name: edit.name } : c))
        .filter((c, i) => i === at || c.email !== edit.newEmail);
    } else if (edit.action === "remove") {
      if (at < 0) return { remembered: offered(existing), index: null };
      index = at;
      contacts = existing.filter((_, i) => i !== at);
    } else {
      if (at >= 0) return { remembered: offered(existing), index: null };
      const entry = { email: edit.email, name: edit.name, addedBy: actor?.uid || null, lastUsedAt: clock() };
      const position = Math.min(edit.index ?? existing.length, existing.length);
      contacts = [...existing.slice(0, position), entry, ...existing.slice(position)].slice(0, MAX_REMEMBERED);
    }
    tx.set(ref, { studentId, contacts, updatedAt: clock() });
    return { remembered: offered(contacts), index };
  });
}

/** Everyone the portal offers for a student: parents, staff, remembered. */
async function listRecipients({ db, studentId }) {
  const studentSnap = await db.collection("students").doc(studentId).get();
  if (!studentSnap.exists) throw new HttpsError("not-found", `Student not found: ${studentId}`);
  const [parentSnaps, staffSnap, contactsSnap] = await Promise.all([
    Promise.all(parentIdsOf(studentSnap.data()).map((uid) => db.collection("users").doc(uid).get())),
    db.collection("users").where("role", "in", STAFF_ROLES).get(),
    contactsRef(db, studentId).get(),
  ]);
  const person = (snap) => {
    const user = snap.data() || {};
    return { uid: snap.id, name: userName(user) || user.email || "", email: String(user.email || "").trim().toLowerCase(), role: user.role || null };
  };
  const byName = (a, b) => a.name.localeCompare(b.name);
  return {
    parents: parentSnaps.filter((snap) => snap.exists).map(person).filter((p) => p.email).sort(byName),
    staff: staffSnap.docs.map(person).filter((p) => p.email).sort(byName),
    remembered: offered(contactsSnap.exists && Array.isArray(contactsSnap.data()?.contacts) ? contactsSnap.data().contacts : []),
  };
}

// --- the emails ---------------------------------------------------------------

function resourceTitle(job) {
  try {
    const title = JSON.parse(job.generatedJson || "{}")?.title;
    if (typeof title === "string" && title.trim()) return title.trim().slice(0, 160);
  } catch { /* fall through to a described title */ }
  return RESOURCE_TYPE_LABELS[job.resourceType] || "Resource";
}

function resourceDescription(job) {
  const subject = job.subject === "maths" ? "Maths" : job.subject === "english" ? "English" : "";
  return [job.year ? `Year ${job.year}` : "", subject].filter(Boolean).join(" ");
}

const page = (paragraphs) => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1f2933;max-width:560px">${paragraphs.join("")}</div>`;
const p = (html) => `<p style="margin:0 0 14px">${html}</p>`;

/** The email to the student, parent or colleague, with the booklet attached. */
function recipientMessage({ job, recipient, note, senderName, replyTo, attachment }) {
  const title = resourceTitle(job);
  const described = resourceDescription(job);
  const sender = senderName || "Your tutor";
  const greeting = firstWord(recipient.name) ? `Hi ${firstWord(recipient.name)},` : "Hi,";
  const what = `${title}${described ? ` (${described})` : ""}`;
  const fileWord = attachment.kind === "pdf" ? "PDF" : "Word document";
  const lines = [
    greeting,
    `${sender} from Tenacity Tutoring has sent you ${what}. It is attached to this email as a ${fileWord}.`,
    ...(note ? [`A note from ${firstWord(sender) || sender}:\n${note}`] : []),
    ...(replyTo ? [`Reply to this email to reach ${firstWord(sender) || sender}.`] : []),
    "Tenacity Tutoring",
  ];
  const html = page([
    p(escapeHtml(greeting)),
    p(`${escapeHtml(sender)} from Tenacity Tutoring has sent you <strong>${escapeHtml(title)}</strong>${described ? ` (${escapeHtml(described)})` : ""}. It is attached to this email as a ${fileWord}.`),
    ...(note ? [`<div style="margin:0 0 14px;padding:10px 14px;border-left:3px solid #c9d2dc;background:#f5f7fa"><div style="font-size:13px;color:#52606d;margin-bottom:4px">A note from ${escapeHtml(firstWord(sender) || sender)}</div>${escapeHtml(note).replace(/\n/g, "<br>")}</div>`] : []),
    ...(replyTo ? [p(`Reply to this email to reach ${escapeHtml(firstWord(sender) || sender)}.`)] : []),
    p("Tenacity Tutoring"),
  ]);
  return {
    to: recipient.name ? { email: recipient.email, name: recipient.name } : recipient.email,
    from: { email: SENDER_EMAIL, name: `${sender} via Tenacity Tutoring` },
    ...(replyTo ? { replyTo } : {}),
    subject: `${title} from Tenacity Tutoring`,
    text: lines.join("\n\n"),
    html,
    attachments: [{ content: attachment.content, filename: attachment.filename, type: attachment.type, disposition: "attachment" }],
  };
}

const NOTICE_SUBJECTS = {
  sent: (title) => `Sent: ${title}`,
  ready: (title) => `Ready: ${title}`,
  send_failed: (title) => `Not sent: ${title}`,
  failed: (title) => `Failed: ${title}`,
  needs_input: (title) => `Needs your input: ${title}`,
};

/**
 * The email to the tutor who asked for the resource. `kind` is what happened:
 * sent, ready (no recipient), send_failed, failed or needs_input.
 */
function tutorNotice({ job, kind, recipient = null, reason = "" }) {
  const title = kind === "failed" || kind === "needs_input"
    ? `${RESOURCE_TYPE_LABELS[job.resourceType] || "Resource"}${resourceDescription(job) ? `, ${resourceDescription(job)}` : ""}`
    : resourceTitle(job);
  const who = recipient ? (recipient.name ? `${recipient.name} (${recipient.email})` : recipient.email) : "";
  const warnings = (Array.isArray(job.warnings) ? job.warnings : []).map((w) => String(w?.message || "").trim()).filter(Boolean).slice(0, 12);
  const headline = {
    sent: `Your resource for ${job.studentName || "your student"} is ready and has been emailed to ${who}.`,
    ready: `Your resource for ${job.studentName || "your student"} is ready to download.`,
    send_failed: `Your resource for ${job.studentName || "your student"} is ready, but it could not be emailed to ${who}. ${reason} Open it in the resource generator and use Email this to send it.`.replace(/\s+/g, " "),
    failed: `Your resource for ${job.studentName || "your student"} could not be made. ${reason} Open the resource generator to retry it or change the request.`.replace(/\s+/g, " "),
    needs_input: `Your resource for ${job.studentName || "your student"} needs an answer from you before it can be made. ${reason}`.replace(/\s+/g, " "),
  }[kind];
  const showWarnings = warnings.length && ["sent", "ready", "send_failed"].includes(kind);
  const warningIntro = kind === "sent"
    ? "It finished with these warnings, and was sent as it is. Check them, and use Revise if anything needs fixing:"
    : "It finished with these warnings. Check them before you use it:";
  const text = [
    headline,
    ...(showWarnings ? [`${warningIntro}\n${warnings.map((w) => `- ${w}`).join("\n")}`] : []),
    `Open the resource generator: ${PORTAL_URL}`,
  ].join("\n\n");
  const html = page([
    p(escapeHtml(headline)),
    ...(showWarnings ? [p(escapeHtml(warningIntro)), `<ul style="margin:0 0 14px;padding-left:20px">${warnings.map((w) => `<li style="margin-bottom:6px">${escapeHtml(w)}</li>`).join("")}</ul>`] : []),
    p(`<a href="${PORTAL_URL}">Open the resource generator</a>`),
  ]);
  return {
    to: job.delivery?.tutorEmail,
    from: { email: SENDER_EMAIL, name: "Tenacity Resource Generator" },
    subject: NOTICE_SUBJECTS[kind](title),
    text,
    html,
  };
}

// The PDF whose pages were checked (RES-128), which is the one the portal
// offers to print. An older resource's PDF is only a preview of its Word file.
const hasCheckedPdf = (job) => Boolean(job?.previewPath && job?.visualCheck?.engine);

/**
 * The booklet to attach: the checked PDF, or the Word file when there is none
 * (an older resource, or one whose PDF never arrived), as the portal's own
 * download buttons do. Throws when it is too large.
 */
async function loadAttachment({ storage, job }) {
  const usePdf = hasCheckedPdf(job);
  const path = usePdf ? job.previewPath : job.outputPath;
  if (!path) throw Object.assign(new Error("This resource has no file to send yet."), { deliveryReason: "no_file" });
  const [bytes] = await storage.bucket().file(path).download();
  if (bytes.length > MAX_ATTACHMENT_BYTES) {
    throw Object.assign(new Error(`The file is ${Math.round(bytes.length / (1024 * 1024))} MB, too large to email. Download it and send it yourself.`), { deliveryReason: "too_large" });
  }
  const base = String(job.outputFileName || "Tenacity resource.docx").replace(/\.docx$/i, "");
  return usePdf
    ? { kind: "pdf", content: bytes.toString("base64"), filename: `${base}.pdf`, type: "application/pdf" }
    : { kind: "docx", content: bytes.toString("base64"), filename: `${base}.docx`, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
}

// --- sending ------------------------------------------------------------------

const jobRef = (db, jobId) => db.collection("resourceJobs").doc(jobId);

function sendRecord({ recipient, actor, at, result, file = null, error = null, automatic = false }) {
  return { to: recipient.email, name: recipient.name || null, kind: recipient.kind, by: actor?.uid || null, byName: actor?.name || null, automatic, at, result, file, error };
}

const appendSend = (job, record) => [...(Array.isArray(job.deliverySends) ? job.deliverySends : []), record].slice(-MAX_SEND_HISTORY);

// What a tutor is told when an email could not go. Never a provider's own text.
function sendFailureReason(err) {
  if (err?.deliveryReason) return err.message;
  return "The email service did not accept it.";
}

async function sendTutorNotice({ send, job, kind, recipient, reason }) {
  if (!job.delivery?.notifyTutor || !job.delivery?.tutorEmail) return false;
  try {
    await send(tutorNotice({ job, kind, recipient, reason }));
    return true;
  } catch (err) {
    logger.warn("[resourceDelivery] tutor notice failed", { jobId: job.jobId, kind, errorMessage: err?.message });
    return false;
  }
}

/**
 * A finished resource with a pending delivery: email it, and tell the tutor.
 * Safe to call any number of times for the same job; only the first claims it.
 * It waits for the job's PDF unless `allowWord` says to stop waiting.
 */
async function deliverOnComplete({ db, storage, send, jobId, allowWord = false, clock = () => new Date() }) {
  const ref = jobRef(db, jobId);
  const attemptId = randomUUID();
  const job = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? snap.data() || {} : null;
    if (!current || current.status !== "complete" || current.healthCheck === true) return null;
    if (current.delivery?.status !== "pending") return null;
    if (!current.previewPath && !(allowWord && current.outputPath)) return null;
    tx.update(ref, { "delivery.status": "sending", "delivery.attemptId": attemptId, "delivery.claimedAt": clock() });
    return { ...current, jobId, delivery: { ...current.delivery, status: "sending", attemptId } };
  });
  if (!job) return { outcome: "skipped" };

  const recipient = job.delivery.recipient;
  if (!recipient) {
    await sendTutorNotice({ send, job, kind: "ready" });
    await ref.update({ "delivery.status": "notified", "delivery.sentAt": clock(), "delivery.error": null });
    return { outcome: "notified" };
  }

  const actor = { uid: job.createdBy || null, name: job.createdByName || null };
  let attachment = null;
  try {
    attachment = await loadAttachment({ storage, job });
    await send(recipientMessage({ job, recipient, note: job.delivery.note, senderName: job.createdByName, replyTo: job.delivery.tutorEmail, attachment }));
  } catch (err) {
    const reason = sendFailureReason(err);
    logger.error("[resourceDelivery] send failed", { jobId, recipientKind: recipient.kind, errorMessage: err?.message });
    await recordSend({ db, jobId, record: sendRecord({ recipient, actor, at: clock(), result: "failed", error: reason, automatic: true }),
      patch: { "delivery.status": "failed", "delivery.error": reason } });
    await sendTutorNotice({ send, job, kind: "send_failed", recipient, reason });
    return { outcome: "failed", reason };
  }
  await recordSend({ db, jobId, record: sendRecord({ recipient, actor, at: clock(), result: "sent", file: attachment.kind, automatic: true }),
    patch: { "delivery.status": "sent", "delivery.sentAt": clock(), "delivery.error": null } });
  await sendTutorNotice({ send, job, kind: "sent", recipient });
  return { outcome: "sent", file: attachment.kind };
}

/**
 * A job that failed, or stopped to ask the tutor something: tell the tutor,
 * once for each run. The delivery stays pending, so a Retry that finishes
 * still sends the booklet.
 */
async function noticeOnFailure({ db, send, jobId }) {
  const ref = jobRef(db, jobId);
  const job = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? snap.data() || {} : null;
    if (!current || current.status !== "failed" || current.healthCheck === true) return null;
    const delivery = current.delivery;
    if (!delivery?.notifyTutor || !delivery.tutorEmail || delivery.status !== "pending") return null;
    const runKey = current.runId || "run";
    if (delivery.failureNoticeRunId === runKey) return null;
    tx.update(ref, { "delivery.failureNoticeRunId": runKey });
    return { ...current, jobId };
  });
  if (!job) return { outcome: "skipped" };
  const kind = job.errorCode === CLARIFICATION_CODE ? "needs_input" : "failed";
  await sendTutorNotice({ send, job, kind, reason: String(job.error || "").trim().slice(0, 500) });
  return { outcome: kind };
}

/** Which of the two a job update calls for, from the document alone. */
function deliveryActionFor(before, after) {
  const delivery = after?.delivery;
  if (!delivery || delivery.status !== "pending" || after.healthCheck === true) return null;
  if (after.status === "complete" && after.previewPath) return "deliver";
  if (after.status === "failed" && before?.status !== "failed" && delivery.notifyTutor) return "notice";
  return null;
}

async function assertWithinDailyLimit({ db, uid, clock }) {
  const day = clock().toISOString().slice(0, 10);
  const ref = db.collection("resourceEmailCounters").doc(uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() || {} : {};
    const count = data.day === day ? Number(data.count) || 0 : 0;
    if (count >= DAILY_SEND_LIMIT) throw new HttpsError("resource-exhausted", `You have emailed ${DAILY_SEND_LIMIT} resources today, the daily limit. Try again tomorrow.`);
    tx.set(ref, { day, count: count + 1 });
  });
}

/**
 * "Email this" on a finished resource. Any tutor or admin may send any
 * finished resource; the email is from, and replies go to, whoever sent it.
 */
async function emailResourceNow({ db, storage, send, actor, jobId, request, clock = () => new Date() }) {
  const ref = jobRef(db, jobId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Resource not found.");
  const job = { ...snap.data(), jobId };
  if (job.status !== "complete" || !job.outputPath) throw new HttpsError("failed-precondition", "Only a finished resource can be emailed.");
  if (job.healthCheck === true) throw new HttpsError("failed-precondition", "Health-check resources are not emailed.");

  const [studentSnap, userSnap] = await Promise.all([
    job.studentId ? db.collection("students").doc(job.studentId).get() : null,
    db.collection("users").doc(actor.uid).get(),
  ]);
  const recipient = await resolveRecipient({ db, request: request.recipient, studentData: studentSnap?.exists ? studentSnap.data() : {} });
  const actorUser = userSnap.exists ? userSnap.data() || {} : {};
  const sender = { uid: actor.uid, name: userName(actorUser) || actor.claims?.name || null };
  const replyTo = actor.email || actorUser.email || null;
  await assertWithinDailyLimit({ db, uid: actor.uid, clock });

  let attachment;
  try {
    attachment = await loadAttachment({ storage, job });
    await send(recipientMessage({ job, recipient, note: request.note, senderName: sender.name, replyTo, attachment }));
  } catch (err) {
    const reason = sendFailureReason(err);
    logger.error("[resourceDelivery] manual send failed", { jobId, recipientKind: recipient.kind, errorMessage: err?.message });
    await recordSend({ db, jobId, record: sendRecord({ recipient, actor: sender, at: clock(), result: "failed", error: reason }) });
    throw new HttpsError(err?.deliveryReason ? "failed-precondition" : "unavailable", `The email could not be sent. ${reason}`);
  }
  await recordSend({ db, jobId, settle: true, clock, record: sendRecord({ recipient, actor: sender, at: clock(), result: "sent", file: attachment.kind }) });
  if (recipient.kind === "custom") await rememberStudentContact({ db, studentId: job.studentId, recipient, actor, clock });
  return { sent: true, to: recipient.email, name: recipient.name || null, file: attachment.kind };
}

// Adds a send to the job's history, always from the history as it is now: a
// manual send can land while an automatic one is in flight, and neither may
// overwrite the other's record. `patch` is the automatic send's new state. A
// manual send (`settle`) also clears an automatic one that failed, so the job
// stops showing "not sent".
async function recordSend({ db, jobId, record, patch = {}, settle = false, clock = () => new Date() }) {
  const ref = jobRef(db, jobId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const current = snap.data() || {};
    const update = { ...patch, deliverySends: appendSend(current, record) };
    if (settle && current.delivery?.status === "failed") Object.assign(update, { "delivery.status": "sent", "delivery.sentAt": clock(), "delivery.error": null });
    tx.update(ref, update);
  });
}

/**
 * Catches what the trigger cannot: a finished resource whose PDF never
 * arrived (the Word file goes instead), and a send whose worker died.
 */
async function sweepDeliveries({ db, storage, send, clock = () => new Date() }) {
  const nowMs = clock().getTime();
  const millis = (value) => (value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : Number(value) || 0);
  const result = { delivered: 0, lost: 0 };

  // Finished jobs only. A failed or cancelled job keeps its delivery pending
  // (a Retry may still finish it), and enough of those would otherwise fill
  // this page and hide every finished job behind them.
  const pending = await db.collection("resourceJobs").where("status", "==", "complete").where("delivery.status", "==", "pending").limit(50).get();
  for (const doc of pending.docs) {
    const job = doc.data() || {};
    if (nowMs - millis(job.completedAt) < PDF_WAIT_MS) continue;
    const outcome = await deliverOnComplete({ db, storage, send, jobId: doc.id, allowWord: true, clock });
    if (outcome.outcome !== "skipped") result.delivered += 1;
  }

  const sending = await db.collection("resourceJobs").where("delivery.status", "==", "sending").limit(50).get();
  for (const doc of sending.docs) {
    const job = { ...doc.data(), jobId: doc.id };
    if (nowMs - millis(job.delivery?.claimedAt) < SENDING_STALE_MS) continue;
    const reason = "The send was interrupted, so it may not have gone.";
    const claimed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(doc.ref);
      const current = snap.data() || {};
      if (current.delivery?.status !== "sending" || current.delivery?.attemptId !== job.delivery?.attemptId) return false;
      tx.update(doc.ref, { "delivery.status": "failed", "delivery.error": reason });
      return true;
    });
    if (!claimed) continue;
    result.lost += 1;
    if (job.delivery?.recipient) await sendTutorNotice({ send, job, kind: "send_failed", recipient: job.delivery.recipient, reason });
  }
  return result;
}

module.exports = {
  CLARIFICATION_CODE,
  DAILY_SEND_LIMIT,
  MAX_ATTACHMENT_BYTES,
  PDF_WAIT_MS,
  PORTAL_URL,
  SENDER_EMAIL,
  SENDING_STALE_MS,
  buildDeliveryBlock,
  deliverOnComplete,
  deliveryActionFor,
  editStudentContact,
  emailResourceNow,
  listRecipients,
  loadAttachment,
  noticeOnFailure,
  parentIdsOf,
  prepareDelivery,
  recipientMessage,
  rememberStudentContact,
  resolveRecipient,
  resourceTitle,
  sweepDeliveries,
  tutorNotice,
  validateContactEdit,
  validateDeliveryRequest,
};

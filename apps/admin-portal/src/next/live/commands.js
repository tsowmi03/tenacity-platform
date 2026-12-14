// What each portal action does on the backend.
//
// `store.jsx` holds the actions as pure state changes, which is what the admin
// sees straight away. Here each one gets `remote`, the calls that make it
// real, and `touch`, the collections to read again afterwards. An action with
// no entry here is not connected, and the page that offers it stays hidden.
//
// Anything with rules of its own (enrolling, invoices, tokens, accounts) goes
// through the Cloud Function that already enforces them and writes the audit
// log. Plain fields an admin may already edit under the Firestore rules are
// written directly.
import { arrayUnion } from "firebase/firestore";
import { callFunction } from "../../backend/callable";
import { createClass, deleteClass, updateClass } from "../../backend/classesApi";
import { regenerateAttendanceForTerm } from "../../backend/attendanceApi";
import { acceptEnrolment, archiveEnrolment, deleteEnrolment, unarchiveEnrolment, updateEnrolment } from "../../backend/enrolmentsApi";
import { createDocument, deleteDocument, serverTimestamp, updateDocument } from "../../backend/firestoreWrites";
import { backfillXeroInvoices, createInvoice, createInvoiceDraft, deleteInvoice, getInvoicePdf, updateInvoice } from "../../backend/invoicesApi";
import { updateLead } from "../../backend/leadsApi";
import { setParentSurveyResponseArchived } from "../../backend/parentSurveyApi";
import { adminJoinWaitlist, runTermInvoices, markPayWeekPaid, notifySessionChange, notifyShiftCover, nudgeTutorFeedback, remindTokenHolders, sendInvoiceReminders } from "../../backend/portalApi";
import { setReferralRewardApplied, setReferralStatus } from "../../backend/referralsApi";
import { createStudent, deleteStudent, linkStudentToParent, unlinkStudentFromParent, updateStudent } from "../../backend/studentsApi";
import { createTermsForYear, updateTerm } from "../../backend/termsApi";
import { adjustLessonTokens, createUser, deleteUser, updateUser } from "../../backend/usersApi";
import { promoteWaitlistEntry, updateWaitlistEntryStatus } from "../../backend/waitlistApi";
import { createWeeklyUpdate, deleteWeeklyUpdate, duplicateWeeklyUpdate, previewWeeklyUpdate, saveWeeklyUpdate, sendWeeklyUpdate, sendWeeklyUpdateTest } from "../../backend/weeklyUpdateApi";
import { DEFAULT_CTA, DEFAULT_MASTHEAD_EYEBROW, newBlock } from "../../backend/weeklyUpdateBlocks";
import { setYear11InterestArchived, setYear11InterestStatus } from "../../backend/year11InterestApi";
import { CAL, classPrice, isoDay, slot, staffHours, termRunRows } from "../store.jsx";
import { WEEKLY_TYPE, coursesOf, defaultHours, primaryType } from "../classKinds.js";
import { dayNameOf, dayNumber, dayParts, shortDate } from "./dates";
import { fullWeekLines } from "./fullWeeks";
import { LEAD_STATUS_CODE } from "./shape";

const WEEKLY = ["classes", "attendance"];
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const andList = (names) => (names.length <= 1 ? names[0] || "" : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const cents = (n) => Math.round(n * 100) / 100;

/** Tell the families and tutors of a session what happened to it, and say who could not be reached. */
async function tellSession(s, cid, kind, tokenGiven) {
  if (!s.can.sessionNotify) return "";
  try {
    const out = await notifySessionChange({ classId: cid, attendanceId: s.week[cid].attId, kind, tokenGiven });
    const told = out.families.filter((f) => f.push || f.email).length + out.tutors.filter((t) => t.push).length;
    if (!out.missed.length) return told ? " Everyone was told" : "";
    return ` ${told ? `${count(told, "person was", "people were")} told. ` : ""}Could not reach ${andList(out.missed)}, so let them know`;
  } catch (error) {
    console.error("[portal] session notice failed", error);
    return " The messages did not go out, so let the families and tutors know";
  }
}

/** Tell two tutors about a cover. Says who still needs telling. */
async function tellCover(s, away, cover, n) {
  const both = `${s.staff[cover].name} and ${s.staff[away].name}`;
  if (!s.can.sessionNotify) return `Let ${both} know`;
  try {
    const d = dayParts(n);
    const out = await notifyShiftCover({ awayUid: away, coverUid: cover, day: `${d.long} ${d.d} ${d.month}` });
    if (out.coverTold && out.awayTold) return "Both were told in the app";
    if (out.coverTold) return `${s.staff[cover].name} was told in the app. Let ${s.staff[away].name} know`;
    if (out.awayTold) return `${s.staff[away].name} was told in the app. Let ${s.staff[cover].name} know`;
    return `Neither has the app on a phone, so let ${both} know`;
  } catch (error) {
    console.error("[portal] cover notice failed", error);
    return `The messages did not go out, so let ${both} know`;
  }
}
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (hour) => `${pad(Math.floor(hour))}:${pad(Math.round((hour % 1) * 60))}`;
const classOf = (s, id) => s.classes.find((c) => c.id === id);
const label = (s, cid) => { const c = classOf(s, cid); return c ? `${dayNameOf(c.day)} ${c.time}` : "the class"; };
const parentOf = (s, sid) => s.students[sid] && s.students[sid].familyId;

/** The roll for a class in the week on screen. Week actions cannot run without one. */
function roll(s, cid) {
  const w = s.week[cid];
  if (!w || w.missing || !w.attId) throw new Error("There is no roll for this class this week. Make the rolls in Settings first.");
  return w;
}
const rollPath = (cid) => `classes/${cid}/attendance`;
// Why Xero sync left an invoice alone. One already there is not a failure.
const XERO_SKIP = { claimed: "Another send is already running for it. Try again in a few minutes", "not-unpaid": "It is no longer unpaid, so it was left alone" };
const XERO_DONE = new Set(["already-synced", "already-emailed"]);
const giveToken = (s, sid, delta, reason) => { const p = parentOf(s, sid); return p ? adjustLessonTokens(p, "delta", delta, reason) : null; };

const splitName = (full, surname) => {
  const text = String(full || "").trim();
  if (surname && text.toLowerCase().endsWith(` ${surname.toLowerCase()}`)) return { firstName: text.slice(0, -surname.length).trim(), lastName: surname };
  const parts = text.split(/\s+/);
  return parts.length > 1 ? { firstName: parts.slice(0, -1).join(" "), lastName: parts[parts.length - 1] } : { firstName: text, lastName: surname || "" };
};

/** "Name, 4 Dec: text", the line format a lead's single note field keeps. */
const noteLine = (me, text) => `${me || "Admin"}, ${shortDate(new Date())}: ${String(text).replace(/\s*\n\s*/g, " ").trim()}`;
const withLine = (existing, line) => [String(existing || "").trim(), line].filter(Boolean).join("\n").slice(-2000);

function dueDate(inv) {
  const m = /^in (\d+) days?$/.exec(String(inv.due || "").trim());
  if (m) return new Date(Date.now() + Number(m[1]) * 86400000).toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(inv.due || "")) return new Date(`${inv.due}T12:00:00`).toISOString();
  return inv.dueIso || new Date(Date.now() + 7 * 86400000).toISOString();
}
const lineItems = (lines) => lines.map((l) => ({ description: l.desc, quantity: Number(l.qty), unitAmount: Number(l.unit), lineTotal: Number(l.qty) * Number(l.unit), ...(l.studentName ? { studentName: l.studentName } : {}) }));
function invoicePayload(s, inv) {
  const f = s.families[inv.familyId];
  if (!f) throw new Error("Choose a family for this invoice.");
  if (!f.studentIds.length) throw new Error(`Add a student to the ${f.name} family before invoicing them.`);
  const items = lineItems(inv.lines);
  const total = Math.max(0, items.reduce((n, l) => n + l.lineTotal, 0));
  return { parentId: f.id, parentName: f.parent, parentEmail: f.email, studentIds: inv.studentIds && inv.studentIds.length ? inv.studentIds : f.studentIds, weeks: Number(inv.weeks) || 0, amountDue: total, dueDate: dueDate(inv), lineItems: items, ...(inv.note ? { adminNotes: inv.note } : {}) };
}

/** Swap one tutor for another on a day's rolls in the week on screen. */
// A line in the activity feed for a change the portal writes straight to a
// document. A change the backend makes records its own. Never holds the change up.
const record = (action, targetType, targetId, targetName, payloadSummary) => Promise.resolve()
  .then(() => callFunction("recordAuditEvent", { action, targetType, targetId: String(targetId), ...(targetName ? { targetName } : {}), ...(payloadSummary ? { payloadSummary } : {}) }))
  .catch((error) => { console.error("[portal] activity not recorded", error); });
const dateOf = (n) => { const d = dayParts(n); return `${d.long} ${d.d} ${d.month}`; };

// Swap one tutor for another on every roll held that day (a day number).
async function coverDay(raw, n, from, to) {
  const jobs = [];
  Object.entries(raw.attendance || {}).forEach(([classId, docs]) => (docs || []).forEach((d) => {
    if (!d.dateIso || dayNumber(d.dateIso) !== n || !(d.tutors || []).includes(from)) return;
    jobs.push(updateDocument(rollPath(classId), d.id, { tutors: [...new Set(d.tutors.map((t) => (t === from ? to : t)))], updatedAt: serverTimestamp() }));
  }));
  await Promise.all(jobs);
  return jobs.length;
}
const timeOffOf = (raw, uid) => { const u = (raw.users || []).find((x) => x.id === uid); return Array.isArray(u?.timeOff) ? u.timeOff : []; };

function queueRemote(id, patch) {
  return async ({ s, me }) => {
    const q = s.queue.find((x) => x.id === id);
    if (!q) throw new Error("That enquiry is no longer here. Refresh the page.");
    const next = typeof patch === "function" ? patch(q) : patch;
    const added = next.notes ? next.notes.slice(q.notes.length).map((n) => noteLine(me.name, n.text)) : [];
    if (q.kind === "lead") {
      let note = q.rawNote || "";
      added.forEach((line) => { note = withLine(note, line); });
      if (next.trial && next.trial !== q.trial) note = withLine(note, `Trial booked: ${next.trial}`);
      if (next.outcome && next.outcome !== q.outcome) note = withLine(note, `After the trial: ${next.outcome}`);
      const status = LEAD_STATUS_CODE[next.status || q.status] || "new";
      await updateLead(id, { status, note });
      return;
    }
    // An enrolment form.
    if (next.status && next.status !== q.status) {
      if (next.status === "archived") await archiveEnrolment(id);
      else if (q.status === "archived") await unarchiveEnrolment(id);
      if (next.status === "called" || next.status === "new") await updateDocument("enrolments", id, { contactedAt: next.status === "called" ? serverTimestamp() : null });
      if (next.status === "called") await record("enrolment.contacted", "enrolment", id, q.student || q.family);
    }
    if (added.length) await record("enrolment.note", "enrolment", id, q.student || q.family);
    if (added.length) await updateDocument("enrolments", id, { adminNote: added.reduce((text, line) => withLine(text, line), (s.queue.find((x) => x.id === id).notes || []).map((n) => (n.by ? `${n.by}, ${n.when}: ${n.text}` : n.text)).join("\n")) });
    const updates = {};
    if (next.wants) updates.classes = next.wants.map((w) => { const c = classOf(s, w.classId); return { id: w.classId, day: c ? dayNameOf(c.day) : "", startTime: c ? c.startTime : "" }; });
    if (next.student !== undefined) updates.studentFirstName = String(next.student).trim();
    if (next.year !== undefined) updates.studentYear = `Year ${next.year}`;
    if (next.subjects !== undefined) updates.studentSubjects = next.subjects;
    if (next.allergies !== undefined) updates.allergies = next.allergies;
    if (next.leave !== undefined) updates.permissionToLeave = next.leave === true;
    if (next.carer !== undefined) Object.assign(updates, (({ firstName, lastName }) => ({ carerFirstName: firstName, carerLastName: lastName }))(splitName(next.carer, q.family)));
    if (next.phone !== undefined) updates.carerPhone = next.phone;
    if (next.email !== undefined) updates.carerEmail = next.email;
    if (next.emergencyName !== undefined) Object.assign(updates, (({ firstName, lastName }) => ({ emergencyContactFirstName: firstName, emergencyContactLastName: lastName }))(splitName(next.emergencyName)));
    if (next.emergencyRelation !== undefined) updates.emergencyContactRelation = String(next.emergencyRelation).trim();
    if (next.emergencyPhone !== undefined) updates.emergencyContactPhone = String(next.emergencyPhone).trim();
    if (Object.keys(updates).length) await updateEnrolment(id, updates);
    if (next.school !== undefined && next.school !== q.school) await updateDocument("enrolments", id, { school: next.school });
    if (next.discount !== undefined) await updateDocument("enrolments", id, { secondHourDiscount: next.discount === true });
  };
}

export const remotes = {
  // ----- this week -----
  markAway: (cid, sid) => ({ touch: [...WEEKLY, "users"], remote: async ({ s }) => {
    const w = roll(s, cid);
    const out = await callFunction("cancelStudentForWeek", { classId: cid, studentId: sid, attendanceDocId: w.attId });
    if (out && out.removed) await giveToken(s, sid, 1, `Away from ${label(s, cid)}`);
  } }),
  undoAway: (cid, sid) => ({ touch: [...WEEKLY, "users"], remote: async ({ s }) => {
    const w = roll(s, cid);
    await callFunction("enrollStudentOneOff", { classId: cid, attendanceDocId: w.attId, studentId: sid });
    const f = s.families[parentOf(s, sid)];
    if (f && f.tokens > 0) await giveToken(s, sid, -1, `Coming to ${label(s, cid)} after all`);
  } }),
  addOneOff: (cid, sid, pay) => ({ touch: [...WEEKLY, "users", "drafts"], remote: async ({ s }) => {
    const w = roll(s, cid), st = s.students[sid];
    if (pay !== "token" && pay !== "invoice") {
      await callFunction("rescheduleStudentToDifferentClass", { oldClassId: pay, oldAttendanceDocId: roll(s, pay).attId, newClassId: cid, newAttendanceDocId: w.attId, studentId: sid });
      return;
    }
    await callFunction("enrollStudentOneOff", { classId: cid, attendanceDocId: w.attId, studentId: sid });
    if (pay === "token") { await giveToken(s, sid, -1, `One-off lesson, ${label(s, cid)}`); return; }
    const rate = classPrice(classOf(s, cid), st.year);
    await createInvoiceDraft(invoicePayload(s, { familyId: st.familyId, studentIds: [sid], lines: [{ desc: `${st.first}: one-off lesson, ${label(s, cid)}`, qty: 1, unit: rate, studentName: `${st.first} ${st.last}` }], note: "One-off lesson added in the portal.", due: "in 7 days" }));
    return { msg: `${st.first} added to ${label(s, cid)} this week. A draft invoice for $${rate} is in Money` };
  } }),
  removeOneOff: (cid, sid) => ({ touch: WEEKLY, remote: async ({ s }) => { await callFunction("cancelStudentForWeek", { classId: cid, studentId: sid, attendanceDocId: roll(s, cid).attId }); } }),
  cancelSession: (cid) => ({ touch: [...WEEKLY, "users"], remote: async ({ s, me }) => {
    const w = roll(s, cid), c = classOf(s, cid);
    const here = [...c.enrolled.filter((x) => !w.away.includes(x)), ...w.oneOff];
    await updateDocument(rollPath(cid), w.attId, { cancelled: true, cancelledAt: serverTimestamp(), cancelledBy: me.uid, updatedAt: serverTimestamp() });
    const families = [...new Set(here.map((sid) => parentOf(s, sid)).filter(Boolean))];
    await Promise.all(families.map((fid) => adjustLessonTokens(fid, "delta", 1, `${label(s, cid)} cancelled`)));
    const told = await tellSession(s, cid, "cancelled", families.length > 0);
    return { msg: `${label(s, cid)} cancelled this week. ${count(families.length, "family", "families")} got a token.${told || " The app shows it as cancelled"}` };
  } }),
  restoreSession: (cid) => ({ touch: WEEKLY, remote: async ({ s }) => {
    await updateDocument(rollPath(cid), roll(s, cid).attId, { cancelled: false, updatedAt: serverTimestamp() });
    const told = await tellSession(s, cid, "restored", false);
    return { msg: `${label(s, cid)} is back on.${told}` };
  } }),
  takeOff: (cid, staff) => ({ touch: WEEKLY, remote: async ({ s }) => {
    const w = roll(s, cid);
    await updateDocument(rollPath(cid), w.attId, { tutors: w.tutors.filter((t) => t !== staff), updatedAt: serverTimestamp() });
    await record("roster.take_off", "class", cid, label(s, cid), { staffId: staff, staffName: s.staff[staff].name });
  } }),
  putBack: (cid, staff) => ({ touch: WEEKLY, remote: async ({ s }) => {
    const w = roll(s, cid);
    await updateDocument(rollPath(cid), w.attId, { tutors: [...new Set([...w.tutors, staff])], updatedAt: serverTimestamp() });
    await record("roster.put_back", "class", cid, label(s, cid), { staffId: staff, staffName: s.staff[staff].name });
  } }),
  addTutor: (cid, staff) => ({ touch: WEEKLY, remote: async ({ s }) => {
    const c = classOf(s, cid), w = s.week[cid];
    await updateClass(cid, { tutors: [...new Set([...c.tutors, staff])] });
    if (w && !w.missing && !w.tutors.includes(staff)) await updateDocument(rollPath(cid), w.attId, { tutors: [...w.tutors, staff], updatedAt: serverTimestamp() });
    return { msg: `${s.staff[staff].name} added to ${label(s, cid)}` };
  } }),

  // ----- enrolling -----
  enrol: (sid, cid) => ({ touch: [...WEEKLY, "waitlist"], remote: async () => { await callFunction("enrollStudentPermanent", { classId: cid, studentId: sid }); } }),
  unenrol: (sid, cid, reason) => ({ touch: [...WEEKLY, "students"], remote: async ({ s }) => {
    await callFunction("unenrollStudentPermanent", { classId: cid, studentId: sid });
    if (reason) await updateDocument("students", sid, { leftClasses: arrayUnion({ classId: cid, reason, at: new Date().toISOString(), year: s.students[sid].year || null }) });
  } }),
  move: (sid, from, to, week) => ({ touch: [...WEEKLY, "waitlist"], remote: async () => {
    const m = /week (\d+)/.exec(String(week || ""));
    await callFunction("enrollStudentPermanent", { classId: to, studentId: sid, ...(m ? { startWeek: Number(m[1]) } : {}) });
    await callFunction("unenrollStudentPermanent", { classId: from, studentId: sid, swapToClassId: to });
  } }),
  // Day, times, seats, tutors and type go through the class callable, which
  // moves future rolls when the day or start time changes. Name, courses,
  // price and the minimum to run are plain fields written straight to the class.
  saveClass: (c) => ({ optimistic: false, touch: WEEKLY, remote: async ({ s }) => {
    const old = classOf(s, c.id);
    const courses = Array.isArray(c.courses) ? c.courses : [];
    const type = courses.length ? primaryType(courses) : old && !coursesOf(old).length && old.type ? old.type : WEEKLY_TYPE;
    const startTime = c.startTime || hhmm(c.hour);
    const fields = { type, day: dayNameOf(c.day), startTime, endTime: c.endTime || hhmm(c.hour + defaultHours(courses)), capacity: Number(c.cap), tutors: c.tutors || [] };
    const extras = { name: c.name || "", courses, price: Number.isFinite(c.price) ? c.price : null, minStudentsToOpen: Number.isFinite(c.min) ? c.min : null };
    if (old) {
      const was = { type: old.type, day: dayNameOf(old.day), startTime: old.startTime, endTime: old.endTime, capacity: old.cap, tutors: old.tutors, name: old.name || "", courses: coursesOf(old), price: old.price ?? null, minStudentsToOpen: old.min ?? null };
      const changed = (obj) => Object.fromEntries(Object.entries(obj).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k])));
      const classFields = changed(fields), plain = changed(extras);
      if (Object.keys(classFields).length) await updateClass(c.id, classFields);
      if (Object.keys(plain).length) await updateDocument("classes", c.id, plain);
      return;
    }
    const made = await createClass({ ...fields, generateAttendance: true });
    const set = Object.fromEntries(Object.entries(extras).filter(([, v]) => v !== null && v !== "" && !(Array.isArray(v) && !v.length)));
    if (made && made.classId && Object.keys(set).length) await updateDocument("classes", made.classId, set);
  } }),
  // The class form when its students changed as well: leavers come out first,
  // so the seats can come down in the same save, then the details, then the
  // newcomers. A step that fails stops the rest and says what already went through.
  editClass: (c, roster) => ({ optimistic: false, touch: [...WEEKLY, "students", "waitlist"], remote: async (ctx) => {
    const { s } = ctx;
    const first = (sid) => (s.students[sid] ? s.students[sid].first : "A student");
    const steps = [
      ...(roster.leave || []).map(({ sid, reason }) => ({ done: `${first(sid)} removed`, failed: `${first(sid)} could not be removed`, run: () => remotes.unenrol(sid, c.id, reason).remote(ctx) })),
      { done: "the class details saved", failed: "The class details could not be saved", run: () => remotes.saveClass(c).remote(ctx) },
      ...(roster.enrol || []).map((sid) => ({ done: `${first(sid)} enrolled`, failed: `${first(sid)} could not be enrolled`, run: () => remotes.enrol(sid, c.id).remote(ctx) })),
    ];
    const done = [];
    for (const step of steps) {
      try { await step.run(); } catch (error) {
        if (!done.length) throw error;
        const code = String((error && error.code) || "").replace(/^functions\//, "");
        const why = String((error && error.message) || "").trim();
        const said = code === "unavailable" || code === "deadline-exceeded" || /network|offline|Failed to fetch/i.test(why) ? ": the connection dropped"
          : !why || /^internal$/i.test(why) || code === "internal" ? "" : `: ${why.replace(/\.$/, "")}`;
        // `partial` tells the toast to show this as it is: part of the save went through.
        throw Object.assign(new Error(`${andList(done).replace(/^\w/, (x) => x.toUpperCase())}. ${step.failed}${said}. Try that part again`), { partial: true });
      }
      done.push(step.done);
    }
  } }),
  deleteClass: (id) => ({ touch: [...WEEKLY, "waitlist"], remote: async () => { await deleteClass(id, id, true); } }),

  // ----- money -----
  // ----- reminders. Each says what went out, and never claims a message that did not. -----
  remind: (ids) => ({ optimistic: false, touch: ["invoices"], remote: async ({ s }) => {
    const out = await sendInvoiceReminders(ids);
    const family = (r) => { const i = s.invoices.find((x) => x.id === r.invoiceId); return i && s.families[i.familyId] ? s.families[i.familyId].name : "one"; };
    const hit = out.results.filter((r) => r.push || r.email), missed = out.results.filter((r) => !r.push && !r.email && !r.skipped);
    if (!hit.length && !missed.length) throw new Error("There was nothing to remind about: these invoices are no longer owing.");
    if (!hit.length) throw new Error(`No reminder went out. The ${andList(missed.map(family))} ${missed.length === 1 ? "family has" : "families have"} no phone with the app and no email that works, so call them.`);
    if (ids.length === 1) return { msg: hit[0].push && hit[0].email ? "Reminder sent in the app and by email" : hit[0].push ? "Reminder sent in the app. The email did not go" : "Reminder sent by email. They have no phone with the app" };
    return { msg: `${count(hit.length, "family", "families")} reminded${missed.length ? `. Could not reach the ${andList(missed.map(family))} ${missed.length === 1 ? "family" : "families"}, so call them` : ""}` };
  } }),
  remindTokens: (ids) => ({ optimistic: false, touch: [], remote: async () => {
    const out = await remindTokenHolders(ids);
    if (!out.reminded) throw new Error("No reminder went out. None of these families has a phone with the app.");
    return { msg: `${count(out.reminded, "family", "families")} reminded in the app to use their tokens${out.missed ? `. ${out.missed} could not be reached` : ""}` };
  } }),
  nudgeFeedback: (ids) => ({ optimistic: false, touch: ["students"], remote: async () => {
    const out = await nudgeTutorFeedback(ids);
    if (!out.tutorsReminded) throw new Error("No reminder went out. Their tutors have no phone with the app, so ask them yourself.");
    const left = ids.length - out.studentsReminded;
    return { msg: `${count(out.tutorsReminded, "tutor", "tutors")} reminded in the app${left ? `. Nobody could be reached for ${count(left, "student", "students")}` : ""}` };
  } }),
  waitAdd: (sid, cid, from, reason) => ({ optimistic: false, touch: ["waitlist", "classes"], remote: async ({ s }) => {
    const out = await adminJoinWaitlist({ classId: cid, studentId: sid, ...(from ? { fromClassId: from } : {}), ...(reason ? { note: reason } : {}) });
    const first = s.students[sid].first;
    if (!out.joined) return { msg: `${first} is already on that waitlist` };
    return { msg: `${first} is on the waitlist for ${label(s, cid)}. ${out.parentTold ? "The family was told in the app" : "The family has no phone with the app, so let them know"}` };
  } }),

  // ----- the term invoice run -----
  // Which suggested discounts are unticked is this admin's working state, so it stays in the browser.
  runSkip: (key) => ({ local: (kept) => { const skip = kept.runSkip || []; return { ...kept, runSkip: skip.includes(key) ? skip.filter((x) => x !== key) : [...skip, key] }; } }),
  sendTermRun: () => ({ optimistic: false, touch: ["invoices", "terms", "referrals"], remote: async ({ s }) => {
    if (!s.run.termId) throw new Error("There is no coming term to invoice. Add next year's terms in Settings first.");
    const rows = termRunRows(s, CAL.nextWeeks).filter((r) => r.send);
    if (!rows.length) throw new Error("No family is ready to invoice.");
    // Due before week 1, or in a week if the term has already begun.
    const start = s.run.due ? new Date(s.run.due) : null;
    const due = start && start.getTime() > Date.now() ? start : new Date(Date.now() + 7 * 86400000);
    const out = await runTermInvoices({
      termId: s.run.termId, dueDate: due.toISOString(),
      invoices: rows.map((r) => { const { dueDate: _each, ...inv } = invoicePayload(s, { familyId: r.f.id, lines: r.lines, weeks: CAL.nextWeeks, due: "in 7 days" }); return { ...inv, referralIds: r.referralIds }; }),
    });
    const sent = out.created.length + out.already.length;
    if (!out.complete) throw new Error(`${count(sent, "invoice", "invoices")} sent. ${andList(out.failed.map((f) => f.parentName))} could not be invoiced: ${out.failed[0].message}. Fix that, then send again. Nobody is invoiced twice.`);
    return { msg: `${count(sent, "invoice", "invoices")} sent for ${CAL.nextTermFull}` };
  } }),

  // ----- pay -----
  payWeek: (which) => ({ optimistic: false, touch: ["payWeeks"], remote: async ({ s }) => {
    const hours = staffHours(s);
    const lines = which === "last" ? s.lastWeek.lines
      : Object.values(s.staff).filter((t) => hours[t.id] > 0).map((t) => ({ staffId: t.id, name: t.name, role: t.role, hours: hours[t.id], rate: t.rate, amount: cents(hours[t.id] * t.rate) }));
    if (!lines.length) throw new Error("Nobody has hours that week, so there is nothing to mark as paid.");
    await markPayWeekPaid({ weekStart: which === "last" ? s.lastWeek.start : s.payWeek.start, lines, total: cents(lines.reduce((n, l) => n + l.amount, 0)) });
  } }),
  unpayWeek: (which) => ({ optimistic: false, touch: ["payWeeks"], remote: async ({ s }) => { await markPayWeekPaid({ weekStart: which === "last" ? s.lastWeek.start : s.payWeek.start, paid: false }); } }),

  markPaid: (id, method) => ({ touch: ["invoices"], remote: async () => {
    await updateInvoice(id, { status: "paid" });
    // The day it was paid feeds the income report; the backend only stamps card payments.
    await updateDocument("invoices", id, { paymentMethod: method, paidAt: serverTimestamp() }).catch(() => {});
  } }),
  saveInvoice: (inv) => ({ optimistic: false, touch: ["invoices", "drafts"], remote: async ({ s }) => {
    const old = inv.id && s.invoices.find((i) => i.id === inv.id);
    if (!old) { await (inv.status === "draft" ? createInvoiceDraft : createInvoice)(invoicePayload(s, inv)); return; }
    if (old.status === "draft") {
      if (inv.status === "draft") { await updateDocument("invoiceDrafts", old.id, { ...invoicePayload(s, inv), dueDate: new Date(dueDate(inv)), updatedAt: serverTimestamp() }); return; }
      await createInvoice(invoicePayload(s, inv));
      await deleteDocument("invoiceDrafts", old.id);
      return;
    }
    const moved = inv.due && inv.due !== old.due && !(old.dueIso && inv.due === isoDay(old.dueIso));
    await updateInvoice(old.id, { lineItems: lineItems(inv.lines), adminNotes: inv.note || "", ...(moved ? { dueDate: dueDate(inv) } : {}) });
  } }),
  sendDraft: (id) => ({ optimistic: false, touch: ["invoices", "drafts"], remote: async ({ s }) => {
    const inv = s.invoices.find((i) => i.id === id);
    await createInvoice(invoicePayload(s, { ...inv, due: "in 7 days" }));
    await deleteDocument("invoiceDrafts", id);
  } }),
  // The tab is opened on the click itself, so the browser doesn't block it.
  invoicePdf: (id) => {
    const tab = window.open("", "_blank");
    return { optimistic: false, touch: [], remote: async () => {
      try {
        const out = await getInvoicePdf(id);
        if (tab) { tab.opener = null; tab.location = out.downloadUrl; } else window.location.assign(out.downloadUrl);
      } catch (error) { if (tab) tab.close(); throw error; }
    } };
  },
  deleteInvoice: (id) => ({ touch: ["invoices", "drafts"], remote: async ({ s }) => {
    const inv = s.invoices.find((i) => i.id === id);
    if (inv && inv.status === "draft") await deleteDocument("invoiceDrafts", id);
    else await deleteInvoice(id, id, true);
  } }),
  xeroSync: (ids) => ({ optimistic: false, touch: ["invoices"], remote: async () => {
    const out = await backfillXeroInvoices({ dryRun: false, sendEmail: false, limit: ids.length, invoiceIds: ids });
    // Why each one that didn't arrive was held back, so the admin can fix it.
    const failures = (Array.isArray(out?.results) ? out.results : []).filter((r) => r.outcome === "failed" || (r.outcome === "skipped" && !XERO_DONE.has(r.reason)))
      .map((r) => ({ id: r.invoiceId, why: r.outcome === "skipped" ? XERO_SKIP[r.reason] || "It was skipped. Try again in a minute" : String(r.error || "Xero did not accept it").replace(/\.$/, "") }));
    const failed = Math.max(failures.length, Number(out?.failed ?? out?.failedCount ?? 0));
    if (!failed) return undefined;
    const sent = ids.length - failed;
    return { failures, tone: "error", msg: ids.length === 1 ? `Not sent to Xero. ${failures[0] ? `${failures[0].why}.` : "Try again."}` : `${failed} of ${ids.length} could not be sent to Xero${sent > 0 ? `, and ${sent} ${sent === 1 ? "was" : "were"} sent` : ""}. The reason is beside each one.` };
  } }),
  tokens: (fid, d, reason) => ({ touch: ["users"], remote: async () => { await adjustLessonTokens(fid, "delta", d, reason); } }),

  // ----- people -----
  addNote: (fid, text) => ({ touch: ["users"], remote: async ({ s, me }) => {
    await updateDocument("users", fid, { adminNotes: arrayUnion({ by: me.name, at: new Date().toISOString(), text }) });
    await record("family.note", "user", fid, s.families[fid].name);
  } }),
  checkedIn: (fid, text) => ({ touch: ["users"], remote: async ({ s, me }) => {
    await updateDocument("users", fid, { checkedInAt: serverTimestamp(), ...(text ? { adminNotes: arrayUnion({ by: me.name, at: new Date().toISOString(), text }) } : {}) });
    await record("family.check_in", "user", fid, s.families[fid].name);
  } }),
  saveFamily: (f) => ({ optimistic: false, touch: ["users"], remote: async ({ s }) => {
    const old = s.families[f.id] && s.families[f.id].hasAccount ? s.families[f.id] : null;
    const names = splitName(f.parent, f.name);
    const extra = { suburb: f.suburb || "", secondContact: f.parent2 && f.parent2.name ? { name: f.parent2.name, phone: f.parent2.phone || "", email: f.parent2.email || "" } : null };
    if (old) {
      await updateUser(old.id, { firstName: names.firstName, lastName: f.name, phone: f.phone });
      if (!old.parent2 || !old.parent2.id) await updateDocument("users", old.id, extra);
      else await updateDocument("users", old.id, { suburb: extra.suburb });
      if (f.email && f.email.toLowerCase() !== old.email.toLowerCase()) return { msg: "Saved. The login email was not changed: that is done from Firebase, so the parent can still sign in" };
      return;
    }
    const made = await createUser({ role: "parent", firstName: names.firstName, lastName: f.name, email: f.email, phone: f.phone, sendWelcomeEmail: true });
    if (made && made.uid) await updateDocument("users", made.uid, extra);
    return { id: made && made.uid };
  } }),
  saveStudent: (st) => ({ optimistic: false, touch: ["students", "users"], remote: async ({ s }) => {
    const fields = { firstName: st.first, lastName: st.last, grade: `Year ${st.year}`, subjects: st.subjects };
    if (s.students[st.id]) { await updateStudent(st.id, fields); if ((st.school || "") !== (s.students[st.id].school || "")) await updateDocument("students", st.id, { school: st.school || "" }); return; }
    const made = await createStudent({ ...fields, parents: [st.familyId], primaryParentId: st.familyId });
    if (made && made.studentId && st.school) await updateDocument("students", made.studentId, { school: st.school });
  } }),
  // The backend checks the name or email it is sent against the record, so a wrong id deletes nothing.
  removeStudent: (id) => ({ optimistic: false, touch: [...WEEKLY, "students", "users", "waitlist"], remote: async ({ s }) => { const st = s.students[id]; await deleteStudent(id, `${st.first} ${st.last}`); } }),
  // Puts a student with no parent login onto a family's account.
  linkParent: (sid, fid) => ({ optimistic: false, touch: ["users", "students"], remote: async () => { await linkStudentToParent(fid, sid); } }),
  // Takes a student off every parent account they are on. They keep their classes.
  unlinkStudent: (sid) => ({ optimistic: false, touch: ["users", "students"], remote: async ({ raw }) => {
    const doc = (raw.students || []).find((x) => x.id === sid);
    const parents = [...new Set((doc && doc.parents) || [])].filter((id) => (raw.users || []).some((u) => u.id === id && u.role === "parent"));
    if (!parents.length) throw new Error("No parent is linked to this student.");
    for (const parentId of parents) await unlinkStudentFromParent(parentId, sid);
  } }),
  deleteFamily: (id) => ({ optimistic: false, touch: ["users"], remote: async ({ s }) => { await deleteUser(id, s.families[id].email.trim().toLowerCase()); } }),
  removeStaff: (id) => ({ optimistic: false, touch: [...WEEKLY, "users"], remote: async ({ s }) => { await deleteUser(id, s.staff[id].email.trim().toLowerCase()); } }),
  saveStaff: (p) => ({ optimistic: false, touch: ["users"], remote: async ({ s }) => {
    const extra = { staffRole: p.role, hourlyRate: Number(p.rate) || 0, availableDays: p.days || [] };
    const old = s.staff[p.id];
    if (old) {
      const names = splitName(p.name, "");
      await updateUser(old.id, { firstName: names.firstName || p.name, ...(names.lastName ? { lastName: names.lastName } : {}), phone: p.phone || "" });
      await updateDocument("users", old.id, extra);
      return;
    }
    const names = splitName(p.name, "");
    const made = await createUser({ role: p.admin ? "admin" : "tutor", firstName: names.firstName || p.name, lastName: names.lastName || "-", email: p.email, phone: p.phone || "-", sendWelcomeEmail: true });
    if (made && made.uid) await updateDocument("users", made.uid, extra);
  } }),

  // ----- time off -----
  // `ahead` is how many weeks past the one on screen the day falls in.
  addLeave: (staff, day, note, to, ahead = 0) => ({ optimistic: false, touch: ["users", "attendance"], remote: async ({ s, raw, me }) => {
    const d = s.clock.days.find((x) => x.k === day), n = d ? d.n + 7 * ahead : null;
    // The cover only counts once a roll has actually changed hands.
    const swapped = to && n ? await coverDay(raw, n, staff, to) : 0;
    const entry = { id: `lv${Date.now()}`, day: n, note: note || "", askedAt: new Date().toISOString(), by: me.name, coveredBy: swapped ? to : null };
    await updateDocument("users", staff, { timeOff: arrayUnion(entry) });
    if (n) await record("staff.time_off_add", "user", staff, s.staff[staff].name, { day: dateOf(n), ...(swapped ? { coverName: s.staff[to].name } : {}) });
    const who = s.staff[staff].name, when = `${dayNameOf(day)}${ahead ? " next week" : ""}`;
    if (to && !swapped) return { msg: `${who} is away on ${when}. There is no roll with ${who} on it that day, so no shifts were swapped` };
    return { msg: to ? `${s.staff[to].name} is covering ${who} on ${when}. ${await tellCover(s, staff, to, n)}` : `${who} is away on ${when}. Needs cover` };
  } }),
  coverLeave: (id, to) => ({ optimistic: false, touch: ["users", "attendance"], remote: async ({ s, raw }) => {
    const lv = s.leave.find((l) => l.id === id);
    const swapped = await coverDay(raw, lv.n, lv.staff, to);
    if (!swapped) throw new Error(`There is no roll with ${s.staff[lv.staff].name} on it that day, so there are no shifts to give away.`);
    await updateDocument("users", lv.staff, { timeOff: timeOffOf(raw, lv.staff).map((x) => (x.id === id ? { ...x, coveredBy: to } : x)) });
    await record("staff.time_off_cover", "user", lv.staff, s.staff[lv.staff].name, { day: dateOf(lv.n), coverName: s.staff[to].name });
    return { msg: `${s.staff[to].name} is covering ${s.staff[lv.staff].name}. ${await tellCover(s, lv.staff, to, lv.n)}` };
  } }),
  undoCover: (id) => ({ optimistic: false, touch: ["users", "attendance"], remote: async ({ s, raw }) => {
    const lv = s.leave.find((l) => l.id === id);
    await coverDay(raw, lv.n, lv.to, lv.staff);
    await updateDocument("users", lv.staff, { timeOff: timeOffOf(raw, lv.staff).filter((x) => x.id !== id) });
    await record("staff.time_off_remove", "user", lv.staff, s.staff[lv.staff].name, { day: dateOf(lv.n) });
  } }),
  cancelLeave: (id) => ({ touch: ["users"], remote: async ({ s, raw }) => {
    const lv = s.leave.find((l) => l.id === id);
    await updateDocument("users", lv.staff, { timeOff: timeOffOf(raw, lv.staff).filter((x) => x.id !== id) });
    await record("staff.time_off_remove", "user", lv.staff, s.staff[lv.staff].name, { day: dateOf(lv.n) });
  } }),

  // ----- new families -----
  queue: (id, patch) => ({ touch: ["leads", "enrolments"], remote: queueRemote(id, patch) }),
  closeLead: (id, reason) => ({ touch: ["leads", "enrolments"], remote: async ({ s }) => {
    const q = s.queue.find((x) => x.id === id);
    if (q.kind === "lead") { await updateLead(id, { status: "not_going_ahead", note: withLine(q.rawNote, `Not going ahead: ${reason}`) }); return; }
    await archiveEnrolment(id);
    await updateDocument("enrolments", id, { closeReason: reason });
  } }),
  deleteQueue: (id) => ({ touch: ["enrolments"], remote: async ({ s }) => {
    const q = s.queue.find((x) => x.id === id);
    if (q.kind === "lead") throw new Error("An enquiry can't be deleted. Close it as not going ahead instead.");
    await deleteEnrolment(id, "Deleted in the portal");
  } }),
  // A week that was already full is left alone by the server (AWP-28). The
  // admin is told which weeks, and when the student actually starts.
  acceptEnrolment: (id) => ({ optimistic: false, touch: ["enrolments", "users", "students", "classes", "attendance", "invoices", "drafts", "referrals", "audit"], remote: async ({ s }) => {
    const out = await acceptEnrolment(id);
    const q = s.queue.find((x) => x.id === id);
    const lines = fullWeekLines({ student: q?.student, skipped: out?.sessionsSkipped, first: out?.firstSessions }, (cid) => { const c = classOf(s, cid); return c ? slot(c) : ""; });
    return lines.length ? { msg: `${[q?.student, q?.family].filter(Boolean).join(" ") || "Enrolment"} accepted. Family emailed. ${lines.join(" ")}` } : undefined;
  } }),
  referral: (id, patch) => ({ touch: ["referrals"], remote: async ({ s }) => {
    const r = s.referrals.find((x) => x.id === id);
    if (patch.status && patch.status !== r.status) await setReferralStatus(id, patch.status);
    if (patch.reward === "applied") await setReferralRewardApplied(id, true);
    else if (r.reward === "applied" && patch.reward !== undefined) await setReferralRewardApplied(id, false);
  } }),
  waitOffer: (id) => ({ touch: ["waitlist", "classes"], remote: async () => { await updateWaitlistEntryStatus(id, "offered", { offerExpiresAt: new Date(Date.now() + 2 * 86400000).toISOString() }); } }),
  waitRemove: (id) => ({ touch: ["waitlist", "classes"], remote: async () => { await updateWaitlistEntryStatus(id, "cancelled"); } }),
  waitPromote: (id) => ({ touch: [...WEEKLY, "waitlist"], remote: async () => { await promoteWaitlistEntry(id); } }),
  y11: (id, patch) => ({ touch: ["y11"], remote: async () => {
    if (patch.archived !== undefined) await setYear11InterestArchived(id, patch.archived);
    if (patch.status) await setYear11InterestStatus(id, patch.status);
  } }),

  // ----- announcements and emails -----
  announce: (a) => ({ optimistic: false, touch: ["announcements", "blasts"], remote: async () => {
    const audience = { Everyone: "all", Parents: "parent", Tutors: "tutor", Admins: "admin" }[a.audience] || "all";
    const made = await callFunction("createAnnouncement", { title: a.title, body: a.body, audience });
    if (a.via !== "App and email" || !["all", "parent"].includes(audience)) return undefined;
    // The email is the announcement on its own, sent the way every parent email is.
    let out;
    try {
      const draft = await createWeeklyUpdate({ subject: a.title, preheader: "", masthead: { eyebrow: "Announcement", title: "" }, cta: DEFAULT_CTA, blocks: [{ id: "b1", type: "announcement", announcementId: made.announcementId, eyebrow: "" }] });
      out = await sendWeeklyUpdate(draft.id);
    } catch (error) {
      throw new Error("The announcement went out in the app, but the email to parents did not send. Send it from Email to parents instead");
    }
    if (!out || !out.successCount) throw new Error("The announcement went out in the app, but the email could not be delivered to any parent");
    return { msg: `Sent in the app, and emailed to ${count(out.successCount, "parent", "parents")}${out.failureCount ? `. ${count(out.failureCount, "email", "emails")} could not be delivered` : ""}` };
  } }),
  newEmail: (_id, from) => ({ optimistic: false, touch: ["blasts"], remote: async () => {
    const made = from ? await duplicateWeeklyUpdate(from) : await createWeeklyUpdate({ subject: "", preheader: "", masthead: { eyebrow: DEFAULT_MASTHEAD_EYEBROW, title: "" }, cta: DEFAULT_CTA, blocks: [newBlock("text")] });
    return { id: made.id };
  } }),
  saveEmail: (e) => ({ optimistic: false, touch: ["blasts"], remote: async () => { await saveWeeklyUpdate(e.id, e); } }),
  // The email as the renderer draws it. Saving first is what makes the preview the draft on screen.
  previewEmail: (e, save = true) => ({ optimistic: false, touch: save ? ["blasts"] : [], remote: async () => {
    if (save) await saveWeeklyUpdate(e.id, e);
    const out = await previewWeeklyUpdate(e.id);
    return { html: (out && out.html) || "" };
  } }),
  testEmail: (e, address) => ({ optimistic: false, touch: ["blasts"], remote: async () => {
    await saveWeeklyUpdate(e.id, e);
    const out = await sendWeeklyUpdateTest(e.id, [address]);
    if (!out || !out.successCount) throw new Error(`The test to ${address} was not delivered`);
  } }),
  sendEmail: (e) => ({ optimistic: false, touch: ["blasts"], remote: async () => {
    await saveWeeklyUpdate(e.id, e);
    const out = (await sendWeeklyUpdate(e.id)) || {};
    const ok = out.successCount || 0, bad = out.failureCount || 0, all = count(out.recipientCount || 0, "parent", "parents");
    if (!ok) throw new Error(`The email could not be delivered: 0 of ${all} emailed`);
    return { msg: bad ? `${ok} of ${all} emailed. ${bad} could not be delivered` : `Email sent to ${count(ok, "parent", "parents")}` };
  } }),
  announcement: (id, patch) => ({ touch: ["announcements"], remote: async ({ s }) => {
    await updateDocument("announcements", id, { archived: patch.archived === true });
    await record(patch.archived === true ? "announcement.archive" : "announcement.restore", "announcement", id, (s.announcements.find((a) => a.id === id) || {}).title);
  } }),
  deleteEmail: (id) => ({ touch: ["blasts"], remote: async () => { await deleteWeeklyUpdate(id); } }),
  survey: (id, patch) => (patch.archived !== undefined
    ? { touch: ["survey"], remote: async () => { await setParentSurveyResponseArchived(id, patch.archived); } }
    : { local: (kept) => ({ ...kept, replied: [...new Set([...(kept.replied || []), id])] }) }),

  // ----- settings -----
  saveTerm: (t) => ({ optimistic: false, touch: ["terms", "attendance"], remote: async ({ s }) => {
    const old = s.terms.find((x) => x.id === t.id);
    const updates = {};
    if (t.startDate && t.startDate !== old.startDate) updates.startDate = t.startDate;
    if (t.endDate && t.endDate !== old.endDate) updates.endDate = t.endDate;
    if (Number(t.weeks) !== Number(old.weeks)) updates.weeksNum = Number(t.weeks);
    if (!Object.keys(updates).length) return { msg: "Nothing changed" };
    await updateTerm(t.id, updates);
  } }),
  // Creates the terms, then every class's rolls for them, so the year is ready in one step.
  addTerms: (year, terms) => ({ optimistic: false, touch: ["terms", "attendance"], remote: async () => {
    await createTermsForYear(year, terms.map((t) => ({ termNum: t.n, weeksNum: t.weeks, startDate: t.startDate, endDate: t.endDate })));
    try {
      for (const t of terms) await regenerateAttendanceForTerm({ termId: `${year}_T${t.n}`, overwrite: false });
    } catch (error) {
      console.error("[portal] rolls not made", error);
      return { msg: `Terms created for ${year}. The rolls were not made: use Make the rolls on each term` };
    }
    return { msg: `${terms.length} ${terms.length === 1 ? "term" : "terms"} created for ${year}, with the rolls` };
  } }),
  // Correct who came to a class already held. `here` maps each student on
  // the roll to whether they came. Written a mark at a time, as the tutor app
  // does, and never touches the booking list, so no seat or token changes.
  fixRoll: (cid, r, here) => ({ optimistic: false, touch: ["attendance"], remote: async ({ s, me }) => {
    const people = (r.people || []).filter((p) => p.booked && typeof here[p.id] === "boolean");
    const changed = people.filter((p) => here[p.id] !== p.here);
    if (!people.length || (r.marked && !changed.length)) return undefined;
    const word = (on) => (on ? "here" : "away");
    // A finished roll gets only the marks this admin changed, so two admins correcting different
    // students don't undo each other. An unfinished one is being marked, so every mark is written.
    await updateDocument(rollPath(cid), r.id, {
      ...Object.fromEntries((r.marked ? changed : people).map((p) => [`marks.${p.id}`, word(here[p.id])])),
      updatedAt: serverTimestamp(), updatedBy: me.uid,
      // A roll the tutor never finished is now finished, by this admin.
      ...(r.marked ? {} : { rollCompletedAt: serverTimestamp(), rollCompletedBy: me.uid }),
    });
    await callFunction("recordAuditEvent", {
      action: "attendance.mark", targetType: "attendance", targetId: String(r.id), targetName: label(s, cid),
      payloadSummary: { classId: cid, className: label(s, cid), corrected: true, week: r.week, changed: changed.length, here: people.filter((p) => here[p.id]).length, away: people.filter((p) => !here[p.id]).length },
      before: Object.fromEntries(changed.map((p) => [p.id, word(p.here)])), after: Object.fromEntries(changed.map((p) => [p.id, word(here[p.id])])),
    }).catch((error) => { console.error("[portal] activity not recorded", error); });
    return undefined;
  } }),
  createRolls: (id) => ({ optimistic: false, touch: ["attendance"], remote: async () => { await regenerateAttendanceForTerm({ termId: id, overwrite: false }); } }),

  // ----- kept on this computer -----
  dismiss: (id) => ({ local: (kept) => ({ ...kept, dismissed: [...new Set([...(kept.dismissed || []), id])] }) }),
};

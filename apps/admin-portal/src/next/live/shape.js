// Turns what Firestore holds into the one state object every page reads.
//
// Pure: the same documents and the same "now" always give the same state, so
// this is where the portal's reading of the data is tested. Nothing here
// writes, and nothing invents a value Firestore does not have: a figure the
// backend cannot supply yet is left `undefined` and the page hides it.
import { recipientSummary } from "../../pages/weeklyUpdateDigest";
import { referralSourceLabel } from "../../backend/referralSources";
import { courseLabel, preferredDayLabel } from "../../backend/year11Courses";
import { coursesOf } from "../classKinds.js";
import { ALL_STATEMENTS, APP_USAGE_OPTIONS, appUsageLabel, studentYearLabel, subjectLabel } from "../../backend/parentSurvey";
import { attendanceId, clockFor, dayKeyOf, dayNumber, dayParts, daysBetween, relativeDay, relativeTime, shortDate, slotOf, sydney, termLabel } from "./dates";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const full = (a, b) => `${String(a || "").trim()} ${String(b || "").trim()}`.trim();
const list = (v) => (Array.isArray(v) ? v : []);
const yearOf = (grade) => { const m = String(grade || "").match(/\d+/); return m ? Number(m[0]) : null; };
const dayMonth = (iso) => { if (!iso) return ""; const p = sydney(iso); return `${p.d} ${MONTHS[p.m - 1]}`; };
const HEAD = "Head Tutor", TUTOR = "Tutor";
const toIso = (v) => (v && typeof v.toDate === "function" ? v.toDate().toISOString() : v);
const isoDay = (iso) => { if (!iso) return ""; const p = sydney(iso); return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`; };

const isoOfDay = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const clockHours = (hhmm) => { const [h, m] = String(hhmm || "").split(":").map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; };
const hoursOf = (c) => { const from = clockHours(c.startTime), to = clockHours(c.endTime); return from !== null && to !== null && to > from ? to - from : 1; };

/**
 * Whether the week on screen has been marked as paid, and the week before it.
 * After the last class of a week the roster moves on to next week, so the
 * week just taught is paid from here: its hours come from the rolls, which
 * hold who really took each class.
 */
function payWeeksOf(raw, clock, classes, attendance, staff, now) {
  const paid = (start) => list(raw.payWeeks).find((w) => w.id === start) || null;
  const start = isoOfDay(clock.monday), doc = paid(start);
  const out = { weekPaid: Boolean(doc), payWeek: { start, paidOn: doc && doc.paidAtIso ? shortDate(doc.paidAtIso, now) : "" }, lastWeek: null };
  if (!clock.viewingNextWeek) return out;
  const from = clock.monday - 7, hours = {};
  classes.forEach((c) => list(attendance[c.id]).forEach((d) => {
    const n = d.dateIso ? dayNumber(d.dateIso) : null;
    if (n === null || n < from || n >= clock.monday || d.cancelled === true) return;
    list(d.tutors).filter((id) => staff[id]).forEach((id) => { hours[id] = (hours[id] || 0) + hoursOf(c); });
  }));
  const lines = Object.keys(hours).sort().map((id) => ({ staffId: id, name: staff[id].name, role: staff[id].role, hours: hours[id], rate: staff[id].rate, amount: Math.round(hours[id] * staff[id].rate * 100) / 100 }));
  if (!lines.length) return out;
  const before = paid(isoOfDay(from));
  out.lastWeek = { start: isoOfDay(from), lines, total: Math.round(lines.reduce((n, l) => n + l.amount, 0) * 100) / 100, paid: Boolean(before) };
  return out;
}

/** The term the invoice run is for: the next one in term time, the coming one in the holidays. */
function runOf(raw, clock) {
  const next = clock.inTerm ? clock.nextTerm : clock.term;
  const sent = list(raw.invoices).filter((i) => next && i.termRun === true && i.termId === next.id);
  return {
    termId: next ? next.id : null, due: next ? next.startDateIso || null : null, skip: list(raw.runSkip),
    sent: Boolean(next && next.invoicesGeneratedAt), count: sent.length, total: sent.reduce((n, i) => n + (Number(i.amountDue) || 0), 0),
  };
}

/** A class whose type marks it as a senior group sits outside the weekly Years 5 to 10 seats. */
const isSenior = (c) => coursesOf(c).length > 0 || c.y11 === true;

function staffFrom(users, classDays) {
  const out = {};
  users.filter((u) => u.role === "tutor" || u.role === "admin").forEach((u) => {
    // Until a person's role is set in Settings, an admin is taken to be a Head Tutor.
    const role = u.staffRole === HEAD || u.staffRole === TUTOR ? u.staffRole : u.role === "admin" ? HEAD : TUTOR;
    out[u.id] = {
      id: u.id, name: u.firstName || u.displayName, full: u.displayName, role, roleSet: Boolean(u.staffRole),
      rate: Number.isFinite(u.hourlyRate) ? u.hourlyRate : role === HEAD ? 70 : 50,
      days: Array.isArray(u.availableDays) ? u.availableDays : classDays, daysSet: Array.isArray(u.availableDays),
      admin: u.role === "admin", phone: u.phone || "", email: u.email || "",
    };
  });
  return out;
}

function familiesFrom(users, students, terms, referrals, now) {
  const parents = users.filter((u) => u.role === "parent");
  const byId = Object.fromEntries(parents.map((p) => [p.id, p]));
  // A parent leads a family when a student names them first, or when they have no students yet.
  const primaryOf = (st) => (byId[st.primaryParentId] ? st.primaryParentId : list(st.parents).find((id) => byId[id]) || null);
  const leads = new Set(students.map(primaryOf).filter(Boolean));
  const familyOfParent = {};
  parents.forEach((p) => {
    if (leads.has(p.id)) { familyOfParent[p.id] = p.id; return; }
    const shared = students.find((st) => list(st.parents).includes(p.id) && primaryOf(st) && primaryOf(st) !== p.id);
    familyOfParent[p.id] = shared ? primaryOf(shared) : p.id;
  });
  const termOf = (iso) => { if (!iso) return null; const n = dayNumber(iso); return terms.find((t) => t.startDateIso && dayNumber(t.startDateIso) - 21 <= n && n <= dayNumber(t.endDateIso)) || null; };
  const families = {};
  parents.filter((p) => familyOfParent[p.id] === p.id).forEach((p) => {
    const second = parents.find((o) => o.id !== p.id && familyOfParent[o.id] === p.id);
    const referral = referrals.find((r) => r.newParentId === p.id && r.status !== "rejected");
    const joined = termOf(p.createdAtIso);
    families[p.id] = {
      id: p.id, name: p.lastName || p.displayName, first: p.firstName || "", parent: p.displayName, phone: p.phone || "", email: p.email || "",
      // A second parent with their own login, or a contact kept on the family.
      parent2: second ? { id: second.id, name: second.displayName, phone: second.phone || "", email: second.email || "" } : p.secondContact && p.secondContact.name ? { name: p.secondContact.name, phone: p.secondContact.phone || "", email: p.secondContact.email || "" } : null,
      since: joined ? termLabel(joined) : p.createdAtIso ? `${MONTHS[sydney(p.createdAtIso).m - 1]} ${sydney(p.createdAtIso).y}` : "",
      tokens: Number(p.lessonTokens) || 0,
      referredBy: referral && byId[referral.referrerParentId] ? familyOfParent[referral.referrerParentId] : null,
      notes: list(p.adminNotes).map((n) => ({ by: n.by || "", when: n.at ? relativeTime(n.at, now) : "", text: String(n.text || "") })).reverse(),
      studentIds: [],
      suburb: p.suburb || "",
      // Days since the parent app was last opened. Unknown until app activity is connected.
      opened: Number.isFinite(p.appLastOpenedDays) ? p.appLastOpenedDays : p.appNeverOpened === true ? null : undefined,
      unread: 0,
      checked: Boolean(p.checkedInAt && daysBetween(toIso(p.checkedInAt), now) < 28),
      referralCode: p.referralCode || "", hasAccount: true,
    };
  });
  return { families, familyOfParent, primaryOf };
}

/** A family with no parent account behind it: a student nobody is linked to, or an old invoice's parent. */
const blankFamily = (id, name, parent, more = {}) => ({ id, name: name || "Unknown", first: "", parent, phone: "", email: "", parent2: null, since: "", tokens: 0, referredBy: null, notes: [], studentIds: [], suburb: "", opened: undefined, unread: 0, checked: true, referralCode: "", hasAccount: false, ...more });

// The first roll of a class each student is on, by date. A parent reporting a child away takes
// them off that week's roll and leaves no mark, so a student missing from a roll was away only
// if they were already in the class: before their first roll they had not joined yet.
function firstRolls(docs) {
  const first = {};
  docs.forEach((d) => { if (d.dateIso) [...list(d.attendance), ...Object.keys(d.marks || {})].forEach((id) => { if (!first[id] || d.dateIso < first[id]) first[id] = d.dateIso; }); });
  return first;
}
function lastRolls(docs) {
  const last = {};
  docs.forEach((d) => { if (d.dateIso) [...list(d.attendance), ...Object.keys(d.marks || {})].forEach((id) => { if (!last[id] || d.dateIso > last[id]) last[id] = d.dateIso; }); });
  return last;
}
const wasAway = (doc, id, first) => { const mark = (doc.marks || {})[id]; return mark === "away" || mark === "absent" || Boolean(first[id] && first[id] < doc.dateIso); };

function attendanceHistory(student, classes, attendance, today, termId) {
  const rows = [];
  classes.forEach((c) => {
    const first = firstRolls(list(attendance[c.id]).filter((d) => !termId || d.termId === termId));
    list(attendance[c.id]).forEach((doc) => {
      if (!doc.dateIso || dayNumber(doc.dateIso) >= today || doc.cancelled === true || (termId && doc.termId !== termId)) return;
      const came = list(doc.attendance).includes(student.id);
      const enrolled = c.enrolledStudents.includes(student.id);
      if (!came && !(enrolled && wasAway(doc, student.id, first))) return;
      const mark = doc.marks ? doc.marks[student.id] : undefined;
      rows.push({ at: doc.dateIso, here: came && mark !== "absent" && mark !== "away" ? 1 : 0 });
    });
  });
  return rows.sort((a, b) => a.at.localeCompare(b.at)).map((r) => r.here);
}

function invoiceFrom(i, familyOfParent, terms, today, now) {
  const draft = i.draft === true;
  const open = !draft && i.status !== "paid";
  const due = i.dueDateIso ? dayNumber(i.dueDateIso) : null;
  const late = open && due !== null && due < today;
  const made = i.createdAtIso ? dayNumber(i.createdAtIso) : null;
  // Only card payments were stamped with the day they were paid. For the rest, the last change is the closest record.
  const paidIso = i.status === "paid" ? i.paidAtIso || i.updatedAtIso || i.createdAtIso || null : null;
  // An invoice belongs to the term it was raised for: the one running then, or the next to start.
  const term = made === null ? null : terms.filter((t) => t.startDateIso).sort((a, b) => a.startDateIso.localeCompare(b.startDateIso)).find((t) => made <= dayNumber(t.endDateIso)) || null;
  return {
    id: i.id, no: i.invoiceNumber || i.id.slice(0, 6), familyId: familyOfParent[i.parentId] || i.parentId || null, parentId: i.parentId || null, parentName: i.parentName || "",
    term: draft ? "Draft" : term ? termLabel(term) : "", termId: term ? term.id : null,
    lines: list(i.lineItems).map((l) => ({ desc: l.description || "", qty: Number(l.quantity) || 0, unit: Number(l.unitAmount) || 0, ...(Number(l.unitAmount) < 0 ? { discount: /sibling/i.test(l.description || "") ? "sibling" : "second" } : {}), ...(l.studentName ? { studentName: l.studentName } : {}) })),
    amount: Number(i.amountDue) || 0,
    status: draft ? "draft" : i.status === "paid" ? "paid" : late || i.status === "overdue" ? "overdue" : "unpaid",
    days: late ? today - due : 0,
    due: i.dueDateIso ? (open && due - today >= 0 && due - today < 7 ? `${sydney(i.dueDateIso).long} ${shortDate(i.dueDateIso, now)}` : shortDate(i.dueDateIso, now)) : "", dueIso: i.dueDateIso || null,
    reminders: Number(i.remindersSent) || 0, lastReminder: i.lastReminderAtIso ? shortDate(i.lastReminderAtIso, now) : "",
    xero: i.xeroInvoiceId ? "synced" : "none", xeroId: i.xeroInvoiceId || null,
    note: i.adminNotes || "", paidOn: paidIso ? shortDate(paidIso, now) : "", paidIso, createdIso: i.createdAtIso || null,
    method: i.status === "paid" ? i.paymentMethod || (i.stripePaymentIntentId || i.stripeChargeId ? "card" : "bank transfer") : "",
    studentIds: list(i.studentIds), weeks: i.weeks || null,
    // What the family did with it in the app. Filled once app activity is connected.
    pay: i.appActivity || undefined,
  };
}

const LEAD_STATUS = { new: "new", called: "called", trial_booked: "trial", enrolled: "enrolled", not_going_ahead: "closed" };
export const LEAD_STATUS_CODE = { new: "new", called: "called", trial: "trial_booked", enrolled: "enrolled", closed: "not_going_ahead" };

const MARKS = [["trial", /^Trial booked: (.*)$/], ["outcome", /^After the trial: (.*)$/], ["closeReason", /^Not going ahead: (.*)$/]];
/** What the marker lines in a lead's note say: the trial booked, how it went, why it closed. */
export function marksFromLead(note) {
  const out = {};
  String(note || "").split("\n").forEach((line) => MARKS.forEach(([key, re]) => { const m = re.exec(line.trim()); if (m) out[key] = m[1]; }));
  return out;
}
/** A lead keeps one note field. Each saved note is a line "Name, 4 Dec: text". */
export function notesFromLead(note) {
  return String(note || "").split("\n").map((line) => line.trim()).filter((line) => line && !MARKS.some(([, re]) => re.test(line))).map((line) => {
    const m = line.match(/^([^:]{1,40}?), ([^:]{1,24}): (.*)$/);
    return m ? { by: m[1], when: m[2], text: m[3] } : { by: "", when: "", text: line };
  });
}

function queueFrom(leads, enrolments, familyOfParent, referrals, now, classIds) {
  const fromLead = (l) => {
    const days = list(l.preferredDays);
    return {
      id: l.id, kind: "lead", status: LEAD_STATUS[l.status] || "new", emailFailed: l.emailStatus === "failed",
      family: l.name.split(/\s+/).slice(-1)[0] || l.name, carer: l.name || "No name", phone: l.phone, email: l.email,
      student: l.studentYear ? `${l.studentYear} student` : "Student", year: yearOf(l.studentYear), asked: l.subjects,
      days: days.map((d) => preferredDayLabel(d) || d).join(", "),
      can: days.length ? { days: days.map((d) => dayKeyOf(preferredDayLabel(d) || d)), from: 0 } : null,
      when: relativeTime(l.createdAtIso, now), createdIso: l.createdAtIso,
      message: l.message || l.reason || "", noTime: l.source === "no_suitable_time",
      notes: notesFromLead(l.note), rawNote: l.note || "",
      trial: "", outcome: "", closeReason: "", ...marksFromLead(l.note), journey: l.journey || undefined, wants: [],
    };
  };
  const fromEnrolment = (e) => {
    const referral = referrals.find((r) => list(r.enrolmentIds).includes(e.id));
    const emergency = full(e.emergencyContactFirstName, e.emergencyContactLastName) || e.emergencyContactName || "";
    return {
      id: e.id, kind: "enrolment", status: e.status === "accepted" ? "enrolled" : e.archived || e.status === "archived" || e.status === "deleted" ? "archived" : e.contactedAtIso || e.contactedAt ? "called" : "new",
      family: e.carerLastName || e.carerName, carer: e.carerName || "No name", phone: e.carerPhone || "", email: e.carerEmail || "",
      student: e.studentFirstName || e.studentName, studentLast: e.studentLastName || "", year: yearOf(e.studentYear || e.studentGrade), subjects: list(e.studentSubjects),
      school: e.school || "", dob: e.studentDOB || "", leave: e.permissionToLeave === true, allergies: e.allergies || "",
      emergency: [emergency && `${emergency}${e.emergencyContactRelation ? ` (${e.emergencyContactRelation})` : ""}`, e.emergencyContactPhone].filter(Boolean).join(", "),
      emergencyName: emergency, emergencyRelation: e.emergencyContactRelation || "", emergencyPhone: e.emergencyContactPhone || "",
      heard: [referralSourceLabel(e.referralSource), e.referralSourceDetail].filter(Boolean).join(": "),
      info: e.additionalInfo || "", when: relativeDay(e.createdAtIso, now), createdIso: e.createdAtIso,
      referredBy: referral ? familyOfParent[referral.referrerParentId] || null : e.referrerParentId ? familyOfParent[e.referrerParentId] || null : null,
      discount: e.secondHourDiscount === true,
      notes: notesFromLead(e.adminNote), closeReason: e.closeReason || "", journey: undefined,
      wants: list(e.classes).map((c) => ({ classId: typeof c === "string" ? c : c && c.id })).filter((w) => w.classId && classIds.has(w.classId)),
      // Weeks that were already full when this was accepted (AWP-28).
      skipped: list(e.acceptedSessionsSkipped), firstSessions: list(e.acceptedFirstSessions),
      createdParentId: e.createdParentId || null, familyId: e.createdParentId ? familyOfParent[e.createdParentId] || null : null, groupId: e.registrationGroupId || null,
    };
  };
  return [...leads.map(fromLead), ...enrolments.filter((e) => e.status !== "deleted").map(fromEnrolment)]
    .sort((a, b) => String(b.createdIso || "").localeCompare(String(a.createdIso || "")));
}

// The waitlist's own statuses, as the four the portal shows.
const WAIT_STATUS = { active: "active", offered: "offered", accepted: "accepted", promoted: "accepted", declined: "removed", expired: "removed", cancelled: "removed" };
const AUDIENCE = { all: "Everyone", parent: "Parents", tutor: "Tutors", admin: "Admins" };
const flat = (v) => (v && typeof v === "object" ? Object.entries(v).slice(0, 3).map(([k, x]) => `${k === "lessonTokens" ? "Tokens" : k === "attendance" ? "On the roll" : k}: ${Array.isArray(x) ? x.length : typeof x === "object" && x ? "…" : x}`).join(", ") : v === undefined || v === null ? "" : String(v));
// "5-10 · Thursday · 18:00" is how the audit log names a class.
const classFromAudit = (name) => { const p = String(name || "").split(" · "); return p.length >= 3 ? `${p[1]} ${slotOf(p[2]).time}` : String(name || "the class"); };
const dollars = (n) => (Number.isFinite(n) ? `$${Number(n).toLocaleString("en-AU")}` : "");
// One plain sentence per audit entry. `who` did it; `x` holds the names.
const SAY = {
  "invoice.mark_paid": (who, x) => `${who} marked ${x.name ? `${x.name}'s` : "an"} invoice as paid${x.amount ? ` (${x.amount})` : ""}.`,
  "invoice.pay_complete": (who, x) => `${who} paid an invoice by card${x.amount ? ` (${x.amount})` : ""}.`,
  "invoice.pay_start": (who) => `${who} opened the payment screen.`,
  "invoice.create": (who, x) => `${who} sent an invoice to ${x.name || "a family"}${x.amount ? ` (${x.amount})` : ""}.`,
  "invoice.update": (who, x) => `${who} edited an invoice for ${x.name || "a family"}.`,
  "invoice.delete": (who, x) => `${who} deleted an invoice${x.name ? ` for ${x.name}` : ""}.`,
  "attendance.cancel": (who, x) => `${who} reported ${x.student || "a student"} away from ${x.cls}.`,
  "class.book_one_off": (who, x) => `${who} booked a one-off for ${x.student || "a student"} in ${x.cls}.`,
  "class.cancel_booking": (who, x) => `${who} cancelled ${x.student ? `${x.student}'s` : "a"} booking in ${x.cls}.`,
  "class.reschedule": (who, x) => `${who} swapped ${x.student || "a student"} into ${x.cls} for a week.`,
  "class.enrol_permanent": (who, x) => `${who} enrolled ${x.student || "a student"} in ${x.cls}.`,
  "class.unenrol_permanent": (who, x) => `${who} removed ${x.student || "a student"} from ${x.cls}.`,
  "class.create": (who, x) => `${who} created the class ${x.cls}.`,
  "class.update": (who, x) => `${who} edited ${x.cls}.`,
  "class.delete": (who, x) => `${who} deleted ${x.cls}.`,
  "enrolment.accept": (who, x) => `${who} accepted the enrolment for ${x.target || "a student"}.`,
  "enrolment.unarchive": (who, x) => `${who} reopened the enrolment for ${x.target || "a student"}.`,
  "enrolment.archive": (who, x) => `${who} archived the enrolment for ${x.target || "a student"}.`,
  "user.adjust_lesson_tokens": (who, x) => `${who} changed the tokens for ${x.target || "a family"}.`,
  "user.create": (who, x) => `${who} added ${x.target || "an account"}.`,
  "user.update": (who, x) => `${who} edited ${x.target || "an account"}.`,
  "user.delete": (who, x) => `${who} deleted ${x.target || "an account"}.`,
  "student.create": (who, x) => `${who} added ${x.target || "a student"}.`,
  "student.update": (who, x) => `${who} edited ${x.target || "a student"}.`,
  "student.delete": (who, x) => `${who} deleted ${x.target || "a student"}.`,
  "invoiceDraft.create": (who, x) => `${who} started a draft invoice${x.name ? ` for ${x.name}` : ""}.`,
  "invoice.xero.backfill": (who) => `${who} sent invoices to Xero.`,
  "parent.create": (who, x) => `${who} added ${x.target || "a parent"}.`,
  "enrolment.contacted": (who, x) => `${who} phoned about the enrolment for ${x.target || "a student"}.`,
  "enrolment.note": (who, x) => `${who} added a note to the enrolment for ${x.target || "a student"}.`,
  "roster.take_off": (who, x) => `${who} took ${x.staff || "a tutor"} off ${x.cls} for the week.`,
  "roster.put_back": (who, x) => `${who} put ${x.staff || "a tutor"} back on ${x.cls}.`,
  "staff.time_off_add": (who, x) => `${who} marked ${x.target || "a tutor"} away${x.day ? ` on ${x.day}` : ""}${x.cover ? `, with ${x.cover} covering` : ""}.`,
  "staff.time_off_cover": (who, x) => `${who} put ${x.cover || "a tutor"} on to cover ${x.target || "a tutor"}${x.day ? ` on ${x.day}` : ""}.`,
  "staff.time_off_remove": (who, x) => `${who} removed ${x.target ? `${x.target}'s` : "a tutor's"} time off${x.day ? ` on ${x.day}` : ""}.`,
  "family.note": (who, x) => `${who} added a note on the ${x.target || "a"} family.`,
  "family.check_in": (who, x) => `${who} checked in with the ${x.target || "a"} family.`,
  "announcement.archive": (who, x) => `${who} archived the announcement${x.target ? ` "${x.target}"` : ""}.`,
  "announcement.restore": (who, x) => `${who} published the announcement${x.target ? ` "${x.target}"` : ""} again.`,
  "invoice.remind": (who, x) => `${who} sent an invoice reminder${x.name ? ` to ${x.name}` : ""}.`,
  "invoice.term_run": (who, x) => `${who} sent the ${x.target || "term"} invoices${x.count ? ` to ${x.count} ${x.count === 1 ? "family" : "families"}` : ""}.`,
  "user.token_reminder": (who, x) => `${who} reminded ${x.target || "families"} to use their tokens.`,
  "student.feedback_reminder": (who, x) => `${who} reminded ${x.count === 1 ? "a tutor" : "tutors"} to write feedback${x.target ? ` for ${x.target}${x.more ? ` and ${x.more} more` : ""}` : ""}.`,
  "waitlist.add": (who, x) => `${who} put ${x.student || x.studentName || "a student"} on the waitlist for ${x.cls}.`,
  "attendance.cancel_notice": (who, x) => `${who} told families and tutors that ${x.cls} is cancelled.`,
  "attendance.restore_notice": (who, x) => `${who} told families and tutors that ${x.cls} is back on.`,
  "pay.week_paid": (who, x) => `${who} marked the ${x.week || "week"} as paid${x.total ? ` (${x.total})` : ""}.`,
  "pay.week_unpaid": (who, x) => `${who} undid the paid mark on the ${x.week || "week"}.`,
  "enrolment.update": (who, x) => `${who} edited the enrolment for ${x.target || "a student"}.`,
  "enrolment.delete": (who, x) => `${who} deleted the enrolment for ${x.target || "a student"}.`,
  "enrolment.purge": (who, x) => `${who} deleted the enrolment for ${x.target || "a student"} for good.`,
  "referral.update": (who) => `${who} updated a referral.`,
  "parentEmailBlast.send": (who) => `${who} sent an email to parents.`,
  "term.update": (who, x) => `${who} changed the dates of ${x.target || "a term"}.`,
  "terms.createForYear": (who) => `${who} added a year of terms.`,
  "term.attendance.regenerate": (who, x) => `${who} made the rolls for ${x.target || "a term"}.`,
  "class.attendance.generate": (who, x) => `${who} made the rolls for ${x.cls}.`,
  "attendance.mark": (who, x) => (x.corrected ? `${who} corrected the${x.weekNo ? ` week ${x.weekNo}` : ""} roll for ${x.cls}.` : `${who} marked the roll for ${x.cls}.`),
  "attendance.bookings_update": (who, x) => `${who} changed who is booked into ${x.cls}.`,
  "attendance.uncancel": (who, x) => `${who} put ${x.student || "a student"} back on the roll for ${x.cls}.`,
  "parent.link_student": (who, x) => `${who} linked ${x.studentName || "a student"} to ${x.target || "a parent"}.`,
  "parent.unlink_student": (who, x) => `${who} unlinked ${x.studentName || "a student"} from ${x.target || "a parent"}.`,
  "waitlist.join": (who, x) => `${who} joined the waitlist for ${x.cls}.`,
  "waitlist.cancel": (who, x) => `${who} left the waitlist for ${x.cls}.`,
  "waitlist.promote": (who, x) => `${who} moved ${x.student || "a student"} off the waitlist into ${x.cls}.`,
  "announcement.create": (who, x) => `${who} posted the announcement${x.target ? ` "${x.target}"` : ""}.`,
  "announcement.update": (who, x) => `${who} edited the announcement${x.target ? ` "${x.target}"` : ""}.`,
  "announcement.delete": (who, x) => `${who} deleted the announcement${x.target ? ` "${x.target}"` : ""}.`,
  "invoiceDraft.update": (who, x) => `${who} edited a draft invoice${x.name ? ` for ${x.name}` : ""}.`,
  "invoiceDraft.delete": (who, x) => `${who} deleted a draft invoice${x.name ? ` for ${x.name}` : ""}.`,
  "profile.update": (who) => `${who} updated their own details.`,
  "student.unenrol": (who) => `${who} removed a student from their account.`,
  "user.delete_account": (who) => `${who} deleted their own account.`,
  "terms.accept": (who) => `${who} accepted the terms and conditions.`,
  "report.generate": (who, x) => `${who} opened ${x.target || "a report"}.`,
  "report.export": (who, x) => `${who} downloaded ${x.target || "a report"}${x.format ? ` as ${x.format}` : ""}.`,
  "invoice.pdf.get": (who, x) => `${who} opened an invoice PDF${x.name ? ` for ${x.name}` : ""}.`,
};
// Which part of the business an entry belongs to: what the log is filtered by.
const AREAS = [["Money", /^(invoice|invoiceDraft|pay)\./], ["Reports", /^report\./], ["People", /^(user|student|parent|family|profile)\.|^terms\.accept$/], ["Classes", /^(class|attendance|waitlist|term|terms)\./],
  ["Roster", /^(roster|staff)\./], ["Enrolments", /^(enrolment|referral)\./], ["Messages", /^(announcement|parentEmailBlast)\./]];
const areaOf = (action) => (AREAS.find(([, test]) => test.test(String(action || ""))) || ["Other"])[0];
const fullTime = (iso) => (iso ? new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "");
const WORDS = { lessonTokens: "Tokens", attendance: "On the roll", amountDue: "Amount", parentName: "Parent", studentName: "Student", className: "Class", staffName: "Tutor", coverName: "Covered by", parentId: "Parent", studentId: "Student", classId: "Class", classIds: "Classes", studentIds: "Students" };
const wordsOf = (key) => WORDS[key] || String(key).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_.]+/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
function valueOf(v, known) {
  if (v === null || v === undefined || v === "") return "None";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.length ? `${v.slice(0, 12).map((x) => valueOf(x, known)).join(", ")}${v.length > 12 ? ` and ${v.length - 12} more` : ""}` : "None";
  if (typeof v === "object") return Object.entries(v).slice(0, 12).map(([k, x]) => `${known(k) || wordsOf(k)}: ${valueOf(x, known)}`).join(", ") || "None";
  return known(v) || String(v);
}
/** What an entry recorded, as [label, value] pairs with ids swapped for names where they are known. */
function lines(v, known) {
  if (v === null || v === undefined) return [];
  if (typeof v !== "object" || Array.isArray(v)) return [["", valueOf(v, known)]];
  // An id and its name often sit side by side (classId, className); once named they read the same, so one is kept.
  const seen = new Set();
  return Object.entries(v).map(([k, x]) => [known(k) || wordsOf(k), valueOf(x, known)]).filter(([k, x]) => !seen.has(`${k}|${x}`) && seen.add(`${k}|${x}`));
}
const KINDS = { attendance: "Roll", user: "Person", invoiceDraft: "Draft invoice", parentEmailBlast: "Email to parents" };
// Not worth a line in the feed.
const QUIET = new Set(["report.generate", "report.export", "invoice.pdf.get", "terms.accept"]);

/** Everything the pages read, from the raw collections. */
export function shape(raw, nowValue = new Date()) {
  const now = nowValue instanceof Date ? nowValue : new Date(nowValue);
  const users = list(raw.users), terms = list(raw.terms), rawClasses = list(raw.classes), attendance = raw.attendance || {};
  const classDays = [...new Set(rawClasses.map((c) => dayKeyOf(c.day)))];
  const clock = clockFor(now, terms, classDays.length ? classDays : undefined);
  const referralsRaw = list(raw.referrals);
  const { families, familyOfParent, primaryOf } = familiesFrom(users, list(raw.students), terms, referralsRaw, now);
  const staff = staffFrom(users, clock.days.map((d) => d.k));
  const nameOf = (uid) => (staff[uid] ? staff[uid].name : users.find((u) => u.id === uid)?.displayName || "");

  const studentIds = new Set(list(raw.students).map((st) => st.id));
  const classes = rawClasses.map((c) => {
    const slot = slotOf(c.startTime);
    return { id: c.id, day: dayKeyOf(c.day), hour: slot.hour, time: slot.time, end: slotOf(c.endTime).time, startTime: c.startTime, endTime: c.endTime, cap: Number(c.capacity) || 4, name: c.name || "", type: c.type || "", courses: coursesOf(c), price: Number.isFinite(c.price) ? c.price : null, min: Number.isInteger(c.minStudentsToOpen) ? c.minStudentsToOpen : null, tutors: list(c.tutors).filter((t) => staff[t]), enrolled: list(c.enrolledStudents).filter((id) => studentIds.has(id)), y11: isSenior(c) };
  }).sort((a, b) => clock.days.findIndex((d) => d.k === a.day) - clock.days.findIndex((d) => d.k === b.day) || a.hour - b.hour);

  const feedback = list(raw.feedback);
  const students = {};
  list(raw.students).forEach((st) => {
    const lead = primaryOf(st);
    let familyId = lead ? familyOfParent[lead] : null;
    if (!familyId || !families[familyId]) {
      // No parent account is linked. Shown as its own family so the student is not lost.
      familyId = `unlinked-${st.id}`;
      families[familyId] = blankFamily(familyId, st.lastName || st.displayName, "No parent linked");
    }
    const latest = feedback.filter((f) => f.studentId === st.id && f.createdAtIso).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))[0];
    students[st.id] = {
      id: st.id, familyId, first: st.firstName || "", last: st.lastName || "", year: yearOf(st.grade), grade: st.grade || "", subjects: list(st.subjects),
      att: attendanceHistory(st, rawClasses, attendance, clock.today, clock.pastTerm ? clock.pastTerm.id : null),
      feedback: latest ? latest.feedback || "" : null, feedbackBy: latest ? nameOf(latest.tutorId) : "",
      fbDays: latest ? daysBetween(latest.createdAtIso, now) : null, fbNudged: Boolean(st.feedbackNudgedAtIso && daysBetween(st.feedbackNudgedAtIso, now) < 7),
      school: st.school || "", dob: st.dob || "",
    };
    if (familyId && families[familyId]) families[familyId].studentIds.push(st.id);
  });

  const weekId = attendanceId(clock.weekTerm, clock.week);
  const week = {};
  classes.forEach((c) => {
    const doc = list(attendance[c.id]).find((d) => d.id === weekId);
    if (!doc) { week[c.id] = { missing: true }; return; }
    const coming = list(doc.attendance), on = list(doc.tutors).filter((t) => staff[t]);
    week[c.id] = {
      attId: doc.id, dateIso: doc.dateIso, cancelled: doc.cancelled === true,
      away: c.enrolled.filter((id) => !coming.includes(id)), oneOff: coming.filter((id) => !c.enrolled.includes(id) && students[id]),
      off: c.tutors.filter((t) => !on.includes(t)), tutors: on, marks: doc.marks || {}, rollDone: Boolean(doc.rollCompletedAt),
    };
  });

  // The rolls already held, newest first. `current` is the term running (or
  // last term, in the holidays), where the class list says who belonged. For
  // an older term the class has moved on, so a student belonged in a week if
  // they were on a roll both before and after it.
  const heldRolls = (c, docs, termId, current) => {
    const term = list(docs).filter((d) => d.termId === termId);
    const first = firstRolls(term), last = current ? {} : lastRolls(term);
    const pool = current ? c.enrolled : Object.keys(first).filter((id) => students[id]);
    return term.filter((d) => d.dateIso && dayNumber(d.dateIso) < clock.today)
      .sort((a, b) => b.dateIso.localeCompare(a.dateIso)).map((d) => {
        const booked = list(d.attendance), coming = booked.filter((id) => students[id]), marks = d.marks || {};
        const marked = (id) => marks[id] === "away" || marks[id] === "absent";
        const away = pool.filter((id) => !coming.includes(id) && (current ? wasAway(d, id, first) : marked(id) || (first[id] < d.dateIso && last[id] > d.dateIso)));
        const person = (id, more) => ({ id, first: students[id].first, name: `${students[id].first} ${students[id].last}`.trim(), ...more });
        return {
          id: d.id, termId, week: Number(d.weekNumber) || 0, date: dayMonth(d.dateIso), cancelled: d.cancelled === true, marked: Boolean(d.rollCompletedAt), tutors: list(d.tutors).filter((id) => staff[id]),
          // On the roll then, but no longer a student here.
          gone: booked.length - coming.length,
          // `booked` people were expected that week, so who came can be corrected. The rest told us they were away.
          // Rolls from before marks and bookings were kept apart record an absence as a mark alone, off the
          // booking list; that is a mark like any other, so it can be corrected too.
          people: [...coming.map((id) => person(id, { here: !marked(id), oneOff: current && !c.enrolled.includes(id), booked: true })), ...away.map((id) => person(id, { here: false, oneOff: false, booked: marked(id) }))],
        };
      });
  };
  const pastTermId = clock.pastTerm ? clock.pastTerm.id : null;
  const rolls = {}, oldRolls = {};
  classes.forEach((c) => {
    rolls[c.id] = heldRolls(c, attendance[c.id], pastTermId, true);
    oldRolls[c.id] = Object.fromEntries(Object.entries((raw.oldRolls || {})[c.id] || {}).map(([termId, docs]) => [termId, heldRolls(c, docs, termId, termId === pastTermId)]));
  });
  // Every term that has started, newest first: the terms whose rolls can be looked back at.
  const rollTerms = terms.filter((t) => t.startDateIso && dayNumber(t.startDateIso) <= clock.today)
    .sort((a, b) => String(b.startDateIso).localeCompare(String(a.startDateIso))).map((t) => ({ id: t.id, label: termLabel(t) }));

  const invoices = [...list(raw.invoices), ...list(raw.drafts)].map((i) => invoiceFrom(i, familyOfParent, terms, clock.today, now));
  invoices.forEach((i) => {
    if (i.familyId && families[i.familyId]) return;
    // The parent's account is gone. Keep the invoice, under a family marked as left.
    const id = `former-${i.parentId || i.id}`;
    if (!families[id]) families[id] = blankFamily(id, String(i.parentName || "").trim().split(/\s+/).slice(-1)[0], i.parentName || "Former family", { former: true });
    i.familyId = id;
  });
  const waitlist = list(raw.waitlist).map((w) => ({
    id: w.id, studentId: w.studentId, classId: w.classId, parentId: w.parentId || null, from: w.fromClassId || null, status: WAIT_STATUS[w.status] || "active", liveStatus: w.status || "active",
    added: shortDate(w.createdAtIso, now), reason: w.note || (w.reason && w.reason !== "class_full" ? String(w.reason).replace(/_/g, " ") : ""),
    expires: w.offerExpiresAt ? shortDate(w.offerExpiresAt.toDate ? w.offerExpiresAt.toDate() : w.offerExpiresAt, now) : "", position: w.position || null,
  })).filter((w) => students[w.studentId] && classes.some((c) => c.id === w.classId));

  const referrals = referralsRaw.map((r) => {
    const to = users.find((u) => u.id === r.newParentId);
    return { id: r.id, family: to ? to.lastName || to.displayName : "New family", familyId: familyOfParent[r.newParentId] || null, by: familyOfParent[r.referrerParentId] || null, status: r.status, reward: r.status !== "successful" ? "" : r.rewardApplied ? "applied" : "owed", when: shortDate(r.createdAtIso, now) };
  }).filter((r) => r.by && families[r.by]);

  const y11 = list(raw.y11).map((y) => ({
    id: y.id, student: y.studentName || "Student", parent: y.parentName, phone: y.parentPhone || "", email: y.parentEmail || "",
    courses: y.courses.map((c) => courseLabel(c) || c), school: y.school, days: y.preferredDays.map((d) => preferredDayLabel(d) || d).join(", "), dayKeys: y.preferredDays.map((d) => dayKeyOf(preferredDayLabel(d) || d)),
    note: y.notes || "", ours: y.studentStatus === "continuing", when: shortDate(y.createdAtIso, now), archived: y.archived, status: y.status,
  }));

  // Everyone with an account who an announcement was for, and whether they opened it.
  const ROLE = { parent: "Parent", tutor: "Tutor", admin: "Admin" };
  const sentTo = (code) => users.filter((u) => ROLE[u.role] && (!code || code === "all" || u.role === code));
  const reach = { Everyone: sentTo("all").length, Parents: sentTo("parent").length, Tutors: sentTo("tutor").length };
  // An announcement that also went out as an email on its own.
  const emailed = new Set(list(raw.blasts).filter((b) => b.status === "sent" && list(b.blocks).length === 1 && list(b.announcementIds).length === 1).map((b) => b.announcementIds[0]));
  const announcements = list(raw.announcements).map((a) => {
    const people = sentTo(a.audience).map((u) => ({ id: u.id, name: u.displayName || u.firstName || "No name", role: ROLE[u.role], opened: list(u.readAnnouncements).includes(a.id) })).sort((x, y) => x.name.localeCompare(y.name));
    return {
      id: a.id, title: a.title, body: a.body, audience: AUDIENCE[a.audience] || "Everyone", audienceCode: a.audience, via: emailed.has(a.id) ? "App and email" : "App", when: shortDate(a.createdAtIso, now),
      people, opened: people.filter((p) => p.opened).length, of: people.length, archived: a.archived,
    };
  });

  const emails = list(raw.blasts).map((b) => ({
    id: b.id, status: b.status, subject: b.subject || "", preheader: b.preheader || "", masthead: b.masthead, cta: b.cta,
    edited: relativeTime(b.updatedAtIso || b.createdAtIso, now), when: b.sentAtIso ? relativeTime(b.sentAtIso, now) : "",
    recipients: b.recipientCount, delivered: b.successCount, failed: b.failureCount, blocks: b.blocks,
  }));

  const survey = list(raw.survey).map((r) => {
    const fam = r.followUp.email ? Object.values(families).find((f) => f.email.toLowerCase() === r.followUp.email.toLowerCase()) : null;
    // One answer per statement, in the order the report lists them. "Not sure" is left out.
    const scores = ALL_STATEMENTS.map((q) => (q.section === "Lessons" ? r.lessons : r.communication)[q.id]);
    return {
      id: r.id, parent: r.followUp.name || (fam ? fam.parent : "A parent"), familyId: fam ? fam.id : null,
      year: studentYearLabel(r.context.studentYear) || "", subject: r.context.subjects.map((x) => subjectLabel(x) || x).join(" and "),
      nps: r.recommendation, sat: r.overallSatisfaction, app: r.app.usefulness, use: appUsageLabel(r.app.usage) || "",
      agree: scores.map((n) => (Number.isFinite(n) ? (n >= 4 ? 1 : 0) : null)), lessons: r.lessons, communication: r.communication,
      said: r.comments.strengths || r.comments.change || "", change: r.comments.change || "", improvement: r.app.improvement || "",
      contact: r.followUp.requested, replied: list(raw.replied).includes(r.id), when: shortDate(r.createdAtIso, now), archived: r.archived,
    };
  });

  const termRows = terms.filter((t) => t.startDateIso).sort((a, b) => a.startDateIso.localeCompare(b.startDateIso)).map((t) => {
    const from = dayNumber(t.startDateIso), to = dayNumber(t.endDateIso);
    return {
      id: t.id, year: Number(t.year), n: t.termNum, start: dayMonth(t.startDateIso), end: dayMonth(t.endDateIso), startDate: isoDay(t.startDateIso), endDate: isoDay(t.endDateIso), weeks: t.weeksNum,
      status: clock.today > to ? "Completed" : clock.today >= from ? "Active" : "Upcoming",
      rolls: Object.values(attendance).some((docs) => list(docs).some((d) => d.termId === t.id)) || list(raw.rollTerms).includes(t.id) || clock.today > to, invoiced: Boolean(t.invoicesGeneratedAt),
    };
  });

  // The log: the latest entries, then any older pages an admin has asked for.
  const usersById = new Map(users.map((u) => [u.id, u]));
  const classById = new Map(classes.map((c) => [c.id, c]));
  const known = (v) => {
    if (typeof v !== "string") return null;
    if (students[v]) return `${students[v].first} ${students[v].last}`.trim();
    if (usersById.has(v)) return usersById.get(v).displayName || usersById.get(v).email || null;
    if (classById.has(v)) { const c = classById.get(v), d = clock.days.find((x) => x.k === c.day); return `${d ? d.long : c.day} ${c.time}`; }
    return null;
  };
  const seen = new Set();
  const activity = [...list(raw.audit), ...list(raw.auditOlder)].filter((a) => !seen.has(a.id) && seen.add(a.id)).sort((a, b) => String(b.createdAtIso || "").localeCompare(String(a.createdAtIso || ""))).map((a) => {
    const actor = usersById.get(a.actorUid);
    const who = actor ? (actor.role === "parent" ? actor.displayName : actor.firstName || actor.displayName) : a.actorEmail || "The system";
    const p = a.payloadSummary || {};
    const st = p.studentId && students[p.studentId];
    const say = SAY[a.action];
    const x = { name: p.parentName || "", amount: dollars(p.amountDue), student: st ? `${st.first} ${st.last}` : "", cls: classFromAudit(p.className || (a.targetType === "class" || a.targetType === "attendance" ? a.targetName : "")), target: a.targetName || "",
      staff: p.staffName || "", cover: p.coverName || "", day: p.day || "", studentName: p.studentName || "", total: dollars(p.total), week: a.targetType === "payWeek" ? `week of ${dayMonth(a.targetId)}` : "",
      count: p.tutors || p.created || 0, more: p.students > 1 ? p.students - 1 : 0, corrected: p.corrected === true, weekNo: Number(p.week) || 0, format: p.format ? String(p.format).toUpperCase() : "" };
    const parentId = p.parentId || (a.targetType === "user" ? a.targetId : actor && actor.role === "parent" ? actor.id : null);
    const day = relativeDay(a.createdAtIso, now);
    const role = a.actorRole || (actor && actor.role) || "";
    return {
      id: a.id, when: day === "Today" ? relativeTime(a.createdAtIso, now).replace("Today ", "") : day, atIso: a.createdAtIso, at: fullTime(a.createdAtIso), who, email: a.actorEmail || (actor && actor.email) || "", role,
      text: say ? say(who, x) : `${who}: ${String(a.action || "change").replace(/[._]/g, " ")}${a.targetName ? `, ${a.targetName}` : ""}.`, action: a.action || "", area: areaOf(a.action), minor: QUIET.has(a.action),
      familyId: (st && st.familyId) || familyOfParent[parentId] || null, before: flat(a.before), after: flat(a.after),
      // Everything recorded, a line each, for the detail under an entry.
      was: lines(a.before, known), now: lines(a.after, known), more: lines(p, known), record: [a.targetType && (KINDS[a.targetType] || wordsOf(a.targetType)), a.targetName || known(a.targetId) || a.targetId].filter(Boolean).join(": "),
    };
  });

  // Time off lives on the tutor's own record, as a day number.
  const leave = users.flatMap((u) => list(u.timeOff).map((x) => {
    const p = x.day ? dayParts(x.day) : null;
    return { id: x.id, staff: u.id, day: p ? p.k : null, date: p ? `${p.long} ${p.d} ${p.month}` : "", note: x.note || "", asked: x.askedAt ? relativeDay(x.askedAt, now).toLowerCase() : "", to: x.coveredBy && staff[x.coveredBy] ? x.coveredBy : null, past: !x.day || x.day < clock.today, n: x.day };
  })).filter((l) => staff[l.staff] && l.n && l.n >= clock.today - 28).sort((a, b) => a.n - b.n);
  // Why students left a class, picked when an admin removed them.
  const left = list(raw.students).flatMap((st) => list(st.leftClasses).map((x, i) => {
    const t = x.at ? terms.find((k) => k.startDateIso && dayNumber(k.startDateIso) <= dayNumber(x.at) && dayNumber(x.at) <= dayNumber(k.endDateIso) + 21) : null;
    return { id: `${st.id}-${i}`, student: `Year ${x.year || yearOf(st.grade) || ""} student`.replace("  ", " "), when: t ? termLabel(t) : x.at ? shortDate(x.at, now) : "", reason: x.reason || "Other", at: x.at || "" };
  })).sort((a, b) => String(b.at).localeCompare(String(a.at)));

  return {
    clock, me: raw.me || null,
    families, students, classes, staff, invoices, week, rolls, oldRolls, rollTerms, rollTerm: pastTermId, waitlist,
    queue: queueFrom(list(raw.leads), list(raw.enrolments), familyOfParent, referralsRaw, now, new Set(classes.map((c) => c.id))),
    referrals, y11, announcements, reach, emails, mail: recipientSummary(users), survey, surveyMeta: { statements: ALL_STATEMENTS.map((q) => q.text), uses: APP_USAGE_OPTIONS.map((o) => o.label) }, terms: termRows, activity,
    // Whether the log has been read back to its first entry.
    activityEnd: raw.auditEnd === true || raw.auditShort === true,
    // Kept by the features that arrive with the ops backend. Empty until then.
    leave, left, dismissed: list(raw.dismissed),
    // Days still to come that have a roll, as day numbers: where time off can be booked.
    rollDays: [...new Set(Object.values(attendance).flatMap((docs) => list(docs).filter((d) => d.dateIso && d.cancelled !== true).map((d) => dayNumber(d.dateIso))))].filter((n) => n >= clock.today),
    run: runOf(raw, clock), ...payWeeksOf(raw, clock, classes, attendance, staff, now),
    can: raw.can || {},
  };
}

// The portal's one state object: how pages read it (selectors) and how they
// change it (actions). Nothing here talks to Firebase.
//
// The model follows how Tenacity runs (Confluence, space TEN):
// a class is a day and a time with up to four students of mixed years and
// subjects. Maths and English belong to the student, not the class.
//
// Two things fill the state. `sample.jsx` builds made-up data for the design
// preview. `live/LiveStore.jsx` loads Firestore and, through `setRemotes`,
// gives each action the backend call that makes it real.
import { createContext, useContext } from "react";
import { courseChip, courseSubject, coursesForYear, coursesOf, seniorPrice } from "./classKinds.js";

export const DAYS = [
  { k: "mon", short: "Mon", long: "Monday", date: 15, month: "February" },
  { k: "tue", short: "Tue", long: "Tuesday", date: 16, month: "February" },
  { k: "wed", short: "Wed", long: "Wednesday", date: 17, month: "February" },
  { k: "thu", short: "Thu", long: "Thursday", date: 18, month: "February" },
];
export let TODAY = "tue";
export let TOMORROW = "wed";
export const HOURS = [{ k: 4, time: "4:00pm" }, { k: 5, time: "5:00pm" }, { k: 6, time: "6:00pm" }, { k: 7, time: "7:00pm" }];
// Every day and start time a class could be given, for the class form.
export const WEEKDAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]].map(([k, long]) => ({ k, long }));
export const START_TIMES = Array.from({ length: 13 }, (_, i) => ({ k: 8 + i, time: `${(8 + i) % 12 || 12}:00${8 + i < 12 ? "am" : "pm"}` }));
export const SUBJECTS = ["Maths", "English"];
export const YEARS = [5, 6, 7, 8, 9, 10];
// The years a student can be given. Year 11 students enrol in courses, not plain subjects.
export const STUDENT_YEARS = [...YEARS, 11];
/** What a student in this year studies: Maths and English, or from Year 11 their courses ("advmath11"). */
export const subjectsFor = (year) => (Number(year) >= 11 ? coursesForYear(year) : SUBJECTS);
/** Whether a student takes a subject, counting a Year 11 course as its subject. */
export const takesSubject = (list, subject) => (list || []).some((x) => {
  const v = String(x).toLowerCase();
  return v === subject.toLowerCase() || courseSubject(v) === subject;
});
export let WEEK = 3;
// What the calendar says, in words. The sample values below are replaced by `configure`.
export const CAL = { label: "Tuesday 16 February", month: "February", year: 2027, term: "Term 1", termFull: "Term 1 2027", weeks: 10, weekText: "Term 1 · week 3 of 10", nextTerm: "Term 2", nextTermFull: "Term 2 2027", nextWeeks: 10, inTerm: true, nextWeek: false, tomorrowLabel: "Tomorrow", holiday: "", moneyTerm: "Term 1 2027", me: "Tom", owners: "Tom and Josh", sample: true };
/** Point the calendar at real dates. Arrays are changed in place so every import sees it. */
export function configure({ days, hours, today, tomorrow, week, cal }) {
  DAYS.splice(0, DAYS.length, ...days);
  HOURS.splice(0, HOURS.length, ...hours);
  TODAY = today; TOMORROW = tomorrow; WEEK = week;
  Object.assign(CAL, cal);
}
// The 2027 goal: 60 of the 64 seats filled.
export const SEAT_GOAL = 60;
export const LEAVE_REASONS = ["Timetable clash", "Cost", "Moved away", "Finished Year 10", "No longer needs tutoring", "Not happy with the tutoring", "Other"];
export const CLOSE_REASONS = ["Times don't suit", "Too expensive", "Chose another tutor", "A year or subject we don't offer", "Couldn't reach them", "Other"];
/** A date as YYYY-MM-DD, in Sydney. */
export const yearText = (y) => (y ? `Year ${y}` : "Year not set");
export const isoDay = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(d instanceof Date ? d : new Date(d));
/** "1 February" from YYYY-MM-DD. */
export const dayMonth = (day) => new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
export const byNewest = (a, b) => (a.createdIso && b.createdIso ? b.createdIso.localeCompare(a.createdIso) : Number(b.no) - Number(a.no));
export const rateFor = (year) => (year <= 6 ? 60 : 70);
// A lesson's price. A class with its own price is charged that. Otherwise a
// senior class is $130, or $100 when it is only Extension courses, and a weekly
// class is priced by the student's year.
export const classPrice = (c, year) => {
  if (Number.isFinite(c.price)) return c.price;
  if (!c.y11) return rateFor(year);
  return seniorPrice(coursesOf(c)) ?? (/extension/i.test(c.name || "") ? 100 : 130);
};
/** "Maths", or a Year 11 course by name: "advmath11" is "Maths Advanced". */
export const subjectName = (x) => { const v = String(x).toLowerCase(); const c = courseChip(v); return c === v ? x : c; };
export const subjectText = (list) => (list && list.length ? list.map(subjectName).join(" and ") : "No subject set");
const lineSum = (lines) => lines.reduce((n, l) => n + l.qty * l.unit, 0);

// ---------- selectors ----------
export const cls = (s, id) => s.classes.find((c) => c.id === id);
export const dayOf = (c) => DAYS.find((d) => d.k === c.day) || { k: c.day, short: c.day, long: c.day, date: "" };
export const slot = (c) => `${dayOf(c).long} ${c.time}`;
export const classLabel = (c) => (c.name ? `${c.name}, ${slot(c)}` : slot(c));
export const fullName = (st) => `${st.first} ${st.last}`;
export const wk = (s, id) => ({ away: [], oneOff: [], off: [], cancelled: false, ...(s.week[id] || {}) });
export const attending = (s, c) => { const w = wk(s, c.id); return c.enrolled.filter((x) => !w.away.includes(x)).length + w.oneOff.length; };
export const freeThisWeek = (s, c) => c.cap - attending(s, c);
export const freePermanent = (c) => c.cap - c.enrolled.length;
// The weekly Years 5 to 10 classes. Year 11 groups run beside them and sit outside the 64 seats.
export const weekly = (s) => s.classes.filter((c) => !c.y11);
// Two tutors for three or more students, a Head Tutor alone for one or two.
export const needed = (n) => (n >= 3 ? 2 : n >= 1 ? 1 : 0);
export const rostered = (s, c) => { const w = wk(s, c.id); return w.cancelled ? [] : Array.isArray(w.tutors) ? w.tutors : c.tutors.filter((t) => !w.off.includes(t)); };
export const tutorNames = (s, c) => rostered(s, c).map((t) => s.staff[t].name).join(" and ") || "Nobody rostered";
export const classesOf = (s, sid) => s.classes.filter((c) => c.enrolled.includes(sid));
export const enrolmentsOf = (s, fid) => s.families[fid].studentIds.flatMap((sid) => classesOf(s, sid).map((c) => ({ student: s.students[sid], c })));
export const amountOf = (inv) => lineSum(inv.lines);
// Invoice lines for a term. Discounts are $10 an hour off for a second child
// or a student's second hour, never both on the same hour. An admin applies them.
export function termLines(s, fid, weeks, discounts = true) {
  const lines = [];
  let k = -1; // counts only the children who are in a class, so one with none never takes the first place
  s.families[fid].studentIds.forEach((sid) => {
    const st = s.students[sid];
    const hours = s.classes.filter((c) => c.enrolled.includes(sid));
    if (hours.length) k += 1;
    hours.forEach((c) => lines.push({ desc: `${st.first}: ${DAYS.find((d) => d.k === c.day).long} ${c.time}`, qty: weeks, unit: classPrice(c, st.year) }));
    if (!discounts) return;
    // A Year 11 price already has its second hour taken off, so only the weekly hours count here.
    const weekly = hours.filter((c) => !c.y11).length;
    if (k > 0 && weekly) lines.push({ desc: `Sibling discount, ${st.first}`, qty: weeks * weekly, unit: -10, discount: "sibling" });
    else if (weekly > 1) lines.push({ desc: `Second hour discount, ${st.first}`, qty: weeks * (weekly - 1), unit: -10, discount: "second" });
  });
  return lines;
}
/**
 * The coming term's invoice for every family with a child in a class: the
 * lines, with the discounts and referral rewards an admin has left ticked.
 * The page shows these rows and the run sends exactly them.
 */
export function termRunRows(s, weeks) {
  return Object.values(s.families).filter((f) => enrolmentsOf(s, f.id).length).sort((a, b) => a.name.localeCompare(b.name)).map((f) => {
    const all = termLines(s, f.id, weeks);
    const full = all.filter((l) => l.unit > 0).reduce((n, l) => n + l.qty * l.unit, 0);
    const disc = all.filter((l) => l.unit < 0);
    const off = disc.reduce((n, l) => n - l.qty * l.unit, 0);
    const useDisc = off > 0 && !s.run.skip.includes(`disc-${f.id}`);
    // A reward only comes off while there is something left to take it from.
    const owed = rewardsOwed(s, f.id).slice(0, Math.max(0, Math.floor((full - (useDisc ? off : 0)) / 100)));
    const ref = owed.length * 100;
    const useRef = ref > 0 && !s.run.skip.includes(`ref-${f.id}`);
    const lines = [...all.filter((l) => l.unit > 0 || useDisc), ...(useRef ? [{ desc: owed.length === 1 ? "Referral reward" : `Referral rewards (${owed.length})`, qty: owed.length, unit: -100 }] : [])];
    const amount = full - (useDisc ? off : 0) - (useRef ? ref : 0);
    // An invoice goes to a parent's login. A family without one is invoiced by hand.
    const ready = f.hasAccount !== false && Boolean(f.email);
    return {
      f, n: enrolmentsOf(s, f.id).length, off, ref, useDisc, useRef, lines, referralIds: useRef ? owed.map((r) => r.id) : [],
      label: disc.some((l) => l.discount === "sibling") ? "Sibling" : "Second hour", amount, ready,
      // Rewards that cover the whole term still make an invoice, for $0, so the rewards are used up.
      covered: useRef && full > 0 && amount === 0,
      send: ready && (amount > 0 || (useRef && full > 0 && amount === 0)),
    };
  });
}
export const termAmount = (s, fid, weeks, discounts = true) => lineSum(termLines(s, fid, weeks, discounts));
export const owing = (s, fid) => s.invoices.filter((i) => i.familyId === fid && (i.status === "unpaid" || i.status === "overdue")).reduce((n, i) => n + i.amount, 0);
export const rewardsOwed = (s, fid) => s.referrals.filter((r) => r.by === fid && r.status === "successful" && r.reward === "owed");
export function rosterCheck(s, c) {
  const w = wk(s, c.id);
  if (w.cancelled) return { kind: "off", text: "Cancelled" };
  const n = attending(s, c), need = needed(n), on = rostered(s, c);
  if (on.length > need) {
    const extra = [...on].reverse().find((t) => s.staff[t].role === "Tutor") || on[on.length - 1];
    const sameDay = s.classes.filter((x) => x.day === c.day && x.id !== c.id && rostered(s, x).includes(extra)).map((x) => x.hour);
    const gap = sameDay.some((h) => h < c.hour) && sameDay.some((h) => h > c.hour);
    return { kind: "over", staff: extra, gap, text: n === 0 ? "No students: nobody needed" : `${n} coming: ${s.staff[extra].name} isn't needed` };
  }
  if (on.length < need) return { kind: "under", staff: w.off[0], text: `${n} coming: needs ${need === 2 ? "a second tutor" : "a Head Tutor"}` };
  return { kind: "ok", text: "Matches" };
}
// How long a class runs, in hours. A class with no times on it (the sample data) runs for one.
const clockHours = (hhmm) => { const [h, m] = String(hhmm || "").split(":").map(Number); return Number.isFinite(h) ? h + (m || 0) / 60 : null; };
export const classLength = (c) => { const from = clockHours(c.startTime), to = clockHours(c.endTime); return from !== null && to !== null && to > from ? to - from : 1; };
// A week with no roll (the holidays) has no shifts to pay.
const shifts = (s, size) => {
  const out = Object.fromEntries(Object.keys(s.staff).map((k) => [k, 0]));
  s.classes.filter((c) => !(s.week[c.id] && s.week[c.id].missing)).forEach((c) => rostered(s, c).forEach((t) => (out[t] += size(c))));
  return out;
};
// Paid hours this week: a two-hour senior class is two hours, not one.
export const staffHours = (s) => shifts(s, classLength);
export const staffClasses = (s) => shifts(s, () => 1);
// ---------- families to check on ----------
// Reasons a family may be drifting. Two or more puts them on the list.
export function checkIn(s, fid) {
  const f = s.families[fid], out = [];
  if (f.opened === null) out.push("has never opened the app");
  else if (f.opened >= 14) out.push(`hasn't opened the app for ${f.opened} days`);
  f.studentIds.map((id) => s.students[id]).forEach((st) => { const m = st.att.slice(-4).filter((x) => !x).length; if (m >= 2) out.push(`${st.first} missed ${m} of the last 4 lessons`); });
  const late = s.invoices.find((i) => i.familyId === fid && i.status === "overdue");
  if (late) out.push(`invoice ${late.no} is ${late.days} days overdue`);
  const sv = s.survey.find((r) => r.familyId === fid && ((r.contact && !r.replied) || r.nps <= 6));
  if (sv) out.push(sv.contact && !sv.replied ? "asked to be contacted in the survey" : `scored us ${sv.nps} out of 10 in the survey`);
  return out;
}
export const toCheckOn = (s) => Object.values(s.families).filter((f) => !f.checked).map((f) => ({ f, why: checkIn(s, f.id) })).filter((x) => x.why.length >= 2).sort((a, b) => b.why.length - a.why.length);
export const openedText = (f) => (f.opened === null ? "Never" : f.opened === undefined ? "Not yet" : f.opened === 0 ? "Today" : f.opened === 1 ? "Yesterday" : `${f.opened} days ago`);
const times = (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
// What an unpaid family did with the invoice in the app, and what that means for the call.
export function payHint(inv) {
  const p = inv.pay;
  if (!p || (inv.status !== "unpaid" && inv.status !== "overdue")) return null;
  if (p.failed) return { tone: "red", text: `Card failed ${times(p.failed)} in the app, last ${p.last}`, tip: "They are trying to pay. Offer a bank transfer or another card." };
  if (p.started) return { tone: "amber", text: `Opened the payment screen ${times(p.started)} and stopped, ${p.last}`, tip: "They got as far as paying. A quick call may be all it needs." };
  if (p.seen === false) return { tone: "", text: "Hasn't opened this invoice in the app", tip: "Reminders may not be reaching them. Call instead of reminding again." };
  return null;
}
// ---------- tutor feedback ----------
export const tutorOf = (s, sid) => { const c = classesOf(s, sid)[0]; return c && c.tutors[0] ? s.staff[c.tutors[0]] : null; };
export const fbGaps = (s) => Object.values(s.students).filter((st) => st.fbDays >= 14 && classesOf(s, st.id).length);
// ---------- time off ----------
export const leaveOpen = (s) => s.leave.filter((l) => !l.to && !l.past);
export const shiftsOn = (s, staff, day) => s.classes.filter((c) => c.day === day && c.tutors.includes(staff)).length;
// Who can cover: free that day, has said they work that day, and a Head Tutor is only covered by a Head Tutor.
export function coverFor(s, lv) {
  const from = s.staff[lv.staff];
  return Object.values(s.staff)
    .filter((t) => t.id !== from.id && shiftsOn(s, t.id, lv.day) === 0 && (t.days || []).includes(lv.day) && (from.role !== "Head Tutor" || t.role === "Head Tutor"))
    .sort((a, b) => (a.role === from.role ? 0 : 1) - (b.role === from.role ? 0 : 1) || a.rate - b.rate);
}
// ---------- filling seats ----------
// Who could take a free seat in this class: the waitlist, forms that ask for it, and enquiries whose days fit.
export function seatMatches(s, c) {
  const out = [];
  s.waitlist.filter((w) => w.classId === c.id && (w.status === "active" || w.status === "offered")).forEach((w) => out.push({ kind: "wait", w, st: s.students[w.studentId] }));
  s.queue.filter((q) => ["new", "called", "trial"].includes(q.status)).forEach((q) => {
    if (q.kind === "enrolment" && q.wants.some((x) => x.classId === c.id)) out.push({ kind: "form", q });
    if (q.kind === "lead" && q.status !== "trial" && !q.trial && q.can && q.can.days.includes(c.day) && c.hour >= q.can.from) out.push({ kind: "lead", q });
  });
  return out;
}
// ---------- is everything working ----------
export function health(s) {
  // Each line is a check the portal can make from its own records, so none of it is assumed.
  const open = (i) => i.status === "unpaid" || i.status === "overdue";
  const mail = s.queue.filter((q) => q.emailFailed && q.status === "new");
  const xero = s.invoices.filter((i) => open(i) && i.xero !== "synced");
  const sent = s.emails.find((e) => e.status === "sent"), stuck = s.emails.find((e) => e.status === "sending" || e.status === "failed");
  const missed = sent ? Math.max(0, (sent.recipients ?? 0) - (sent.delivered ?? 0)) : 0;
  const inTerm = s.clock ? Boolean(s.clock.week) : CAL.inTerm;
  const rolls = inTerm ? s.classes.filter((c) => s.week[c.id] && s.week[c.id].missing) : [];
  const unusable = s.mail ? s.mail.unusable : 0;
  const cards = s.invoices.filter((i) => open(i) && i.pay && i.pay.failed);
  return [
    { id: "enquiry", name: "Website enquiry form", ok: !mail.length, text: mail.length ? `${mail.length === 1 ? "An enquiry was" : `${mail.length} enquiries were`} saved, but the email about it never arrived` : "No open enquiry is missing its email", go: mail.length ? `/new/${mail[0].id}` : null, label: "Open the enquiry" },
    { id: "xero", name: "Xero", ok: !xero.length, text: xero.length ? `${xero.length} unpaid ${xero.length === 1 ? "invoice is" : "invoices are"} not in Xero` : "Every unpaid invoice is in Xero", go: xero.length ? "/money" : null, label: "Open Money" },
    { id: "email", name: "Emails to parents", ok: !stuck && !missed, text: stuck ? `"${stuck.subject || "An email"}" did not finish sending` : !sent ? "No email has been sent to parents yet" : missed ? `The last email missed ${missed} of ${sent.recipients} parents` : `The last email reached all ${sent.recipients} parents`, go: stuck || missed ? "/announcements" : null, label: "Open Announcements" },
    unusable > 0 && { id: "addresses", name: "Parent email addresses", ok: false, text: `${unusable} ${unusable === 1 ? "parent has" : "parents have"} no email address that works, so emails to parents miss them`, go: "/families", label: "Open Families" },
    inTerm && { id: "rolls", name: "This week's rolls", ok: !rolls.length, text: rolls.length ? `${rolls.length} ${rolls.length === 1 ? "class has" : "classes have"} no roll this week, so tutors can't mark it` : "Every class has its roll for this week", go: rolls.length ? "/settings" : null, label: "Add the missing rolls" },
    { id: "terms", name: "Next term", ok: Boolean(s.run.termId), text: s.run.termId ? `${CAL.nextTermFull} has its dates` : "There is no term after this one. Add next year's terms so its rolls and invoices can be made", go: s.run.termId ? null : "/settings", label: "Open Terms" },
    s.can.payHints && { id: "cards", name: "Card payments", ok: !cards.length, text: cards.length ? `${cards.reduce((n, i) => n + i.pay.failed, 0)} card payments failed for the ${cards.map((i) => s.families[i.familyId].name).join(" and ")} family` : "No card payment has failed on an unpaid invoice", go: cards.length ? "/money" : null, label: "Open Money" },
  ].filter(Boolean);
}
// Sample website and enquiry figures for this term (the real ones come from analytics).
export const FUNNEL = {
  steps: [["Visited the website", 148], ["Started the form", 31], ["Enquired or registered", 14], ["Had a free trial", 9], ["Enrolled", 7]],
  heard: [["Referred by a family", 7, 5, 4], ["Church community", 3, 2, 2], ["MarksPlus", 2, 1, 1], ["Google", 2, 1, 0]],
  form: [["Year", 31], ["Subject", 29], ["Class time", 21], ["Child details", 18], ["Parent details", 15], ["Sent", 13]],
};

// Rest of term for a new student: 7 lessons a class, the first lesson free.
export const enrolAmount = (q) => {
  const n = q.wants.length;
  if (!n) return 0;
  return rateFor(q.year) * 7 * n - rateFor(q.year) - (q.discount && n > 1 ? 10 * 7 * (n - 1) : 0);
};

// ---------- actions (state -> state) ----------
const setWeek = (s, id, fn) => ({ ...s, week: { ...s.week, [id]: fn(wk(s, id)) } });
const log = (s, text, familyId, extra = {}) => ({ ...s, activity: [{ id: `l${s.activity.length}`, when: "Just now", who: CAL.me, text, familyId, ...extra }, ...s.activity] });
const tokens = (s, fid, d) => ({ ...s, families: { ...s.families, [fid]: { ...s.families[fid], tokens: Math.max(0, s.families[fid].tokens + d) } } });
const mapClass = (s, id, fn) => ({ ...s, classes: s.classes.map((c) => (c.id === id ? fn(c) : c)) });
const famOf = (s, sid) => s.students[sid].familyId;
const mapList = (s, key, id, patch) => ({ ...s, [key]: s[key].map((x) => (x.id === id ? { ...x, ...(typeof patch === "function" ? patch(x) : patch) } : x)) });
const nextNo = (s) => Math.max(...s.invoices.map((i) => i.no)) + 1;

const local = {
  markAway: (cid, sid) => (s) => log(tokens(setWeek(s, cid, (w) => ({ ...w, away: [...w.away, sid] })), famOf(s, sid), 1), `${fullName(s.students[sid])} marked away for ${slot(cls(s, cid))}. Token given.`, famOf(s, sid)),
  undoAway: (cid, sid) => (s) => tokens(setWeek(s, cid, (w) => ({ ...w, away: w.away.filter((x) => x !== sid) })), famOf(s, sid), -1),
  // pay: "token", "invoice", or the id of the student's own class to swap out of for this week.
  addOneOff: (cid, sid, pay) => (s) => {
    let n = setWeek(s, cid, (w) => ({ ...w, oneOff: [...w.oneOff, sid] }));
    const how = pay === "token" ? "token used" : pay === "invoice" ? `$${classPrice(cls(s, cid), s.students[sid].year)} on the next invoice` : `instead of ${slot(cls(s, pay))}`;
    if (pay === "token") n = tokens(n, famOf(s, sid), -1);
    else if (pay !== "invoice") n = setWeek(n, pay, (w) => ({ ...w, away: [...w.away, sid] }));
    return log(n, `${fullName(s.students[sid])} added to ${slot(cls(s, cid))} for this week (${how}).`, famOf(s, sid));
  },
  removeOneOff: (cid, sid) => (s) => setWeek(s, cid, (w) => ({ ...w, oneOff: w.oneOff.filter((x) => x !== sid) })),
  cancelSession: (cid) => (s) => {
    const c = cls(s, cid), w = wk(s, cid);
    const here = [...c.enrolled.filter((x) => !w.away.includes(x)), ...w.oneOff];
    let n = setWeek(s, cid, (x) => ({ ...x, cancelled: true }));
    [...new Set(here.map((sid) => famOf(s, sid)))].forEach((fid) => (n = tokens(n, fid, 1)));
    return log(n, `${slot(c)} cancelled this week. ${here.length} families told, tokens given.`);
  },
  restoreSession: (cid) => (s) => setWeek(s, cid, (x) => ({ ...x, cancelled: false })),
  takeOff: (cid, staff) => (s) => setWeek(s, cid, (w) => ({ ...w, off: [...w.off, staff], ...(w.tutors ? { tutors: w.tutors.filter((x) => x !== staff) } : {}) })),
  putBack: (cid, staff) => (s) => setWeek(s, cid, (w) => ({ ...w, off: w.off.filter((x) => x !== staff), ...(w.tutors ? { tutors: [...w.tutors, staff] } : {}) })),
  addTutor: (cid, staff) => (s) => { const n = mapClass(s, cid, (c) => ({ ...c, tutors: [...c.tutors, staff] })); return wk(s, cid).tutors ? setWeek(n, cid, (w) => ({ ...w, tutors: [...w.tutors, staff] })) : n; },
  cover: (day, from, to) => (s) => ({ ...s, classes: s.classes.map((c) => (c.day === day && c.tutors.includes(from) ? { ...c, tutors: c.tutors.map((t) => (t === from ? to : t)) } : c)) }),
  enrol: (sid, cid) => (s) => log(mapClass(s, cid, (c) => ({ ...c, enrolled: [...c.enrolled, sid] })), `${fullName(s.students[sid])} enrolled in ${slot(cls(s, cid))}. Added to every future roll.`, famOf(s, sid)),
  unenrol: (sid, cid, reason) => (s) => {
    const st = s.students[sid];
    const n = mapClass(s, cid, (c) => ({ ...c, enrolled: c.enrolled.filter((x) => x !== sid) }));
    return log({ ...n, left: reason ? [{ id: `x${s.left.length + 1}`, student: `Year ${st.year} student`, when: "Term 1 2027", reason }, ...s.left] : s.left }, `${fullName(st)} removed from ${slot(cls(s, cid))}${reason ? `. Reason: ${reason.toLowerCase()}` : ""}.`, famOf(s, sid));
  },
  checkedIn: (fid, text) => (s) => log({ ...s, families: { ...s.families, [fid]: { ...s.families[fid], checked: true, notes: text ? [{ by: "Tom", when: "Just now", text }, ...s.families[fid].notes] : s.families[fid].notes } } }, `Checked in with the ${s.families[fid].name} family.`, fid),
  nudgeFeedback: (ids) => (s) => ({ ...s, students: Object.fromEntries(Object.entries(s.students).map(([k, st]) => [k, ids.includes(k) ? { ...st, fbNudged: true } : st])) }),
  addLeave: (staff, day, note, to) => (s) => {
    const n = { ...(to ? A.cover(day, staff, to)(s) : s), leave: [{ id: `lv${s.leave.length + 1}`, staff, day, note, asked: "today", to: to || null }, ...s.leave] };
    return log(n, `${s.staff[staff].name} is away on ${DAYS.find((d) => d.k === day).long}. ${to ? `${s.staff[to].name} is covering. Both told.` : "Needs cover."}`);
  },
  coverLeave: (id, to) => (s) => {
    const lv = s.leave.find((l) => l.id === id);
    return log({ ...A.cover(lv.day, lv.staff, to)(s), leave: s.leave.map((l) => (l.id === id ? { ...l, to } : l)) }, `${s.staff[to].name} is covering ${s.staff[lv.staff].name} on ${DAYS.find((d) => d.k === lv.day).long}. Both told.`);
  },
  cancelLeave: (id) => (s) => ({ ...s, leave: s.leave.filter((l) => l.id !== id) }),
  undoCover: (id) => (s) => {
    const lv = s.leave.find((l) => l.id === id);
    return log({ ...A.cover(lv.day, lv.to, lv.staff)(s), leave: s.leave.filter((l) => l.id !== id) }, `${s.staff[lv.staff].name}'s time off removed. The shifts are back with them.`);
  },
  closeLead: (id, reason) => (s) => mapList(s, "queue", id, { status: "closed", closeReason: reason }),
  move: (sid, from, to, week) => (s) => log(mapClass(mapClass(s, from, (c) => ({ ...c, enrolled: c.enrolled.filter((x) => x !== sid) })), to, (c) => ({ ...c, enrolled: [...c.enrolled, sid] })), `${fullName(s.students[sid])} swapped from ${slot(cls(s, from))} to ${slot(cls(s, to))}, starting ${week || "this week"}.`, famOf(s, sid), { before: slot(cls(s, from)), after: slot(cls(s, to)) }),
  saveClass: (c) => (s) => (cls(s, c.id) ? log(mapClass(s, c.id, () => c), `${slot(c)} edited. Future rolls updated.`) : log({ ...s, classes: [...s.classes, c] }, `New class created: ${classLabel(c)}.`)),
  // The class form's one save: its details and who is in it every week.
  // roster: { leave: [{ sid, reason }], enrol: [sid] }. Leavers go first, so
  // the seats can come down in the same save, and newcomers go last.
  editClass: (c, roster) => (s) => {
    const leave = roster.leave || [], gone = leave.map((x) => x.sid);
    let n = leave.reduce((acc, x) => local.unenrol(x.sid, c.id, x.reason)(acc), s);
    n = local.saveClass({ ...c, enrolled: c.enrolled.filter((x) => !gone.includes(x)) })(n);
    return (roster.enrol || []).reduce((acc, sid) => local.enrol(sid, c.id)(acc), n);
  },
  deleteClass: (id) => (s) => log({ ...s, classes: s.classes.filter((c) => c.id !== id), waitlist: s.waitlist.filter((w) => w.classId !== id) }, `${slot(cls(s, id))} deleted.`),
  remind: (ids) => (s) => ({ ...s, invoices: s.invoices.map((i) => (ids.includes(i.id) ? { ...i, reminders: i.reminders + 1, lastReminder: "just now", nudged: true } : i)) }),
  markPaid: (id, method) => (s) => { const inv = s.invoices.find((i) => i.id === id); return log(mapList(s, "invoices", id, { status: "paid", paidOn: "today", method }), `Invoice ${inv.no} marked paid (${method}).`, inv.familyId, { before: inv.status === "overdue" ? "Overdue" : "Unpaid", after: "Paid" }); },
  saveInvoice: (inv) => (s) => {
    const amount = lineSum(inv.lines);
    if (inv.id) return log(mapList(s, "invoices", inv.id, { ...inv, amount }), `Invoice ${inv.no} edited.`, inv.familyId);
    const no = nextNo(s);
    return log({ ...s, invoices: [...s.invoices, { reminders: 0, xero: inv.status === "draft" ? "none" : "synced", term: inv.status === "draft" ? "Draft" : "One-off invoice", due: "in 7 days", ...inv, amount, id: `i${no}`, no }] }, inv.status === "draft" ? `Draft invoice saved for the ${s.families[inv.familyId].name} family.` : `Invoice ${no} sent to the ${s.families[inv.familyId].name} family.`, inv.familyId);
  },
  sendDraft: (id) => (s) => mapList(s, "invoices", id, { status: "unpaid", term: "One-off invoice", due: "in 7 days", xero: "synced" }),
  invoicePdf: () => (s) => s,
  deleteInvoice: (id) => (s) => { const inv = s.invoices.find((i) => i.id === id); return log({ ...s, invoices: s.invoices.filter((i) => i.id !== id) }, `Invoice ${inv.no} deleted. Xero was not changed.`, inv.familyId); },
  xeroSync: (ids) => (s) => log({ ...s, invoices: s.invoices.map((i) => (ids.includes(i.id) ? { ...i, xero: "synced" } : i)) }, `${ids.length} ${ids.length === 1 ? "invoice" : "invoices"} sent to Xero.`),
  tokens: (fid, d, reason) => (s) => log(tokens(s, fid, d), `${Math.abs(d)} ${Math.abs(d) === 1 ? "token" : "tokens"} ${d > 0 ? "added to" : "removed from"} the ${s.families[fid].name} family${reason ? `: ${reason}` : ""}.`, fid, { before: `Tokens: ${s.families[fid].tokens}`, after: `Tokens: ${Math.max(0, s.families[fid].tokens + d)}` }),
  addNote: (fid, text) => (s) => ({ ...s, families: { ...s.families, [fid]: { ...s.families[fid], notes: [{ by: "Tom", when: "Just now", text }, ...s.families[fid].notes] } } }),
  saveFamily: (f) => (s) => log({ ...s, families: { ...s.families, [f.id]: { since: "Term 1 2027", tokens: 0, referredBy: null, notes: [], studentIds: [], parent2: null, ...s.families[f.id], ...f } } }, s.families[f.id] ? `${f.name} family details edited.` : `${f.name} family created. App login emailed.`, f.id),
  saveStudent: (st) => (s) => {
    const isNew = !s.students[st.id];
    const n = { ...s, students: { ...s.students, [st.id]: { att: [], feedback: null, ...s.students[st.id], ...st } } };
    if (isNew) n.families = { ...n.families, [st.familyId]: { ...n.families[st.familyId], studentIds: [...n.families[st.familyId].studentIds, st.id] } };
    return log(n, isNew ? `${st.first} ${st.last} added to the ${s.families[st.familyId].name} family.` : `${st.first} ${st.last}'s details edited.`, st.familyId);
  },
  removeStudent: (id) => (s) => {
    const st = s.students[id], students = { ...s.students };
    delete students[id];
    const fam = s.families[st.familyId];
    return log({
      ...s, students,
      families: fam ? { ...s.families, [fam.id]: { ...fam, studentIds: fam.studentIds.filter((x) => x !== id) } } : s.families,
      classes: s.classes.map((c) => (c.enrolled.includes(id) ? { ...c, enrolled: c.enrolled.filter((x) => x !== id) } : c)),
      waitlist: s.waitlist.filter((w) => w.studentId !== id),
    }, `${st.first} ${st.last} deleted.`, st.familyId);
  },
  deleteFamily: (id) => (s) => {
    const families = { ...s.families }, name = families[id].name;
    delete families[id];
    return log({ ...s, families }, `${name} family deleted.`);
  },
  removeStaff: (id) => (s) => {
    const staff = { ...s.staff }, name = staff[id].name;
    delete staff[id];
    return log({ ...s, staff, classes: s.classes.map((c) => (c.tutors.includes(id) ? { ...c, tutors: c.tutors.filter((t) => t !== id) } : c)) }, `${name} deleted from the team.`);
  },
  saveStaff: (p) => (s) => log({ ...s, staff: { ...s.staff, [p.id]: { ...s.staff[p.id], ...p } } }, s.staff[p.id] ? `${p.name}'s details edited.` : `${p.name} added to the team. Login emailed.`),
  queue: (id, patch) => (s) => mapList(s, "queue", id, patch),
  deleteQueue: (id) => (s) => ({ ...s, queue: s.queue.filter((q) => q.id !== id) }),
  acceptEnrolment: (id) => (s) => {
    const q = s.queue.find((x) => x.id === id), fid = q.family.toLowerCase(), sid = `${fid}-${q.student.toLowerCase()}`;
    let n = { ...s, families: { ...s.families, [fid]: { id: fid, name: q.family, parent: q.carer, phone: q.phone, email: q.email, parent2: null, since: "Term 1 2027", tokens: 0, referredBy: q.referredBy || null, notes: q.notes, studentIds: [sid] } }, students: { ...s.students, [sid]: { id: sid, familyId: fid, first: q.student, last: q.family, year: q.year, subjects: q.subjects, att: [], feedback: null } } };
    q.wants.forEach((w) => (n = mapClass(n, w.classId, (c) => ({ ...c, enrolled: [...c.enrolled, sid] }))));
    const lines = [...q.wants.map((w) => ({ desc: `${q.student}: ${slot(cls(s, w.classId))}`, qty: 7, unit: rateFor(q.year) })), { desc: "First lesson free", qty: 1, unit: -rateFor(q.year) }];
    if (q.discount && q.wants.length > 1) lines.push({ desc: `Second hour discount, ${q.student}`, qty: 7 * (q.wants.length - 1), unit: -10, discount: "second" });
    const no = nextNo(n);
    n = { ...n, invoices: [...n.invoices, { id: `i${no}`, no, familyId: fid, term: "Rest of Term 1 2027", lines, amount: lineSum(lines), status: "unpaid", due: "in 7 days", xero: "synced", note: "", reminders: 0 }], queue: n.queue.map((x) => (x.id === id ? { ...x, status: "accepted" } : x)), referrals: n.referrals.map((r) => (r.family === q.family && !r.familyId ? { ...r, familyId: fid } : r)) };
    return log(n, `${q.student} ${q.family} accepted. App account created, added to every future roll and the family emailed.`, fid);
  },
  referral: (id, patch) => (s) => mapList(s, "referrals", id, patch),
  waitOffer: (id) => (s) => mapList(s, "waitlist", id, { status: "offered", expires: "Friday 19 Feb" }),
  waitRemove: (id) => (s) => mapList(s, "waitlist", id, { status: "removed" }),
  waitPromote: (id) => (s) => {
    const w = s.waitlist.find((x) => x.id === id);
    let n = mapClass(s, w.classId, (c) => ({ ...c, enrolled: [...c.enrolled, w.studentId] }));
    if (w.from) n = mapClass(n, w.from, (c) => ({ ...c, enrolled: c.enrolled.filter((x) => x !== w.studentId) }));
    return log(mapList(n, "waitlist", id, { status: "accepted" }), `${fullName(s.students[w.studentId])} moved off the waitlist into ${slot(cls(s, w.classId))}.`, famOf(s, w.studentId));
  },
  waitAdd: (sid, cid, from, reason) => (s) => log({ ...s, waitlist: [...s.waitlist, { id: `w${s.waitlist.length + 1}`, studentId: sid, classId: cid, from, status: "active", added: "Today", reason }] }, `${fullName(s.students[sid])} joined the waitlist for ${slot(cls(s, cid))}.`, famOf(s, sid)),
  dismiss: (id) => (s) => ({ ...s, dismissed: [...s.dismissed, id] }),
  runSkip: (key) => (s) => ({ ...s, run: { ...s.run, skip: s.run.skip.includes(key) ? s.run.skip.filter((x) => x !== key) : [...s.run.skip, key] } }),
  sendTermRun: () => (s) => log({ ...s, run: { ...s.run, sent: true }, referrals: s.referrals.map((r) => (r.status === "successful" && r.reward === "owed" && !s.run.skip.includes(`ref-${r.by}`) ? { ...r, reward: "applied" } : r)) }, "Term 2 invoices sent to every family."),
  // `which` is "last" for the week just taught, once the roster has moved on to next week.
  payWeek: (which) => (s) => (which === "last" ? { ...s, lastWeek: s.lastWeek && { ...s.lastWeek, paid: true } } : { ...s, weekPaid: true }),
  unpayWeek: (which) => (s) => (which === "last" ? { ...s, lastWeek: s.lastWeek && { ...s.lastWeek, paid: false } } : { ...s, weekPaid: false }),
  remindTokens: () => (s) => s,
  announce: (a) => (s) => ({ ...s, announcements: [{ id: `a${s.announcements.length + 1}`, when: "Just now", opened: 0, archived: false, ...a }, ...s.announcements] }),
  announcement: (id, patch) => (s) => mapList(s, "announcements", id, patch),
  saveEmail: (e) => (s) => (s.emails.some((x) => x.id === e.id) ? mapList(s, "emails", e.id, { ...e, edited: "Just now" }) : { ...s, emails: [{ ...e, edited: "Just now" }, ...s.emails] }),
  // A new draft: empty, or a sent email's layout without its subject and its announcements.
  newEmail: (id, from) => (s) => {
    const src = from && s.emails.find((e) => e.id === from);
    return { ...s, emails: [{ ...(src ? { ...src, subject: "", blocks: src.blocks.filter((b) => b.type !== "announcement") } : {}), id, status: "draft", edited: "Just now", when: undefined, recipients: undefined, delivered: undefined, failed: undefined }, ...s.emails] };
  },
  previewEmail: (e, save = true) => (s) => (save ? local.saveEmail(e)(s) : s),
  testEmail: (e) => (s) => local.saveEmail(e)(s),
  sendEmail: (e) => (s) => log(mapList(local.saveEmail(e)(s), "emails", e.id, { status: "sent", when: "Just now", recipients: Object.keys(s.families).length, delivered: Object.keys(s.families).length }), "Email sent to every parent."),
  deleteEmail: (id) => (s) => ({ ...s, emails: s.emails.filter((e) => e.id !== id) }),
  y11: (id, patch) => (s) => mapList(s, "y11", id, patch),
  survey: (id, patch) => (s) => mapList(s, "survey", id, patch),
  // terms: [{ n, startDate, endDate, weeks }], dates as YYYY-MM-DD.
  addTerms: (year, terms) => (s) => log({ ...s, terms: [...s.terms, ...terms.map((t) => ({ id: `t${year}-${t.n}`, year, n: t.n, start: dayMonth(t.startDate), end: dayMonth(t.endDate), startDate: t.startDate, endDate: t.endDate, weeks: t.weeks, status: "Upcoming", rolls: false }))] }, `${terms.length} ${terms.length === 1 ? "term" : "terms"} created for ${year}.`),
  saveTerm: (t) => (s) => log(mapList(s, "terms", t.id, t), `Term ${t.n} ${t.year} edited.`),
  // These three only matter on live data: the sample centre has no unlinked students or held rolls.
  fixRoll: () => (s) => s,
  linkParent: () => (s) => s,
  unlinkStudent: () => (s) => s,
  createRolls: (id) => (s) => { const t = s.terms.find((x) => x.id === id); return log(mapList(s, "terms", id, { rolls: true }), `Rolls created for Term ${t.n} ${t.year}: ${s.classes.length} classes, ${t.weeks} weeks.`); },
};

// What each action does on the backend, by action name. Empty in the design
// preview, where an action only changes the sample state.
let remotes = {};
export const setRemotes = (map) => { remotes = map; };
// Every action is a function from state to state. When the backend is
// connected the function also carries `remote`, the call that makes it real.
export const A = Object.fromEntries(Object.entries(local).map(([name, make]) => [name, (...args) => {
  const fn = make(...args);
  const more = remotes[name] ? remotes[name](...args) : null;
  return more ? Object.assign(fn, more) : fn;
}]));

export const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

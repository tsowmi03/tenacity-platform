// What needs an admin today, worked out from the one state so that fixing
// something on one screen clears it everywhere.
import { A, DAYS, TODAY, TOMORROW, yearText, attending, cls, coverFor, freePermanent, fullName, leaveOpen, rosterCheck, shiftsOn, slot, wk } from "./store.jsx";
import { money } from "./ui.jsx";

export function tasksFor(s) {
  const out = [];
  s.classes.filter((c) => c.day === TODAY && !wk(s, c.id).missing).forEach((c) => {
    const chk = rosterCheck(s, c);
    const n = attending(s, c);
    if (chk.kind === "over" && !chk.gap && !s.dismissed.includes(`r-${c.id}`)) {
      const who = s.staff[chk.staff].name;
      out.push({ id: `r-${c.id}`, area: "Roster", tone: "amber", tag: "Before 10am", title: `${c.time} has ${n} ${n === 1 ? "student" : "students"} today`, text: `A second tutor isn't needed. ${who} is rostered.`, primary: { label: `Take ${who} off`, run: A.takeOff(c.id, chk.staff), done: `${who} taken off ${c.time}` }, secondary: { label: "Leave as is", run: A.dismiss(`r-${c.id}`) } });
    }
    if (chk.kind === "under") {
      const who = chk.staff && s.staff[chk.staff].name;
      out.push({ id: `u-${c.id}`, area: "Roster", tone: "red", tag: "Short-staffed", title: `${c.time} needs a second tutor`, text: `${n} students are coming and one tutor is rostered.`, primary: who ? { label: `Put ${who} back on`, run: A.putBack(c.id, chk.staff), done: `${who} is back on ${c.time}` } : { label: "Open the roster", go: "/roster" } });
    }
  });
  leaveOpen(s).filter((l) => l.day === TODAY || l.day === TOMORROW).forEach((l) => {
    const who = s.staff[l.staff].name, best = coverFor(s, l)[0], n = shiftsOn(s, l.staff, l.day), day = DAYS.find((d) => d.k === l.day).long;
    out.push({ id: l.id, area: "Roster", tone: "amber", tag: l.day === TODAY ? "Today" : "Tomorrow", title: `${who} is away on ${day}`, text: `${n} ${n === 1 ? "class needs" : "classes need"} cover${l.note ? ` (${l.note.toLowerCase()})` : ""}. ${best ? `${best.name} is free and works ${day}s.` : "Nobody is free that day."}`, primary: best ? { label: `Give ${best.name} the shifts`, run: A.coverLeave(l.id, best.id), done: `${best.name} is covering ${who}. Both told` } : { label: "Open the roster", go: "/roster" }, secondary: best ? { label: "Someone else", go: "/roster" } : null });
  });
  s.queue.filter((q) => q.kind === "lead" && q.emailFailed && q.status === "new").forEach((q) =>
    out.push({ id: q.id, area: "Enquiry", tone: "red", tag: "Not emailed", title: `${q.carer}, ${yearText(q.year)} ${q.asked.join(" and ")}`, text: "The enquiry email failed, so it only exists here. Call this family first.", primary: { label: "Open and call", go: `/new/${q.id}` } }));
  const waiting = s.queue.filter((q) => q.kind === "enrolment" && (q.status === "new" || q.status === "called"));
  if (waiting.length)
    out.push({ id: "enrol", area: "Enrolments", tone: "", tag: "", title: `${waiting.length} ${waiting.length === 1 ? "enrolment" : "enrolments"} to review`, text: waiting.map((q) => `${q.family || q.carer}${q.year ? ` (Year ${q.year})` : ""}`).join(" and ") + ".", primary: { label: "Review", go: `/new/${waiting[0].id}` } });
  const overdue = s.invoices.filter((i) => i.status === "overdue" && !i.nudged);
  if (overdue.length)
    out.push({ id: "overdue", area: "Money", tone: "red", tag: "Overdue", title: `${overdue.length} ${overdue.length === 1 ? "family owes" : "families owe"} ${money(overdue.reduce((n, i) => n + i.amount, 0))}`, text: overdue.map((i) => `${s.families[i.familyId].name} ${i.days} days`).join(", ") + ". The automatic reminders haven't worked.", primary: { label: "Open and call", go: "/money" }, secondary: s.can.remind ? { label: overdue.length === 1 ? "Remind again" : "Remind them all again", run: A.remind(overdue.map((i) => i.id)), done: "Reminders sent by email and app" } : null });
  s.waitlist.filter((w) => w.status === "active" && freePermanent(cls(s, w.classId)) > 0).forEach((w) => {
    const st = s.students[w.studentId];
    out.push({ id: w.id, area: "Waitlist", tone: "", tag: "", title: `A seat opened on ${slot(cls(s, w.classId))}`, text: `${fullName(st)} is first on the waitlist to swap in.`, primary: { label: "Offer the seat", run: A.waitOffer(w.id), done: `Seat offered to the ${st.last} family` } });
  });
  return out;
}

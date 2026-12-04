// The week on screen, as the constants every page reads.
import { configure } from "../store.jsx";
import { termLabel } from "./dates";

/** Point the calendar constants in store.jsx at the real week. */
export function setCalendar(s, me) {
  const c = s.clock, t = c.term, next = c.inTerm ? c.nextTerm : c.term;
  const hours = [...new Map(s.classes.map((x) => [x.hour, { k: x.hour, time: x.time }])).values()].sort((a, b) => a.k - b.k);
  const owners = Object.values(s.staff).filter((p) => p.admin).map((p) => p.name);
  configure({
    days: c.days, hours, today: c.todayKey, tomorrow: c.tomorrowKey, week: c.week || 0,
    cal: {
      label: c.label, month: c.label.split(" ").pop(), year: t ? Number(t.year) : c.now.getFullYear(),
      term: c.inTerm && t ? `Term ${t.termNum}` : "Holidays", termFull: c.inTerm && t ? termLabel(t) : "Holidays", weeks: t ? Number(t.weeksNum) || 10 : 10,
      weekText: c.week && c.weekTerm ? `Term ${c.weekTerm.termNum} · week ${c.week} of ${c.weekTerm.weeksNum}${c.viewingNextWeek ? " (next week)" : ""}` : next ? `School holidays · ${termLabel(next)} starts ${shortStart(next)}` : "School holidays",
      nextTerm: next ? `Term ${next.termNum}` : "next term", nextTermFull: next ? termLabel(next) : "next term", nextWeeks: next ? Number(next.weeksNum) || 10 : 10,
      inTerm: Boolean(c.week), nextWeek: c.viewingNextWeek, tomorrowLabel: tomorrowLabel(c), moneyTerm: c.pastTerm ? termLabel(c.pastTerm) : "", holiday: next ? `${termLabel(next)} starts ${shortStart(next)}.` : "No term is set up after this one. Add next year's terms in Settings.",
      me: me.name, owners: owners.length ? owners.join(" and ") : "Tenacity Tutoring", sample: false,
    },
  });
}
// "Tomorrow", or the day's name when the next class day is further off.
const tomorrowLabel = (c) => { const d = c.days.find((x) => x.k === c.tomorrowKey); return !d || d.n - c.today === 1 ? "Tomorrow" : d.long; };
const shortStart = (t) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", weekday: "long", day: "numeric", month: "long" }).format(new Date(t.startDateIso));

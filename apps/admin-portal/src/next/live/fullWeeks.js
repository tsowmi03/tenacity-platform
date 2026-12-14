// What accepting an enrolment did about weeks that were already full (AWP-28).
//
// A class can have a permanent place free while one week has no seat: a
// one-off booking or a rescheduled lesson holds it. The server leaves that
// week alone and reports it, and this turns the report into a sentence the
// admin can pass on to the family.

const dayFmt = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", weekday: "short", day: "numeric", month: "short" });
// "Wed 2 Dec". Built from the parts so the punctuation is the same in every
// browser.
const day = (iso) => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const part = Object.fromEntries(dayFmt.formatToParts(date).map((p) => [p.type, p.value]));
  return `${part.weekday} ${part.day} ${part.month}`;
};
const listed = (items) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const rows = (value) => (Array.isArray(value) ? value.filter((row) => row && row.classId) : []);

/**
 * One sentence per class that had a full week. `nameOfClass` turns a class id
 * into what the admin calls it ("Wednesday 5pm"). Empty when nothing was
 * skipped, which is every acceptance into a class with room all term.
 */
export function fullWeekLines({ student, skipped, first }, nameOfClass) {
  const who = student || "the student";
  const firstByClass = new Map(rows(first).map((row) => [row.classId, row.date]));
  const byClass = new Map();
  rows(skipped).forEach((row) => byClass.set(row.classId, [...(byClass.get(row.classId) || []), row.date]));
  return [...byClass].map(([classId, dates]) => {
    const name = nameOfClass(classId) || "The class";
    const days = dates.map(day).filter(Boolean);
    const starts = firstByClass.get(classId) ? day(firstByClass.get(classId)) : null;
    const when = days.length ? ` on ${listed(days)}` : ` in ${dates.length === 1 ? "one week" : `${dates.length} weeks`}`;
    return starts
      ? `${name} was already full${when}, so ${who} is not on ${dates.length === 1 ? "that roll" : "those rolls"}. First lesson: ${starts}.`
      : `${name} is already full${when}, so ${who} is on no roll yet. Tell the family before they come.`;
  });
}

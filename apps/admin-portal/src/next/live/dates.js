// Dates for the live portal. Tenacity runs on Sydney time, so "today", the
// week on screen and every label are worked out there, whatever the admin's
// laptop says.

const TZ = "Australia/Sydney";
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MS_DAY = 86400000;

const partsFmt = new Intl.DateTimeFormat("en-AU", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hour12: false, weekday: "long" });

/** The calendar parts of an instant, as a clock in Sydney shows them. */
export function sydney(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const p = Object.fromEntries(partsFmt.formatToParts(date).map((x) => [x.type, x.value]));
  const dow = DAY_NAMES.indexOf(p.weekday);
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), hour: Number(p.hour) % 24, minute: Number(p.minute), dow, key: DAY_KEYS[dow], long: p.weekday };
}

/** A Sydney calendar day as a number of days, so two days can be compared and subtracted. */
export const dayNumber = (value) => { const p = sydney(value); return Math.round(Date.UTC(p.y, p.m - 1, p.d) / MS_DAY); };
export const daysBetween = (from, to = new Date()) => dayNumber(to) - dayNumber(from);
const fromDayNumber = (n) => { const d = new Date(n * MS_DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay() }; };

/** A day number back as a weekday and a date: { k: "tue", long: "Tuesday", d: 16, month: "February" }. */
export const dayParts = (n) => { const p = fromDayNumber(n); return { k: DAY_KEYS[p.dow], long: DAY_NAMES[p.dow], d: p.d, month: MONTHS[p.m - 1] }; };

/** "Tuesday 16 February" */
export const longDate = (value) => { const p = sydney(value); return `${p.long} ${p.d} ${MONTHS[p.m - 1]}`; };
/** "16 Feb", with the year once it is not this one. */
export function shortDate(value, now = new Date()) {
  if (!value) return "";
  const p = sydney(value), n = sydney(now);
  return `${p.d} ${MONTHS[p.m - 1].slice(0, 3)}${p.y === n.y ? "" : ` ${p.y}`}`;
}
/** "Today", "Yesterday", "Monday" inside the last week, then "16 Feb". */
export function relativeDay(value, now = new Date()) {
  if (!value) return "";
  const gap = daysBetween(value, now);
  if (gap === 0) return "Today";
  if (gap === 1) return "Yesterday";
  if (gap > 1 && gap < 7) return sydney(value).long;
  return shortDate(value, now);
}
/** "4:00pm" from an instant. */
export function clock(value) {
  const p = sydney(value);
  return `${p.hour % 12 || 12}:${String(p.minute).padStart(2, "0")}${p.hour < 12 ? "am" : "pm"}`;
}
/** "Yesterday 6:40pm", "16 Feb" */
export function relativeTime(value, now = new Date()) {
  if (!value) return "";
  const gap = daysBetween(value, now);
  return gap < 7 ? `${relativeDay(value, now)} ${clock(value)}` : shortDate(value, now);
}
/** "16:00" -> { hour: 16, time: "4:00pm" }. Half hours keep their half: 16.5. */
export function slotOf(hhmm) {
  const [h, m] = String(hhmm || "0:0").split(":").map(Number);
  return { hour: h + (m || 0) / 60, time: `${h % 12 || 12}:${String(m || 0).padStart(2, "0")}${h < 12 ? "am" : "pm"}` };
}
export const dayKeyOf = (name) => DAY_KEYS[DAY_NAMES.findIndex((d) => d.toLowerCase() === String(name || "").toLowerCase())] || "mon";
export const dayNameOf = (key) => DAY_NAMES[DAY_KEYS.indexOf(key)] || "Monday";

/**
 * Where "now" sits in the school year.
 *
 * `term` is the term running today, or the next one to start when today falls
 * in the holidays (`inTerm` says which). `week` is that term's week number for
 * the week on screen: the current Monday-to-Sunday week, or the one ahead once
 * the last class of this week has finished (`classDays` are the days classes
 * run on, as day keys).
 */
export function clockFor(now, terms, classDays = ["mon", "tue", "wed", "thu"]) {
  const today = dayNumber(now), p = sydney(now);
  const order = classDays.map((k) => DAY_KEYS.indexOf(k)).sort((a, b) => a - b);
  const lastClassDow = order.length ? order[order.length - 1] : 4;
  // Monday of the week on screen. Sunday counts as the end of its week.
  const mondayThisWeek = today - ((p.dow + 6) % 7);
  const pastLastClass = p.dow === 0 || p.dow > lastClassDow;
  const monday = pastLastClass ? mondayThisWeek + 7 : mondayThisWeek;

  const dated = terms.filter((t) => t.startDateIso && t.endDateIso).map((t) => ({ ...t, from: dayNumber(t.startDateIso), to: dayNumber(t.endDateIso) })).sort((a, b) => a.from - b.from);
  const running = dated.find((t) => t.from <= today && today <= t.to);
  const upcoming = dated.find((t) => t.from > today);
  const term = running || upcoming || dated[dated.length - 1] || null;
  // The term the week on screen belongs to (it can be next term's first week).
  const weekTerm = dated.find((t) => t.from <= monday + 6 && monday <= t.to) || null;
  const weekOf = (t, mon) => Math.floor((mon - (t.from - ((fromDayNumber(t.from).dow + 6) % 7))) / 7) + 1;
  const week = weekTerm ? Math.min(Math.max(weekOf(weekTerm, monday), 1), Number(weekTerm.weeksNum) || 10) : null;

  const days = order.map((dow) => {
    const n = monday + ((dow + 6) % 7), c = fromDayNumber(n);
    return { k: DAY_KEYS[dow], short: DAY_NAMES[dow].slice(0, 3), long: DAY_NAMES[dow], date: c.d, month: MONTHS[c.m - 1], n, past: n < today };
  });
  const todayKey = days.find((d) => d.n === today)?.k || null;
  const next = days.find((d) => d.n > today) || null;
  return {
    now: now instanceof Date ? now : new Date(now),
    today, todayKey, tomorrowKey: next ? next.k : null,
    label: longDate(now), hour: p.hour,
    days, monday, viewingNextWeek: pastLastClass,
    term, inTerm: Boolean(running), weekTerm, week,
    // The term whose lessons count as "this term so far": the one running, or the last one to finish.
    pastTerm: running || [...dated].reverse().find((x) => x.to < today) || null,
    nextTerm: running ? dated.find((t) => t.from > running.to) || null : upcoming && term === upcoming ? dated.find((t) => t.from > upcoming.to) || null : null,
  };
}
export const termLabel = (t) => (t ? `Term ${t.termNum} ${t.year}` : "");
export const attendanceId = (term, week) => (term && week ? `${term.id}_W${week}` : null);

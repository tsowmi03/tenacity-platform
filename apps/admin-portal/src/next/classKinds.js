// Who a class is for, how long it runs and what it costs when the admin
// leaves those to the standard. Every one of them can be changed per class.
//
// The `type` codes are the ones the app knows (apps/mobile, adminClassTypes).
// A senior class can cover several courses, as when Standard and Advanced
// share a room: `courses` lists them all and `type` keeps one of them for
// app versions that read a single course.

export const WEEKLY_TYPE = "5-10";

export const COURSES = [
  ["stdmath11", 11, "Maths", "Standard"], ["advmath11", 11, "Maths", "Advanced"], ["ex1math11", 11, "Maths", "Extension 1"],
  ["stdeng11", 11, "English", "Standard"], ["adveng11", 11, "English", "Advanced"], ["ex1eng11", 11, "English", "Extension 1"],
  ["stdmath12", 12, "Maths", "Standard"], ["advmath12", 12, "Maths", "Advanced"], ["ex1math12", 12, "Maths", "Extension 1"], ["ex2math12", 12, "Maths", "Extension 2"],
  ["stdeng12", 12, "English", "Standard"], ["adveng12", 12, "English", "Advanced"], ["ex1eng12", 12, "English", "Extension 1"], ["ex2eng12", 12, "English", "Extension 2"],
].map(([code, year, subject, level]) => ({ code, year, subject, level, chip: `${subject} ${level}` }));

const byCode = Object.fromEntries(COURSES.map((c) => [c.code, c]));
const isExtension = (code) => /^ex[12]/.test(code);

/** "Maths Advanced" for a course code, as a student's subject is shown. Anything else stays as it is. */
export const courseChip = (code) => (byCode[code] ? byCode[code].chip : code);
/** "Maths" for a course code, or null. */
export const courseSubject = (code) => (byCode[code] ? byCode[code].subject : null);
/** Every course a student in this year can take. */
export const coursesForYear = (year) => COURSES.filter((c) => c.year === Number(year)).map((c) => c.code);

/** "Year 11 Maths Advanced" */
export const courseName = (code) => { const c = byCode[code]; return c ? `Year ${c.year} ${c.subject} ${c.level}` : code; };

/**
 * The courses a class covers: its own list, or the one course in its type.
 * None for a weekly class. The list counts only while it includes the type,
 * the same rule as the app's, so a type changed in the app (which doesn't
 * write the list) is never contradicted by it.
 */
export function coursesOf(c) {
  const list = Array.isArray(c && c.courses) ? c.courses.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().toLowerCase()) : [];
  const type = String((c && c.type) || "").trim().toLowerCase();
  if (list.includes(type)) return list;
  return /1[12]/.test(type) ? [type] : [];
}

const andList = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** "Year 11 Maths Standard and Advanced", or each course in full when they differ in year or subject. */
export function coursesText(codes) {
  const known = codes.map((x) => byCode[x]);
  if (known.length && known.every((c) => c && c.year === known[0].year && c.subject === known[0].subject)) {
    return `Year ${known[0].year} ${known[0].subject} ${andList(known.map((c) => c.level))}`;
  }
  return andList(codes.map(courseName));
}

/** The one code kept in `type`: the first Advanced course, otherwise the first course. */
export const primaryType = (codes) => codes.find((x) => /^adv/.test(x)) || codes[0] || WEEKLY_TYPE;

// The standards a new class starts from. Senior groups run two hours with up
// to eight students, or an hour and a half when they are only Extension courses.
export const defaultHours = (codes) => (!codes.length ? 1 : codes.every(isExtension) ? 1.5 : 2);
export const defaultSeats = (codes) => (codes.length ? 8 : 4);
/** A senior lesson's standard price: $130, or $100 when only Extension courses. Null for a weekly class, which is priced by year. */
export const seniorPrice = (codes) => (!codes.length ? null : codes.every(isExtension) ? 100 : 130);

/** The courses on the Year 11 interest form, as class codes. */
export const INTEREST_COURSE_CODES = {
  "Mathematics Standard": "stdmath11", "Mathematics Advanced": "advmath11", "Mathematics Extension 1": "ex1math11",
  "English Standard": "stdeng11", "English Advanced": "adveng11", "English Extension 1": "ex1eng11",
};

// ---------- clock times ----------
const pad = (n) => String(n).padStart(2, "0");
/** "16:30" -> 16.5. Null when it isn't a time. */
export function toHours(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return Number(m[1]) + Number(m[2]) / 60;
}
/** 16.5 -> "16:30", kept within the one day. */
export function toClock(hours) {
  const minutes = Math.min(23 * 60 + 59, Math.max(0, Math.round(hours * 60)));
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}
/** "16:30" -> "4:30pm" */
export function clockText(hhmm) {
  const h = toHours(hhmm);
  if (h === null) return "";
  const whole = Math.floor(h), m = Math.round((h - whole) * 60);
  return `${whole % 12 || 12}:${pad(m)}${whole < 12 ? "am" : "pm"}`;
}
/** 1 -> "1 hour", 1.5 -> "1½ hours", 1.25 -> "1 hour 15 min" */
export function lengthText(hours) {
  const minutes = Math.round(hours * 60), h = Math.floor(minutes / 60), m = minutes % 60;
  if (m === 0) return `${h} hour${h === 1 ? "" : "s"}`;
  if (m === 30 && h > 0) return `${h}½ hours`;
  return h ? `${h} hour${h === 1 ? "" : "s"} ${m} min` : `${m} min`;
}

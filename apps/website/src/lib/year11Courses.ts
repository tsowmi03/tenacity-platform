/**
 * Year 11 courses a family can enrol in on the website.
 *
 * The codes are the class codes the admin portal and the app use: a class's
 * `type` holds one course and a shared class lists every course it covers in
 * `courses`. Standard and Advanced of a subject are taught together, so they
 * share one class. Extension 1 is not offered until it runs.
 */

export const YEAR_11 = "Year 11";

export const YEAR11_SUBJECTS = ["Maths", "English"] as const;
export const YEAR11_LEVELS = ["Standard", "Advanced"] as const;

export type Year11Subject = (typeof YEAR11_SUBJECTS)[number];
export type Year11Level = (typeof YEAR11_LEVELS)[number];

export const YEAR11_COURSES = [
  { code: "stdmath11", subject: "Maths", level: "Standard" },
  { code: "advmath11", subject: "Maths", level: "Advanced" },
  { code: "stdeng11", subject: "English", level: "Standard" },
  { code: "adveng11", subject: "English", level: "Advanced" },
] as const;

export type Year11CourseCode = (typeof YEAR11_COURSES)[number]["code"];

/** One Year 11 lesson: two hours. Shown on the website; invoices use the class's price. */
export const YEAR11_LESSON = { hours: 2, price: 130 } as const;

const course = (code: string) =>
  YEAR11_COURSES.find((option) => option.code === code);

export const isYear11CourseCode = (code: string): code is Year11CourseCode =>
  Boolean(course(code));

/** "Maths Advanced" */
export const year11CourseLabel = (code: string) => {
  const found = course(code);
  return found ? `${found.subject} ${found.level}` : code;
};

export const year11CourseSubject = (code: string) => course(code)?.subject;

/**
 * Adds a course, or takes it away if it is already chosen. A student takes
 * one level of each subject, so choosing Maths Advanced replaces Maths
 * Standard.
 */
export const toggleYear11Course = (list: readonly string[], code: string) => {
  if (list.includes(code)) return list.filter((item) => item !== code);
  const subject = year11CourseSubject(code);
  return [...list.filter((item) => year11CourseSubject(item) !== subject), code];
};

/** True when the courses are Year 11 courses, at most one level per subject. */
export const isValidYear11Choice = (codes: readonly string[]) =>
  codes.length > 0 &&
  codes.every(isYear11CourseCode) &&
  new Set(codes.map(year11CourseSubject)).size === codes.length;

type ClassLike = { type?: unknown; courses?: unknown; y11?: unknown };

/**
 * The Year 11 and 12 courses a class covers: its own list, or the one course
 * in its type. None for a Years 5 to 10 class. The list counts only while it
 * includes the type, the same rule as the admin portal and the app, so a type
 * changed in the app is never contradicted by an old list.
 */
export const classCourses = (cls: ClassLike) => {
  const list = Array.isArray(cls.courses)
    ? cls.courses
        .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
        .map((item) => item.trim().toLowerCase())
    : [];
  const type = typeof cls.type === "string" ? cls.type.trim().toLowerCase() : "";
  if (type && list.includes(type)) return list;
  return /1[12]/.test(type) ? [type] : [];
};

/** A Year 11 or 12 class, which a Years 5 to 10 student never joins. */
export const isSeniorClass = (cls: ClassLike) =>
  cls.y11 === true || classCourses(cls).length > 0;

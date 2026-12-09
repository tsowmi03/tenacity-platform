import {
  classCourses,
  isSeniorClass,
  isValidYear11Choice,
  YEAR_11,
} from "@lib/year11Courses";

type ClassLike = { id: string; type?: unknown; courses?: unknown; y11?: unknown };

// For Year 11, `subjects` holds course codes such as "advmath11": one class
// time per course. For Years 5 to 10 it holds "Maths" and "English".
export const classSlotLimits = (year: string, subjects: readonly string[]) => {
  const combinedPrimary =
    (year === "Year 5" || year === "Year 6") &&
    subjects.length === 2 &&
    subjects.includes("Maths") &&
    subjects.includes("English");

  return { min: combinedPrimary ? 1 : subjects.length, max: subjects.length };
};

/**
 * Whether a class can be offered to this student: a Year 11 class that covers
 * one of their courses, or for Years 5 to 10 a weekly class that isn't a
 * senior one.
 */
export const classSuitsStudent = (
  year: string,
  subjects: readonly string[],
  cls: ClassLike
) => {
  if (year === YEAR_11) {
    return classCourses(cls).some((code) => subjects.includes(code));
  }
  return !isSeniorClass(cls);
};

export const hasValidClassSelection = (
  year: string,
  subjects: readonly string[],
  classes: readonly ClassLike[]
) => {
  const { min, max } = classSlotLimits(year, subjects);
  const counted =
    subjects.length > 0 &&
    classes.length >= min &&
    classes.length <= max &&
    new Set(classes.map((slot) => slot.id)).size === classes.length;
  if (!counted) return false;
  if (year !== YEAR_11) return classes.every((cls) => !isSeniorClass(cls));
  // Every course has a class that covers it.
  return (
    isValidYear11Choice(subjects) &&
    subjects.every((code) => classes.some((cls) => classCourses(cls).includes(code))) &&
    classes.every((cls) => classSuitsStudent(year, subjects, cls))
  );
};

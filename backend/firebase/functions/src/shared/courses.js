"use strict";

// Year 11 and 12 courses as the class codes the portal, the app and the
// website use. A senior student's `subjects` holds these instead of "Maths"
// and "English", and a parent reads them by name.
const COURSE_NAMES = {
  stdmath11: "Maths Standard", advmath11: "Maths Advanced", ex1math11: "Maths Extension 1",
  stdeng11: "English Standard", adveng11: "English Advanced", ex1eng11: "English Extension 1",
  stdmath12: "Maths Standard", advmath12: "Maths Advanced", ex1math12: "Maths Extension 1",
  ex2math12: "Maths Extension 2", stdeng12: "English Standard", adveng12: "English Advanced",
  ex1eng12: "English Extension 1", ex2eng12: "English Extension 2",
};

const COURSE_CODES = Object.keys(COURSE_NAMES);

module.exports = { COURSE_CODES, COURSE_NAMES };

"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { subjectsText } = require("../../src/enrolments/acceptEnrolment");

describe("the subjects in the enrolment accepted email", () => {
  it("names Year 11 courses and keeps plain subjects", () => {
    assert.equal(subjectsText(["advmath11", "stdeng11"]), "Maths Advanced, English Standard");
    assert.equal(subjectsText(["Maths", "English"]), "Maths, English");
    assert.equal(subjectsText(["", "ADVENG11"]), "English Advanced");
  });
});

describe("a senior student's subjects", () => {
  const { validateCreateStudentInput, validateUpdateStudentInput } = require("../../src/students/studentSchemas");

  it("accepts Year 11 course codes when a student is created or edited", () => {
    const made = validateCreateStudentInput({ firstName: "A", lastName: "B", grade: "Year 11", subjects: ["advmath11", "stdeng11"] });
    assert.deepEqual(made.subjects, ["advmath11", "stdeng11"]);
    assert.deepEqual(validateUpdateStudentInput({ subjects: ["adveng11"] }).subjects, ["adveng11"]);
  });

  it("still refuses anything else", () => {
    assert.throws(() => validateUpdateStudentInput({ subjects: ["Physics"] }));
    assert.throws(() => validateUpdateStudentInput({ subjects: ["advmath13"] }));
  });
});

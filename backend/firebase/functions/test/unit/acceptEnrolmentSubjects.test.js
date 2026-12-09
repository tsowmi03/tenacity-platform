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

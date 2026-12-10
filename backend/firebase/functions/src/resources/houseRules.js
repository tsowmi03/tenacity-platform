"use strict";

// RES-158. What Tenacity does on purpose in a printed resource. A reader who
// does not know these reports them as faults: the RES-113 grader marked the
// plan for a long English answer as a missing essay in three booklets
// (RES-156). The booklet editor (bookletEditor.js) and the quality
// benchmark's grader (scripts/qualityBenchmark/rubric.js) are both given this
// text, so a rule is written once and the two cannot drift apart.

const PLAN_MARKS = 6;
// RES-160. Years 5 and 6 are not taught the term.
const NO_ETA_UP_TO_YEAR = 6;

const ENGLISH_ANSWER_MODES = Object.freeze({
  none: "No answers (questions only)",
  answers: "Marking guide, for students: guidance on how to answer each question, deliberately without the answers",
  worked: `Model answers. A question or part worth ${PLAN_MARKS} marks or fewer gets a full model response in prose. One worth more than ${PLAN_MARKS} marks (an extended response) deliberately gets a dot-point plan instead of prose: for analytical writing a thesis, each body paragraph's thesis, its evidence lines (quotation, technique, analysis), a link and a conclusion; for a student's own narrative, creative or discursive writing a central idea, then each scene or section, then the ending. Judge such a plan on whether it is specific, accurate and complete for the marks, and never mark it down for not being a written essay. In these essays the introduction is the thesis followed by each paragraph's thesis, and the conclusion is the introduction condensed, so a plan with those lines has modelled both`,
});

const MATHS_ANSWER_MODES = Object.freeze({
  none: "No answers (questions only)",
  answers: "Answers only (final answers)",
  worked: "Answers with working out",
});

const ANSWER_MODE_TEXT = Object.freeze({ maths: MATHS_ANSWER_MODES, english: ENGLISH_ANSWER_MODES });

/** What the answer mode a tutor chose means, as the portal labels it. */
function answerModeText({ subject, answerMode }) {
  return ANSWER_MODE_TEXT[subject]?.[answerMode] || String(answerMode || "none");
}

/**
 * The deliberate rules that apply to one resource, as lines of a prompt.
 * `subject`, `year` and `resourceType` narrow the list to what can occur.
 */
function houseRules({ subject, year, resourceType } = {}) {
  const english = subject === "english";
  const rules = [
    "The student's name in the header, name field and footers is filled in by design. A placeholder name is not a fault.",
    "Tutors print in black and white. A diagram or image in greys is correct. A question that can only be answered by seeing a colour is a fault.",
    "A text or image quoted from a named source is reprinted exactly as the source has it. Old spelling, punctuation and line breaks in it are the author's, not errors. Its questions may be at fault; its wording is not.",
    "When marks are not shown, no question, answer or guide entry prints a mark allocation. A printed allocation there is a fault; a missing one is not.",
  ];
  if (!english) {
    rules.push(
      "A question that asks the student to sketch, draw, plot or complete a graph or diagram deliberately shows a blank grid or an unfinished figure. That is not a missing diagram.",
      "A diagram taken from a textbook may look scanned. Judge whether it is legible and agrees with its question, not whether it matches the drawn ones.",
    );
  }
  if (english) {
    rules.push(
      `A marking guide (the "answers" mode) is written for students: it says how to approach each question and what a strong response has, and deliberately does not give the answers. Giving an answer away there is a fault.`,
      `A model answer for a question worth more than ${PLAN_MARKS} marks is deliberately a dot-point plan, not prose. Judge the plan on whether it is specific, accurate and complete.`,
      "Thesis, ETA (evidence, technique, analysis) and TETAL belong to analytical writing only. A narrative, creative or discursive task planned or marked with them is a fault.",
    );
    if (Number(year) <= NO_ETA_UP_TO_YEAR) {
      rules.push(`Years 5 and 6 are not taught the terms "ETA" or "TETAL". A Year ${year} resource that prints either is at fault: it should say the same thing in plain words (a quotation, the technique in it, and what the technique does).`);
    } else {
      rules.push(`From Year ${NO_ETA_UP_TO_YEAR + 1}, students know "ETA" and "TETAL" from class. Using them unexplained is correct.`);
    }
  }
  if (resourceType === "essay-scaffold") rules.push("An essay scaffold is a planning template. It has no model answers and no questions to answer, by design.");
  if (resourceType === "study-guide") rules.push("A study guide teaches and summarises. It has no practice questions or answer section unless the tutor asked for them.");
  if (resourceType === "diagnostic-test") rules.push("A diagnostic test names the sub-topic above each question so the tutor can see what a wrong answer points to.");
  return rules;
}

module.exports = { ANSWER_MODE_TEXT, NO_ETA_UP_TO_YEAR, PLAN_MARKS, answerModeText, houseRules };

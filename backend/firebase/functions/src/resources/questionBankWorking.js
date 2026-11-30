"use strict";

// RES-137. A bank question's answer is checked by an independent solve, but
// the worked solution printed with it was not. The RES-136 live test
// (2026-12-01) printed:
//   - the right answer (90°) under working that argued with itself ("check the
//     segment used", "Correct step:") and ended at a different result,
//   - the answer "Finish at B2 (hexagon)... see working" on a paper that
//     prints no working,
//   - the answer "(a) Oval at G4? No: the oval is at G5. (a) Circle... see
//     working: (a) the shape is the octagon-like circle at F4? Final:".
// So before a bank question is used, its answer must stand on its own and its
// working must reach that answer in one clean pass. Working that fails is
// replaced by another solve's working, or the crop is not used.

const WORKING_EFFORT = "low";

const WORKING_PROBLEMS = Object.freeze([
  "contradicts_answer",   // the working ends at a different result from the answer
  "self_correcting",      // it changes its mind, restarts or comments on its own mistakes
  "incomplete",           // it trails off, skips to the answer or leaves a part unanswered
  "different_question",   // it solves something other than the question asked
]);

const WORKING_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["ok", "problems", "note"],
  properties: {
    ok: { type: "boolean" },
    problems: { type: "array", items: { type: "string", enum: [...WORKING_PROBLEMS] } },
    note: { type: "string" },
  },
});

// Text only: no diagram, and nothing to solve. Whether the answer is right is
// settled by the answer checks; this reads the working as a student would.
function workingPrompt({ stem, options, answer, working }) {
  return `This worked solution will be printed for a student under the question and answer below. Read it as the student would. Don't solve the question yourself and don't judge whether the answer is right.

Question: ${stem}${options?.length ? `\nOptions: ${options.join(" | ")}` : ""}

Answer: ${answer}

Worked solution: ${working}

It is fit to print only if all of these hold:
- Its final result is the answer given, for every part of the question.
- It goes from start to finish in one pass: it never changes its mind, restarts, tries an alternative or remarks on its own mistakes.
- It is complete: it doesn't trail off, and every part of the question is worked.
- It works this question, not another one.

List each problem found (none if it is fit to print) and give a one-sentence note.`;
}

/**
 * The verdict from a working check's parsed output. Anything malformed counts
 * as fit to print: a flaky check never costs a good question, and the wording
 * screen below has already run.
 */
function readWorking(out) {
  if (!out || typeof out.ok !== "boolean") return { ok: true, problems: [], note: "working check unavailable" };
  const problems = Array.isArray(out.problems) ? out.problems.filter((p) => WORKING_PROBLEMS.includes(p)) : [];
  return { ok: out.ok && problems.length === 0, problems, note: String(out.note || "").slice(0, 200) };
}

// Phrases of a solver thinking aloud. Seen in working that reached print.
const UNSETTLED = /\b(?:no,? wait\b|wait[,:]|let me (?:re-?)?(?:check|try|think)\b|correct step\b|check the \w+ used\b|hm+\b|oops\b|scratch that\b|instead:|that(?:'s| is) (?:wrong|incorrect|not right)\b|i made an? (?:error|mistake)\b|try again\b|not a fixed value\b)/i;

/** Working that plainly changes its mind, without asking a model. */
function workingLooksUnsettled(working) {
  return typeof working === "string" && UNSETTLED.test(working);
}

// An answer that points at something else instead of giving the answer.
const ELSEWHERE = /\b(see|refer to|shown in|as in|given in) (the )?(working|worked solution|solution|steps)( out)?\b|\b(see|as) (above|below)\b/i;

// An answer that asks itself a question and answers it, or stops at "Final:".
const SECOND_THOUGHTS = /\?\s*(?:no|yes|not quite)\b|\bfinal(?: answer)?:\s*$/i;

/**
 * An answer line that is not a plain statement of the answer: it leans on
 * working it may be printed without, or it is the solver thinking aloud.
 */
function answerRefersElsewhere(answer) {
  return typeof answer === "string" && (ELSEWHERE.test(answer) || UNSETTLED.test(answer) || SECOND_THOUGHTS.test(answer.trim()));
}

module.exports = { WORKING_EFFORT, WORKING_PROBLEMS, WORKING_SCHEMA, answerRefersElsewhere, readWorking, workingLooksUnsettled, workingPrompt };

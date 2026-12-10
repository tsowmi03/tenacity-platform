"use strict";

// RES-115. Before a textbook crop is printed beside its (often rewritten)
// question, one cheap look at the crop and the final question text checks
// that they belong together. The RES-113 baseline printed:
//   - a question asking for "b" beside a triangle labelled "y" with only one
//     side given (unsolvable),
//   - a T-shape with a length missing, so the answer assumed symmetry,
//   - a different triangle from the one the question described,
//   - "sketch the graph" beside the finished graph,
//   - a stray textbook fragment ("C y = −2x − 1") in place of a diagram.
// A crop that fails is not used: the slot tries another, then keeps the
// generated question and its drawn diagram.
//
// RES-138. After RES-136 this check was the main reason a diagram was drawn:
// it rejected 24 of 62 crops in two live runs (2026-12-01). Sorted by eye,
// about a third were too strict, and the rules below say what they meant:
//   - "the answer is shown" was given for anything a student could read off
//     the diagram, which is the task (a point found from a grid, a segment's
//     domain, a tangent that is drawn but whose equation is not printed);
//   - "a value is missing" for two angles in a semicircle, which need none;
//   - "labels differ" because the curve was not labelled y = f(x), when the
//     question gives f(x) itself, or for a point the question defines;
//   - "extra labels" for the other angles of the same triangle.
// The rest were right: the question asked for coordinates the graph prints
// (the writer is now told not to, in questionBankFill), or the crop carried
// stray text, an empty answer box or a clutter of lines for another question.

const FIT_EFFORT = "low";

const FIT_PROBLEMS = Object.freeze([
  "labels_differ",      // the question says a point, side or angle is on the crop, which labels it differently or not at all
  "value_missing",      // a value needed to answer can't be had from the crop, the question or a fact they state
  "different_figure",   // the crop shows a different shape, scenario or numbers from the question
  "answer_shown",       // the crop prints the very thing asked for, or already shows what is to be sketched
  "extra_labels",       // cluttered with markings for another question (an angle θ on a Pythagoras question)
  "other_content",      // other questions, answer options, answer boxes or text from the page are in the crop
  "no_diagram",         // the crop is a text fragment or blank, not a diagram
  // RES-138: a question printed with its writer's second thoughts in it
  // ("Find ∠BCA and ∠ACD' is not needed. Find ∠BCA, and then...", live test).
  "question_unfinished",
  // RES-154: a part swapped for a textbook question, printed under a stem it
  // contradicts (a die-and-coin stem over a part about three coins, m09 Q7).
  "stem_conflict",
]);

const FIT_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["fits", "problems", "note"],
  properties: {
    fits: { type: "boolean" },
    problems: { type: "array", items: { type: "string", enum: [...FIT_PROBLEMS] } },
    note: { type: "string" },
  },
});

function fitPrompt({ stem, options, sharedStem }) {
  const shared = String(sharedStem || "").trim();
  const sharedRule = shared
    ? `\n- The question is one part of a larger question, printed under this stem, which all its parts share: "${shared}". It must read correctly there. It does not contradict the stem's scenario or numbers (a stem about a die and a coin over a part about three coins does), and it follows what the stem tells every part to do: what to find, the units, the rounding. A stem that only introduces the parts ("Answer each part.") conflicts with nothing.`
    : "";
  return `This diagram will be printed beside the question below in a student's worksheet. Check whether they belong together. Don't solve the question.

Question: ${stem}${options?.length ? `\nOptions: ${options.join(" | ")}` : ""}

It fits only if all of these hold:
- Labels: every point, side, angle or variable the question says is on the diagram appears there with the same letter or label. A name the question introduces itself does not have to be printed: a function it gives by its formula, or a point it defines in words ("the tangents meet at P").
- Values: a student has what they need. Each length, angle or value is on the diagram, in the question, can be read from a scale or grid, or follows from a fact the question or diagram states (a diameter gives a right angle). A value is not missing only because no numbers are printed.
- The diagram shows the same figure, scenario and numbers as the question.
- The answer is not printed. The diagram must not print the very thing asked for: the coordinates of the point to be found, the size of the angle to be found, the equation to be found. If the question asks the student to sketch, draw or plot something, the diagram must not already show it. Reading a value off a scale or grid, counting, or working from a line or tangent that is drawn but whose equation is not printed is the task, not the answer.
- The diagram is not cluttered with markings for another question: several lines, shapes or labels the question never uses, enough to leave a student unsure what to look at (for example an angle θ and a 38° on a question that only uses side lengths). Other labelled parts of the same figure are fine: the other angles of the triangle, a second line on the same graph, the scale on the axes.
- The diagram has nothing else from the page: no other questions, answer options, instructions, empty answer boxes or stray text.
- It is a diagram, not a fragment of text.
- The question reads as finished: no notes to self, corrections, abandoned or repeated instructions, or other leftover drafting.${sharedRule}

List each problem found (none if it fits) and give a one-sentence note.`;
}

/**
 * The verdict from a fit check's parsed output. Anything malformed counts as
 * a fit, so a flaky check never costs a good crop; a missing check is not a
 * reason to drop one.
 */
function readFit(out) {
  if (!out || typeof out.fits !== "boolean") return { fits: true, problems: [], note: "fit check unavailable" };
  const problems = Array.isArray(out.problems) ? out.problems.filter((p) => FIT_PROBLEMS.includes(p)) : [];
  // A "fits" with problems listed is treated as not fitting: the problems are
  // the specific claim, "fits" the summary.
  return { fits: out.fits && problems.length === 0, problems, note: String(out.note || "").slice(0, 200) };
}

module.exports = { FIT_EFFORT, FIT_PROBLEMS, FIT_SCHEMA, fitPrompt, readFit };

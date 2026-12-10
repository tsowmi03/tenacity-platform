"use strict";

// RES-159. A look at each drawn diagram beside its question, before the
// booklet is built.
//
// A drawn diagram was checked for whether it could be drawn (its values are
// valid, its labels fit) and never for whether the picture agrees with the
// question. The RES-113 benchmark kept finding the gap: an angle marked 70°
// drawn as a right angle on a parallel-lines worksheet, a triangle whose
// labelled sides belonged to another question, a graph that already showed
// the line the student was asked to draw. Diagrams were its lowest-scoring
// criterion (3.5 of 5 on 10 Dec 2026).
//
// The same look has been given to textbook crops since RES-115
// (questionBankFit.js). A drawn diagram that fails it goes to the diagram
// repair with the reason, and from there to the usual fallbacks.

const LOOK_STAGE_ID = "diagram.look.v1";
const LOOK_EFFORT = "low";
const LOOK_MAX_TOKENS = 1500;
// Diagrams looked at for one resource. A booklet with more is looked at up
// to here; the booklet editor reads the rest.
const MAX_LOOKS = 40;

const LOOK_PROBLEMS = Object.freeze([
  "contradicts",        // a length, angle, count, label or coordinate in the picture disagrees with the question
  "misdrawn",           // drawn so far from its own stated values that it misleads
  "answer_shown",       // the picture prints or shows the thing the student is asked to find or draw
  "feature_missing",    // the question refers to a marked angle, labelled point, side or shaded region the picture does not have
  "different_figure",   // a different shape or situation from the one the question describes
  "unreadable",         // labels overlap, run off the edge or sit where they cannot be told apart
]);

const LOOK_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["agrees", "problems", "note"],
  properties: {
    agrees: { type: "boolean" },
    problems: { type: "array", items: { type: "string", enum: [...LOOK_PROBLEMS] } },
    note: { type: "string" },
  },
});

// The provider client refuses a request with no system prompt. Without this
// every look failed before it was sent, and (being optional) failed quietly.
const LOOK_SYSTEM_PROMPT = "You check diagrams drawn for school maths and English resources. You are shown one diagram as a picture, with the question it will be printed beside, and you say whether the picture agrees with the question. Judge only what you can see in the picture.";

function lookPrompt({ job, question, marks }) {
  return `This diagram was drawn for the question below and will be printed beside it in a Year ${job?.year || "?"} ${job?.subject || ""} resource. Look at the picture and decide whether a student reading the two together would find them in agreement. Don't solve the question.

Question${marks ? ` (${marks} marks)` : ""}: ${question || "(no question text)"}

A "Diagram brief" after the question is never printed: it lists what the picture must show because the question does not repeat it.

It agrees only if all of these hold:
- Every value, label, angle, length, count and coordinate in the picture matches the question and its brief. Nothing the question states is contradicted.
- Every feature the question refers to is there: the marked angle, the labelled point or side, the shaded region, the axis or scale it reads from.
- The picture is drawn like its values. A diagram need not be to scale, but it must not mislead: an angle labelled 70° is not drawn as a right angle or as an obtuse angle, lines called parallel do not visibly converge, a side labelled as the longest is not drawn the shortest, a point is plotted where its coordinates say.
- The thing the student must find or draw is not shown: not its value, and not the finished graph or figure when the question says sketch, draw, plot or complete.
- It is the figure the question describes, not another shape or situation.
- A student can read it: no label lies on top of another, runs off the edge or sits where it could belong to two things.

Accept a diagram that is plainer than you would have drawn it, leaves out decoration, or differs only in style, size or position on the page. Reject it only for something a student would be misled or stopped by.

List each problem found (none if it agrees) and give a one-sentence note that names the value or feature at fault.`;
}

/**
 * The verdict from a look's parsed output. Anything malformed counts as
 * agreeing, so a flaky look never costs a good diagram.
 */
function readLook(out) {
  if (!out || typeof out.agrees !== "boolean") return { agrees: true, problems: [], note: "diagram look unavailable" };
  const problems = Array.isArray(out.problems) ? out.problems.filter((problem) => LOOK_PROBLEMS.includes(problem)) : [];
  return { agrees: out.agrees && problems.length === 0, problems, note: String(out.note || "").replace(/\s+/g, " ").trim().slice(0, 300) };
}

/**
 * One look at a rendered diagram. Returns { agrees, problems, note }. Throws
 * when the call fails; the caller treats that as no verdict.
 */
async function lookAtDiagram({ job, png, question, marks, callAi, model, signal }) {
  if (!Buffer.isBuffer(png) || !png.length) throw new TypeError("lookAtDiagram requires the rendered diagram");
  const { parsed } = await callAi({
    model,
    maxTokens: LOOK_MAX_TOKENS,
    effort: LOOK_EFFORT,
    systemPrompt: LOOK_SYSTEM_PROMPT,
    // Sent the way the question bank sends a textbook diagram.
    userMessage: [
      { type: "image", source: { type: "base64", media_type: "image/png", data: png.toString("base64") } },
      { type: "text", text: lookPrompt({ job, question, marks }) },
    ],
    responseSchema: LOOK_SCHEMA,
    signal,
    stageId: LOOK_STAGE_ID,
    stageLabel: "Checking a diagram against its question",
    progressPhase: "diagrams",
    mathBearing: true,
    // Independent of every other diagram's look: they run side by side, each
    // saved as it finishes, and one that fails costs nothing but its verdict.
    bestEffort: true,
    concurrent: true,
  });
  return readLook(parsed);
}

module.exports = { LOOK_PROBLEMS, LOOK_SCHEMA, LOOK_STAGE_ID, MAX_LOOKS, lookAtDiagram, lookPrompt, readLook };

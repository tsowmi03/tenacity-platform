"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { DIAGRAM_DISAGREES, questionRefOf, redrawDiagrams, repairDiagrams } = require("../../src/resources/diagramRepair");
const { repairNotes } = require("../../src/resources/bookletEditor");
const { LOOK_STAGE_ID, MAX_LOOKS, lookAtDiagram, lookPrompt, readLook } = require("../../src/resources/diagramLook");
const { PLAIN_WORDS_RIDER, englishGuidanceFor } = require("../../src/resources/englishGuidance");
const { buildSystemPrompt } = require("../../src/resources/promptBuilder");

const job = { jobId: "job-159", year: 7, subject: "maths" };
const PNG = Buffer.from("89504e470d0a1a0a", "hex");

const RECTANGLE = Object.freeze({ type: "rectangle", dimensions: { width: 8, height: 4 }, unit: "cm", dimensionLabels: { width: "x" } });
const OTHER_RECTANGLE = Object.freeze({ type: "rectangle", dimensions: { width: 8, height: 4 }, unit: "cm", dimensionLabels: { width: "w" } });

function worksheet(diagrams = [RECTANGLE]) {
  return {
    title: "Measurement",
    questions: diagrams.map((diagram, index) => ({
      number: index + 1,
      stem: `The rectangle has an area of 32 cm². Find the width x. (${index + 1})`,
      marks: 3,
      diagram: { ...diagram },
      diagramRequired: true,
      parts: null,
    })),
  };
}

/** Answers the repair and the written check, told apart by their prompts. */
function model({ repairs = [], verdicts = [] } = {}) {
  const calls = [];
  const callAi = async ({ systemPrompt }) => {
    const kind = systemPrompt.startsWith("You are repairing") ? "repair" : "judge";
    calls.push(kind);
    const next = kind === "repair" ? repairs.shift() : verdicts.shift();
    if (next === undefined) throw new Error(`no ${kind} answer left`);
    return { parsed: kind === "repair" ? { diagram: next } : next };
  };
  return { callAi, calls };
}
const faithful = { faithful: true, reason: "matches" };
const run = (parsed, { callAi }, look) => repairDiagrams({ job, parsed, callAi, model: "m", look });

describe("a look at a drawn diagram beside its question (RES-159)", () => {
  // Found on 11 December 2026 by tracing a real booklet: with no system
  // prompt the provider client refused every look before sending it, and an
  // optional step that fails says nothing. A fake callAi cannot see that.
  it("is a request the provider client accepts and sends", async () => {
    const { callAiForResource } = require("../../src/resources/aiClient");
    const sent = [];
    const client = () => ({ messages: { create: async (body) => {
      sent.push(body);
      return { id: "r1", model: body.model, stop_reason: "end_turn", usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: "text", text: JSON.stringify({ agrees: false, problems: ["contradicts"], note: "The angle is drawn as 90°." }) }] };
    } } });
    const verdict = await lookAtDiagram({
      job, png: PNG, question: "Find x.", marks: 1, model: "claude-opus-5-5",
      callAi: ({ stageId: _id, stageLabel: _label, bestEffort: _b, concurrent: _c, progressPhase: _p, ...request }) => callAiForResource({ ...request, anthropicApiKey: "test-key", createAnthropicClient: client }),
    });
    assert.deepEqual(verdict, { agrees: false, problems: ["contradicts"], note: "The angle is drawn as 90°." });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].messages[0].content[0].type, "image");
    assert.ok(JSON.stringify(sent[0].system).includes("diagram"));
  });

  it("shows the model the picture and the question, as an optional step run beside the others", async () => {
    let seen;
    const verdict = await lookAtDiagram({
      job, png: PNG, question: "Find x.\nDiagram brief: a rectangle 8 by 4", marks: 2, model: "m",
      callAi: async (request) => { seen = request; return { parsed: { agrees: false, problems: ["misdrawn", "made up"], note: "  The 70° angle\nis drawn as a right angle. " } }; },
    });
    assert.deepEqual(verdict, { agrees: false, problems: ["misdrawn"], note: "The 70° angle is drawn as a right angle." });
    assert.equal(seen.stageId, LOOK_STAGE_ID);
    assert.equal(seen.bestEffort, true);
    assert.equal(seen.concurrent, true);
    assert.equal(seen.userMessage[0].type, "image");
    assert.equal(seen.userMessage[0].source.data, PNG.toString("base64"));
    assert.match(seen.userMessage[1].text, /Year 7 maths/);
    assert.match(seen.userMessage[1].text, /Question \(2 marks\): Find x\./);
    await assert.rejects(lookAtDiagram({ job, png: null, question: "q", callAi: async () => ({}) }), TypeError);
  });

  it("tells the model what misleads and what is only plain", () => {
    const text = lookPrompt({ job, question: "Find the value of x.", marks: null });
    assert.match(text, /an angle labelled 70° is not drawn as a right angle/);
    assert.match(text, /The thing the student must find or draw is not shown/);
    assert.match(text, /Accept a diagram that is plainer than you would have drawn it/);
  });

  it("counts a verdict it cannot read as agreeing, and one with problems listed as not", () => {
    assert.equal(readLook(null).agrees, true);
    assert.equal(readLook({ agrees: "yes" }).agrees, true);
    assert.equal(readLook({ agrees: true, problems: ["contradicts"], note: "" }).agrees, false);
    assert.deepEqual(readLook({ agrees: true, problems: [], note: "fine" }), { agrees: true, problems: [], note: "fine" });
  });
});

describe("the diagram pass, with the look", () => {
  it("leaves a diagram that agrees with its question alone", async () => {
    const parsed = worksheet();
    const looks = [];
    const result = await run(parsed, model(), async (args) => { looks.push(args); return { agrees: true, problems: [], note: "" }; });
    assert.equal(result.changed, false);
    assert.deepEqual(parsed.questions[0].diagram, RECTANGLE);
    assert.equal(looks.length, 1);
    assert.ok(Buffer.isBuffer(looks[0].png) && looks[0].png.length > 100);
    assert.match(looks[0].question, /Find the width x/);
    assert.equal(looks[0].marks, 3);
    assert.deepEqual([result.summary.looked, result.summary.disagreed, result.summary.attempted], [1, 0, 0]);
  });

  it("sends one that disagrees to the repair with what the look saw, and looks at the replacement too", async () => {
    const parsed = worksheet();
    const ai = model({ repairs: [OTHER_RECTANGLE], verdicts: [faithful] });
    const notes = [{ agrees: false, problems: ["contradicts"], note: "The width is labelled y, the question asks for x." }, { agrees: true, problems: [], note: "" }];
    const result = await run(parsed, ai, async () => notes.shift());
    assert.deepEqual(parsed.questions[0].diagram, OTHER_RECTANGLE);
    assert.deepEqual(ai.calls, ["repair", "judge"]);
    assert.equal(result.summary.repaired, 1);
    assert.equal(result.summary.disagreed, 1);
    assert.match(result.summary.attempts[0].trail[0].outcome, /detected/);
    assert.equal(notes.length, 0);
  });

  it("turns down a replacement the look also disagrees with, and leaves the diagram out when none passes", async () => {
    const parsed = worksheet();
    const ai = model({ repairs: [OTHER_RECTANGLE, OTHER_RECTANGLE, OTHER_RECTANGLE, OTHER_RECTANGLE], verdicts: [faithful, faithful, faithful, faithful] });
    const result = await run(parsed, ai, async () => ({ agrees: false, problems: ["misdrawn"], note: "Still wrong." }));
    assert.equal(parsed.questions[0].diagram, null);
    assert.equal(result.summary.omitted, 1);
    assert.equal(result.omissions[0].required, true);
    assert.match(result.omissions[0].detail, /As drawn, Still wrong\./);
  });

  it("lets a diagram stand when its look fails, and passes on a signal that stops the job", async () => {
    const parsed = worksheet();
    const result = await run(parsed, model(), async () => { throw new Error("overloaded"); });
    assert.equal(result.changed, false);
    assert.deepEqual(parsed.questions[0].diagram, RECTANGLE);
    const stop = Object.assign(new Error("Continuing from saved progress"), { resourceControl: true, code: "RESOURCE_STAGE_YIELD" });
    await assert.rejects(run(worksheet(), model(), async () => { throw stop; }), { code: "RESOURCE_STAGE_YIELD" });
  });

  it("does not look at a textbook crop or a table, looks at no more than its limit, and not at all unless asked", async () => {
    const parsed = worksheet([RECTANGLE, { type: "source-image", image: PNG, width: 10, height: 10 }]);
    let looks = 0;
    await repairDiagrams({ job, parsed, callAi: model().callAi, model: "m", look: async () => { looks += 1; return { agrees: true }; }, verify: async () => {} });
    assert.equal(looks, 1);
    looks = 0;
    await repairDiagrams({ job, parsed: worksheet(Array.from({ length: MAX_LOOKS + 3 }, () => RECTANGLE)), callAi: model().callAi, model: "m", look: async () => { looks += 1; return { agrees: true }; } });
    assert.equal(looks, MAX_LOOKS);
    const plain = await repairDiagrams({ job, parsed: worksheet(), callAi: model().callAi, model: "m" });
    assert.equal(plain.summary.looked, undefined);
    assert.equal(DIAGRAM_DISAGREES, "DIAGRAM_DISAGREES");
  });
});

describe("redrawing a diagram the booklet editor faults (RES-158)", () => {
  const note = (question, problem = "The marked angle is drawn as a right angle.", kind = "diagram_mismatch") => ({ kind, severity: "major", question, problem, fix: "Draw it at 70°." });
  const agrees = async () => ({ agrees: true, problems: [], note: "" });

  it("reads the question a note names", () => {
    assert.deepEqual(questionRefOf("9"), { number: 9, part: null });
    assert.deepEqual(questionRefOf("Question 3(b)"), { number: 3, part: "b" });
    assert.deepEqual(questionRefOf("Q12a"), { number: 12, part: "a" });
    assert.deepEqual(questionRefOf("9 and 10"), { number: 9, part: null });
    assert.equal(questionRefOf("the booklet"), null);
  });

  it("draws the diagram again from what the editor said, and keeps one that passes every check", async () => {
    const parsed = worksheet([RECTANGLE, RECTANGLE]);
    const asked = [];
    const callAi = async (request) => {
      asked.push(request);
      return request.systemPrompt.startsWith("You are repairing") ? { parsed: { diagram: OTHER_RECTANGLE } } : { parsed: faithful };
    };
    const result = await redrawDiagrams({ job, parsed, notes: [note("2"), note("2", "The width is unlabelled.", "diagram_missing")], callAi, model: "m", look: agrees });
    assert.deepEqual(result, { changed: true, redrawn: ["Question 2"], left: [] });
    assert.deepEqual(parsed.questions[1].diagram, OTHER_RECTANGLE);
    assert.deepEqual(parsed.questions[0].diagram, RECTANGLE);
    assert.equal(asked.filter((request) => request.systemPrompt.startsWith("You are repairing")).length, 1);
    assert.match(asked[0].userMessage, /The marked angle is drawn as a right angle\. Draw it at 70°\. The width is unlabelled\./);
  });

  it("leaves a diagram it cannot better as it was, and hands the note back", async () => {
    const parsed = worksheet();
    const callAi = async (request) => (request.systemPrompt.startsWith("You are repairing") ? { parsed: { diagram: OTHER_RECTANGLE } } : { parsed: faithful });
    const only = note("1");
    const result = await redrawDiagrams({ job, parsed, notes: [only], callAi, model: "m", look: async () => ({ agrees: false, problems: ["misdrawn"], note: "Still wrong." }) });
    assert.deepEqual(result, { changed: false, redrawn: [], left: [only] });
    assert.deepEqual(parsed.questions[0].diagram, RECTANGLE);
  });

  it("hands back a note it cannot place: no question, no drawn diagram there, or a textbook crop", async () => {
    const parsed = worksheet([RECTANGLE, { type: "source-image", image: PNG, width: 10, height: 10 }]);
    parsed.questions.push({ number: 3, stem: "No diagram here.", diagram: null, parts: null });
    const notes = [note(""), note("2"), note("3"), note("7")];
    const result = await redrawDiagrams({ job, parsed, notes, callAi: async () => { throw new Error("not called"); }, model: "m", look: agrees });
    assert.deepEqual(result, { changed: false, redrawn: [], left: notes });
  });

  it("redraws no more than its limit, and passes on a signal that stops the job", async () => {
    const parsed = worksheet([RECTANGLE, RECTANGLE, RECTANGLE]);
    const callAi = async (request) => (request.systemPrompt.startsWith("You are repairing") ? { parsed: { diagram: OTHER_RECTANGLE } } : { parsed: faithful });
    const result = await redrawDiagrams({ job, parsed, notes: [note("1"), note("2"), note("3")], callAi, model: "m", look: agrees, maxRedraws: 2 });
    assert.deepEqual(result.redrawn.sort(), ["Question 1", "Question 2"]);
    assert.equal(result.left.length, 1);
    const stop = Object.assign(new Error("Continuing from saved progress"), { resourceControl: true, code: "RESOURCE_STAGE_YIELD" });
    await assert.rejects(redrawDiagrams({ job, parsed: worksheet(), notes: [note("1")], callAi: async () => { throw stop; }, model: "m" }), { code: "RESOURCE_STAGE_YIELD" });
  });
});

describe("one repair of the editor's notes", () => {
  const diagramNote = { kind: "diagram_mismatch", question: "2", problem: "Wrong angle." };
  const answerNote = { kind: "answer_wrong", question: "1", problem: "7 × 8 is 56." };
  const args = { resource: {}, notes: [diagramNote, answerNote], round: 1, history: [] };

  it("redraws what is about a diagram, and sends the rest to the general repair", async () => {
    const seen = {};
    const outcome = await repairNotes({
      args,
      redraw: async (given) => { seen.redraw = given.notes; return { changed: true, redrawn: ["Question 2"], left: [] }; },
      fix: async (given) => { seen.fix = given.notes; return { changed: true, replaced: [{ number: 1 }], warnings: ["w"], revised: ["Question 1", "Question 2"] }; },
    });
    assert.deepEqual(seen, { redraw: [diagramNote], fix: [answerNote] });
    assert.deepEqual(outcome, { changed: true, replaced: [{ number: 1 }], warnings: ["w"], revised: ["Question 2", "Question 1"] });
  });

  it("gives the general repair a diagram note the redraw handed back", async () => {
    let fixed;
    const outcome = await repairNotes({
      args,
      redraw: async (given) => ({ changed: false, redrawn: [], left: given.notes }),
      fix: async (given) => { fixed = given.notes; return { changed: false }; },
    });
    assert.deepEqual(fixed, [diagramNote, answerNote]);
    assert.deepEqual(outcome, { changed: false });
  });

  it("counts a redraw alone as a change, and without a redraw sends everything to the general repair", async () => {
    const alone = await repairNotes({ args: { ...args, notes: [diagramNote] }, redraw: async () => ({ changed: true, redrawn: ["Question 2"], left: [] }), fix: async () => { throw new Error("not called"); } });
    assert.deepEqual(alone, { replaced: [], warnings: [], changed: true, revised: ["Question 2"] });
    let fixed;
    await repairNotes({ args, fix: async (given) => { fixed = given.notes; return null; } });
    assert.deepEqual(fixed, [diagramNote, answerNote]);
  });
});

describe("plain words for Years 5 and 6 (RES-160)", () => {
  it("adds the rule for Years 5 and 6 only", () => {
    assert.ok(englishGuidanceFor(5).includes(PLAIN_WORDS_RIDER));
    assert.ok(englishGuidanceFor("6").includes(PLAIN_WORDS_RIDER));
    assert.equal(englishGuidanceFor(7).includes(PLAIN_WORDS_RIDER), false);
    assert.equal(englishGuidanceFor(12).includes(PLAIN_WORDS_RIDER), false);
    assert.match(PLAIN_WORDS_RIDER, /never print either term, nor "Evidence, Technique, Analysis" as a label/);
  });

  it("reaches the writer's prompt for a Year 5 English resource and no other", () => {
    const prompt = (subject, year) => buildSystemPrompt("worksheet", { subject, year, answerMode: "worked" });
    assert.ok(prompt("english", 5).includes(PLAIN_WORDS_RIDER));
    assert.equal(prompt("english", 8).includes(PLAIN_WORDS_RIDER), false);
    assert.equal(prompt("maths", 5).includes(PLAIN_WORDS_RIDER), false);
  });
});

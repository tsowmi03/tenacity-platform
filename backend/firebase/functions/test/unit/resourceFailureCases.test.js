"use strict";

/**
 * Production requests that once ended as "Failed", kept as cases (RES-129).
 *
 * A tutor should only ever see Ready, Ready with warnings, or Needs your
 * input. Each case below is a real request that did not manage that, with the
 * content that broke it where it was saved (test/fixtures/resourceFailures),
 * run through the same code the job runs. A case passes when the booklet is
 * delivered, or the tutor is asked a question, and never when it fails.
 *
 * When the "Resource generator: a booklet failed or lost a diagram" alert
 * fires, fix the cause and add the request here, so it cannot come back.
 * Leave student names out of the fixtures.
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const sharp = require("sharp");
const { buildDocxWithDiagramReliability, fillDiagrams, settleMissingDiagrams } = require("../../src/resources/index");
const { applyQuestionBank } = require("../../src/resources/questionBankFill");
const { failureFields } = require("../../src/resources/failureName");
const { resourceStage } = require("../../src/resources/resourceLog");
const { repairDiagrams } = require("../../src/resources/diagramRepair");
const { buildResourceDocx } = require("../../src/resources/builder");
const { validateDiagram } = require("../../src/resources/builder/validation");
const { renderDiagramSvgForTest } = require("../../src/resources/diagramGenerator");
const { buildSystemPrompt } = require("../../src/resources/promptBuilder");
const { validatePlan } = require("../../src/resources/plannedGeneration");
const { createDurableCaller } = require("../../src/resources/durableStages");
const { EXPECTED_CODES, FAILED_FILTER, ISOLATED_FILTER, LABEL_EXTRACTORS, LOG_FILTER, OMITTED_FILTER, policyBody } = require("../../scripts/applyFailedJobAlert");

const fixture = (name) => structuredClone(JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/resourceFailures", `${name}.json`), "utf8")).resource);
const job = { jobId: "case", year: 10, subject: "maths", resourceType: "worksheet" };
const noModel = async () => { throw new Error("this case must not need a model call"); };
const build = (parsed) => buildDocxWithDiagramReliability({
  resourceType: "worksheet",
  parsed,
  options: { studentName: "Test Student", subject: "maths", year: 10, answerMode: "none" },
  buildDocx: buildResourceDocx,
});
const isDocx = (buffer) => Buffer.isBuffer(buffer) && buffer.subarray(0, 2).toString("utf8") === "PK";

/** The stage runner over an in-memory job, as resourcePlannedGeneration.test.js sets it up. */
function stageRunner() {
  const saved = new Map();
  const current = { jobId: "case", runId: "run", status: "processing", attemptId: "a", invocationId: "i", generationVersion: 1 };
  const db = { collection: () => ({ doc: () => ({}) }), runTransaction: async (fn) => fn({ get: async () => ({ exists: true, data: () => current }), update: (_ref, patch) => Object.assign(current, patch) }) };
  const storage = { bucket: () => ({ file: (key) => ({
    download: async () => { if (!saved.has(key)) throw Object.assign(new Error("missing"), { code: 404 }); return [Buffer.from(saved.get(key))]; },
    save: async (data) => saved.set(key, data),
  }) }) };
  return (callAi) => createDurableCaller({ job: { ...current, ref: {}, resourceLogSink: () => {} }, db, storage, callAi, fallbackModel: "backup-model" });
}

describe("failure cases: diagrams", () => {
  // 30 November 2026, 12:46 UTC. A five-question Year 10 differentiation
  // worksheet failed with DIAGRAM_RENDER_ERROR on both models: "The diagram for
  // Question 4 couldn't be generated, and the question needs it."
  it("2026-11-30: a tangent graph written as 'custom' with 'expression' is drawn, with no repair call", async () => {
    const parsed = fixture("2026-11-30-tangent-graph");
    const repair = await repairDiagrams({ job, parsed, model: "main-model", callAi: noModel });

    assert.equal(repair.summary.attempted, 0);
    assert.equal(repair.summary.normalised, 1);
    assert.deepEqual(repair.warnings, []);
    const graph = parsed.questions[0].diagram;
    assert.equal(graph.functions[0].type, "expression");
    assert.equal(graph.functions[0].expr, "x*sqrt(x)+12/sqrt(x)");
    // The guide the model drew as thirteen dots is one dashed line from the axis to P.
    assert.deepEqual(graph.guides, [{ from: [4, 0], to: [4, 14] }]);
    assert.deepEqual(graph.points.map((point) => point.label), ["P", "4"]);

    const built = await build(parsed);
    assert.ok(isDocx(built.buffer));
    assert.deepEqual(built.warnings, []);
    assert.equal(built.resource.questions[0].diagramRequired, true, "the question keeps its diagram");
  });

  // 30 November 2026, 08:48 UTC. A revision of a 30-question worksheet failed
  // with "diagramRequired cannot be true when diagram is null".
  it("2026-11-30: a revision that left two diagrams out draws them", async () => {
    const parsed = fixture("2026-11-30-revision-missing-diagrams");
    const drawn = {
      "function-plot": { type: "function-plot", minX: -1, maxX: 3, minY: -10, maxY: 25, functions: [{ type: "expression", expr: "(x - 1)(x^2 + 2)", label: "y = (x − 1)(x² + 2)" }], points: [{ x: 2, y: 6, label: "P" }] },
      cylinder: { type: "cylinder", dimensions: { radius: 3, height: 8 }, unit: "cm" },
    };
    const callAi = async ({ systemPrompt }) => {
      const type = /producing "([^"]+)" diagram/.exec(systemPrompt)[1];
      return { parsed: { diagrams: [{ index: 1, diagram: drawn[type] }] } };
    };
    const fill = await fillDiagrams({ job, parsed, callAi, apiKey: null, model: "main-model", onlyMissing: true });
    assert.deepEqual({ requested: fill.requested, filled: fill.filled, omitted: fill.omitted.length }, { requested: 2, filled: 2, omitted: 0 });
    // The formula the model wrote with implied multiplication is plottable.
    assert.equal(parsed.questions[0].diagram.functions[0].expr, "(x - 1)*(x^2 + 2)");

    const repair = await repairDiagrams({ job, parsed, model: "main-model", callAi: noModel });
    assert.equal(repair.summary.attempted, 0);
    assert.ok(isDocx((await build(parsed)).buffer));
  });

  it("2026-11-30: the same revision is still delivered, with warnings, when the diagrams cannot be drawn", async () => {
    const parsed = fixture("2026-11-30-revision-missing-diagrams");
    const failing = async () => { throw Object.assign(new Error("provider down"), { status: 503 }); };
    const fill = await fillDiagrams({ job, parsed, callAi: failing, apiKey: null, model: "main-model", onlyMissing: true });
    assert.deepEqual(fill.omitted.map(({ label, required }) => ({ label, required })), [{ label: "Question 1", required: true }, { label: "Question 2", required: true }]);

    const built = await build(parsed);
    assert.ok(isDocx(built.buffer));
    assert.equal(built.resource.questions.some((q) => q.diagramRequired), false);
  });

  it("2026-11-30: with no fill at all, the build releases the two questions and warns", async () => {
    const built = await build(fixture("2026-11-30-revision-missing-diagrams"));
    assert.ok(isDocx(built.buffer));
    assert.deepEqual(built.warnings.map((warning) => warning.message), [
      "Question 1 needs a diagram that couldn't be made. Add one by hand or use Revise.",
      "Question 2 needs a diagram that couldn't be made. Add one by hand or use Revise.",
    ]);
  });

  // 17 July 2026. A topic booklet failed: "Required diagram for Question 9 part
  // a could not be rendered: … angles[0] must be a finite number". The saved
  // specification is gone; this is the same fault on the same diagram type.
  it("2026-07-17: a required diagram with a value the plotter cannot read is left out, not fatal", async () => {
    const parsed = { title: "Angles", subject: "maths", year: 9, topic: "Angles", totalMarks: 2, answers: [],
      questions: [{ number: 9, stem: "Find the value of x.", marks: 2, diagramRequired: true, parts: null,
        diagram: { type: "angles-at-point", angles: ["x", 120, 140] } }] };
    const unrepairable = async ({ systemPrompt }) => {
      if (systemPrompt.startsWith("You are repairing")) return { parsed: { diagram: { type: "angles-at-point", angles: ["x", 120, 140] } } };
      return { parsed: { items: [] } };
    };
    const repair = await repairDiagrams({ job: { ...job, year: 9 }, parsed, model: "main-model", backupModel: "backup-model", callAi: unrepairable });

    assert.equal(repair.summary.requiredOmitted, 1);
    assert.equal(parsed.questions[0].diagram, null);
    assert.match(repair.warnings[0].message, /Question 9 needs a diagram that couldn't be made/);
    assert.ok(isDocx((await build(parsed)).buffer));
  });

  // 14 December 2026, 07:21 UTC (the weekly health check, RES-165). A Year 7
  // worksheet on angles in parallel lines, every question with a diagram. The
  // writer gave Question 5 an extra ray at the upper crossing, splitting one
  // angle into 35° and 73°. "parallel-lines" could not draw that then (RES-166
  // added the ray): four repairs, on both models, drew one "35°/73°" label
  // instead, and the diagram was left out. The writer had only seen an example;
  // it now sees what the type can and cannot draw.
  it("2026-12-14: the worksheet's writer is told what parallel-lines can and cannot draw", () => {
    const prompt = buildSystemPrompt("worksheet", { year: 7, subject: "maths", answerMode: "worked" });
    const entry = prompt.split("\n- ").find((line) => line.startsWith("parallel-lines:"));

    assert.ok(entry, "parallel-lines is offered to the writer");
    assert.match(entry, /one transversal/);
    assert.match(entry, /at most one extra ray at each crossing that splits one corner's angle into two parts/);
    assert.match(entry, /cannot draw a second transversal, a point between the lines, a triangle, or any other line/);
    assert.match(entry, /not by which way t slopes/);
  });

  // 27 December 2026, 22:19 UTC (the weekly health check, RES-168). The same
  // request. The writer named the crossings in Question 9 A and B and gave them
  // rays AP and BQ. "parallel-lines" can draw both rays but has no label for a
  // point: the last of four repairs put "l (A)" and "m (B)" at the ends of the
  // lines, and the diagram was left out. Without the names it can be drawn.
  it("2026-12-27: the worksheet's writer is told parallel-lines cannot label a point", () => {
    const prompt = buildSystemPrompt("worksheet", { year: 7, subject: "maths", answerMode: "worked" });
    const entry = prompt.split("\n- ").find((line) => line.startsWith("parallel-lines:"));

    assert.match(entry, /cannot label a point/);
    assert.match(entry, /do not name a crossing or the end of a ray/);
    assert.match(entry, /in the question, its answer or its diagramBrief/);
  });

  it("2026-12-27: Question 9 can be drawn once its points have no names", () => {
    const diagram = {
      type: "parallel-lines",
      marked: [],
      rays: [
        { line: "line1", position: "below-left", lineSideLabel: "38 degrees", transversalSideLabel: "47 degrees" },
        { line: "line2", position: "above-right", lineSideLabel: "29 degrees", transversalSideLabel: "x" },
      ],
      labels: { line1: "l", line2: "m", transversal: "t" },
    };

    assert.doesNotThrow(() => validateDiagram(diagram, "diagram"));
    const rendered = renderDiagramSvgForTest(diagram);
    const svg = String(rendered.svg || rendered);
    for (const label of ["38°", "47°", "29°", "x"]) assert.ok(svg.includes(`>${label}<`), label);
  });
});

// RES-131. The two booklets of 30 November again, for the day a diagram
// cannot be made at all. RES-129 delivered them with a warning naming the
// question; the question is now replaced, and the warning is left for when
// that fails too.
describe("failure cases: a question that needs a missing diagram is replaced", () => {
  const quiet = { ...job, customPrompt: "Differentiation: tangents and normals", resourceLogSink: () => {} };
  const NEEDS_DIAGRAM = /^Each item below is a whole exam question/;
  const REPLACING = /has a question that cannot be printed/;
  const CHECKING = /Proposed answer:/;
  const textOf = (userMessage) => (Array.isArray(userMessage) ? userMessage.map((block) => block.text || "").join("\n") : String(userMessage || ""));

  it("2026-11-30: when the tangent graph cannot be drawn at all, Question 1 is replaced and nothing is left for the tutor", async () => {
    const parsed = fixture("2026-11-30-tangent-graph");
    // A graph no repair can save: every attempt comes back unplottable.
    const broken = { type: "function-plot", minX: 0, maxX: 8, minY: 0, maxY: 32, functions: [{ type: "expression", expr: "x**" }] };
    parsed.questions[0].diagram = structuredClone(broken);
    const asked = [];
    const callAi = async ({ systemPrompt, userMessage }) => {
      const text = textOf(userMessage);
      if (systemPrompt.startsWith("You are repairing")) return { parsed: { diagram: structuredClone(broken) } };
      if (NEEDS_DIAGRAM.test(systemPrompt)) return { parsed: { items: [{ index: 1, outcome: "needs_diagram", stem: "", parts: [] }] } };
      if (CHECKING.test(text)) return { parsed: { answer: "$y = \\frac{9}{4}x + 5$", agrees: true, note: "" } };
      if (REPLACING.test(text)) { asked.push(text); return { parsed: { stem: "Find the equation of the tangent to $y = x\\sqrt{x} + \\frac{12}{\\sqrt{x}}$ at the point where $x = 4$. Give exact values.", options: [], answer: "$y = \\frac{9}{4}x + 5$", workingOut: "$y' = \\frac{3}{2}\\sqrt{x} - 6x^{-3/2}$\nAt $x = 4$: $y' = 3 - \\frac{3}{4} = \\frac{9}{4}$, $y = 14$." } }; }
      throw new Error("an unexpected model call");
    };

    const repair = await repairDiagrams({ job: quiet, parsed, model: "main-model", backupModel: "backup-model", callAi });
    assert.equal(repair.summary.requiredOmitted, 1);
    // The bank was asked the first time and the tutor's request named the graph.
    const settled = await settleMissingDiagrams({ job: quiet, parsed, omissions: repair.omissions, questionBank: { mode: "first", skipped: [{ questionNumber: 1, reason: "tutor_specified" }], used: [] }, deps: {}, storage: null, callAi, model: "main-model" });

    assert.deepEqual(settled.warnings, [], "no warning: the tutor has nothing to fix by hand");
    assert.deepEqual(settled.replaced.map(({ label, questionNumber, with: how, cause, diagramType }) => ({ label, questionNumber, how, cause, diagramType })),
      [{ label: "Question 1", questionNumber: 1, how: "written", cause: "diagram", diagramType: "function-plot" }]);
    assert.match(settled.replaced[0].note, /Its diagram couldn't be made, so it was replaced with a new question on the same skill that doesn't need one/);
    assert.match(settled.replaced[0].reason, /\S/, "the job's details say why");
    // The writer is told what the graph was going to show, so the facts move into the words.
    assert.match(asked[0], /What its diagram was going to show: Draw coordinate axes labelled x and y/);
    const question = parsed.questions[0];
    assert.deepEqual({ number: question.number, marks: question.marks, diagram: question.diagram, diagramRequired: question.diagramRequired }, { number: 1, marks: 9, diagram: null, diagramRequired: false });
    assert.equal(parsed.totalMarks, 9);

    const built = await build(parsed);
    assert.ok(isDocx(built.buffer));
    assert.deepEqual(built.warnings, []);
  });

  it("2026-11-30: the revision's two questions are replaced, one from the textbook bank and one written", async () => {
    const parsed = fixture("2026-11-30-revision-missing-diagrams");
    const down = async () => { throw Object.assign(new Error("provider down"), { status: 503 }); };
    const fill = await fillDiagrams({ job: quiet, parsed, callAi: down, apiKey: null, model: "main-model", onlyMissing: true });
    assert.equal(fill.omitted.length, 2);

    // A real PNG: the build embeds it.
    const crop = await sharp({ create: { width: 300, height: 200, channels: 3, background: "white" } }).png().toBuffer();
    const bankQuestion = (id) => ({ id, status: "live", sourcePath: `Maths/Year 10/${id}.pdf`, pageNumber: 4, label: "Q1a", stem: "Find the tangent.", text: "", description: "Tangent to a cubic", figures: [{ storagePath: `questionBank/${id}.png` }], years: [10], difficulty: "medium", diagramType: "calculus_graph", skill: "equation of a tangent" });
    const docs = ["bank-1", "bank-2"].map((id) => ({ id, data: () => bankQuestion(id), get: (field) => bankQuestion(id)[field] }));
    const query = { where: () => query, findNearest: () => ({ get: async () => ({ docs }) }) };
    const saved = new Map();
    const bucket = { file: (path) => ({
      download: async () => { if (saved.has(path)) return [Buffer.from(saved.get(path))]; if (path.startsWith("resources/checkpoints/")) throw Object.assign(new Error("missing"), { code: 404 }); return [crop]; },
      save: async (data) => { saved.set(path, data); },
    }) };
    const callAi = async ({ systemPrompt, userMessage, responseSchema, stageLabel }) => {
      const text = textOf(userMessage);
      const keys = Object.keys(responseSchema?.properties || {});
      if (NEEDS_DIAGRAM.test(systemPrompt)) return { parsed: { items: [1, 2].map((index) => ({ index, outcome: "needs_diagram", stem: "", parts: [] })) } };
      // The bank has a tangent graph for Question 1, and no cylinder for Question 2.
      if (keys.includes("choice")) {
        return /Question 1$/.test(stageLabel)
          ? { parsed: { choice: 1, reason: "", tutorSpecified: false, approach: "adapted", stem: "Find the equation of the tangent to the curve at B.", options: [], answer: "$y = 3x - 1$", workingOut: "The gradient at B is 3." } }
          : { parsed: { choice: 0, reason: "no cylinder", tutorSpecified: false, approach: "original", stem: "", options: [], answer: "", workingOut: "" } };
      }
      if (keys.includes("fits")) return { parsed: { fits: true, problems: [], note: "" } };
      if (keys.includes("ok")) return { parsed: { ok: true, problems: [], note: "" } };
      if (keys.includes("agrees")) return { parsed: { answer: "same", agrees: true, note: "" } };
      if (REPLACING.test(text)) return { parsed: { stem: "A closed cylinder has a total surface area of $150\\pi$ cm². Show that its volume is $V = 75\\pi r - \\pi r^3$, then find the radius that gives the greatest volume.", options: [], answer: "$r = 5$ cm", workingOut: "$V' = 75\\pi - 3\\pi r^2 = 0$, so $r = 5$." } };
      throw new Error(`an unexpected model call: ${stageLabel || text.slice(0, 60)}`);
    };

    const settled = await settleMissingDiagrams({
      job: quiet, parsed, omissions: fill.omitted, storage: { bucket: () => bucket }, callAi, model: "main-model",
      deps: { questionBankDb: { collection: () => query }, applyQuestionBank: (args) => applyQuestionBank({ ...args, embed: async () => [0.1, 0.2], logger: {} }) },
    });

    assert.deepEqual(settled.warnings, []);
    assert.deepEqual(settled.replaced.map(({ label, with: how }) => ({ label, how })), [{ label: "Question 1", how: "textbook" }, { label: "Question 2", how: "written" }]);
    assert.equal(parsed.questions[0].diagram.type, "source-image");
    assert.equal(parsed.questions[0].diagram.questionBankId, "bank-1");
    assert.equal(parsed.questions[1].diagram, null);
    // Numbering, the marks of each question and the total are as they were.
    assert.deepEqual(parsed.questions.map((q) => [q.number, q.marks]), [[1, 5], [2, 8]]);
    assert.equal(parsed.totalMarks, 13);
    assert.deepEqual(settled.bankUsed.map((used) => [used.questionNumber, used.questionId, used.replacement]), [[1, "bank-1", true]]);

    const built = await build(parsed);
    assert.ok(isDocx(built.buffer));
    assert.deepEqual(built.warnings, []);
  });

  // The job's own stage runner saves each model answer and hands the job on
  // after a new one. A replacement spans two calls, so it spans workers.
  it("2026-11-30: a replacement carried across workers makes each model call once", async () => {
    const run = stageRunner();
    let provided = 0;
    const provider = async ({ userMessage }) => {
      provided += 1;
      return CHECKING.test(textOf(userMessage))
        ? { parsed: { answer: "9/4", agrees: true, note: "" } }
        : { parsed: { stem: "Find the gradient of the tangent to $y = x^2$ at $x = 3$.", options: [], answer: "6", workingOut: "$y' = 2x = 6$" } };
    };
    const outcomes = [];
    let parsed;
    for (let worker = 0; worker < 4 && outcomes.at(-1) !== "done"; worker += 1) {
      // Each worker starts again from the saved stages, as the job does.
      parsed = fixture("2026-11-30-revision-missing-diagrams");
      const { replaceQuestions } = require("../../src/resources/questionReplacement");
      outcomes.push(await replaceQuestions({ job: quiet, parsed, callAi: run(provider), model: "main-model", effort: "medium",
        targets: [{ owner: parsed.questions[1], label: "Question 2", diagramType: "cylinder", detail: "the diagram could not be generated", why: "diagram" }] })
        .then((result) => (result.replaced.length ? "done" : "not replaced"), (err) => err.code));
    }
    assert.deepEqual(outcomes, ["RESOURCE_STAGE_YIELD", "done"], "the first worker writes the question and hands on; the second checks it");
    assert.equal(provided, 2, "nothing is asked twice");
    assert.equal(parsed.questions[1].stem, "Find the gradient of the tangent to $y = x^2$ at $x = 3$.");
  });

  it("2026-11-30: the warning is shown only when the replacement fails too", async () => {
    const parsed = fixture("2026-11-30-revision-missing-diagrams");
    const down = async () => { throw Object.assign(new Error("provider down"), { status: 503 }); };
    const fill = await fillDiagrams({ job: quiet, parsed, callAi: down, apiKey: null, model: "main-model", onlyMissing: true });
    const settled = await settleMissingDiagrams({ job: quiet, parsed, omissions: fill.omitted, deps: {}, storage: null, callAi: down, model: "main-model" });

    assert.deepEqual(settled.replaced, []);
    assert.deepEqual(settled.warnings.map((warning) => warning.message), [
      "Question 1 needs a diagram that couldn't be made. Add one by hand or use Revise.",
      "Question 2 needs a diagram that couldn't be made. Add one by hand or use Revise.",
    ]);
    assert.ok(isDocx((await build(parsed)).buffer));
  });
});

// RES-134. Six November jobs ended with errorCode UNCLASSIFIED. Their content
// was not saved, so each case is the same fault on the same field, run through
// the code the job runs.
describe("failure cases: every failure is named, and one bad question is isolated", () => {
  const events = () => { const seen = []; return { seen, job: { ...job, resourceLogSink: (_name, fields) => seen.push(fields) } }; };
  const sheet = () => ({ title: "Algebra", subject: "maths", year: 10, topic: "Algebra", totalMarks: 6, answers: [],
    questions: [1, 2, 3].map((number) => ({ number, stem: `Solve $x + ${number} = 9$.`, type: "short-answer", options: null, marks: 2, diagram: null, diagramRequired: false, parts: null })) });

  // 7 November 2026, 00:44, 00:59 and 01:54 UTC. Three English papers failed
  // 2 ms into the document build: a sourced photo's bytes had been turned into
  // a list of numbers (RES-94). Fixed that day, but logged with no name.
  it("2026-11-07: a build refused over the whole document fails with its own code, field and rule", async () => {
    const { seen, job: logged } = events();
    const parsed = { ...sheet(), stimulus: [{ type: "image", title: "Photo", image: { buffer: [137, 80, 78, 71] }, sourceLine: "Photo: example" }] };
    const err = await resourceStage(logged, "document.build", () => build(parsed)).catch((caught) => caught);

    const failed = seen.find((event) => event.event === "stage.failed");
    assert.equal(failed.errorCode, "SCHEMA_INVALID");
    assert.match(failed.reason, /^must_/);
    assert.match(failed.fieldPath, /^worksheet\./);
    assert.equal(err.failedStage, "document.build");
    assert.notEqual(failed.errorCode, "UNCLASSIFIED");
  });

  // 6 and 7 November 2026. A practice paper failed four times at the build on
  // one question, after all of it had been written (RES-51).
  it("2026-11-07: a build refused over one question is delivered without that question", async () => {
    const parsed = sheet();
    parsed.questions[1].options = ["only one"];
    const built = await build(parsed);

    assert.ok(isDocx(built.buffer));
    assert.deepEqual(built.resource.questions.map((q) => q.number), [1, 3]);
    assert.equal(built.resource.totalMarks, 4);
    assert.deepEqual(built.warnings.map(({ code, questionLabel, detail }) => ({ code, questionLabel, detail })), [
      { code: "QUESTION_LEFT_OUT", questionLabel: "Question 2", detail: "SCHEMA_INVALID · must_contain_at_least_2_items · worksheet.questions[1].options" },
    ]);
  });

  // 23 November 2026, 08:45 UTC. A booklet failed in the diagram fill with an
  // error that carried no code, so nothing can be said about it even now.
  it("2026-11-23: an error nobody planned for is still named, with where it was thrown", async () => {
    const { seen, job: logged } = events();
    await resourceStage(logged, "diagrams.fill", async () => { const missing = undefined; return missing.diagrams; }).catch(() => {});
    const failed = seen.find((event) => event.event === "stage.failed");
    assert.equal(failed.errorCode, "INTERNAL_ERROR");
    assert.match(failed.reason, /^TypeError at .*resourceFailureCases\.test\.js:\d+/);
  });

  it("no failure in these cases is ever logged as UNCLASSIFIED", () => {
    for (const err of [new Error("x"), new TypeError("x"), Object.assign(new Error("x"), { code: 13 }), Object.assign(new Error("x"), { status: 500 }), null]) {
      assert.notEqual(failureFields(err).errorCode, "UNCLASSIFIED");
      assert.ok(failureFields(err).errorCode);
    }
  });
});

describe("failure cases: planning", () => {
  const plan = (count, extra = {}) => ({ title: "Practice", clarification: "", timeAllowed: "50 minutes",
    topics: [{ name: "Algebra", evidence: "Algebra" }, { name: "Geometry", evidence: "Geometry" }],
    questions: Array.from({ length: count }, (_, i) => ({ number: i + 1, topic: i % 2 ? "Geometry" : "Algebra", section: i < count / 2 ? "A" : "B", difficulty: "increasing", marks: 2, sourceIds: [], estimatedMinutes: 3 })),
    ...extra });
  const paper = { resourceType: "practice-paper", customPrompt: "A 50 minute exam practice paper." };
  const planRequest = (validate) => ({ model: "main-model", stageId: "plan.v2", userMessage: "plan", validateStageResult: validate });

  // 12 November 2026. A Year 9 practice paper failed after three plans whose
  // question count did not match the total read from the request:
  // "The generator couldn't plan this resource."
  it("2026-11-12: a plan whose count still disagrees on the last attempt is kept, with a warning", async () => {
    const run = stageRunner();
    const validate = (result, options) => validatePlan(result, paper, "Algebra Geometry", undefined, options);
    const provider = async () => ({ parsed: plan(18, { requestedTotal: 20 }) });
    const outcomes = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      outcomes.push(await run(provider)(planRequest(validate)).then((result) => result.parsed.countAccepted, (err) => err.code));
    }
    assert.deepEqual(outcomes, ["RESOURCE_STAGE_YIELD", "RESOURCE_STAGE_YIELD", { planned: 18, stated: 20 }]);
  });

  // 3 November 2026. "Short answer questions in response to a poem" failed
  // three plans: no sitting time, then a section split in two.
  it("2026-11-03: a plan with no sitting time, a split section and odd numbering is tidied, not rejected", () => {
    const messy = plan(6, { timeAllowed: "" });
    messy.questions.forEach((q, i) => { q.section = i % 2 ? "A" : "B"; q.number = 10 + i; q.estimatedMinutes = 0; });
    assert.doesNotThrow(() => validatePlan({ parsed: messy }, { resourceType: "practice-paper", customPrompt: "Short answer questions on a poem" }, "Algebra Geometry"));
    assert.deepEqual(messy.questions.map((q) => q.number), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(messy.questions.map((q) => q.section), ["B", "B", "B", "A", "A", "A"]);
    assert.equal(messy.timeAllowed, "20 minutes");
  });

  // 26 November 2026. "Questions from every chapter review in the textbook":
  // the planner timed out three times, eighteen minutes in all, and the job
  // ended as "Failed: reduce the request before retrying".
  it("2026-11-26: a request the planner times out on asks the tutor to narrow it", async () => {
    const run = stageRunner();
    const timeout = async () => { throw Object.assign(new Error("timed out"), { code: "RESOURCE_STAGE_TIMEOUT", resourceControl: true }); };
    let last;
    for (let attempt = 0; attempt < 3; attempt += 1) last = await run(timeout)(planRequest()).catch((err) => err);
    assert.equal(last.code, "RESOURCE_SCOPE_CLARIFICATION");
    assert.match(last.message, /too large to plan in one go/);
  });

  // 5 November 2026. A plan with nothing in it, three times over.
  it("2026-11-05: a plan that never holds any questions asks the tutor what to cover", async () => {
    const run = stageRunner();
    const validate = (result, options) => validatePlan(result, paper, "outcomes in the notification", undefined, options);
    let last;
    for (let attempt = 0; attempt < 3; attempt += 1) last = await run(async () => ({ parsed: plan(0) }))(planRequest(validate)).catch((err) => err);
    assert.equal(last.code, "RESOURCE_SCOPE_CLARIFICATION");
    assert.match(last.message, /Which topics should it cover, and how many questions/);
  });
});

describe("failure cases: the alert", () => {
  it("emails for a failed job and for a booklet that lost a required diagram", () => {
    const body = policyBody("projects/p/notificationChannels/1");
    // Cloud Monitoring allows a log-match policy only one condition.
    assert.deepEqual(body.conditions.map((condition) => condition.conditionMatchedLog.filter), [LOG_FILTER]);
    assert.equal(LOG_FILTER, `(${FAILED_FILTER}) OR (${OMITTED_FILTER}) OR (${ISOLATED_FILTER})`);
    assert.match(ISOLATED_FILTER, /jsonPayload\.event="document\.question_isolated"/);
    assert.match(FAILED_FILTER, /jsonPayload\.event="job\.failed"/);
    assert.match(OMITTED_FILTER, /jsonPayload\.event="diagrams\.required_omitted"/);
    assert.deepEqual(body.notificationChannels, ["projects/p/notificationChannels/1"]);
  });

  // RES-134. The email says what failed without anyone opening the logs.
  it("shows the failure's code, reason, stage and question in the email", () => {
    const body = policyBody("projects/p/notificationChannels/1");
    assert.deepEqual(body.conditions[0].conditionMatchedLog.labelExtractors, { ...LABEL_EXTRACTORS });
    assert.equal(LABEL_EXTRACTORS.errorCode, "EXTRACT(jsonPayload.errorCode)");
    assert.match(body.documentation.subject, /\$\{log\.extracted_label\.errorCode\}/);
    for (const label of Object.keys(LABEL_EXTRACTORS)) assert.ok(body.documentation.content.includes(`\${log.extracted_label.${label}}`), label);
    assert.ok(body.documentation.subject.length <= 255);
  });

  it("stays quiet when the tutor is asked a question or the request is over the size limit", () => {
    assert.deepEqual(EXPECTED_CODES, ["RESOURCE_SCOPE_CLARIFICATION", "RESOURCE_SIZE_LIMIT"]);
    assert.match(FAILED_FILTER, /NOT jsonPayload\.errorCode=\("RESOURCE_SCOPE_CLARIFICATION" OR "RESOURCE_SIZE_LIMIT"\)/);
  });
});

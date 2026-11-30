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

const { buildDocxWithDiagramReliability, fillDiagrams } = require("../../src/resources/index");
const { repairDiagrams } = require("../../src/resources/diagramRepair");
const { buildResourceDocx } = require("../../src/resources/builder");
const { validatePlan } = require("../../src/resources/plannedGeneration");
const { createDurableCaller } = require("../../src/resources/durableStages");
const { EXPECTED_CODES, FAILED_FILTER, LOG_FILTER, OMITTED_FILTER, policyBody } = require("../../scripts/applyFailedJobAlert");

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
    assert.equal(LOG_FILTER, `(${FAILED_FILTER}) OR (${OMITTED_FILTER})`);
    assert.match(FAILED_FILTER, /jsonPayload\.event="job\.failed"/);
    assert.match(OMITTED_FILTER, /jsonPayload\.event="diagrams\.required_omitted"/);
    assert.deepEqual(body.notificationChannels, ["projects/p/notificationChannels/1"]);
  });

  it("stays quiet when the tutor is asked a question or the request is over the size limit", () => {
    assert.deepEqual(EXPECTED_CODES, ["RESOURCE_SCOPE_CLARIFICATION", "RESOURCE_SIZE_LIMIT"]);
    assert.match(FAILED_FILTER, /NOT jsonPayload\.errorCode=\("RESOURCE_SCOPE_CLARIFICATION" OR "RESOURCE_SIZE_LIMIT"\)/);
  });
});

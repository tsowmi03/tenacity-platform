"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { fillDiagrams } = require("../../src/resources/index");
const {
  CONSTRAINABLE_DIAGRAM_TYPES,
  FALLBACK_DIAGRAM_TYPES,
  FIXTURE_DIVERGENCES,
  buildDiagramFillSchema,
  buildDiagramSchema,
} = require("../../src/resources/diagramSchema");
const { DIAGRAM_REGISTRY } = require("../../src/resources/diagramRegistry");
const { validateDiagram } = require("../../src/resources/builder/validation");

const job = { jobId: "job-1", year: 9, subject: "maths" };

/** A stub that answers each diagram-fill call from a lookup of type -> diagrams. */
function stubCallAi(byType, calls = []) {
  return async ({ systemPrompt, responseSchema, userMessage, bestEffort, maxTokens }) => {
    const type = /producing "([^"]+)" diagram/.exec(systemPrompt)[1];
    calls.push({ type, constrained: Boolean(responseSchema), userMessage, bestEffort: Boolean(bestEffort), maxTokens });
    const answer = byType[type];
    if (answer instanceof Error) throw answer;
    return { parsed: { diagrams: answer || [] }, raw: "{}" };
  };
}

// A worksheet-shaped document: one whole-question diagram and one on a sub-part.
function documentFixture() {
  return {
    title: "Measurement",
    questions: [
      { number: 1, stem: "Find the area.", marks: 2, diagram: null, diagramType: "rectangle", diagramRequired: true, parts: null },
      { number: 2, stem: "Algebra only.", marks: 1, diagram: null, diagramType: "none", diagramRequired: false, parts: null },
      {
        number: 3,
        stem: "Two parts.",
        marks: 4,
        diagram: null,
        diagramType: "none",
        diagramRequired: false,
        parts: [
          { label: "a", stem: "Read the clock.", marks: 2, diagram: null, diagramType: "clock", diagramRequired: true },
          { label: "b", stem: "No visual.", marks: 2, diagram: null, diagramType: "none", diagramRequired: false },
        ],
      },
    ],
  };
}

const run = (parsed, byType, calls) =>
  fillDiagrams({ job, parsed, callAi: stubCallAi(byType, calls), apiKey: "k", model: "m" });

describe("maths diagram fill pass", () => {
  it("fills whole-question and sub-part diagrams, one call per type", async () => {
    const parsed = documentFixture();
    const calls = [];
    const result = await run(parsed, {
      rectangle: [{ index: 1, diagram: { type: "rectangle", dimensions: { width: 4, height: 3 }, unit: "cm" } }],
      clock: [{ index: 1, diagram: { type: "clock", hour: 3, minute: 15 } }],
    }, calls);

    assert.deepEqual(result, { requested: 2, filled: 2, omitted: [] });
    assert.equal(parsed.questions[0].diagram.type, "rectangle");
    assert.equal(parsed.questions[2].parts[0].diagram.type, "clock");
    // One call per distinct type, not per diagram.
    assert.deepEqual(calls.map((c) => c.type).sort(), ["clock", "rectangle"]);
  });

  it("strips diagramType from every question, including the ones wanting none", async () => {
    const parsed = documentFixture();
    await run(parsed, {
      rectangle: [{ index: 1, diagram: { type: "rectangle", dimensions: { width: 1, height: 1 }, unit: "cm" } }],
      clock: [{ index: 1, diagram: { type: "clock", hour: 2, minute: 30 } }],
    });

    const scaffolding = JSON.stringify(parsed).includes("diagramType");
    assert.equal(scaffolding, false, "diagramType is scaffolding and must not reach the document");
  });

  // RES-129. A required diagram that cannot be produced used to fail the whole
  // resource. It is now left out and reported, like an optional one.
  it("leaves out a required diagram that never arrives, and reports it as required", async () => {
    const parsed = documentFixture();
    const result = await run(parsed, { rectangle: [], clock: [] });

    assert.equal(result.filled, 0);
    assert.deepEqual(result.omitted.map(({ label, diagramType, required }) => ({ label, diagramType, required })), [
      { label: "Question 1", diagramType: "rectangle", required: true },
      { label: "Question 3 part a", diagramType: "clock", required: true },
    ]);
    assert.equal(result.omitted[0].owner, parsed.questions[0]);
    // The build refuses "required" beside no diagram, so the flag goes too.
    assert.equal(parsed.questions[0].diagramRequired, false);
    assert.equal(parsed.questions[2].parts[0].diagramRequired, false);
  });

  it("asks once more for a required diagram whose call failed, then leaves it out and keeps the rest", async () => {
    const parsed = documentFixture();
    const calls = [];
    const result = await run(parsed, {
      rectangle: new Error("grammar exploded"),
      clock: [{ index: 1, diagram: { type: "clock", hour: 9, minute: 0 } }],
    }, calls);

    assert.equal(parsed.questions[2].parts[0].diagram.type, "clock");
    assert.deepEqual(result.omitted.map(({ label, required }) => ({ label, required })), [{ label: "Question 1", required: true }]);
    const rectangleCalls = calls.filter((c) => c.type === "rectangle");
    assert.equal(rectangleCalls.length, 2, "one call, then one that keeps whatever comes back");
    assert.deepEqual(rectangleCalls.map((c) => c.bestEffort), [false, true]);
    assert.match(rectangleCalls[1].userMessage, /Return a diagram for every item you can/);
  });

  it("keeps the diagrams a last call does return when the required call's retries are spent", async () => {
    const parsed = {
      questions: [
        { number: 1, stem: "Area.", marks: 2, diagram: null, diagramType: "rectangle", diagramRequired: true, parts: null },
        { number: 2, stem: "Perimeter.", marks: 2, diagram: null, diagramType: "rectangle", diagramRequired: true, parts: null },
      ],
    };
    let call = 0;
    const callAi = async ({ bestEffort }) => {
      call += 1;
      if (!bestEffort) throw Object.assign(new Error("This stage could not finish after bounded retries."), { code: "RESOURCE_RECOVERY_EXHAUSTED", resourceControl: true });
      return { parsed: { diagrams: [{ index: 2, diagram: { type: "rectangle", dimensions: { width: 4, height: 3 }, unit: "cm" } }] } };
    };
    const result = await fillDiagrams({ job, parsed, callAi, apiKey: "k", model: "m" });

    assert.equal(call, 2);
    assert.equal(parsed.questions[1].diagram.type, "rectangle");
    assert.deepEqual(result.omitted.map(({ label, required }) => ({ label, required })), [{ label: "Question 1", required: true }]);
    assert.equal(result.filled, 1);
  });

  it("still hands over or stops the job when the stage runner says so", async () => {
    for (const code of ["RESOURCE_STAGE_YIELD", "RESOURCE_SUPERSEDED"]) {
      const callAi = async () => { throw Object.assign(new Error("control"), { code, resourceControl: true }); };
      await assert.rejects(() => fillDiagrams({ job, parsed: documentFixture(), callAi, apiKey: "k", model: "m" }), { code });
    }
  });

  it("treats an unmatched index as a required diagram that was not returned", async () => {
    const parsed = documentFixture();
    const result = await run(parsed, {
      rectangle: [{ index: 99, diagram: { type: "rectangle", dimensions: { width: 1, height: 1 }, unit: "cm" } }],
      clock: [{ index: 1, diagram: { type: "clock", hour: 2, minute: 30 } }],
    });
    assert.deepEqual(result.omitted.map(({ label, required }) => ({ label, required })), [{ label: "Question 1", required: true }]);
    assert.equal(parsed.questions[0].diagram, null);
  });

  it("draws only the diagrams a revision left out when asked to (RES-129)", async () => {
    const kept = { type: "rectangle", dimensions: { width: 9, height: 9 }, unit: "m" };
    const parsed = {
      questions: [
        { number: 1, stem: "Kept.", marks: 2, diagram: kept, diagramType: "rectangle", diagramRequired: true, parts: null },
        { number: 2, stem: "New.", marks: 2, diagram: null, diagramType: "rectangle", diagramRequired: true, parts: null },
      ],
    };
    const calls = [];
    const result = await fillDiagrams({ job, parsed, apiKey: "k", model: "m", onlyMissing: true,
      callAi: stubCallAi({ rectangle: [{ index: 1, diagram: { type: "rectangle", dimensions: { width: 4, height: 3 }, unit: "cm" } }] }, calls) });

    assert.equal(calls.length, 1);
    assert.match(calls[0].userMessage, /1 item\(s\)/);
    assert.equal(parsed.questions[0].diagram, kept);
    assert.equal(parsed.questions[1].diagram.dimensions.width, 4);
    assert.deepEqual(result, { requested: 1, filled: 1, omitted: [] });
    assert.equal(JSON.stringify(parsed).includes("diagramType"), false);
  });

  it("puts a formula graph's near-miss fields right as it is filled (RES-129)", async () => {
    const parsed = { questions: [{ number: 4, stem: "Use the diagram.", marks: 9, diagram: null, diagramType: "function-plot", diagramRequired: true, parts: null }] };
    await run(parsed, { "function-plot": [{ index: 1, diagram: { type: "function-plot", minX: 0, maxX: 8, minY: 0, maxY: 32,
      functions: [{ type: "custom", expression: "x*sqrt(x)+12/sqrt(x)", label: "y = x√x + 12/√x, x > 0" }] } }] });
    assert.deepEqual(parsed.questions[0].diagram.functions[0], { type: "expression", expr: "x*sqrt(x)+12/sqrt(x)", label: "y = x√x + 12/√x, x > 0" });
    validateDiagram(parsed.questions[0].diagram, "diagram");
  });

  it("marks only all-optional fills as best effort, and names each omitted diagram (RES-70)", async () => {
    const calls = [];
    const parsed = {
      questions: [
        { number: 1, stem: "Area.", marks: 2, diagram: null, diagramType: "rectangle", diagramRequired: true, parts: null },
        { number: 2, stem: "Volume.", marks: 2, diagram: null, diagramType: "cone", diagramRequired: false, parts: null },
      ],
    };
    const result = await run(parsed, {
      rectangle: [{ index: 1, diagram: { type: "rectangle", dimensions: { width: 4, height: 3 }, unit: "cm" } }],
      cone: Object.assign(new Error("Invalid schema"), { status: 400 }),
    }, calls);
    assert.deepEqual(calls.map((c) => [c.type, c.bestEffort]).sort(), [["cone", true], ["rectangle", false]]);
    // A stalled fill fails at a ceiling sized to the group, not the 32k verify one.
    assert.deepEqual(calls.map((c) => c.maxTokens), [2300, 2300]);
    assert.deepEqual(result.omitted.map(({ owner, ...rest }) => rest), [{ label: "Question 2", diagramType: "cone", detail: "the diagram could not be generated" }]);
    assert.equal(parsed.questions[1].diagramRequired, false);
  });

  it("still degrades an explicitly optional diagram", async () => {
    const parsed = {
      questions: [
        { number: 1, stem: "Optional visual.", marks: 1, diagram: null, diagramType: "rectangle", diagramRequired: false, parts: null },
      ],
    };
    const result = await run(parsed, { rectangle: [] });
    assert.deepEqual(result, {
      requested: 1,
      filled: 0,
      omitted: [{ label: "Question 1", diagramType: "rectangle", detail: "the model did not return it", owner: parsed.questions[0] }],
    });
    assert.equal(parsed.questions[0].diagramRequired, false);
  });

  it("runs the awkward types unconstrained rather than not at all", async () => {
    const parsed = {
      questions: [
        { number: 1, stem: "Probability tree.", marks: 3, diagram: null, diagramType: "tree-diagram", diagramRequired: true, parts: null },
      ],
    };
    const calls = [];
    await run(parsed, { "tree-diagram": [{ index: 1, diagram: { type: "tree-diagram", branches: [{ label: "H" }] } }] }, calls);

    assert.equal(calls[0].constrained, false);
    assert.equal(parsed.questions[0].diagram.type, "tree-diagram");
  });

  it("leaves English documents untouched", async () => {
    const parsed = { questions: [{ number: 1, stem: "Analyse.", marks: 3, diagram: null, diagramRequired: false, parts: null }] };
    const calls = [];
    const result = await run(parsed, {}, calls);

    assert.deepEqual(result, { requested: 0, filled: 0, omitted: [] });
    assert.equal(calls.length, 0);
    assert.equal(parsed.questions[0].diagramRequired, false);
  });
});

describe("maths diagram schemas", () => {
  it("covers every registry type as constrained or explicit fallback", () => {
    for (const type of Object.keys(DIAGRAM_REGISTRY)) {
      const handled =
        CONSTRAINABLE_DIAGRAM_TYPES.includes(type) || FALLBACK_DIAGRAM_TYPES.has(type);
      assert.ok(handled, `${type} is neither constrained nor an explicit fallback`);
    }
    for (const type of FALLBACK_DIAGRAM_TYPES) {
      assert.equal(buildDiagramSchema(type), null, `${type} must not have a schema`);
      assert.equal(buildDiagramFillSchema(type), null);
    }
  });

  it("keeps every diagram schema inside the 24 optional-parameter budget", () => {
    const countOptional = (schema, acc = { n: 0 }) => {
      if (!schema || typeof schema !== "object") return acc.n;
      const types = Array.isArray(schema.type) ? schema.type : [schema.type];
      if (types.includes("object")) {
        const required = new Set(schema.required || []);
        for (const [key, value] of Object.entries(schema.properties || {})) {
          const valueTypes = Array.isArray(value.type) ? value.type : [value.type];
          if (!required.has(key) || valueTypes.includes("null")) acc.n += 1;
          countOptional(value, acc);
        }
        return acc.n;
      }
      if (schema.items) countOptional(schema.items, acc);
      return acc.n;
    };

    for (const type of CONSTRAINABLE_DIAGRAM_TYPES) {
      const optional = countOptional(buildDiagramFillSchema(type));
      assert.ok(optional <= 24, `${type} spends ${optional} optional params, over the limit of 24`);
    }
  });

  it("accepts its own registry fixture, except where a form was dropped on purpose", () => {
    for (const type of CONSTRAINABLE_DIAGRAM_TYPES) {
      const fixture = DIAGRAM_REGISTRY[type].fixture;
      // The fixture must remain valid to the renderer either way.
      validateDiagram(fixture, type);
      if (FIXTURE_DIVERGENCES.has(type)) continue;
      const schema = buildDiagramSchema(type);
      for (const key of schema.required) {
        // A nullable field is how the schema says "optional" (RES-70): the
        // model sends null, which is stripped, so a fixture may omit it.
        const types = [].concat(schema.properties[key].type);
        if (types.includes("null")) continue;
        assert.ok(key in fixture, `${type} schema requires "${key}" but its fixture omits it`);
      }
      for (const key of Object.keys(fixture)) {
        assert.ok(schema.properties[key], `${type} fixture has "${key}" but the schema forbids it`);
      }
    }
  });

  it("lists only genuine divergences as allowed", () => {
    for (const type of FIXTURE_DIVERGENCES) {
      assert.ok(
        CONSTRAINABLE_DIAGRAM_TYPES.includes(type),
        `${type} is listed as diverging but is not constrained`
      );
    }
  });
});

describe("answer mode reaches the generation schema", () => {
  // Regression guard. The pipeline built its schema without the job's answer
  // mode, so `workingOut` was pinned to null even for a "worked" job. It went
  // unnoticed because the verification pass used to replace whole answer rows
  // against a schema that required working, quietly filling it back in.
  const { buildResponseSchema, buildSplitResponseSchemas } = require("../../src/resources/responseSchema");

  it("asks for working out when the tutor wants worked solutions", () => {
    const worksheet = buildResponseSchema("worksheet", { subject: "maths", answerMode: "worked" });
    assert.deepEqual(worksheet.properties.answers.items.properties.workingOut, { type: "string" });

    const { assessment } = buildSplitResponseSchemas("topic-booklet", {
      subject: "maths",
      answerMode: "worked",
    });
    const groups = assessment.properties.answers.properties;
    for (const key of ["subTopicAnswers", "endQuizAnswers"]) {
      assert.deepEqual(groups[key].items.properties.workingOut, { type: "string" });
    }
  });

  it("forbids working out when the tutor only wants final answers", () => {
    const worksheet = buildResponseSchema("worksheet", { subject: "maths", answerMode: "answers" });
    assert.deepEqual(worksheet.properties.answers.items.properties.workingOut, { type: "null" });
  });
});

describe("a fill that leaves out a required diagram is asked again, not saved", () => {
  const { createDurableCaller } = require("../../src/resources/durableStages");
  const rectangle = { type: "rectangle", dimensions: { width: 4, height: 3 }, unit: "cm" };
  const clock = { type: "clock", hour: 9, minute: 0 };

  function durableHarness() {
    const values = new Map();
    const current = { jobId: "job-1", runId: "run", status: "processing", attemptId: "a", invocationId: "i", generationVersion: 1, subject: "maths", year: 9 };
    const db = { runTransaction: async (fn) => fn({ get: async () => ({ exists: true, data: () => current }), update: (_ref, patch) => Object.assign(current, patch) }) };
    const storage = { bucket: () => ({ file: (key) => ({
      download: async () => {
        if (!values.has(key)) throw Object.assign(new Error("missing"), { code: 404 });
        return [Buffer.from(values.get(key))];
      },
      save: async (data) => values.set(key, data),
    }) }) };
    const job = () => ({ ...current, ref: {}, resourceLogSink: () => {} });
    return { values, current, caller: (callAi) => createDurableCaller({ job: job(), db, storage, callAi }), job };
  }

  it("gives required groups a check that rejects a missing diagram and accepts a full set", async () => {
    const checks = {};
    await fillDiagrams({ job, parsed: documentFixture(), apiKey: "k", model: "m", callAi: async (req) => {
      const type = /producing "([^"]+)" diagram/.exec(req.systemPrompt)[1];
      checks[type] = req.validateStageResult;
      return { parsed: { diagrams: [{ index: 1, diagram: type === "clock" ? clock : rectangle }] } };
    } });
    assert.throws(() => checks.rectangle({ parsed: { diagrams: [] } }), (err) => err.code === "RESOURCE_BATCH_INVALID" && /item 1/.test(err.reason));
    assert.throws(() => checks.rectangle({ parsed: { diagrams: [{ index: 1, diagram: null }] } }), { code: "RESOURCE_BATCH_INVALID" });
    assert.doesNotThrow(() => checks.rectangle({ parsed: { diagrams: [{ index: 1, diagram: rectangle }] } }));
  });

  it("recovers on the next call instead of replaying the bad response", async () => {
    const h = durableHarness();
    const sent = [];
    let rectangleCalls = 0;
    const provider = async (req) => {
      const type = /producing "([^"]+)" diagram/.exec(req.systemPrompt)[1];
      sent.push({ type, userMessage: req.userMessage });
      if (type === "rectangle" && rectangleCalls++ === 0) return { parsed: { diagrams: [] } };
      return { parsed: { diagrams: [{ index: 1, diagram: type === "clock" ? clock : rectangle }] } };
    };
    let parsed;
    let result;
    for (let i = 0; i < 6 && !result; i++) {
      parsed = documentFixture();
      try {
        result = await fillDiagrams({ job: h.job(), parsed, apiKey: "k", model: "m", callAi: h.caller(provider) });
      } catch (err) {
        assert.equal(err.code, "RESOURCE_STAGE_YIELD", err.stack);
      }
    }
    assert.ok(result, "the fill completes");
    assert.deepEqual(parsed.questions[0].diagram, rectangle);
    const rectangleSends = sent.filter((s) => s.type === "rectangle");
    assert.equal(rectangleSends.length, 2, "asked once more, not failed");
    assert.match(rectangleSends[1].userMessage, /required diagram missing for item 1/);
    for (const saved of h.values.values()) assert.notDeepEqual(JSON.parse(saved).parsed, { diagrams: [] }, "the incomplete response was never saved");
  });
});

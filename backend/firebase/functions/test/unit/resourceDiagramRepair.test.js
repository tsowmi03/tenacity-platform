"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  MAX_DIAGRAM_REPAIR_ATTEMPTS,
  collectDiagramOwners,
  releaseMissingRequiredDiagrams,
  repairDiagrams,
  verifyDiagram,
} = require("../../src/resources/diagramRepair");

const job = { jobId: "job-1", year: 9, subject: "maths" };

// A rectangle whose width label cannot be placed: real input, real layout
// failure (DIAGRAM_LAYOUT_ERROR), so the tests below exercise the production
// validator and renderer rather than a stand-in for them.
const UNPLACEABLE_RECTANGLE = Object.freeze({
  type: "rectangle",
  dimensions: { width: 8, height: 4 },
  unit: "cm",
  dimensionLabels: {
    width: "a very long label indeed that will never fit anywhere at all",
  },
});

const GOOD_RECTANGLE = Object.freeze({
  type: "rectangle",
  dimensions: { width: 8, height: 4 },
  unit: "cm",
  dimensionLabels: { width: "x" },
});

/** A worksheet carrying one diagram, required unless told otherwise. */
function documentFixture({ required = true, diagram = UNPLACEABLE_RECTANGLE } = {}) {
  return {
    title: "Measurement",
    questions: [
      {
        number: 1,
        stem: "The rectangle has an area of 32 cm². Find the width x.",
        marks: 3,
        skill: "Area of a rectangle",
        difficulty: "medium",
        diagram: { ...diagram },
        diagramRequired: required,
        parts: null,
      },
    ],
    answers: [{ number: 1, answer: "x = 8 cm", workingOut: "32 ÷ 4 = 8", marks: 3 }],
  };
}

/**
 * A callAi stub that answers the two kinds of call this pass makes, told apart
 * by their system prompt. `repairs` is consumed one per repair call; `verdicts`
 * one per faithfulness check. An Error in either list is thrown instead.
 */
function stubCallAi({ repairs = [], verdicts = [], calls = [] } = {}) {
  const repairQueue = [...repairs];
  const verdictQueue = [...verdicts];
  return async ({ systemPrompt, userMessage, responseSchema, signal, model }) => {
    const kind = systemPrompt.startsWith("You are repairing") ? "repair" : "judge";
    calls.push({ kind, userMessage, constrained: Boolean(responseSchema), signal, model });
    const next = kind === "repair" ? repairQueue.shift() : verdictQueue.shift();
    if (next instanceof Error) throw next;
    if (next === undefined) {
      throw new Error(`stub ran out of ${kind} answers`);
    }
    return { parsed: kind === "repair" ? { diagram: next } : next, raw: "{}" };
  };
}

const faithful = { faithful: true, reason: "8 cm base and 4 cm height match the question" };
const unfaithful = { faithful: false, reason: "the diagram shows 10 cm, the question says 8 cm" };

const run = (parsed, stub, overrides = {}) =>
  repairDiagrams({ job, parsed, callAi: stub, model: "claude-opus-5-5", ...overrides });

describe("diagram repair: finding the diagrams to check", () => {
  it("finds diagrams on questions, sub-parts, and nested booklet sections", () => {
    const owners = collectDiagramOwners({
      questions: [
        { number: 1, stem: "Whole question.", diagram: { type: "rectangle" } },
        {
          number: 4,
          stem: "Has parts.",
          parts: [
            { label: "a", stem: "Part with a clock.", diagram: { type: "clock" } },
            { label: "b", stem: "No visual.", diagram: null },
          ],
        },
      ],
      subTopics: [
        {
          practiceQuestions: [
            { number: 2, stem: "Booklet question.", diagram: { type: "number-line" } },
          ],
        },
      ],
    });

    assert.deepEqual(
      owners.map((entry) => [entry.label, entry.owner.diagram.type]),
      [
        ["Question 1", "rectangle"],
        ["Question 4 part a", "clock"],
        ["Question 2", "number-line"],
      ]
    );
  });

  it("reads a question's requirement, marks, and text off the owner", () => {
    const [entry] = collectDiagramOwners(documentFixture({ required: false }));
    assert.equal(entry.required, false);
    assert.equal(entry.marks, 3);
    assert.match(entry.question, /area of 32 cm/);
  });
});

describe("diagram repair: a failure that repairs", () => {
  it("replaces a diagram that fails layout with one that validates and renders", async () => {
    const parsed = documentFixture();
    const calls = [];
    const result = await run(
      parsed,
      stubCallAi({ repairs: [GOOD_RECTANGLE], verdicts: [faithful], calls })
    );

    assert.equal(result.changed, true);
    assert.deepEqual(result.warnings, []);
    assert.deepEqual(parsed.questions[0].diagram, GOOD_RECTANGLE);
    assert.equal(result.summary.attempted, 1);
    assert.equal(result.summary.repaired, 1);
    // One repair call and one faithfulness check, and the budget charges both.
    assert.equal(result.summary.calls, 2);
    assert.deepEqual(calls.map((call) => call.kind), ["repair", "judge"]);
  });

  it("keeps trying, up to three attempts, until one is accepted", async () => {
    const parsed = documentFixture();
    const calls = [];
    const result = await run(
      parsed,
      stubCallAi({
        // First comes back still unplaceable, second is rejected as wrong, third lands.
        repairs: [UNPLACEABLE_RECTANGLE, GOOD_RECTANGLE, GOOD_RECTANGLE],
        verdicts: [unfaithful, faithful],
        calls,
      })
    );

    assert.equal(result.summary.repaired, 1);
    // Attempt 1 fails validation before it ever reaches the judge (1 call).
    // Attempts 2 and 3 both validate and go to judgement (2 calls each) — 5
    // calls total, all charged against the same resource-wide ceiling.
    assert.equal(result.summary.calls, 5);
    assert.equal(result.summary.attempts[0].attempts, 3);
    assert.equal(result.summary.attempts[0].outcome, "repaired");
    assert.deepEqual(
      result.summary.attempts[0].trail.map((row) => row.outcome),
      ["detected", "invalid", "rejected", "accepted"]
    );
  });

  it("changes the diagram and nothing else about the question", async () => {
    const parsed = documentFixture();
    const before = JSON.parse(JSON.stringify(parsed));

    await run(parsed, stubCallAi({ repairs: [GOOD_RECTANGLE], verdicts: [faithful] }));

    before.questions[0].diagram = GOOD_RECTANGLE;
    assert.deepEqual(parsed, before);
  });

  it("never puts the answer in front of the model it asks for a diagram", async () => {
    const parsed = documentFixture();
    const calls = [];
    await run(parsed, stubCallAi({ repairs: [GOOD_RECTANGLE], verdicts: [faithful], calls }));

    for (const call of calls) {
      assert.equal(call.userMessage.includes("32 ÷ 4 = 8"), false);
      assert.equal(call.userMessage.includes("x = 8 cm"), false);
    }
  });

  it("costs nothing when every diagram is already sound", async () => {
    const parsed = documentFixture({ diagram: GOOD_RECTANGLE });
    const calls = [];
    const result = await run(parsed, stubCallAi({ calls }));

    assert.equal(result.changed, false);
    assert.equal(result.summary.checked, 1);
    assert.equal(result.summary.attempted, 0);
    assert.deepEqual(calls, []);
  });
});

describe("diagram repair: exhausted attempts", () => {
  it("omits an optional diagram with the existing warning once its attempts are spent", async () => {
    const parsed = documentFixture({ required: false });
    const result = await run(
      parsed,
      stubCallAi({
        repairs: Array(MAX_DIAGRAM_REPAIR_ATTEMPTS).fill(UNPLACEABLE_RECTANGLE),
      })
    );

    assert.equal(parsed.questions[0].diagram, null);
    assert.equal(parsed.questions[0].diagramRequired, false);
    assert.equal(result.summary.omitted, 1);
    assert.equal(result.summary.calls, MAX_DIAGRAM_REPAIR_ATTEMPTS);
    assert.equal(result.warnings.length, 1);
    assert.equal(result.warnings[0].code, "OPTIONAL_DIAGRAM_OMITTED");
    assert.equal(result.warnings[0].diagramType, "rectangle");
    assert.match(result.warnings[0].message, /Question 1/);
  });

  // RES-129. This used to throw DIAGRAM_RENDER_ERROR and fail the whole
  // resource: on 30 November 2026 one graph cost a tutor a five-question
  // worksheet. A required diagram is now left out and reported.
  it("leaves out a required diagram it cannot repair, and never fails the resource", async () => {
    const parsed = documentFixture({ required: true });
    const result = await run(
      parsed,
      stubCallAi({
        repairs: Array(MAX_DIAGRAM_REPAIR_ATTEMPTS).fill(UNPLACEABLE_RECTANGLE),
      })
    );

    assert.equal(parsed.questions[0].diagram, null);
    assert.equal(parsed.questions[0].diagramRequired, false, "the build refuses 'required' beside no diagram");
    assert.equal(result.changed, true);
    assert.equal(result.summary.failed, 0);
    assert.equal(result.summary.omitted, 1);
    assert.equal(result.summary.requiredOmitted, 1);
    assert.equal(result.summary.attempts[0].outcome, "omitted");
    assert.equal(result.summary.attempts[0].diagramRequired, true);
    assert.equal(result.summary.attempts[0].attempts, MAX_DIAGRAM_REPAIR_ATTEMPTS);
    // The tutor is told which question lost its diagram, and the caller can
    // reword that question or keep the warning.
    assert.match(result.warnings[0].message, /Question 1 needs a diagram that couldn't be made/);
    assert.deepEqual(result.omissions.map(({ label, required, owner }) => ({ label, required, same: owner === parsed.questions[0] })),
      [{ label: "Question 1", required: true, same: true }]);
  });

  it("does not repair towards a diagram type the renderer does not have", async () => {
    const parsed = documentFixture({ required: false, diagram: { type: "hologram" } });
    const calls = [];
    const result = await run(parsed, stubCallAi({ calls }));

    assert.deepEqual(calls, [], "there is no corrected spec of an unsupported type to ask for");
    assert.equal(parsed.questions[0].diagram, null);
    assert.equal(result.summary.omitted, 1);
  });
});

// RES-129. The repair that failed a booklet on 30 November 2026 swapped one
// mistake for another: each call was shown the ORIGINAL specification with only
// the latest reason, so the third call was identical to the first.
describe("diagram repair: what each attempt is told", () => {
  const OTHER_BAD_RECTANGLE = { type: "rectangle", dimensions: { width: 8, height: 4 }, unit: "cm", dimensionLabels: { height: "another label far too long to place beside the short side of it" } };

  it("shows every earlier attempt with the reason it was rejected", async () => {
    const parsed = documentFixture();
    const calls = [];
    const result = await run(parsed, stubCallAi({
      repairs: [OTHER_BAD_RECTANGLE, UNPLACEABLE_RECTANGLE, GOOD_RECTANGLE],
      verdicts: [faithful],
      calls,
    }));

    const repairs = calls.filter((call) => call.kind === "repair");
    assert.equal(repairs.length, 3);
    assert.equal(result.summary.repaired, 1);
    // The first call has nothing to look back on.
    assert.equal(repairs[0].userMessage.includes("Repair attempt"), false);
    // The third sees both rejected attempts, each beside its own reason.
    assert.match(repairs[2].userMessage, /Repair attempt 1, which was also rejected:[\s\S]*another label far too long[\s\S]*Why it was rejected:/);
    assert.match(repairs[2].userMessage, /Repair attempt 2, which was also rejected:[\s\S]*a very long label indeed[\s\S]*Why it was rejected:/);
    assert.match(repairs[2].userMessage, /avoid EVERY failure listed above/);
    // The original and why it failed stay in every call.
    for (const call of repairs) assert.match(call.userMessage, /The specification that failed:[\s\S]*Why it failed:/);
  });

  it("never sends the same request twice, so a saved answer cannot be replayed as a new attempt", async () => {
    const parsed = documentFixture({ required: false });
    const calls = [];
    await run(parsed, stubCallAi({
      // The ping-pong: A, B, A, B.
      repairs: [OTHER_BAD_RECTANGLE, UNPLACEABLE_RECTANGLE, OTHER_BAD_RECTANGLE, UNPLACEABLE_RECTANGLE],
      calls,
    }));

    const messages = calls.filter((call) => call.kind === "repair").map((call) => call.userMessage);
    assert.equal(messages.length, MAX_DIAGRAM_REPAIR_ATTEMPTS);
    assert.equal(new Set(messages).size, messages.length);
  });
});

describe("diagram repair: the backup model", () => {
  it("gives the second half of the attempts to the backup model, and keeps the check on the main one", async () => {
    const parsed = documentFixture({ required: false });
    const calls = [];
    const result = await run(parsed, stubCallAi({
      repairs: [UNPLACEABLE_RECTANGLE, UNPLACEABLE_RECTANGLE, GOOD_RECTANGLE],
      verdicts: [faithful],
      calls,
    }), { backupModel: "gpt-6.1-sol" });

    assert.deepEqual(calls.map((call) => [call.kind, call.model]), [
      ["repair", "claude-opus-5-5"],
      ["repair", "claude-opus-5-5"],
      ["repair", "gpt-6.1-sol"],
      ["judge", "claude-opus-5-5"],
    ]);
    assert.equal(result.summary.repaired, 1);
    assert.deepEqual(parsed.questions[0].diagram, GOOD_RECTANGLE);
  });

  it("hands the attempts back to the main model when the backup cannot be reached", async () => {
    const parsed = documentFixture({ required: false });
    const calls = [];
    const result = await run(parsed, stubCallAi({
      repairs: [UNPLACEABLE_RECTANGLE, UNPLACEABLE_RECTANGLE, Object.assign(new Error("401 invalid x-api-key"), { status: 401 }), UNPLACEABLE_RECTANGLE, GOOD_RECTANGLE],
      verdicts: [faithful],
      calls,
    }), { backupModel: "gpt-6.1-sol" });

    assert.deepEqual(calls.filter((call) => call.kind === "repair").map((call) => call.model),
      ["claude-opus-5-5", "claude-opus-5-5", "gpt-6.1-sol", "claude-opus-5-5", "claude-opus-5-5"]);
    assert.equal(result.summary.repaired, 1);
  });

  it("loses the diagram, not the booklet, when a repair call has used up its retries", async () => {
    const exhausted = () => Object.assign(new Error("This stage could not finish after bounded retries."), { code: "RESOURCE_RECOVERY_EXHAUSTED", resourceControl: true });
    const parsed = documentFixture({ required: true });
    const calls = [];
    const result = await run(parsed, stubCallAi({
      repairs: [UNPLACEABLE_RECTANGLE, UNPLACEABLE_RECTANGLE, exhausted(), exhausted(), exhausted()],
      calls,
    }), { backupModel: "gpt-6.1-sol" });

    assert.equal(result.summary.requiredOmitted, 1);
    assert.equal(parsed.questions[0].diagram, null);
    // The backup failed once and was dropped; the main model took the attempts back.
    assert.deepEqual(calls.map((call) => call.model), ["claude-opus-5-5", "claude-opus-5-5", "gpt-6.1-sol", "claude-opus-5-5", "claude-opus-5-5"]);
  });

  it("treats a check that has used up its retries as unavailable, not as the end of the job", async () => {
    const exhausted = Object.assign(new Error("exhausted"), { code: "RESOURCE_RECOVERY_EXHAUSTED", resourceControl: true });
    const parsed = documentFixture({ required: false });
    const result = await run(parsed, stubCallAi({ repairs: Array(8).fill(GOOD_RECTANGLE), verdicts: Array(8).fill(exhausted) }));
    assert.equal(result.summary.omitted, 1);
    assert.equal(parsed.questions[0].diagram, null, "an unchecked diagram is still not delivered");
  });

  it("still hands the job on, or stops it, when the stage runner says so", async () => {
    for (const code of ["RESOURCE_STAGE_YIELD", "RESOURCE_SUPERSEDED"]) {
      const control = Object.assign(new Error("control"), { code, resourceControl: true });
      await assert.rejects(() => run(documentFixture(), stubCallAi({ repairs: [control] })), { code });
      await assert.rejects(() => run(documentFixture(), stubCallAi({ repairs: [GOOD_RECTANGLE], verdicts: [control] })), { code });
    }
  });

  it("uses one model throughout when there is no backup", async () => {
    const parsed = documentFixture({ required: false });
    const calls = [];
    await run(parsed, stubCallAi({ repairs: Array(MAX_DIAGRAM_REPAIR_ATTEMPTS).fill(UNPLACEABLE_RECTANGLE), calls }));
    assert.deepEqual([...new Set(calls.map((call) => call.model))], ["claude-opus-5-5"]);
  });
});

describe("diagram repair: near-misses and missing diagrams (RES-129)", () => {
  // The specification from the booklet that failed on 30 November 2026.
  const TANGENT_GRAPH = {
    type: "function-plot", minX: 0, maxX: 8, minY: 0, maxY: 32,
    functions: [
      { type: "custom", expression: "x*sqrt(x)+12/sqrt(x)", label: "y = x√x + 12/√x, x > 0" },
      { type: "linear", m: 2.25, b: 5, label: "tangent" },
    ],
    points: [{ x: 4, y: 14, label: "P" }, { x: 4, y: 0, label: "4" }],
  };

  it("draws the graph that failed a booklet without a single repair call", async () => {
    const parsed = { questions: [{ number: 4, stem: "Use the diagram to answer the following.", marks: 9, diagram: structuredClone(TANGENT_GRAPH), diagramRequired: true }] };
    const calls = [];
    const result = await run(parsed, stubCallAi({ calls }));

    assert.deepEqual(calls, []);
    assert.equal(result.summary.attempted, 0);
    assert.equal(result.summary.normalised, 1);
    assert.equal(result.changed, true, "the stored document must be the one that was built");
    assert.deepEqual(parsed.questions[0].diagram.functions[0], { type: "expression", expr: "x*sqrt(x)+12/sqrt(x)", label: "y = x√x + 12/√x, x > 0" });
    await verifyDiagram(parsed.questions[0].diagram, { label: "Question 4", required: true });
  });

  it("puts a repaired diagram's near-misses right too", async () => {
    const parsed = { questions: [{ number: 4, stem: "Use the diagram.", marks: 9, diagramRequired: true,
      diagram: { type: "function-plot", minX: 0, maxX: 8, minY: 0, maxY: 32, functions: [{ type: "expression", expr: "this is not a formula" }] } }] };
    const result = await run(parsed, stubCallAi({ repairs: [structuredClone(TANGENT_GRAPH)], verdicts: [faithful] }));

    assert.equal(result.summary.repaired, 1);
    assert.equal(parsed.questions[0].diagram.functions[0].type, "expression");
    assert.equal(parsed.questions[0].diagram.functions[0].expr, "x*sqrt(x)+12/sqrt(x)");
  });

  it("releases a question marked as needing a diagram it does not have", async () => {
    // The revision that failed on 30 November 2026: "diagramRequired cannot be
    // true when diagram is null" stopped the whole 30-question worksheet.
    const parsed = { questions: [
      { number: 20, stem: "No diagram needed.", marks: 2, diagram: null, diagramRequired: false },
      { number: 21, stem: "Find the equation of the tangent shown.", marks: 3, diagram: null, diagramRequired: true, diagramType: "function-plot",
        parts: [{ label: "a", stem: "State the gradient.", marks: 1, diagram: null, diagramRequired: true }] },
    ] };
    const calls = [];
    const result = await run(parsed, stubCallAi({ calls }));

    assert.deepEqual(calls, []);
    assert.equal(parsed.questions[1].diagramRequired, false);
    assert.equal(parsed.questions[1].parts[0].diagramRequired, false);
    assert.equal(result.changed, true);
    assert.equal(result.summary.requiredOmitted, 2);
    assert.deepEqual(result.omissions.map(({ label, diagramType, required }) => ({ label, diagramType, required })), [
      { label: "Question 21", diagramType: "function-plot", required: true },
      { label: "Question 21 part a", diagramType: "unknown", required: true },
    ]);
    assert.deepEqual(result.warnings.map((warning) => warning.diagramLabel), ["Question 21", "Question 21 part a"]);
    assert.deepEqual(releaseMissingRequiredDiagrams(parsed), [], "nothing is left to release");
  });

  it("leaves alone a question that has its diagram or never needed one", () => {
    const parsed = { title: "T", diagramRequired: true, questions: [
      { number: 1, stem: "Has one.", diagram: { ...GOOD_RECTANGLE }, diagramRequired: true },
      { number: 2, stem: "Needs none.", diagram: null, diagramRequired: false },
      { number: 3, stem: "Unset.", diagram: null },
    ] };
    assert.deepEqual(releaseMissingRequiredDiagrams(parsed), []);
    assert.equal(parsed.questions[0].diagramRequired, true);
  });
});

describe("diagram repair: sub-part context", () => {
  it("carries the parent question's stem into a sub-part's repair and judge calls", async () => {
    const parsed = {
      title: "Measurement",
      questions: [
        {
          number: 5,
          stem: "The rectangle below has an area of 32 cm\u00b2.",
          marks: 3,
          parts: [
            {
              label: "a",
              stem: "Find the width x.",
              marks: 3,
              diagram: { ...UNPLACEABLE_RECTANGLE },
              diagramRequired: true,
            },
          ],
        },
      ],
    };
    const calls = [];
    const result = await run(
      parsed,
      stubCallAi({ repairs: [GOOD_RECTANGLE], verdicts: [faithful], calls })
    );

    assert.equal(result.summary.repaired, 1);
    for (const call of calls) {
      assert.match(call.userMessage, /area of 32 cm/);
      assert.match(call.userMessage, /Find the width x/);
    }
  });

  it("does not duplicate the stem when a part restates it verbatim", async () => {
    const owners = collectDiagramOwners({
      questions: [
        {
          number: 5,
          stem: "Find the width x.",
          parts: [{ label: "a", stem: "Find the width x.", diagram: { type: "rectangle" } }],
        },
      ],
    });
    assert.equal(owners[0].question, "Find the width x.");
  });

  it("still names the parent question with no stem of its own on the part", () => {
    const owners = collectDiagramOwners({
      questions: [
        {
          number: 5,
          stem: "The rectangle below has an area of 32 cm\u00b2.",
          parts: [{ label: "a", diagram: { type: "rectangle" } }],
        },
      ],
    });
    assert.equal(owners[0].question, "The rectangle below has an area of 32 cm\u00b2.");
  });
});

describe("diagram repair: type substitution", () => {
  it("rejects a repair that swaps in a different diagram type", async () => {
    const parsed = documentFixture({ required: false, diagram: { type: "tree-diagram", branches: [] } });
    const calls = [];
    const result = await run(
      parsed,
      stubCallAi({
        // The model returns a plausible, renderable diagram — just the wrong kind.
        repairs: Array(MAX_DIAGRAM_REPAIR_ATTEMPTS).fill({ type: "clock", hour: 3, minute: 0 }),
        calls,
      })
    );

    assert.equal(parsed.questions[0].diagram, null);
    assert.equal(result.summary.repaired, 0);
    assert.equal(result.summary.omitted, 1);
    // Rejected before the faithfulness check ever runs — a wrong diagram kind
    // is not something the judge needs to weigh in on.
    assert.equal(calls.filter((call) => call.kind === "judge").length, 0);
    assert.match(result.summary.attempts[0].reason, /not the requested "tree-diagram"/);
  });
});

describe("diagram repair: the faithfulness gate", () => {
  it("rejects a diagram that renders perfectly but contradicts its question", async () => {
    const parsed = documentFixture({ required: false });
    const calls = [];
    const result = await run(
      parsed,
      stubCallAi({
        repairs: Array(MAX_DIAGRAM_REPAIR_ATTEMPTS).fill(GOOD_RECTANGLE),
        verdicts: Array(MAX_DIAGRAM_REPAIR_ATTEMPTS).fill(unfaithful),
        calls,
      })
    );

    assert.equal(parsed.questions[0].diagram, null, "a mismatched diagram is not delivered");
    assert.equal(result.summary.repaired, 0);
    assert.equal(result.summary.omitted, 1);
    assert.equal(calls.filter((call) => call.kind === "judge").length, MAX_DIAGRAM_REPAIR_ATTEMPTS);
    assert.match(result.warnings[0].detail, /did not match the question/);
  });

  it("tells the next attempt why the last one was rejected", async () => {
    const parsed = documentFixture();
    const calls = [];
    await run(
      parsed,
      stubCallAi({
        repairs: [GOOD_RECTANGLE, GOOD_RECTANGLE],
        verdicts: [unfaithful, faithful],
        calls,
      })
    );

    const secondRepair = calls.filter((call) => call.kind === "repair")[1];
    assert.match(secondRepair.userMessage, /the diagram shows 10 cm, the question says 8 cm/);
  });

  it("does not accept a diagram it could not check, and stops rather than looping", async () => {
    const parsed = documentFixture({ required: false });
    const calls = [];
    const result = await run(
      parsed,
      stubCallAi({
        repairs: Array(8).fill(GOOD_RECTANGLE),
        verdicts: Array(8).fill(new Error("checker unavailable")),
        calls,
      })
    );

    assert.equal(parsed.questions[0].diagram, null);
    assert.equal(result.summary.repaired, 0);
    // The outage gives the attempt back, so the cap that ends this is the
    // outage cap — bounded, not unbounded.
    assert.equal(calls.filter((call) => call.kind === "judge").length, MAX_DIAGRAM_REPAIR_ATTEMPTS);
  });
});

describe("diagram repair: budgets and cancellation", () => {
  it("stops spending once the resource-wide call ceiling is reached", async () => {
    const parsed = {
      title: "Many diagrams",
      questions: [1, 2, 3].map((number) => ({
        number,
        stem: `Question ${number}.`,
        marks: 2,
        diagram: { ...UNPLACEABLE_RECTANGLE },
        diagramRequired: false,
      })),
    };
    const calls = [];
    const result = await run(
      parsed,
      stubCallAi({ repairs: Array(12).fill(UNPLACEABLE_RECTANGLE), calls }),
      { maxRepairCalls: MAX_DIAGRAM_REPAIR_ATTEMPTS + 1 }
    );

    assert.equal(calls.filter((call) => call.kind === "repair").length, MAX_DIAGRAM_REPAIR_ATTEMPTS + 1);
    assert.equal(result.summary.calls, MAX_DIAGRAM_REPAIR_ATTEMPTS + 1);
    assert.equal(result.summary.omitted, 3, "every diagram still reaches a final outcome");
    // Q1 spends all its attempts, Q2 gets one before the ceiling, Q3 gets none —
    // and the two that ran into it say so rather than looking like three
    // genuine failures.
    const budgeted = result.summary.attempts.filter((row) => row.budgetExhausted);
    assert.equal(budgeted.length, 2);
    assert.deepEqual(
      result.summary.attempts.map((row) => row.attempts),
      [MAX_DIAGRAM_REPAIR_ATTEMPTS, 1, 0]
    );
  });

  it("aborts as soon as the tutor cancels, without spending another call", async () => {
    const parsed = documentFixture({ required: false });
    const calls = [];
    let cancelled = false;
    const stub = stubCallAi({ repairs: Array(3).fill(UNPLACEABLE_RECTANGLE), calls });

    await assert.rejects(
      () =>
        run(parsed, async (args) => {
          cancelled = true;
          return stub(args);
        }, { isCancelled: () => cancelled }),
      /cancelled/i
    );

    assert.equal(calls.length, 1, "the cancel is noticed before the next attempt is bought");
    assert.ok(parsed.questions[0].diagram, "a cancelled job leaves the document alone");
  });

  it("checks for a cancel before it touches the first diagram", async () => {
    const parsed = documentFixture();
    await assert.rejects(
      () => run(parsed, stubCallAi({}), { isCancelled: () => true }),
      /cancelled/i
    );
  });
});

describe("diagram repair: the production verify path", () => {
  it("rejects invalid, unrenderable, and unplaceable specifications alike", async () => {
    const cases = [
      { type: "rectangle", dimensions: { width: "3x + 1", height: 4 }, unit: "cm" },
      { type: "not-a-diagram" },
      UNPLACEABLE_RECTANGLE,
    ];
    for (const spec of cases) {
      await assert.rejects(
        () => verifyDiagram(spec, { label: "Q1", required: true }),
        (err) => ["DIAGRAM_RENDER_ERROR", "DIAGRAM_LAYOUT_ERROR"].includes(err.code)
      );
    }
  });

  it("accepts a diagram the document builder can draw", async () => {
    await verifyDiagram(GOOD_RECTANGLE, { label: "Q1", required: true });
  });
});

describe("diagram repair: wired into the generation pipeline", () => {
  const { runGenerationPipeline } = require("../../src/resources");

  function fakeStorage() {
    const saved = [];
    return {
      saved,
      bucket: () => ({
        file: (path) => ({
          async save(buffer, options) {
            saved.push({ path, buffer, options });
          },
        }),
      }),
    };
  }

  const worksheetJson = {
    title: "Area Worksheet",
    subject: "maths",
    year: 9,
    topic: "Area of rectangles",
    totalMarks: 3,
    questions: [
      {
        number: 1,
        stem: "The rectangle has an area of 32 cm². Find the width x.",
        marks: 3,
        workingLines: 2,
        parts: null,
        diagram: { ...UNPLACEABLE_RECTANGLE },
        diagramRequired: true,
      },
    ],
    answers: [{ questionNumber: 1, partLabel: null, answer: "x = 8 cm" }],
  };

  const pipelineJob = {
    jobId: "job-1",
    attemptId: "attempt-1",
    createdBy: "tutor-1",
    studentName: "Mei Tanaka",
    subject: "maths",
    year: 9,
    resourceType: "worksheet",
    model: "claude-opus-5-5",
    customPrompt: "One area question.",
  };

  it("repairs a broken diagram before the document is built, and stores what it built", async () => {
    const storage = fakeStorage();
    const kinds = [];

    const result = await runGenerationPipeline(pipelineJob, {
      storage,
      anthropicApiKey: "test-key",
      clock: () => new Date("2026-05-23T00:00:00.000Z"),
      callAi: async ({ systemPrompt }) => {
        if (systemPrompt.startsWith("You are repairing")) {
          kinds.push("repair");
          return { parsed: { diagram: GOOD_RECTANGLE }, raw: "{}" };
        }
        if (systemPrompt.startsWith("You are checking whether")) {
          kinds.push("judge");
          return { parsed: faithful, raw: "{}" };
        }
        kinds.push("generate");
        return {
          parsed: JSON.parse(JSON.stringify(worksheetJson)),
          raw: JSON.stringify(worksheetJson),
        };
      },
    });

    assert.deepEqual(kinds, ["generate", "repair", "judge"]);
    // A real DOCX came out the other side — the repaired diagram rendered.
    assert.equal(storage.saved[0].buffer.subarray(0, 2).toString("utf8"), "PK");
    // generatedJson is what was built, not what the model first said, so a
    // retry or a revision reads the document the tutor actually received.
    const stored = JSON.parse(result.generatedJson);
    assert.deepEqual(stored.questions[0].diagram, GOOD_RECTANGLE);
    assert.equal(result.diagramRepairs.repaired, 1);
    assert.equal(result.diagramRepairs.provider, "anthropic");
  });

  // RES-129. The job used to fail here with DIAGRAM_RENDER_ERROR.
  it("delivers the resource with a warning when a required diagram cannot be saved", async () => {
    const storage = fakeStorage();
    const result = await runGenerationPipeline(pipelineJob, {
      storage,
      anthropicApiKey: "test-key",
      clock: () => new Date("2026-05-23T00:00:00.000Z"),
      callAi: async ({ systemPrompt }) => {
        if (systemPrompt.startsWith("You are repairing")) {
          return { parsed: { diagram: UNPLACEABLE_RECTANGLE }, raw: "{}" };
        }
        return {
          parsed: JSON.parse(JSON.stringify(worksheetJson)),
          raw: JSON.stringify(worksheetJson),
        };
      },
    });

    assert.equal(storage.saved[0].buffer.subarray(0, 2).toString("utf8"), "PK", "a real document was built");
    const stored = JSON.parse(result.generatedJson);
    assert.equal(stored.questions[0].diagram, null);
    assert.equal(stored.questions[0].diagramRequired, false);
    assert.equal(result.diagramRepairs.requiredOmitted, 1);
    assert.equal(result.diagramRepairs.failed, 0);
    assert.ok(result.warnings.some((warning) => /Question 1 needs a diagram that couldn't be made/.test(warning.message)),
      "the tutor is told which question lost its diagram");
  });

  // RES-131. The same booklet, when a replacement can be written: the
  // question is replaced on the same marks, and there is nothing to warn about.
  it("replaces the question when its required diagram cannot be saved", async () => {
    const storage = fakeStorage();
    const kinds = [];
    const result = await runGenerationPipeline(pipelineJob, {
      storage,
      anthropicApiKey: "test-key",
      clock: () => new Date("2026-05-23T00:00:00.000Z"),
      callAi: async ({ systemPrompt, userMessage }) => {
        const text = String(userMessage);
        if (systemPrompt.startsWith("You are repairing")) return { parsed: { diagram: UNPLACEABLE_RECTANGLE }, raw: "{}" };
        if (systemPrompt.startsWith("Each item below is a whole exam question")) { kinds.push("judge"); return { parsed: { items: [{ index: 1, outcome: "needs_diagram", stem: "", parts: [] }] } }; }
        if (/Proposed answer:/.test(text)) { kinds.push("check"); return { parsed: { answer: "8 cm", agrees: true, note: "" } }; }
        if (/has a question that cannot be printed/.test(text)) { kinds.push("write"); return { parsed: { stem: "A rectangle is 4 cm long and has an area of 32 cm². Find its width.", options: [], answer: "8 cm", workingOut: "32 ÷ 4 = 8" } }; }
        return { parsed: JSON.parse(JSON.stringify(worksheetJson)), raw: JSON.stringify(worksheetJson) };
      },
    });

    assert.deepEqual(kinds, ["judge", "write", "check"]);
    assert.equal(storage.saved[0].buffer.subarray(0, 2).toString("utf8"), "PK");
    const stored = JSON.parse(result.generatedJson);
    assert.equal(stored.questions[0].stem, "A rectangle is 4 cm long and has an area of 32 cm². Find its width.");
    assert.deepEqual({ number: stored.questions[0].number, marks: stored.questions[0].marks, diagram: stored.questions[0].diagram }, { number: 1, marks: 3, diagram: null });
    assert.equal(stored.answers[0].answer, "8 cm");
    assert.equal(stored.totalMarks, 3);
    assert.deepEqual(result.warnings, [], "the warning is shown only if replacement also fails");
    assert.deepEqual(result.replacedQuestions.map(({ label, with: how, cause }) => ({ label, how, cause })), [{ label: "Question 1", how: "written", cause: "diagram" }]);
    assert.match(result.replacedQuestions[0].reason, /\S/, "the job's details say why");
    // The plotter's failure is still recorded, so the alert and the Gaps tab see it.
    assert.equal(result.diagramRepairs.requiredOmitted, 1);
  });
});

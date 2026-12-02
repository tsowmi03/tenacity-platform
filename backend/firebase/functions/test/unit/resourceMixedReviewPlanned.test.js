"use strict";
// RES-140. On 1 December 2026 two maths mixed reviews asking for "8 hours
// worth" of holiday work failed after 18 and 36 minutes: a mixed review was
// written in one model call, which ran out the six-minute stage limit on every
// attempt. A mixed review is now planned and written in saved batches, and the
// resource types still written in one call refuse an oversized request.
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { createDurableCaller } = require("../../src/resources/durableStages");
const { generatePlannedResource, usesPlannedGeneration, validatePlan } = require("../../src/resources/plannedGeneration");
const { requestedWorkloadMinutes } = require("../../src/resources/contentVerification");

const YEAR_10 = "I want a holiday booklet which is a review of the major topics in year 10 especially algebra, linear algebra, quadratics, trigonometry and other major topics. Make sure its enough for 8 hours worth";

function harness(extra = {}) {
  const values = new Map();
  const events = [];
  const current = { jobId: "job", runId: "run", status: "processing", attemptId: "a", invocationId: "i", generationVersion: 1,
    resourceType: "mixed-review", subject: "maths", year: 10, answerMode: "worked", createdBy: "tutor", ...extra };
  const job = () => ({ ...current, ref: {}, resourceLogSink: (_m, data) => events.push(data) });
  const db = { collection: () => ({ doc: () => ({}) }), runTransaction: async (fn) => fn({ get: async () => ({ exists: true, data: () => current }), update: (_ref, patch) => Object.assign(current, patch) }) };
  const storage = { bucket: () => ({ file: (key) => ({ download: async () => {
    if (!values.has(key)) throw Object.assign(new Error("missing"), { code: 404 });
    return [Buffer.from(values.get(key))];
  }, save: async (data) => values.set(key, data) }) }) };
  return { current, values, events, job, db, storage,
    caller(callAi, options = {}) { return createDurableCaller({ job: job(), db, storage, callAi, ...options }); } };
}

// `count` questions over two topic groups, each estimated at `each` minutes.
function plan({ count = 12, each = 5, timeAllowed = "" } = {}) {
  return { title: "Year 10 Holiday Review", clarification: "", clarificationOptions: [], timeAllowed, requestedTotal: 0, requestedTotalEvidence: "",
    topics: [{ name: "Algebra", evidence: "algebra" }, { name: "Trigonometry", evidence: "trigonometry" }],
    questions: Array.from({ length: count }, (_, i) => ({ number: i + 1, topic: i < count / 2 ? "Algebra" : "Trigonometry",
      section: i < count / 2 ? "Algebra" : "Trigonometry", difficulty: "increasing", marks: 2, focus: `skill ${i + 1}`, sourceIds: [], estimatedMinutes: each })) };
}

function fakeProvider(savedPlan, calls, { reviewMinutes = 5 } = {}) {
  return async (req) => {
    calls.push(req);
    if (req.systemPrompt.startsWith("Plan an educational")) return { parsed: structuredClone(savedPlan), provider: "openai" };
    if (req.systemPrompt.startsWith("Independently audit")) {
      const parsed = JSON.parse(req.userMessage.split("GENERATED RESOURCE TO CHECK: ")[1]);
      const questions = parsed.sections.flatMap((section) => section.questions);
      return { parsed: { scopePass: true, difficultyPass: true, issues: [], questions: questions.map((q) => ({ number: q.number, coveredSourceIds: [], estimatedMinutes: reviewMinutes })) } };
    }
    const specs = req.userMessage.match(/SAVED PLAN .*?: (\[.*\])\nGenerate/);
    if (specs) {
      const questions = JSON.parse(specs[1]).map((q) => ({ number: q.number, marks: q.marks, stem: `Unique problem ${q.number}`, type: "short-answer", diagram: null, diagramType: "none", diagramRequired: false, parts: null }));
      // The writer returns the mixed-review shape, one group for its batch.
      return { parsed: { title: "Batch", subject: "maths", year: 10, topics: ["Batch"], totalMarks: 2 * questions.length, sections: [{ topic: "Batch", questions }], answers: [] }, provider: "openai" };
    }
    const questions = JSON.parse(req.userMessage.split("\n").at(-1));
    return { parsed: { answers: questions.map((q) => ({ questionNumber: q.number, partLabel: null, answer: "2", workingOut: "1 + 1 = 2", marks: q.marks })) }, provider: "openai" };
  };
}

async function generate(h, provider, customPrompt = YEAR_10) {
  h.current.customPrompt = customPrompt;
  for (let i = 0; i < 80; i++) {
    h.current.invocationId = String(i);
    try {
      return await generatePlannedResource({ job: h.job(), callAi: h.caller(provider), request: { model: "gpt-test", systemPrompt: "normal", maxTokens: 96000, userMessage: customPrompt } });
    } catch (err) { assert.equal(err.code, "RESOURCE_STAGE_YIELD", err.stack); }
  }
  throw new Error("did not finish");
}

describe("mixed reviews are planned and written in batches (RES-140)", () => {
  it("plans every mixed review on the planned path, and leaves one-call types alone", () => {
    assert.equal(usesPlannedGeneration({ generationVersion: 1, resourceType: "mixed-review", customPrompt: YEAR_10 }), true);
    assert.equal(usesPlannedGeneration({ generationVersion: 1, resourceType: "mixed-review", customPrompt: "20 questions total" }), true);
    assert.equal(usesPlannedGeneration({ generationVersion: 0, resourceType: "mixed-review", customPrompt: YEAR_10 }), false);
    for (const type of ["diagnostic-test", "study-guide", "topic-booklet", "custom"]) {
      assert.equal(usesPlannedGeneration({ generationVersion: 1, resourceType: type, customPrompt: YEAR_10 }), false);
    }
    // Worksheets keep their own rule: a small explicit count is one call.
    assert.equal(usesPlannedGeneration({ generationVersion: 1, resourceType: "worksheet", customPrompt: "10 questions" }), false);
    assert.equal(usesPlannedGeneration({ generationVersion: 1, resourceType: "practice-paper", customPrompt: "10 questions" }), true);
  });

  it("writes the 8-hour booklet in small saved batches and prints one group per topic", async () => {
    const h = harness();
    const calls = [];
    // 96 questions of 5 minutes: the 480 minutes the tutor asked for.
    const result = await generate(h, fakeProvider(plan({ count: 96, each: 5, timeAllowed: "480 minutes" }), calls));
    const batches = calls.filter((c) => /SAVED PLAN \(overrides/.test(c.userMessage));
    assert.equal(batches.length, 20, "96 worked questions in batches of five");
    assert.ok(batches.every((c) => JSON.parse(c.userMessage.match(/SAVED PLAN .*?: (\[.*\])\nGenerate/)[1]).length <= 5), "no call writes more than five questions");
    assert.deepEqual(result.parsed.sections.map((s) => [s.topic, s.questions.length]), [["Algebra", 48], ["Trigonometry", 48]]);
    assert.deepEqual(result.parsed.topics, ["Algebra", "Trigonometry"]);
    assert.equal(result.parsed.answers.length, 96);
    assert.equal(result.parsed.totalMarks, 192);
    assert.equal(result.contentReview.requestedMinutes, 480);
    assert.equal(result.reviewStatus, "passed");
    assert.deepEqual(result.warnings, []);
    const { buildResourceDocx } = require("../../src/resources/builder");
    const buffer = await buildResourceDocx("mixed-review", result.parsed, { subject: "maths", year: 10, answerMode: "worked" });
    assert.equal(buffer.subarray(0, 2).toString(), "PK", "the assembled booklet builds a DOCX");
  });

  it("splits a batch that times out instead of sending the same call again", async () => {
    const h = harness({ answerMode: "none" });
    const calls = [];
    const provider = fakeProvider(plan({ count: 10 }), calls);
    let stalled = false;
    const result = await (async () => {
      h.current.customPrompt = "Review algebra and trigonometry.";
      for (let i = 0; i < 40; i++) {
        h.current.invocationId = String(i);
        try {
          return await generatePlannedResource({ job: h.job(), request: { model: "gpt-test", systemPrompt: "normal", maxTokens: 96000, userMessage: h.current.customPrompt },
            callAi: h.caller((req) => {
              // The first ten-question batch never returns.
              if (!stalled && /SAVED PLAN \(overrides/.test(req.userMessage)) { stalled = true; return new Promise(() => {}); }
              return provider(req);
            }, { timeoutMs: 40 }) });
        } catch (err) { assert.equal(err.code, "RESOURCE_STAGE_YIELD", err.stack); }
      }
      throw new Error("did not finish");
    })();
    const sizes = calls.filter((c) => /SAVED PLAN \(overrides/.test(c.userMessage)).map((c) => JSON.parse(c.userMessage.match(/SAVED PLAN .*?: (\[.*\])\nGenerate/)[1]).length);
    assert.deepEqual(sizes, [5, 5], "the timed-out batch of ten was written as two of five");
    assert.equal(result.parsed.sections.flatMap((s) => s.questions).length, 10);
    assert.ok(h.events.some((e) => e.event === "recovery.decided" && e.recoveryDecision === "split"));
  });

  it("gives the planner the booklet rules and leaves the total work to its reading", async () => {
    const h = harness({ answerMode: "none" });
    const calls = [];
    // "30 minutes a day" is a rate, not the booklet's size: a regex would read 30.
    const request = "Holiday booklet on algebra and trigonometry, 30 minutes a day for two weeks.";
    const result = await generate(h, fakeProvider(plan({ count: 84, each: 5, timeAllowed: "420 minutes" }), calls), request);
    const planner = calls.find((c) => c.systemPrompt.startsWith("Plan an educational"));
    assert.match(planner.systemPrompt, /mixed review: a booklet of revision questions grouped by topic/);
    assert.match(planner.systemPrompt, /set timeAllowed to that total in minutes/);
    assert.match(planner.userMessage, /"booklet":true/);
    assert.match(planner.userMessage, /"minutes":null/, "the regex's 30 minutes is not passed on as the size");
    assert.equal(result.contentReview.requestedMinutes, 420);
    const review = calls.find((c) => c.systemPrompt.startsWith("Independently audit"));
    assert.match(review.systemPrompt, /mixed review booklet grouped by topic.*about 420 minutes of work in total/);
  });

  it("leaves the planner prompt for worksheets and papers exactly as it was", async () => {
    const h = harness({ resourceType: "practice-paper", answerMode: "none" });
    const calls = [];
    const paper = { ...plan({ count: 4 }), timeAllowed: "20 minutes" };
    h.current.customPrompt = "A 20-minute paper on algebra and trigonometry.";
    for (let i = 0; i < 20; i++) {
      try {
        await generatePlannedResource({ job: h.job(), request: { model: "gpt-test", systemPrompt: "normal", maxTokens: 96000, userMessage: h.current.customPrompt },
          callAi: h.caller(async (req) => {
            calls.push(req);
            if (req.systemPrompt.startsWith("Plan an educational")) return { parsed: structuredClone(paper), provider: "openai" };
            if (req.systemPrompt.startsWith("Independently audit")) return { parsed: { scopePass: true, difficultyPass: true, issues: [], questions: paper.questions.map((q) => ({ number: q.number, coveredSourceIds: [], estimatedMinutes: 5 })) } };
            const questions = JSON.parse(req.userMessage.match(/SAVED PLAN .*?: (\[.*\])\nGenerate/)[1]).map((q) => ({ number: q.number, marks: q.marks, stem: `Unique problem ${q.number}`, type: "short-answer", diagram: null, diagramType: "none", diagramRequired: false, parts: null }));
            return { parsed: { title: "Paper", subject: "maths", year: 10, topics: [], totalMarks: 8, timeAllowed: "20 minutes", sections: [{ title: "batch", questions }], answers: [] }, provider: "openai" };
          }) });
        break;
      } catch (err) { assert.equal(err.code, "RESOURCE_STAGE_YIELD", err.stack); }
    }
    const planner = calls.find((c) => c.systemPrompt.startsWith("Plan an educational"));
    assert.doesNotMatch(planner.systemPrompt, /mixed review/);
    assert.doesNotMatch(planner.userMessage, /"booklet"/);
    assert.match(planner.userMessage, /"minutes":20/);
  });

  it("sends back a plan that holds far less work than the booklet's stated total", () => {
    const job = { resourceType: "mixed-review", customPrompt: YEAR_10 };
    const short = { parsed: plan({ count: 20, each: 5, timeAllowed: "480 minutes" }) };
    assert.throws(() => validatePlan(short, job, YEAR_10), (err) => err.code === "RESOURCE_PLAN_INVALID" &&
      /booklet_work_not_requested_total: the planned questions add up to 100 minutes of work but timeAllowed is 480 minutes/.test(err.reason));
    assert.doesNotThrow(() => validatePlan({ parsed: plan({ count: 90, each: 5, timeAllowed: "480 minutes" }) }, job, YEAR_10));
    assert.doesNotThrow(() => validatePlan({ parsed: plan({ count: 20, each: 5, timeAllowed: "" }) }, job, YEAR_10), "no stated work, no check");
    // A paper's own timing rules are untouched.
    assert.doesNotThrow(() => validatePlan({ parsed: plan({ count: 20, each: 5, timeAllowed: "480 minutes" }) }, { resourceType: "practice-paper", customPrompt: YEAR_10 }, YEAR_10));
  });

  it("keeps a plan that is still short on the last attempt, and reads the saved plan the same way", () => {
    const job = { resourceType: "mixed-review", customPrompt: YEAR_10 };
    const short = { parsed: plan({ count: 20, each: 5, timeAllowed: "480 minutes" }) };
    assert.doesNotThrow(() => validatePlan(short, job, YEAR_10, undefined, { finalAttempt: true }));
    assert.deepEqual(short.parsed.workAccepted, { planned: 100, requested: 480 });
    assert.doesNotThrow(() => validatePlan(short, job, YEAR_10), "the accepted plan replays without failing");
  });

  it("reports a booklet that runs long or short, and never cuts holiday work to fit", async () => {
    const long = harness({ answerMode: "none" });
    const longCalls = [];
    const over = await generate(long, fakeProvider(plan({ count: 20, each: 5, timeAllowed: "100 minutes" }), longCalls, { reviewMinutes: 8 }));
    assert.equal(over.reviewStatus, "warnings");
    assert.deepEqual(over.warnings.map((w) => w.message), ["This booklet holds about 160 minutes of work, more than the 100 minutes you asked for."]);
    assert.ok(!longCalls.some((c) => c.userMessage.includes("A review of the finished resource")), "no repair call trims the booklet");

    const short = harness({ answerMode: "none" });
    const under = await generate(short, fakeProvider(plan({ count: 20, each: 5, timeAllowed: "100 minutes" }), [], { reviewMinutes: 2 }));
    assert.deepEqual(under.warnings.map((w) => w.message), ["This booklet may run short: about 40 minutes of work for the 100 minutes you asked for."]);
  });

  it("runs a mixed review through the whole pipeline and saves the document", async () => {
    const { runGenerationPipeline } = require("../../src/resources");
    const h = harness({ answerMode: "none", customPrompt: "Review algebra and trigonometry." });
    const calls = [];
    let result;
    for (let i = 0; i < 20; i++) {
      try {
        result = await runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, callAi: h.caller(fakeProvider(plan({ count: 12 }), calls)), enablePdTextSourcing: false });
        break;
      } catch (err) { assert.equal(err.code, "RESOURCE_STAGE_YIELD", err.stack); }
    }
    assert.ok(result?.outputPath);
    const saved = JSON.parse(result.generatedJson);
    assert.deepEqual(saved.sections.map((s) => s.topic), ["Algebra", "Trigonometry"]);
    assert.equal(saved.sections.flatMap((s) => s.questions).length, 12);
    assert.ok(h.events.some((e) => e.event === "plan.resolved" && e.questionCount === 12));
    assert.ok(!h.events.some((e) => e.event === "stage.skipped" && e.stageId === "plan.v2"));
  });
});

describe("one-call resource types refuse an oversized request (RES-140)", () => {
  it("reads a stated amount of work, and only that", () => {
    assert.equal(requestedWorkloadMinutes(YEAR_10), 480);
    assert.equal(requestedWorkloadMinutes("ensure theres enought for 8 hours worth of work"), 480);
    assert.equal(requestedWorkloadMinutes("about 5 hours of homework"), 300);
    assert.equal(requestedWorkloadMinutes("enough to last 6 hours"), 360);
    assert.equal(requestedWorkloadMinutes("120 minutes of practice, then 4 hours worth later"), 240);
    // A time that describes an exam, a lesson or a schedule is not a workload.
    for (const prompt of ["Study guide for the 3 hour HSC exam", "A booklet for a 90-minute lesson", "8 weeks, 4-5 a week", "A 2 hour diagnostic", ""]) {
      assert.equal(requestedWorkloadMinutes(prompt), null, prompt);
    }
  });

  // RES-145. Custom, topic booklet, study guide and diagnostic test are now
  // written in sections (resourceSectionedGeneration.test.js). One essay and
  // one passage cannot be, so these two keep the limit.
  for (const type of ["essay-scaffold", "annotation-task"]) {
    it(`stops an 8-hour ${type} before any model call`, async () => {
      const { runGenerationPipeline } = require("../../src/resources");
      const h = harness({ resourceType: type, subject: "english", answerMode: "none", customPrompt: `Cover all the major Year 10 topics. ${YEAR_10}` });
      let calls = 0;
      await assert.rejects(runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, callAi: h.caller(async () => { calls++; return { parsed: {} }; }), enablePdTextSourcing: false }),
        (err) => err.code === "RESOURCE_SIZE_LIMIT" && /about 8 hours of work, more than this resource type can hold.*use a Custom resource, Topic booklet, Mixed review, Worksheet or Practice paper/.test(err.message));
      assert.equal(calls, 0);
    });
  }

  it("keeps the older advice for a job from before planned generation", async () => {
    const { runGenerationPipeline } = require("../../src/resources");
    const h = harness({ resourceType: "custom", generationVersion: 0, answerMode: "none", customPrompt: YEAR_10 });
    await assert.rejects(runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, callAi: async () => ({ parsed: {} }), enablePdTextSourcing: false }),
      (err) => err.code === "RESOURCE_SIZE_LIMIT" && /or use a Mixed review, Worksheet or Practice paper for a longer booklet/.test(err.message));
  });

  it("refuses before reading references or sourcing a text, which make model calls", async () => {
    const { runGenerationPipeline } = require("../../src/resources");
    const h = harness({ resourceType: "annotation-task", subject: "english", answerMode: "none", customPrompt: "Close reading tasks on a war poem, enough for 8 hours worth.",
      uploadedFiles: [{ path: "resources/uploads/tutor/notes.pdf", name: "notes.pdf" }] });
    let modelCalls = 0;
    let sourced = 0;
    let downloads = 0;
    const storage = { bucket: () => ({ file: () => ({ download: async () => { downloads++; throw Object.assign(new Error("missing"), { code: 404 }); }, save: async () => {} }) }) };
    await assert.rejects(runGenerationPipeline(h.job(), { db: h.db, storage, enablePdTextSourcing: true,
      sourceText: async () => { sourced++; return null; }, planStimulus: async () => { sourced++; return []; },
      callAi: async () => { modelCalls++; return { parsed: {} }; } }), { code: "RESOURCE_SIZE_LIMIT" });
    assert.deepEqual({ modelCalls, sourced, downloads }, { modelCalls: 0, sourced: 0, downloads: 0 });
  });

  it("lets a one-call request within the limit, or with no stated work, through", async () => {
    const { runGenerationPipeline } = require("../../src/resources");
    for (const customPrompt of ["A diagnostic on algebra, about 2 hours worth.", "Diagnostic for the 3 hour HSC exam topics."]) {
      const h = harness({ resourceType: "diagnostic-test", answerMode: "none", customPrompt });
      let calls = 0;
      // The stub returns nothing usable; reaching the model is the point.
      await runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, callAi: h.caller(async () => { calls++; throw Object.assign(new Error("stop"), { code: "STOP_HERE" }); }), enablePdTextSourcing: false }).catch((err) => {
        assert.notEqual(err.code, "RESOURCE_SIZE_LIMIT", customPrompt);
      });
      assert.ok(calls > 0, customPrompt);
    }
  });

  it("names the cause when a one-call stage times out on every attempt", async () => {
    const h = harness({ resourceType: "custom" });
    const provider = async () => { throw Object.assign(new Error("timed out"), { code: "RESOURCE_STAGE_TIMEOUT", resourceControl: true }); };
    let last;
    for (let i = 0; i < 3; i++) last = await h.caller(provider, { fallbackModel: "claude-test" })({ model: "gpt-test", stageId: "generation", userMessage: "everything" }).catch((err) => err);
    assert.equal(last.code, "RESOURCE_RECOVERY_EXHAUSTED");
    assert.match(last.message, /too large to write in one go: it ran out of time on every attempt\. Ask for less/);
  });

  it("keeps the general message when the failures were not timeouts", async () => {
    const h = harness({ resourceType: "custom" });
    const provider = async () => { throw Object.assign(new Error("bad"), { modelFailure: true }); };
    let last;
    for (let i = 0; i < 3; i++) last = await h.caller(provider, { fallbackModel: "claude-test" })({ model: "gpt-test", stageId: "generation", userMessage: "everything" }).catch((err) => err);
    assert.equal(last.code, "RESOURCE_RECOVERY_EXHAUSTED");
    assert.match(last.message, /reached its recovery limit/);
  });
});

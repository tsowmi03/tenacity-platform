"use strict";

// RES-162. The generator's log says what every model call was for, keeps
// every field it is given, and can be read back as one job's story.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Timestamp } = require("firebase-admin/firestore");
const { runQueueForTutor, logBankFill, logStimulusBank, jobShape } = require("../../src/resources");
const { createMemoryDb, createSmokeJob } = require("../../scripts/liveResourceSmoke");
const { FIELDS, resourceEvent, resourceNote, resourceStage } = require("../../src/resources/resourceLog");
const { failureFields } = require("../../src/resources/failureName");
const { callName, formatFailures, formatTrace, summariseFailures, summariseTrace } = require("../../scripts/lib/resourceTrace");
const { parseArgs } = require("../../scripts/traceResourceJob");
const { lenientLog } = require("./lenientLog");

const collect = () => {
  const events = [];
  return { events, job: { jobId: "job-1", resourceLogSink: (_message, event) => events.push(event) } };
};

/** One job through the real queue and durable stages, with a pipeline of our own. */
async function runJob(pipeline, { callAi = async () => ({ parsed: { ok: true }, usage: { inputTokens: 10, outputTokens: 4 } }) } = {}) {
  const job = { ...createSmokeJob("gpt-6.1-sol"), createdAt: Timestamp.fromMillis(Date.now() - 1000) };
  const db = createMemoryDb([job]);
  const events = [];
  const saved = [];
  const storage = { bucket: () => ({ file: (name) => ({
    download: async () => { throw Object.assign(new Error("missing"), { code: 404 }); },
    save: async () => { saved.push(name); },
  }) }) };
  await runQueueForTutor(job.createdBy, { db, storage, durableStages: true, enableFailover: false,
    resourceLogSink: (_m, event) => events.push(event), callAi,
    generationPipeline: async (_job, deps) => { await pipeline(deps); return { outputPath: "local.docx", model: "gpt-6.1-sol" }; } });
  return { events, saved, db };
}

describe("a model call is known by what it is for", () => {
  it("carries its purpose on every line logged for it", async () => {
    const { events } = await runJob((deps) => deps.callAi({ model: "gpt-6.1-sol", systemPrompt: "s", userMessage: "does this diagram fit?", purpose: "bank.fit" }));
    for (const name of ["stage.started", "provider.started", "provider.completed", "checkpoint.saved", "stage.completed"]) {
      const event = events.find((entry) => entry.event === name && entry.purpose);
      assert.equal(event?.purpose, "bank.fit", `${name} names the call`);
    }
  });

  it("is saved in the same place with or without the name, so naming a call never repeats one already paid for", async () => {
    const request = { model: "gpt-6.1-sol", systemPrompt: "s", userMessage: "the same request" };
    const plain = await runJob((deps) => deps.callAi({ ...request }));
    const named = await runJob((deps) => deps.callAi({ ...request, purpose: "diagram.judge" }));
    const checkpoint = (run) => run.saved.filter((name) => /checkpoints\/.+\.json$/.test(name)).map((name) => name.split("/").pop());
    assert.equal(checkpoint(plain).length, 1);
    assert.deepEqual(checkpoint(named), checkpoint(plain));
  });

  it("never reaches the provider", async () => {
    const sent = [];
    await runJob((deps) => deps.callAi({ model: "gpt-6.1-sol", systemPrompt: "s", userMessage: "u", purpose: "math.repair" }), { callAi: async (request) => { sent.push(request); return { parsed: {} }; } });
    assert.equal(sent.length, 1);
    assert.equal("purpose" in sent[0], false);
  });

  it("names the step that failed by its purpose, not by a hash", async () => {
    const { events, job } = collect();
    const err = await resourceStage(job, "a3f9".repeat(16), async () => { throw Object.assign(new Error("no"), { code: "RESOURCE_STAGE_TIMEOUT" }); }, { purpose: "bank.solve" }).catch((caught) => caught);
    assert.equal(err.failedStage, "bank.solve");
    assert.equal(events.at(-1).purpose, "bank.solve");
    const named = await resourceStage(job, "questions.3", async () => { throw new Error("no"); }, { purpose: "ignored" }).catch((caught) => caught);
    assert.equal(named.failedStage, "questions.3", "a step with an id of its own keeps it");
  });

  it("logs a step the booklet can do without as a warning when it fails", async () => {
    const { events, job } = collect();
    await assert.rejects(resourceStage(job, "diagram.look.v1", async () => { throw new Error("no"); }, { optional: true }));
    assert.equal(events.at(-1).event, "stage.failed");
    assert.equal(events.at(-1).level, "warn");
    await assert.rejects(resourceStage(job, "plan.v2", async () => { throw new Error("no"); }));
    assert.equal(events.at(-1).level, "error");
  });

  it("says when the failure is in our own request and not the provider's answer", async () => {
    const { events } = await runJob(async (deps) => {
      await deps.callAi({ model: "gpt-6.1-sol", userMessage: "u", purpose: "diagram.look", bestEffort: true }).catch(() => {});
    }, { callAi: async () => { throw new TypeError("callAnthropicForResource requires systemPrompt"); } });
    const failed = events.find((entry) => entry.event === "provider.failed");
    assert.equal(failed.errorCode, "INTERNAL_ERROR");
    assert.match(failed.reason, /^TypeError at /);
    assert.equal(failed.purpose, "diagram.look");
    assert.ok(!JSON.stringify(events).includes("requires systemPrompt"), "the message itself stays out of the log");
  });
});

describe("the log keeps what it is given", () => {
  it("refuses a field it would drop, where the tests can see it", () => {
    const { job } = collect();
    assert.equal(process.env.RESOURCE_LOG_STRICT, "1", "npm test runs the log strictly");
    assert.throws(() => resourceEvent(job, "plan.resolved", { topicsAddedd: 2 }), /topicsAddedd.*does not keep/);
  });

  it("drops it quietly in production, and never throws there", async () => {
    const { events, job } = collect();
    await lenientLog(() => resourceEvent(job, "plan.resolved", { topicsAdded: 2, stem: "What is 2 + 2?" }));
    assert.equal(events[0].topicsAdded, 2);
    assert.equal("stem" in events[0], false);
  });

  it("keeps a short list as text, and nothing that could be content", async () => {
    const { events, job } = collect();
    resourceEvent(job, "questions.guidance_removed", { sentences: 3, questions: ["Q2", "Q5(a)", 9] });
    assert.equal(events[0].questions, "Q2, Q5(a), 9");
    await lenientLog(() => resourceEvent(job, "x.y", { questions: [{ stem: "secret" }], reason: "r".repeat(900) }));
    assert.equal("questions" in events[1], false, "a list of objects is not logged");
    assert.equal(events[1].reason.length, 301, "a long value is cut");
  });

  it("marks a warning and an error in the event itself", () => {
    const { events, job } = collect();
    resourceEvent(job, "a.b", {});
    resourceEvent(job, "a.c", {}, "warn");
    resourceEvent(job, "a.d", {}, "error");
    assert.deepEqual(events.map((event) => event.level), [undefined, "warn", "error"]);
  });

  it("logs a note from code that is not handed the job against the job whose step it runs in", async () => {
    const { events, job } = collect();
    await resourceStage(job, "document.build", async () => { resourceNote("document.marks_removed", { removed: 4 }); });
    const note = events.find((event) => event.event === "document.marks_removed");
    assert.equal(note.jobId, "job-1");
    assert.equal(note.stageId, "document.build");
    assert.equal(note.removed, 4);
  });

  it("names a fault in our own code by where it was thrown", () => {
    const fields = failureFields(new TypeError("private words"));
    assert.match(fields.reason, /^TypeError at .*resourceGenerationLogging\.test\.js:\d+/);
    assert.equal(failureFields(Object.assign(new TypeError("x"), { status: 400 })).reason, undefined, "an answer from a provider is not ours");
  });
});

describe("decisions that used to be on the job record only", () => {
  it("logs which questions took a textbook diagram and why each of the others is drawn", () => {
    const { events, job } = collect();
    logBankFill(job, { mode: "first", used: [{ questionNumber: 1, diagramType: "triangle" }, { questionNumber: 3, partLabel: "b", diagramType: "circle", match: "type", looks: 2 }],
      skipped: [{ questionNumber: 2, diagramType: "composite-shape", reason: "no_candidates" }, { questionNumber: 4, diagramType: "prism", reason: "search_failed: connect ETIMEDOUT 10.0.0.1" }, { questionNumber: 5, reason: "no_candidates" }] });
    const summary = events.find((event) => event.event === "bank.fill_resolved");
    assert.deepEqual([summary.diagramCount, summary.fromBankCount, summary.drawnCount], [5, 2, 3]);
    assert.equal(summary.reason, "no_candidates 2, search_failed 1");
    assert.deepEqual(events.filter((event) => event.event === "bank.slot_drawn").map((event) => `${event.questionLabel} ${event.reason}`), ["Q2 no_candidates", "Q4 search_failed", "Q5 no_candidates"]);
    assert.deepEqual(events.filter((event) => event.event === "bank.slot_filled").map((event) => `${event.questionLabel} ${event.outcome}`), ["Q1 matched_by_skill", "Q3(b) matched_by_type"]);
    assert.ok(!JSON.stringify(events).includes("ETIMEDOUT"), "an exception's message is not logged");
  });

  it("says nothing when the bank was not asked", () => {
    const { events, job } = collect();
    logBankFill(job, { mode: "none", used: [], skipped: [] });
    logStimulusBank(job, null);
    assert.equal(events.length, 0);
  });

  it("logs what the English bank gave each slot, and why a slot went elsewhere", () => {
    const { events, job } = collect();
    logStimulusBank(job, { used: [{ stimulusId: "a" }], fallbacks: [{ kind: "text", slot: 2, reason: "second_reader", problems: ["too_hard"] }, { kind: "image", slot: 1, reason: "no_match" }] });
    assert.deepEqual([events[0].event, events[0].fromBankCount, events[0].fallbackCount], ["sourcing.bank_resolved", 1, 2]);
    assert.deepEqual(events.slice(1).map((event) => `${event.sourceKind} ${event.slot} ${event.reason} ${event.level}`), ["text 2 second_reader: too_hard warn", "image 1 no_match warn"]);
  });

  it("puts the kind of request on a job's first and last lines, and never a name", () => {
    assert.deepEqual(jobShape({ subject: "maths", year: 9, resourceType: "practice-paper", answerMode: "worked", studentName: "Private Person", customPrompt: "private" }),
      { subject: "maths", year: "9", resourceType: "practice-paper", answerMode: "worked", revision: undefined });
    for (const field of ["subject", "year", "resourceType", "answerMode", "revision"]) assert.ok(FIELDS.has(field));
    for (const field of ["studentName", "customPrompt", "userMessage", "stem", "errorMessage"]) assert.equal(FIELDS.has(field), false);
  });
});

describe("one job's log read back as a story", () => {
  const t = (seconds) => new Date(Date.UTC(2026, 11, 11, 3, 0, seconds)).toISOString();
  const base = { message: "resource_lifecycle", jobId: "abc123" };
  const worker = (n, at) => ({ ...base, timestamp: t(at), event: n ? "worker.continued" : "worker.claimed", invocationId: `w${n}` });
  const replayed = (at, n) => [
    { ...base, timestamp: t(at), event: "stage.completed", stageId: "plan.v2", durationMs: n ? 3 : 41_000, invocationId: `w${n}` },
    { ...base, timestamp: t(at + 1), event: "bank.fill_resolved", stageId: "bank.fill", diagramCount: 4, fromBankCount: 1, drawnCount: 3, reason: "no_candidates 3", invocationId: `w${n}` },
  ];
  const entries = [
    { ...base, timestamp: t(0), event: "job.queued", subject: "maths", year: "9", resourceType: "practice-paper", answerMode: "worked" },
    worker(0, 1), ...replayed(2, 0),
    { ...base, timestamp: t(3), event: "provider.started", stageId: "f".repeat(64), purpose: "bank.fit" },
    { ...base, timestamp: t(5), event: "provider.completed", stageId: "f".repeat(64), purpose: "bank.fit", durationMs: 2000, inputTokens: 1200, outputTokens: 80, model: "claude-sonnet-5-5" },
    { ...base, timestamp: t(6), event: "provider.started", stageId: "e".repeat(64) },
    { ...base, timestamp: t(7), event: "provider.failed", stageId: "e".repeat(64), errorCode: "PROVIDER_FAILURE", level: "error" },
    { ...base, timestamp: t(8), event: "provider.started", stageId: "questions.2" },
    worker(1, 9), ...replayed(10, 1), worker(2, 12), ...replayed(13, 2),
    { ...base, timestamp: t(14), event: "diagrams.repair_attempt", diagramLabel: "Question 7", diagramType: "parallel-lines", attempt: 1, outcome: "invalid", reason: "diagram_schema", level: "warn" },
    { ...base, timestamp: t(15), event: "stage.failed", stageId: "document.build", errorCode: "SCHEMA_INVALID", reason: "must_not_be_empty", durationMs: 200, level: "error" },
    { jsonPayload: { ...base, timestamp: t(16), event: "job.failed", failedStage: "document.build", errorCode: "SCHEMA_INVALID", reason: "must_not_be_empty", questionLabel: "Question 4", fieldPath: "worksheet.questions[3].stem", totalElapsedMs: 16_000, activeElapsedMs: 15_000, queueElapsedMs: 1000, providerCallCount: 3, retryCount: 0, fallbackCount: 0 }, severity: "ERROR" },
    { jsonPayload: { jobId: "abc123", message: "[resource] diagram repair attempt", reason: "points needs two entries" }, severity: "WARNING", timestamp: t(14) },
  ];

  it("says how it ended and where, folds away what later workers replayed, and names every call", () => {
    const summary = summariseTrace([...entries].reverse());
    assert.deepEqual(summary.shape, { subject: "maths", year: "9", resourceType: "practice-paper", answerMode: "worked", revision: false });
    assert.equal(summary.terminal.outcome, "failed");
    assert.equal(summary.terminal.failedStage, "document.build");
    assert.equal(summary.workers, 3);
    const plan = summary.steps.find((step) => step.id === "plan.v2");
    assert.deepEqual([plan.runs, plan.longestMs, plan.outcome], [3, 41_000, "complete"]);
    assert.equal(summary.steps.find((step) => step.id === "document.build").outcome, "failed");
    assert.deepEqual(summary.calls.map((row) => `${row.name} ${row.started} ${row.failed}`), ["(unnamed) 1 1", "bank.fit 1 0", "questions 1 0"]);
    assert.equal(summary.unnamedCalls, 1);
    assert.deepEqual(summary.decisions.map((row) => `${row.event} ×${row.times}`), ["bank.fill_resolved ×3"]);
    assert.deepEqual(summary.problems.map((row) => row.event), ["provider.failed", "diagrams.repair_attempt"]);
    assert.equal(summary.notes.length, 1);

    const text = formatTrace(summary);
    assert.match(text, /^Job abc123 · maths · Year 9 · practice-paper · answers: worked/);
    assert.match(text, /Outcome: FAILED at document\.build · SCHEMA_INVALID · \(must_not_be_empty\) · Question 4 · worksheet\.questions\[3\]\.stem/);
    assert.match(text, /3 workers · 3 model calls/);
    assert.match(text, /plan\.v2\s+41s\s+×3/);
    assert.match(text, /bank\.fit\s+1\s+2s\s+1,200\s+80\s+claude-sonnet-5-5/);
    assert.match(text, /1 model call has no name/);
    assert.match(text, /WARN diagrams\.repair_attempt .*diagramLabel=Question 7.*reason=diagram_schema/);
    assert.match(text, /WARN \[resource\] diagram repair attempt reason=points needs two entries/);
  });

  it("reads a job that has not finished, and one with no log at all", () => {
    const running = formatTrace(summariseTrace(entries.slice(0, 8)));
    assert.match(running, /Outcome: no final event yet\. Last seen 7s in: provider\.failed/);
    assert.match(formatTrace(summariseTrace([])), /No events found/);
  });

  it("says when the job was run more than once", () => {
    const twice = [{ ...base, timestamp: t(0), event: "job.queued", runId: "r1" }, { ...base, timestamp: t(50), event: "job.queued", runId: "r2" }];
    assert.equal(summariseTrace(twice).runs, 2);
    assert.match(formatTrace(summariseTrace(twice)), /2 runs of this job \(it was retried\)/);
    assert.doesNotMatch(formatTrace(summariseTrace(twice.slice(0, 1))), /runs of this job/);
  });

  it("reports the latest run: a failure that was retried is not the outcome while the retry runs", () => {
    const failed = { ...base, timestamp: t(5), event: "job.failed", runId: "r1", failedStage: "plan.v2", errorCode: "RESOURCE_PLAN_INVALID", reason: "count_mismatch", totalElapsedMs: 5000, providerCallCount: 1 };
    const retried = [
      { ...base, timestamp: t(0), event: "job.queued", runId: "r1" }, failed,
      { ...base, timestamp: t(60), event: "job.retry_queued", runId: "r2" },
      { ...base, timestamp: t(61), event: "worker.claimed", runId: "r2", invocationId: "w9" },
      { ...base, timestamp: t(62), event: "provider.started", runId: "r2", stageId: "plan.v2" },
    ];
    const running = summariseTrace(retried);
    assert.equal(running.terminal, null);
    assert.deepEqual(running.earlier, { outcome: "failed", at: "5s", failedStage: "plan.v2", errorCode: "RESOURCE_PLAN_INVALID", reason: "count_mismatch" });
    const text = formatTrace(running);
    assert.match(text, /Outcome: no final event yet/);
    assert.match(text, /Earlier run: failed at plan\.v2 · RESOURCE_PLAN_INVALID · \(count_mismatch\), 5s in\. It was retried/);
    assert.doesNotMatch(text, /Outcome: FAILED/);

    // The retry finishing makes its own final event the outcome.
    const done = summariseTrace([...retried, { ...base, timestamp: t(90), event: "job.completed", runId: "r2", totalElapsedMs: 30_000 }]);
    assert.equal(done.terminal.outcome, "completed");
    assert.equal(done.earlier, null);
    // Lines that follow a job's own final event (the preview, the email) do not unseat it.
    const after = summariseTrace([retried[0], failed, { ...base, timestamp: t(6), event: "delivery.resolved", runId: "r1", outcome: "skipped" }]);
    assert.equal(after.terminal.outcome, "failed");
    // A retry whose first line carries no run id still counts.
    assert.equal(summariseTrace([retried[0], failed, { ...base, timestamp: t(60), event: "job.retry_queued" }]).terminal, null);
  });

  it("groups a call by its purpose, then by its step without the batch number", () => {
    assert.equal(callName({ purpose: "bank.fit", stageId: "abc" }), "bank.fit");
    assert.equal(callName({ stageId: "questions.12" }), "questions");
    assert.equal(callName({ stageId: "content.review.v1.r2" }), "content.review.v1");
    assert.equal(callName({ stageId: "a".repeat(64) }), "(unnamed)");
  });

  it("lists recent failures with what they have in common", () => {
    const failures = summariseFailures([
      { jsonPayload: { message: "resource_lifecycle", event: "job.failed", jobId: "j1", timestamp: t(1), failedStage: "document.build", errorCode: "SCHEMA_INVALID", subject: "maths", year: "9", resourceType: "worksheet" } },
      { jsonPayload: { message: "resource_lifecycle", event: "job.failed", jobId: "j2", timestamp: t(2), failedStage: "document.build", errorCode: "SCHEMA_INVALID" } },
      { jsonPayload: { message: "resource_lifecycle", event: "job.failed", jobId: "j3", timestamp: t(3), failedStage: "plan.v2", errorCode: "RESOURCE_PLAN_INVALID", reason: "count_mismatch" } },
      { jsonPayload: { message: "resource_lifecycle", event: "job.completed", jobId: "j4", timestamp: t(4) } },
    ]);
    assert.deepEqual(failures.tally, [["document.build · SCHEMA_INVALID", 2], ["plan.v2 · RESOURCE_PLAN_INVALID", 1]]);
    assert.deepEqual(failures.failed.map((event) => event.jobId), ["j3", "j2", "j1"]);
    const text = formatFailures(failures, { days: 7 });
    assert.match(text, /^3 failed resource jobs in the last 7 days/);
    assert.match(text, /j1\s+maths Y9 worksheet\s+document\.build\s+SCHEMA_INVALID/);
    assert.equal(formatFailures(summariseFailures([]), { days: 1 }), "No failed resource jobs in the last 1 day.");
  });

  it("takes a job id, and nothing that could alter the log query", () => {
    assert.equal(parseArgs(["Ab3_x-9Zq", "--staging", "--days", "3"]).project, "tenacity-tutoring-staging");
    assert.throws(() => parseArgs(['x" OR jsonPayload.jobId:"']), /not a job id/);
    assert.throws(() => parseArgs([]), /Give a job id/);
    assert.throws(() => parseArgs(["abcd1234", "--days", "90"]), /--days/);
  });
});

describe("the source keeps to the rules", () => {
  const root = path.join(__dirname, "..", "..", "src", "resources");
  const files = [];
  (function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (full.endsWith(".js")) files.push(full);
    }
  })(root);

  /** s[i] opens a string or a template: the index of the quote that closes it. */
  function skipString(s, i) {
    const quote = s[i];
    for (i += 1; i < s.length; i += 1) {
      if (s[i] === "\\") i += 1;
      else if (quote === "`" && s[i] === "$" && s[i + 1] === "{") i = closing(s, i + 1);
      else if (s[i] === quote) return i;
    }
    return s.length - 1;
  }

  /** s[i] starts a comment: the index of its last character. Otherwise -1. */
  function skipComment(s, i) {
    if (s[i] !== "/") return -1;
    if (s[i + 1] === "/") { const end = s.indexOf("\n", i); return end < 0 ? s.length - 1 : end; }
    if (s[i + 1] === "*") { const end = s.indexOf("*/", i + 2); return end < 0 ? s.length - 1 : end + 1; }
    return -1;
  }

  /** s[open] is a bracket: the index of the bracket that closes it. */
  function closing(s, open) {
    let depth = 0;
    for (let i = open; i < s.length; i += 1) {
      const char = s[i];
      const comment = skipComment(s, i);
      if (comment >= 0) i = comment;
      else if (char === '"' || char === "'" || char === "`") i = skipString(s, i);
      else if ("({[".includes(char)) depth += 1;
      else if (")}]".includes(char)) { depth -= 1; if (!depth) return i; }
    }
    return s.length - 1;
  }

  const span = (s, open) => s.slice(open, closing(s, open) + 1);

  /** The keys written at the top level of an object literal's text. */
  function topKeys(literal) {
    const keys = [];
    let expectKey = true;
    for (let i = 1; i < literal.length - 1; i += 1) {
      const char = literal[i];
      const comment = skipComment(literal, i);
      if (comment >= 0) { i = comment; continue; }
      if (/\s/.test(char)) continue;
      if (char === ",") { expectKey = true; continue; }
      if (char === '"' || char === "'" || char === "`") i = skipString(literal, i);
      else if ("({[".includes(char)) i = closing(literal, i);
      else if (expectKey && /[A-Za-z_$]/.test(char)) {
        const word = /^[A-Za-z_$][\w$]*/.exec(literal.slice(i))[0];
        const after = literal.slice(i + word.length).trimStart()[0];
        if (after === ":" || after === "," || after === "}") keys.push(word);
        i += word.length - 1;
      }
      expectKey = false;
    }
    return keys;
  }

  it("reads the keys of an object literal the way these checks need", () => {
    assert.deepEqual(topKeys(`{ a: 1, b, ...rest, c: { d: 2 }, // it's e: 9\n e: x ? y : z, f: \`\${g}, h: 1\`, i }`), ["a", "b", "c", "e", "f", "i"]);
    assert.equal(span("f({ a: ')' }, [1]) + g()", 1), "({ a: ')' }, [1])");
  });

  it("gives every model request a stage id or a purpose", () => {
    const unnamed = [];
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      // An object literal handed straight to a call, that carries a prompt.
      for (const match of source.matchAll(/(?<!function )\b(?:callAi|trackedCallAi|sourcingCallAi|callCuratorWithFallback)\(\{/g)) {
        const literal = span(source, match.index + match[0].length - 1);
        const keys = topKeys(literal);
        if (!keys.includes("userMessage") && !keys.includes("systemPrompt") && !/\.\.\.request\b/.test(literal)) continue;
        if (keys.includes("stageId") || keys.includes("purpose") || /\.\.\.request\b/.test(literal)) continue;
        unnamed.push(`${path.relative(root, file)}:${source.slice(0, match.index).split("\n").length}`);
      }
    }
    // The assistant's chat is not part of a generation job and has no stages.
    assert.deepEqual(unnamed.filter((where) => !/^index\.js:(11|12)\d\d$/.test(where)), []);
  });

  it("passes the log only fields the log keeps", () => {
    const dropped = [];
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      for (const match of source.matchAll(/\bresource(?:Event|Note)\(/g)) {
        const call = span(source, match.index + match[0].length - 1);
        const brace = call.search(/,\s*\{/);
        if (brace < 0) continue;
        const literal = span(call, call.indexOf("{", brace));
        for (const key of topKeys(literal)) {
          if (!FIELDS.has(key)) dropped.push(`${path.relative(root, file)}:${source.slice(0, match.index).split("\n").length} ${key}`);
        }
      }
    }
    assert.deepEqual(dropped, []);
  });
});

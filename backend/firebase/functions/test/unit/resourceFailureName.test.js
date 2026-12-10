"use strict";

/**
 * RES-134. Every failure has a specific code and a reason that is safe to
 * log. Six jobs in November 2026 ended as UNCLASSIFIED, so their causes could
 * not be read from the logs or counted.
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { failureCode, failureFields, failureReason, thrownAt } = require("../../src/resources/failureName");
const { resourceEvent, resourceStage } = require("../../src/resources/resourceLog");
const { ResourceValidationError, validateQuestion, validateAnswerArray } = require("../../src/resources/builder/validation");
const { classifyResourceFailure } = require("../../src/resources/failure");

const error = (message, extra = {}) => Object.assign(new Error(message), extra);
const SECRET = "Sophie's answer about the lighthouse";

describe("every failure is named (RES-134)", () => {
  it("keeps the name of an error that names itself", () => {
    assert.equal(failureCode(error("x", { code: "RESOURCE_STAGE_TIMEOUT", resourceControl: true })), "RESOURCE_STAGE_TIMEOUT");
    assert.equal(failureCode(error("x", { code: "DIAGRAM_RENDER_ERROR" })), "DIAGRAM_RENDER_ERROR");
    assert.equal(failureCode(error("x", { code: "invalid_json_schema", status: 400 })), "invalid_json_schema");
    assert.equal(failureCode(error("x", { code: "RESOURCE_OPTIONAL_SKIPPED", modelFailure: true })), "RESOURCE_OPTIONAL_SKIPPED");
  });

  it("names the failures that used to be UNCLASSIFIED", () => {
    const cases = [
      // The five build failures of 6–7 and 30 November: a document check.
      [new ResourceValidationError("worksheet.questions[20].diagramRequired cannot be true when worksheet.questions[20].diagram is null"), "SCHEMA_INVALID"],
      [new ResourceValidationError("practicePaper.stimulus[0].image.buffer must be a Buffer"), "SCHEMA_INVALID"],
      // 23 November, in the diagram fill: a model response of the wrong shape.
      [error("Diagram fill returned no diagram for item 2", { modelFailure: true }), "MODEL_FAILURE"],
      [error("AI response was not valid JSON"), "MALFORMED_OUTPUT"],
      [error("cut off", { stopReason: "max_tokens" }), "TOKEN_TRUNCATION"],
      [error("declined", { refusal: true }), "REFUSAL"],
      [error("overloaded", { status: 529 }), "PROVIDER_BUSY"],
      [error("bad key", { status: 401 }), "PROVIDER_ACCESS"],
      [error("upstream", { status: 502 }), "PROVIDER_SERVER"],
      [error("bad request", { status: 400 }), "PROVIDER_REJECTED"],
      [error("Connection error.", { name: "APIConnectionError" }), "PROVIDER_NETWORK"],
      [error("socket hang up"), "PROVIDER_NETWORK"],
      [error("stopped", { name: "AbortError" }), "ABORTED"],
      // Storage and Firestore, as Google's clients throw them.
      [error("No such object: bucket/resources/x.png", { code: 404 }), "STORAGE_NOT_FOUND"],
      [error("upload refused", { code: 403, resourceInfrastructure: "storage" }), "STORAGE_FORBIDDEN"],
      [error("backend error", { code: 503, resourceInfrastructure: "storage" }), "STORAGE_UNAVAILABLE"],
      [error("write failed", { resourceInfrastructure: "storage" }), "STORAGE_FAILED"],
      [error("10 ABORTED: too much contention", { code: 10 }), "FIRESTORE_ABORTED"],
      [error("4 DEADLINE_EXCEEDED", { code: 4 }), "FIRESTORE_DEADLINE_EXCEEDED"],
      [error('The value of property "generatedJson" is longer than 1048487 bytes.', { code: 3 }), "FIRESTORE_INVALID_ARGUMENT"],
      [error('The value of property "generatedJson" is longer than 1048487 bytes.'), "STORAGE_LIMIT"],
      [error("reset", { code: "ECONNRESET" }), "NETWORK_ECONNRESET"],
      [error("bad arg", { code: "ERR_INVALID_ARG_TYPE" }), "INTERNAL_INVALID_ARG_TYPE"],
      // A bug in our own code while the document is put together.
      [Object.assign(new TypeError("Cannot read properties of undefined (reading 'stem')"), { resourceInfrastructure: "docx" }), "DOCUMENT_BUILD_FAILED"],
      [new TypeError("Cannot read properties of undefined (reading 'stem')"), "INTERNAL_ERROR"],
      [new RangeError("Invalid array length"), "INTERNAL_ERROR"],
      [error("something nobody planned for"), "UNEXPECTED_ERROR"],
      ["a bare string", "UNEXPECTED_ERROR"],
      [null, "UNEXPECTED_ERROR"],
      [undefined, "UNEXPECTED_ERROR"],
    ];
    for (const [err, code] of cases) assert.equal(failureCode(err), code, String(err?.message || err));
    for (const [err] of cases) {
      assert.notEqual(failureCode(err), "UNCLASSIFIED");
      assert.match(failureCode(err), /^[A-Za-z][A-Za-z0-9_]{2,59}$/);
    }
  });

  it("gives a document check's rule and field as the reason, never what it quoted", () => {
    const err = new ResourceValidationError(`paper.markingGuide[2].suggestedResponse describes what an answer should contain instead of giving the answer ("${SECRET}"). Rewrite it as the model answer itself.`);
    const fields = failureFields(err);
    assert.deepEqual(fields, { errorCode: "SCHEMA_INVALID", reason: "describes_what_an_answer_should_contain_instead_of_giving_the_answer", fieldPath: "paper.markingGuide[2].suggestedResponse" });
    assert.equal(JSON.stringify(fields).includes("lighthouse"), false);

    const label = new ResourceValidationError(`worksheet.questions[3].diagram.labels[0] is too long for a diagram label ("${SECRET}"); use the value or name only`);
    assert.equal(failureFields(label).reason, "is_too_long_for_a_diagram_label");
    const counts = new ResourceValidationError("worksheet.questions[3].diagram.counts.Lighthouse must be a string or number");
    assert.deepEqual(failureFields(counts), { errorCode: "SCHEMA_INVALID", reason: "must_be_a_string_or_number", fieldPath: "worksheet.questions[3].diagram.counts" });
    const type = new ResourceValidationError("worksheet.questions[3].diagram.type sophies-lighthouse is not supported; use null or a supported diagram type");
    assert.equal(failureFields(type).reason, "is_not_supported");
  });

  it("says where an unplanned error was thrown, which is a place and not content", () => {
    const err = Object.assign(new TypeError(`Cannot read "${SECRET}"`), { resourceInfrastructure: "docx" });
    err.stack = `TypeError: Cannot read "${SECRET}"\n    at questionBlock (/workspace/src/resources/builder/worksheet.js:142:19)\n    at async buildResourceDocx (/workspace/src/resources/builder/index.js:70:10)`;
    assert.equal(thrownAt(err), "resources/builder/worksheet.js:142 (questionBlock)");
    const fields = failureFields(err);
    assert.deepEqual(fields, { errorCode: "DOCUMENT_BUILD_FAILED", reason: "TypeError at resources/builder/worksheet.js:142 (questionBlock)" });
    assert.equal(JSON.stringify(fields).includes("lighthouse"), false);
  });

  it("keeps a control error's own reason, and adds none where the code says it all", () => {
    assert.equal(failureReason(error("x", { code: "RESOURCE_PLAN_INVALID", resourceControl: true, reason: "question_count_not_requested_total" })), "question_count_not_requested_total");
    assert.equal(failureReason(error("x", { code: "RESOURCE_OPTIONAL_SKIPPED", previousCode: "invalid_json_schema" })), "earlier_invalid_json_schema");
    assert.equal(failureReason(error("overloaded", { status: 529 })), undefined);
    // An error's free-text reason is not trusted unless our own code set it.
    assert.equal(failureReason(error("x", { status: 500, reason: SECRET })), undefined);
  });

  it("the tutor's message and the fail-over rule are unchanged", () => {
    const err = new ResourceValidationError("worksheet.questions[0].stem must not be empty");
    const classified = classifyResourceFailure(err);
    assert.equal(classified.reasonCode, "SCHEMA_INVALID");
    assert.match(classified.message, /didn't match the required format/);
  });
});

describe("failure events carry the name (RES-134)", () => {
  const collect = () => { const events = []; return { events, job: { jobId: "j", resourceLogSink: (_name, fields) => events.push(fields) } }; };

  it("a failed stage logs a specific code, the safe reason, the field and the question", async () => {
    const { events, job } = collect();
    const question = { number: 4, stem: SECRET, marks: 0, parts: null };
    await assert.rejects(() => resourceStage(job, "document.build", async () => validateQuestion(question, "worksheet.questions[3]")));

    const failed = events.find((event) => event.event === "stage.failed");
    assert.deepEqual({ errorCode: failed.errorCode, reason: failed.reason, fieldPath: failed.fieldPath, questionLabel: failed.questionLabel, stageId: failed.stageId, outcome: failed.outcome },
      { errorCode: "SCHEMA_INVALID", reason: "must_be_at_least_1", fieldPath: "worksheet.questions[3].marks", questionLabel: "Question 4", stageId: "document.build", outcome: "failed" });
    assert.equal(JSON.stringify(events).includes("lighthouse"), false, "no content reaches the log");
  });

  it("never logs UNCLASSIFIED, whatever is thrown", async () => {
    for (const thrown of [new Error("plain"), new TypeError("bug"), error("x", { code: 404 }), error("x", { status: 503 }), "a string", undefined]) {
      const { events, job } = collect();
      await assert.rejects(() => resourceStage(job, "diagrams.fill", async () => { throw thrown; }), () => true);
      const failed = events.find((event) => event.event === "stage.failed");
      assert.ok(failed.errorCode && failed.errorCode !== "UNCLASSIFIED", String(thrown));
    }
  });

  it("remembers the innermost stage that failed, for the job's final event", async () => {
    const { job } = collect();
    const err = await resourceStage(job, "generation", () => resourceStage(job, "document.build_upload", () => resourceStage(job, "document.upload", async () => { throw error("write failed", { resourceInfrastructure: "storage" }); }))).catch((caught) => caught);
    assert.equal(err.failedStage, "document.upload");
  });

  it("a stage that yields, is cancelled or superseded is not a failure and keeps its outcome", async () => {
    for (const [code, event, outcome] of [["RESOURCE_STAGE_YIELD", "stage.yielded", "pending"], ["RESOURCE_SUPERSEDED", "stage.stopped", "superseded"]]) {
      const { events, job } = collect();
      const err = await resourceStage(job, "plan.v2", async () => { throw error("x", { code, resourceControl: true }); }).catch((caught) => caught);
      assert.equal(events.at(-1).event, event);
      assert.equal(events.at(-1).outcome, outcome);
      assert.equal(events.at(-1).errorCode, code);
      assert.equal(err.failedStage, undefined);
    }
  });

  it("the new fields pass the log's allow-list, and content does not", async () => {
    const { events, job } = collect();
    await require("./lenientLog").lenientLog(() => resourceEvent(job, "job.failed", { errorCode: "SCHEMA_INVALID", reason: "must_not_be_empty", failedStage: "document.build", questionLabel: "Question 4", fieldPath: "worksheet.questions[3].stem", stem: SECRET, errorMessage: SECRET }));
    assert.deepEqual(Object.keys(events[0]).sort(), ["errorCode", "event", "failedStage", "fieldPath", "jobId", "questionLabel", "reason", "runId", "schemaVersion", "timestamp"]);
  });

  it("an answer row that fails a check names its question too", () => {
    const err = (() => { try { validateAnswerArray([{ questionNumber: 7, partLabel: null, answer: "" }], "worksheet.answers"); } catch (caught) { return caught; } return null; })();
    assert.deepEqual(failureFields(err), { errorCode: "SCHEMA_INVALID", reason: "must_not_be_empty", questionLabel: "Question 7", fieldPath: "worksheet.answers[0].answer" });
    assert.equal(Object.keys(err).includes("answerRow"), false, "the row is content: it is not enumerable, so it is never logged with the error");
  });
});

describe("a failed job is named on its final event and on the job (RES-134)", () => {
  const { Timestamp } = require("firebase-admin/firestore");
  const { runQueueForTutor } = require("../../src/resources");
  const { createMemoryDb, createSmokeJob } = require("../../scripts/liveResourceSmoke");

  async function failWith(thrower) {
    const at = new Date("2026-12-01T00:00:01Z");
    const job = { ...createSmokeJob("gpt-6.1-sol"), createdAt: Timestamp.fromMillis(at.getTime() - 1000) };
    const db = createMemoryDb([job]);
    const events = [];
    const storage = { bucket: () => ({ file: () => ({ download: async () => { throw Object.assign(new Error("missing"), { code: 404 }); }, save: async () => {} }) }) };
    await runQueueForTutor(job.createdBy, { db, storage, durableStages: true, enableFailover: false, clock: () => at,
      resourceLogSink: (_m, event) => events.push(event), callAi: async () => ({ parsed: { saved: true } }),
      generationPipeline: (running) => resourceStage(running, "generation", () => resourceStage(running, "document.build_upload", () => resourceStage(running, "document.build", thrower))) });
    return { events, saved: db.jobs[0], terminal: events.find((event) => event.event === "job.failed") };
  }

  it("a document check that fails the build: code, rule, field and stage", async () => {
    const { events, saved, terminal } = await failWith(async () => { throw new ResourceValidationError(`worksheet.title must not be empty ("${SECRET}")`); });

    assert.deepEqual({ errorCode: terminal.errorCode, reason: terminal.reason, fieldPath: terminal.fieldPath, failedStage: terminal.failedStage, outcome: terminal.outcome },
      { errorCode: "SCHEMA_INVALID", reason: "must_not_be_empty", fieldPath: "worksheet.title", failedStage: "document.build", outcome: "failed" });
    assert.equal(saved.status, "failed");
    assert.equal(saved.errorCode, "SCHEMA_INVALID", "the job says why it failed, where it used to hold nothing");
    assert.equal(saved.errorStage, "document.build");
    // Every stage on the way out carries the same name.
    assert.deepEqual(events.filter((event) => event.event === "stage.failed").map((event) => [event.stageId, event.errorCode]),
      [["document.build", "SCHEMA_INVALID"], ["document.build_upload", "SCHEMA_INVALID"], ["generation", "SCHEMA_INVALID"]]);
    assert.equal(JSON.stringify(events).includes("lighthouse"), false);
  });

  it("an error nobody planned for: a code, and the place it was thrown", async () => {
    const { saved, terminal } = await failWith(async () => { const missing = undefined; return missing.questions; });
    assert.equal(terminal.errorCode, "INTERNAL_ERROR");
    assert.match(terminal.reason, /^TypeError at .+:\d+/);
    assert.equal(terminal.failedStage, "document.build");
    assert.equal(saved.errorCode, "INTERNAL_ERROR");
  });

  it("a file that cannot be written: storage, not the model", async () => {
    const { saved, terminal } = await failWith(async () => { throw Object.assign(new Error("upload refused"), { code: 403, resourceInfrastructure: "storage" }); });
    assert.equal(terminal.errorCode, "STORAGE_FORBIDDEN");
    assert.equal(saved.errorCode, "STORAGE_FORBIDDEN");
  });

  it("a question for the tutor keeps its own code, which the portal reads", async () => {
    const { saved, terminal } = await failWith(async () => { throw Object.assign(new Error("Which topics?"), { code: "RESOURCE_SCOPE_CLARIFICATION", resourceControl: true, clarificationOptions: [] }); });
    assert.equal(terminal.errorCode, "RESOURCE_SCOPE_CLARIFICATION");
    assert.equal(saved.errorCode, "RESOURCE_SCOPE_CLARIFICATION");
  });
});

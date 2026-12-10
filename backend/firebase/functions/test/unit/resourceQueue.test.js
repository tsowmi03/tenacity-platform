"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  buildResourceJobDoc,
  buildDocxWithDiagramReliability,
  cancelResourceJobImpl,
  claimNextPendingJobForTutor,
  configuredModelForResourceType,
  deleteResourceJobImpl,
  downloadUploadedContent,
  finalizeResourceJobAttempt,
  maxTokensForResourceJob,
  modelForResourceJob,
  outputPathForJob,
  processResourceJobImpl,
  processResourceFallbackImpl,
  queueResourceFallback,
  recoverStuckResourceJobsImpl,
  retryResourceJobImpl,
  runGenerationPipeline,
  runRepairPipeline,
  runQueueForTutor,
  shouldProcessResourceFallback,
  uploadedFilesForJob,
  validateSubmitResourceJobPayload,
  validateDeleteResourceJobPayload,
  validateRetryResourceJobPayload,
} = require("../../src/resources");
const {
  attachDiagramContext,
} = require("../../src/resources/builder/diagrams");
const { fromDate } = require("../../src/shared/timestamps");
const { RESOURCE_TYPES } = require("../../src/resources/modelMap");
const { applyModelConfig, resetModelConfig } = require("../../src/resources/modelRegistry");

const clock = () => new Date("2026-05-23T00:00:00.000Z");

function fakeRef(id, jobs, updates, deletes = []) {
  return {
    __type: "ref",
    id,
    async get() {
      const job = jobs.find((item) => item.id === id);
      return {
        exists: Boolean(job),
        data: () => ({ ...job, jobId: id }),
      };
    },
    async update(patch) {
      updates.push({ id, patch });
      const job = jobs.find((item) => item.id === id);
      if (job) Object.assign(job, patch);
    },
    async delete() {
      deletes.push({ id });
      const index = jobs.findIndex((item) => item.id === id);
      if (index >= 0) jobs.splice(index, 1);
    },
  };
}

function fakeQueueDb(initialJobs) {
  const jobs = initialJobs.map((job) => ({ ...job }));
  const updates = [];
  const deletes = [];
  const adds = [];

  function comparable(value) {
    if (typeof value?.toMillis === "function") return value.toMillis();
    if (value instanceof Date) return value.getTime();
    return value;
  }

  function docsForQuery(query) {
    let result = jobs.filter((job) =>
      query.filters.every((filter) => {
        if (filter.op === "==") return job[filter.field] === filter.value;
        if (filter.op === "<") return comparable(job[filter.field]) < comparable(filter.value);
        throw new Error(`Unsupported fake op: ${filter.op}`);
      })
    );
    if (query.sort) {
      result = result.sort((a, b) => {
        const aValue = a[query.sort.field];
        const bValue = b[query.sort.field];
        return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      });
    }
    if (query.max) result = result.slice(0, query.max);
    return result.map((job) => ({
      id: job.id,
      ref: fakeRef(job.id, jobs, updates, deletes),
      data: () => ({ ...job, jobId: job.id }),
    }));
  }

  function fakeQuery(collection, filters = [], sort = null, max = null) {
    return {
      __type: "query",
      collection,
      filters,
      sort,
      max,
      where(field, op, value) {
        return fakeQuery(collection, [...filters, { field, op, value }], sort, max);
      },
      orderBy(field, direction) {
        return fakeQuery(collection, filters, { field, direction }, max);
      },
      limit(limitValue) {
        return fakeQuery(collection, filters, sort, limitValue);
      },
      async get() {
        const docs = docsForQuery(this);
        return { empty: docs.length === 0, docs };
      },
    };
  }

  return {
    adds,
    jobs,
    updates,
    deletes,
    collection(name) {
      return {
        async add(data) {
          const id = `${name}-${adds.length + 1}`;
          adds.push({ collection: name, id, data });
          return { id };
        },
        where(field, op, value) {
          return fakeQuery(name).where(field, op, value);
        },
        doc(id) {
          return fakeRef(id, jobs, updates, deletes);
        },
      };
    },
    runTransaction(callback) {
      const tx = {
        async get(target) {
          if (target?.__type === "ref") {
            const job = jobs.find((item) => item.id === target.id);
            return {
              exists: Boolean(job),
              data: () => ({ ...job, jobId: target.id }),
            };
          }
          const docs = docsForQuery(target);
          return { empty: docs.length === 0, docs };
        },
        update(ref, patch) {
          updates.push({ id: ref.id, patch });
          const job = jobs.find((item) => item.id === ref.id);
          if (job) Object.assign(job, patch);
        },
      };
      return callback(tx);
    },
  };
}

function fakeStorage(downloads = {}) {
  const saved = [];
  const deleted = [];
  const deletedPrefixes = [];
  return {
    saved,
    deleted,
    deletedPrefixes,
    bucket() {
      return {
        async deleteFiles({ prefix }) {
          deletedPrefixes.push(prefix);
        },
        file(path) {
          return {
            async download() {
              return [downloads[path] || Buffer.from("")];
            },
            async save(buffer, options) {
              saved.push({ path, buffer, options });
            },
            async delete() {
              deleted.push(path);
            },
          };
        },
      };
    },
  };
}

describe("resource marks visibility", () => {
  const basePayload = {
    studentId: "student-1",
    subject: "maths",
    year: 8,
    resourceType: "worksheet",
    answerMode: "none",
    customPrompt: "",
    uploadedFiles: [],
  };

  it("validates explicit choices and applies resource-type defaults", () => {
    assert.equal(
      validateSubmitResourceJobPayload({ ...basePayload, showMarks: true }).showMarks,
      true
    );
    assert.equal(validateSubmitResourceJobPayload(basePayload).showMarks, false);
    assert.equal(
      validateSubmitResourceJobPayload({
        ...basePayload,
        resourceType: "practice-paper",
      }).showMarks,
      true
    );
    assert.throws(
      () => validateSubmitResourceJobPayload({ ...basePayload, showMarks: "yes" }),
      /showMarks must be a boolean/
    );
  });

  it("stores the tutor's choice on the resource job", () => {
    const payload = validateSubmitResourceJobPayload({ ...basePayload, showMarks: true });
    const doc = buildResourceJobDoc({
      jobId: "job-1",
      payload,
      actor: { uid: "tutor-1", email: "tutor@example.com", claims: {} },
      actorUserData: { displayName: "Tutor" },
      studentData: { displayName: "Student" },
      clock,
    });

    assert.equal(doc.showMarks, true);
  });
});

const worksheetJson = {
  title: "Linear Equations Worksheet",
  subject: "maths",
  year: 8,
  topic: "Solving linear equations",
  totalMarks: 2,
  questions: [
    {
      number: 1,
      stem: "Solve 2x + 3 = 11.",
      marks: 2,
      workingLines: 2,
      parts: null,
    },
  ],
  answers: [{ questionNumber: 1, partLabel: null, answer: "x = 4" }],
};

describe("resource queue claiming", () => {
  it("does not claim a pending job while the tutor already has a processing job", async () => {
    const db = fakeQueueDb([
      { id: "processing-1", createdBy: "tutor-1", status: "processing" },
      { id: "pending-1", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);

    const claimed = await claimNextPendingJobForTutor({
      db,
      createdBy: "tutor-1",
      clock,
    });

    assert.equal(claimed, null);
    assert.equal(db.updates.length, 0);
  });

  it("claims the oldest pending job for the tutor", async () => {
    const db = fakeQueueDb([
      { id: "newer", createdBy: "tutor-1", status: "pending", createdAt: 2 },
      { id: "older", createdBy: "tutor-1", status: "pending", createdAt: 1 },
      { id: "other", createdBy: "tutor-2", status: "pending", createdAt: 0 },
    ]);

    const claimed = await claimNextPendingJobForTutor({
      db,
      createdBy: "tutor-1",
      clock,
      attemptIdFactory: () => "attempt-1",
    });

    assert.equal(claimed.jobId, "older");
    assert.equal(claimed.attemptId, "attempt-1");
    assert.equal(claimed.attemptCount, 1);
    assert.equal(db.jobs.find((job) => job.id === "older").status, "processing");
    assert.equal(db.updates[0].patch.error, null);
    assert.equal(db.updates[0].patch.startedAt.toDate().toISOString(), "2026-05-23T00:00:00.000Z");
    assert.equal(db.updates[0].patch.leaseExpiresAt.toDate().toISOString(), "2026-05-23T00:10:00.000Z");
  });
});

describe("resource attempt fencing", () => {
  it("finalizes only the attempt currently holding the job lease", async () => {
    const db = fakeQueueDb([
      {
        id: "job-1",
        createdBy: "tutor-1",
        status: "processing",
        attemptId: "attempt-current",
      },
    ]);

    const stale = await finalizeResourceJobAttempt({
      db,
      jobId: "job-1",
      attemptId: "attempt-stale",
      patch: { status: "complete" },
    });
    const current = await finalizeResourceJobAttempt({
      db,
      jobId: "job-1",
      attemptId: "attempt-current",
      patch: { status: "complete" },
    });

    assert.equal(stale, false);
    assert.equal(current, true);
    assert.equal(db.jobs[0].status, "complete");
    assert.equal(db.jobs[0].attemptId, null);
    assert.equal(db.jobs[0].lastAttemptId, "attempt-current");
    assert.equal(db.jobs[0].leaseExpiresAt, null);
  });

  it("ignores stale completion and removes its isolated output", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);
    const storage = fakeStorage();

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      storage,
      clock,
      attemptIdFactory: () => "attempt-stale",
      generationPipeline: async (job) => {
        db.jobs[0].status = "processing";
        db.jobs[0].attemptId = "attempt-new";
        return {
          outputPath: outputPathForJob(job.jobId, "worksheet.docx", job.attemptId),
          outputFileName: "worksheet.docx",
          generatedJson: "{}",
        };
      },
    });

    assert.deepEqual(outcomes, [{ jobId: "job-1", status: "superseded" }]);
    assert.equal(db.jobs[0].attemptId, "attempt-new");
    assert.deepEqual(storage.deleted, [
      "resources/output/job-1/attempt-stale_worksheet.docx",
    ]);
  });
});

describe("resource provider failover", () => {
  function modelFailure(message = "provider unavailable") {
    const err = new Error(message);
    err.modelFailure = true;
    err.status = 529;
    return err;
  }

  function fallbackEvent(job) {
    return {
      params: { jobId: job.id },
      data: {
        before: { data: () => ({ ...job, status: "processing" }) },
        after: { data: () => ({ ...job, status: "fallback_pending" }) },
      },
    };
  }

  it("hands Opus to Sol in a fresh attempt and completes on the backup", async () => {
    const db = fakeQueueDb([{
      id: "job-1",
      createdBy: "tutor-1",
      status: "pending",
      createdAt: 1,
      resourceType: "worksheet",
      modelChoice: "anthropic",
      requestedModel: "claude-opus-5-5",
      activeModel: "claude-opus-5-5",
      attemptedModels: [],
    }]);
    const storage = fakeStorage();

    const first = await runQueueForTutor("tutor-1", {
      db,
      storage,
      clock,
      generationPipeline: async () => { throw modelFailure(); },
    });
    assert.equal(first[0].status, "fallback_pending");
    assert.equal(db.jobs[0].status, "fallback_pending");
    assert.equal(db.jobs[0].activeModel, "gpt-6.1-sol");
    assert.deepEqual(db.jobs[0].attemptedModels, ["claude-opus-5-5"]);
    assert.equal(db.jobs[0].attemptId, null);
    assert.equal(storage.deletedPrefixes.length, 1);

    const handoffJob = { ...db.jobs[0] };
    const second = await processResourceFallbackImpl({
      event: fallbackEvent(handoffJob),
      deps: {
        db,
        storage,
        clock,
        attemptIdFactory: () => "backup-attempt",
        generationPipeline: async (job) => ({
          outputPath: `resources/output/${job.jobId}/${job.attemptId}_out.docx`,
          outputFileName: "out.docx",
          generatedJson: "{}",
          effectiveModel: job.activeModel,
          effectiveProvider: "openai",
          model: job.activeModel,
        }),
      },
    });

    assert.equal(second.status, "pending");
    assert.equal(db.jobs[0].status, "complete");
    assert.equal(db.jobs[0].effectiveModel, "gpt-6.1-sol");
    assert.equal(db.jobs[0].effectiveProvider, "openai");
    assert.deepEqual(db.jobs[0].attemptedModels, ["claude-opus-5-5", "gpt-6.1-sol"]);
    assert.equal(db.jobs[0].attemptCount, 2);
    assert.ok(db.jobs[0].failover.completedAt);
  });

  it("hands a selected Sol job back to Opus", async () => {
    const db = fakeQueueDb([{
      id: "job-1",
      createdBy: "tutor-1",
      status: "pending",
      createdAt: 1,
      resourceType: "worksheet",
      modelChoice: "openai",
      requestedModel: "gpt-6.1-sol",
      activeModel: "gpt-6.1-sol",
      attemptedModels: [],
    }]);
    const result = await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      generationPipeline: async () => { throw modelFailure("OpenAI server error"); },
    });
    assert.equal(result[0].status, "fallback_pending");
    assert.equal(db.jobs[0].activeModel, "claude-opus-5-5");
  });

  it("fails a planned job's invalid build at once, without a backup that would replay it or an oversized write (RES-94)", async () => {
    const db = fakeQueueDb([{
      id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1, resourceType: "practice-paper", subject: "english",
      generationVersion: 1, modelChoice: "openai", requestedModel: "gpt-6.1-sol", activeModel: "gpt-6.1-sol", attemptedModels: [],
    }]);
    const result = await runQueueForTutor("tutor-1", {
      db, storage: fakeStorage(), clock,
      generationPipeline: async () => {
        const err = Object.assign(new Error("Invalid resource JSON: practicePaper.stimulus[2].image.buffer must be a Buffer"), { name: "ResourceValidationError" });
        err.rawAiText = "x".repeat(2_000_000);
        throw err;
      },
    });
    assert.equal(result[0].status, "failed");
    assert.equal(db.jobs[0].status, "failed");
    assert.equal(db.jobs[0].generatedJson, null, "a raw output over Firestore's field limit is not written");
    assert.ok(!db.jobs[0].failover);
  });

  it("still hands a legacy job's invalid output to the backup model", async () => {
    const db = fakeQueueDb([{
      id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1, resourceType: "worksheet",
      modelChoice: "openai", requestedModel: "gpt-6.1-sol", activeModel: "gpt-6.1-sol", attemptedModels: [],
    }]);
    const result = await runQueueForTutor("tutor-1", {
      db, storage: fakeStorage(), clock,
      generationPipeline: async () => { throw Object.assign(new Error("Invalid resource JSON: questions[0].stem"), { name: "ResourceValidationError" }); },
    });
    assert.equal(result[0].status, "fallback_pending");
  });

  it("can disable automatic failover without changing the selected model", async () => {
    const db = fakeQueueDb([{
      id: "job-1",
      createdBy: "tutor-1",
      status: "pending",
      createdAt: 1,
      resourceType: "worksheet",
      modelChoice: "anthropic",
      requestedModel: "claude-opus-5-5",
      activeModel: "claude-opus-5-5",
      attemptedModels: [],
    }]);

    const result = await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      enableFailover: false,
      generationPipeline: async () => { throw modelFailure(); },
    });

    assert.equal(result[0].status, "failed");
    assert.equal(db.jobs[0].status, "failed");
    assert.equal(db.jobs[0].activeModel, "claude-opus-5-5");
    assert.equal(db.jobs[0].fallbackUsed, undefined);
    assert.deepEqual(db.jobs[0].attemptedModels, ["claude-opus-5-5"]);
  });

  it("never switches back after both models have been attempted", async () => {
    const db = fakeQueueDb([{
      id: "job-1",
      createdBy: "tutor-1",
      status: "pending",
      createdAt: 1,
      resourceType: "worksheet",
      modelChoice: "anthropic",
      requestedModel: "claude-opus-5-5",
      activeModel: "gpt-6.1-sol",
      attemptedModels: ["claude-opus-5-5"],
      fallbackUsed: true,
      failover: {
        fromModel: "claude-opus-5-5",
        toModel: "gpt-6.1-sol",
        safeReason: "Primary unavailable.",
      },
      failureAttempts: [],
    }]);
    const result = await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      generationPipeline: async () => { throw modelFailure("backup unavailable"); },
    });
    assert.equal(result[0].status, "failed");
    assert.equal(db.jobs[0].status, "failed");
    // The tutor-facing error summarises both attempts without naming models.
    assert.match(db.jobs[0].error, /Both generation attempts failed/);
    assert.doesNotMatch(db.jobs[0].error, /claude-opus-5|gpt-5\.6-sol/);
    assert.deepEqual(db.jobs[0].attemptedModels, ["claude-opus-5-5", "gpt-6.1-sol"]);
  });

  // RES-35: jobs queued before a model upgrade store the retired model ID.
  // They run on their choice's current model, and a retired ID in
  // attemptedModels still counts that choice as tried.
  it("runs a job queued on a retired model with its choice's current model", async () => {
    const db = fakeQueueDb([{
      id: "job-1",
      createdBy: "tutor-1",
      status: "pending",
      createdAt: 1,
      resourceType: "worksheet",
      modelChoice: "claude-opus-5",
      requestedModel: "claude-opus-5",
      activeModel: "claude-opus-5",
      attemptedModels: [],
    }]);
    const seen = [];
    await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      generationPipeline: async (job) => {
        seen.push(job.activeModel);
        throw modelFailure();
      },
    });
    assert.deepEqual(seen, ["claude-opus-5-5"]);
    assert.equal(db.jobs[0].modelChoice, "anthropic");
    assert.equal(db.jobs[0].requestedModel, "claude-opus-5-5");
    assert.equal(db.jobs[0].activeModel, "gpt-6.1-sol");
    assert.deepEqual(db.jobs[0].attemptedModels, ["claude-opus-5-5"]);
  });

  // RES-39: a queued job picks up a live model switch when it is claimed...
  it("claims a queued job on its choice's live model", async () => {
    applyModelConfig({ openai: "gpt-6.2-sol" });
    try {
      const db = fakeQueueDb([{
        id: "job-1",
        createdBy: "tutor-1",
        status: "pending",
        createdAt: 1,
        resourceType: "worksheet",
        modelChoice: "openai",
        requestedModel: "gpt-6.1-sol",
        activeModel: "gpt-6.1-sol",
        attemptedModels: [],
      }]);
      const seen = [];
      await runQueueForTutor("tutor-1", {
        db,
        storage: fakeStorage(),
        clock,
        generationPipeline: async (job) => {
          seen.push(modelForResourceJob(job));
          throw modelFailure();
        },
      });
      assert.deepEqual(seen, ["gpt-6.2-sol"]);
    } finally {
      resetModelConfig();
    }
  });

  // ...but an attempt already running keeps the model it was claimed with, so
  // the failure record and the fallback name the model actually called.
  it("keeps a running attempt on its claimed model through a live switch", async () => {
    const db = fakeQueueDb([{
      id: "job-1",
      createdBy: "tutor-1",
      status: "pending",
      createdAt: 1,
      resourceType: "worksheet",
      modelChoice: "anthropic",
      attemptedModels: [],
    }]);
    const seen = [];
    try {
      await runQueueForTutor("tutor-1", {
        db,
        storage: fakeStorage(),
        clock,
        generationPipeline: async (job) => {
          seen.push(modelForResourceJob(job));
          applyModelConfig({ anthropic: "claude-opus-6" });
          seen.push(modelForResourceJob(job));
          throw modelFailure();
        },
      });
    } finally {
      resetModelConfig();
    }
    assert.deepEqual(seen, ["claude-opus-5-5", "claude-opus-5-5"]);
    assert.equal(db.jobs[0].failover.fromModel, "claude-opus-5-5");
    assert.equal(db.jobs[0].failureAttempts[0].model, "claude-opus-5-5");
    assert.equal(db.jobs[0].activeModel, "gpt-6.1-sol");
  });

  it("does not fall back to a choice already attempted under a retired model", async () => {
    const db = fakeQueueDb([{
      id: "job-1",
      createdBy: "tutor-1",
      status: "pending",
      createdAt: 1,
      resourceType: "worksheet",
      modelChoice: "claude-opus-5",
      requestedModel: "claude-opus-5",
      activeModel: "gpt-6.1-sol",
      attemptedModels: ["claude-opus-5"],
      fallbackUsed: true,
      failureAttempts: [],
    }]);
    const result = await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      generationPipeline: async () => { throw modelFailure("backup unavailable"); },
    });
    assert.equal(result[0].status, "failed");
    assert.deepEqual(db.jobs[0].attemptedModels, ["claude-opus-5-5", "gpt-6.1-sol"]);
  });

  it("makes duplicate fallback trigger delivery idempotent", async () => {
    const job = {
      id: "job-1",
      jobId: "job-1",
      createdBy: "tutor-1",
      status: "fallback_pending",
      activeModel: "gpt-6.1-sol",
    };
    const db = fakeQueueDb([job]);
    let queueCalls = 0;
    const deps = {
      db,
      clock,
      runQueueForTutor: async () => { queueCalls += 1; return []; },
    };
    const event = fallbackEvent(job);
    await processResourceFallbackImpl({ event, deps });
    await processResourceFallbackImpl({ event, deps });
    assert.equal(queueCalls, 1);
    assert.equal(db.jobs[0].status, "pending");
  });

  it("doesn't let the next attempt count the bank pick's tokens again (RES-78)", async () => {
    const stimulusBankUsage = { used: [{ kind: "text", slot: 1, stimulusId: "a" }], fallbacks: [], aiUsage: { provider: "anthropic", usage: { inputTokens: 900 } }, readerUsage: { provider: "anthropic", usage: { inputTokens: 2000 } } };
    const job = { id: "job-1", jobId: "job-1", createdBy: "tutor-1", status: "processing", attemptId: "attempt-1", activeModel: "claude-opus-5-5", attemptedModels: ["claude-opus-5-5"], stimulusBankUsage };
    const db = fakeQueueDb([{ ...job }]);
    const queued = await queueResourceFallback({ db, storage: fakeStorage(), clock, job, err: modelFailure() });
    assert.equal(queued, true);
    assert.deepEqual(db.jobs[0].stimulusBankUsage, { used: stimulusBankUsage.used, fallbacks: [] });
  });

  it("does not delete attempt output when the failing worker no longer owns the lease", async () => {
    const db = fakeQueueDb([{
      id: "job-1",
      createdBy: "tutor-1",
      status: "processing",
      attemptId: "new-attempt",
      activeModel: "claude-opus-5-5",
      attemptedModels: ["claude-opus-5-5"],
    }]);
    const storage = fakeStorage();

    const queued = await queueResourceFallback({
      db,
      storage,
      clock,
      job: {
        jobId: "job-1",
        status: "processing",
        attemptId: "stale-attempt",
        activeModel: "claude-opus-5-5",
        attemptedModels: ["claude-opus-5-5"],
      },
      err: modelFailure(),
    });

    assert.equal(queued, false);
    assert.deepEqual(storage.deletedPrefixes, []);
    assert.equal(db.jobs[0].attemptId, "new-attempt");
  });

  it("lets cancellation win before the fallback worker claims the job", async () => {
    const job = {
      id: "job-1",
      jobId: "job-1",
      createdBy: "tutor-1",
      status: "fallback_pending",
      activeModel: "gpt-6.1-sol",
    };
    const db = fakeQueueDb([job]);
    await cancelResourceJobImpl({
      payload: { jobId: "job-1" },
      actor: { uid: "tutor-1", role: "tutor" },
      deps: { db, clock },
    });
    let queueCalls = 0;
    await processResourceFallbackImpl({
      event: fallbackEvent(job),
      deps: {
        db,
        clock,
        runQueueForTutor: async () => { queueCalls += 1; },
      },
    });
    assert.equal(queueCalls, 0);
    assert.equal(db.jobs[0].status, "cancelled");
  });

  it("recognizes only the transition into fallback_pending", () => {
    assert.equal(shouldProcessResourceFallback({ status: "processing" }, { status: "fallback_pending" }), true);
    assert.equal(shouldProcessResourceFallback({ status: "fallback_pending" }, { status: "fallback_pending" }), false);
    assert.equal(shouldProcessResourceFallback({ status: "fallback_pending" }, { status: "pending" }), false);
  });
});

describe("resource generation pipeline", () => {
  it("normalizes legacy and multi-file reference jobs", () => {
    assert.deepEqual(
      uploadedFilesForJob({
        uploadedFilePath: "resources/uploads/tutor-1/legacy.pdf",
        uploadedFileName: "legacy.pdf",
      }),
      [{ path: "resources/uploads/tutor-1/legacy.pdf", name: "legacy.pdf" }]
    );
    assert.deepEqual(
      uploadedFilesForJob({
        uploadedFiles: [
          { path: "resources/uploads/tutor-1/one.pdf", name: "one.pdf" },
          { path: "resources/uploads/tutor-1/two.docx", name: "two.docx" },
        ],
      }),
      [
        { path: "resources/uploads/tutor-1/one.pdf", name: "one.pdf" },
        { path: "resources/uploads/tutor-1/two.docx", name: "two.docx" },
      ]
    );
    assert.deepEqual(
      uploadedFilesForJob({
        uploadedFiles: [{ path: "", name: "" }],
        uploadedFilePath: "resources/uploads/tutor-1/fallback.pdf",
        uploadedFileName: "fallback.pdf",
      }),
      [{ path: "resources/uploads/tutor-1/fallback.pdf", name: "fallback.pdf" }]
    );
  });

  it("reads an image reference with Claude and returns what it couldn't read", async () => {
    const image = await require("sharp")({ create: { width: 60, height: 40, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const storage = fakeStorage({ "resources/uploads/tutor-1/board.png": image });
    const requests = [];
    const references = await downloadUploadedContent({
      job: { uploadedFiles: [{ path: "resources/uploads/tutor-1/board.png", name: "board.png" }] },
      storage,
      visionModel: "claude-test",
      callAi: async (request) => {
        requests.push(request);
        return { parsed: { pages: [{ page: 1, text: "Whiteboard notes", legibility: "partial" }] } };
      },
    });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].model, "claude-test");
    assert.equal(references[0].content, "Whiteboard notes");
    assert.equal(references[0].warnings[0].code, "REFERENCE_PARTLY_READ");
    // The reading is cached by contents for the next job or stage.
    assert.ok(storage.saved.some((entry) => entry.path.startsWith("resources/reference-reads/")));
  });

  it("fails a reference whose contents don't match its name", async () => {
    const storage = fakeStorage({ "resources/uploads/tutor-1/paper.pdf": Buffer.from("plain words") });
    await assert.rejects(
      downloadUploadedContent({ job: { uploadedFiles: [{ path: "resources/uploads/tutor-1/paper.pdf", name: "paper.pdf" }] }, storage }),
      (err) => err.code === "REFERENCE_TYPE_MISMATCH" && err.resourceInfrastructure === "upload"
    );
  });

  it("downloads and extracts every reference document in order", async () => {
    const storage = fakeStorage({
      "resources/uploads/tutor-1/one.pdf": Buffer.from("first"),
      "resources/uploads/tutor-1/two.docx": Buffer.from("second"),
    });

    const references = await downloadUploadedContent({
      job: {
        uploadedFiles: [
          { path: "resources/uploads/tutor-1/one.pdf", name: "one.pdf" },
          { path: "resources/uploads/tutor-1/two.docx", name: "two.docx" },
        ],
      },
      storage,
      extractText: async (buffer, { fileName }) => `${fileName}:${buffer.toString()}`,
    });

    assert.deepEqual(references, [
      { fileName: "one.pdf", content: "one.pdf:first", warnings: [] },
      { fileName: "two.docx", content: "two.docx:second", warnings: [] },
    ]);
  });

  it("normalizes renderer-specific error codes for diagram recovery", () => {
    const rendererError = Object.assign(new Error("Sharp failed"), {
      code: "SHARP_INPUT_ERROR",
    });
    const wrapped = attachDiagramContext(
      rendererError,
      { type: "rectangle" },
      { label: "Q2", required: false }
    );

    assert.equal(wrapped.code, "DIAGRAM_RENDER_ERROR");
    assert.equal(wrapped.rendererCode, "SHARP_INPUT_ERROR");
    assert.equal(wrapped.diagramLabel, "Q2");
    assert.equal(wrapped.diagramRequired, false);
  });

  it("omits failed optional diagrams and returns structured warnings", async () => {
    const parsed = {
      ...worksheetJson,
      questions: [
        {
          ...worksheetJson.questions[0],
          diagram: { type: "rectangle", dimensions: { width: 8, height: 4 } },
          diagramRequired: false,
        },
      ],
    };
    let buildCount = 0;

    const result = await buildDocxWithDiagramReliability({
      resourceType: "worksheet",
      parsed,
      options: {},
      buildDocx: async (_resourceType, resource) => {
        buildCount += 1;
        if (resource.questions[0].diagram) {
          const err = new Error("Rasterisation failed");
          err.code = "DIAGRAM_RENDER_ERROR";
          err.diagramSpec = resource.questions[0].diagram;
          err.diagramRequired = false;
          err.diagramLabel = "Q1";
          err.diagramType = "rectangle";
          throw err;
        }
        return Buffer.from("docx");
      },
    });

    assert.equal(buildCount, 2);
    assert.equal(result.buffer.toString(), "docx");
    assert.deepEqual(result.warnings, [
      {
        code: "OPTIONAL_DIAGRAM_OMITTED",
        diagramLabel: "Q1",
        diagramType: "rectangle",
        detail: "Rasterisation failed",
        message: "Q1 needs a diagram that couldn't be made. Add one by hand or use Revise.",
      },
    ]);
    assert.equal(parsed.questions[0].diagram.type, "rectangle");
  });

  // RES-129. A required diagram that would not draw used to fail the build,
  // and with it the whole resource.
  it("leaves out a required diagram that will not draw, with a warning", async () => {
    let buildCount = 0;
    const parsed = { ...worksheetJson, questions: [{ ...worksheetJson.questions[0], diagram: { type: "rectangle", dimensions: { width: 8, height: 4 }, unit: "cm" }, diagramRequired: true }] };
    const result = await buildDocxWithDiagramReliability({
      resourceType: "worksheet",
      parsed,
      options: {},
      buildDocx: async (_resourceType, resource) => {
        buildCount += 1;
        if (resource.questions[0].diagram) {
          const err = new Error("Label collision");
          err.code = "DIAGRAM_LAYOUT_ERROR";
          err.diagramSpec = resource.questions[0].diagram;
          err.diagramRequired = true;
          err.diagramLabel = "Q1";
          err.diagramType = "rectangle";
          throw err;
        }
        return Buffer.from("docx");
      },
    });

    assert.equal(buildCount, 2);
    assert.equal(result.buffer.toString(), "docx");
    assert.equal(result.resource.questions[0].diagram, null);
    assert.equal(result.resource.questions[0].diagramRequired, false);
    assert.deepEqual(result.warnings.map(({ code, diagramLabel, detail }) => ({ code, diagramLabel, detail })), [
      { code: "OPTIONAL_DIAGRAM_OMITTED", diagramLabel: "Q1", detail: "Label collision" },
    ]);
  });

  it("builds a resource whose question is marked as needing a diagram it does not have (RES-129)", async () => {
    // "diagramRequired cannot be true when diagram is null" failed a 30-question
    // worksheet on 30 November 2026.
    const parsed = { ...worksheetJson, questions: [{ ...worksheetJson.questions[0], diagram: null, diagramRequired: true }] };
    const result = await buildDocxWithDiagramReliability({
      resourceType: "worksheet",
      parsed,
      options: { studentName: "Test Student", subject: "maths", year: 8, answerMode: "none" },
      buildDocx: require("../../src/resources/builder").buildResourceDocx,
    });

    assert.ok(Buffer.isBuffer(result.buffer) && result.buffer.length > 0);
    assert.equal(result.resource.questions[0].diagramRequired, false);
    assert.equal(result.warnings.length, 1);
    assert.match(result.warnings[0].message, /Question 1 needs a diagram that couldn't be made/);
    // The caller's parsed JSON is untouched (the release happens on a clone).
    assert.equal(parsed.questions[0].diagramRequired, true);
  });

  // Live-generation finding (2026-07-03): a model-emitted diagram with
  // algebraic dimensions ("width": "2(x + 3)") failed build-time schema
  // validation and sank the whole topic booklet. Schema-invalid diagrams now
  // ride the same recovery path as render failures: the diagram is dropped
  // with a warning, required or not (RES-129). These tests use the real
  // builder end to end.
  it("drops a schema-invalid optional diagram and still builds the document", async () => {
    const parsed = {
      ...worksheetJson,
      questions: [
        {
          ...worksheetJson.questions[0],
          diagram: { type: "rectangle", dimensions: { width: "2(x + 3)", height: 4 } },
          diagramRequired: false,
        },
      ],
    };

    const result = await buildDocxWithDiagramReliability({
      resourceType: "worksheet",
      parsed,
      options: { studentName: "Test Student", subject: "maths", year: 8, answerMode: "none" },
      buildDocx: require("../../src/resources/builder").buildResourceDocx,
    });

    assert.ok(Buffer.isBuffer(result.buffer) && result.buffer.length > 0);
    assert.equal(result.warnings.length, 1);
    assert.equal(result.warnings[0].code, "OPTIONAL_DIAGRAM_OMITTED");
    assert.equal(result.warnings[0].diagramLabel, "Question 1");
    assert.match(result.warnings[0].detail, /width must be a finite number/);
    // The caller's parsed JSON is untouched (the omission happens on a clone).
    assert.equal(parsed.questions[0].diagram.type, "rectangle");
  });

  it("drops a schema-invalid required diagram too, and still builds the document", async () => {
    const parsed = {
      ...worksheetJson,
      questions: [
        {
          ...worksheetJson.questions[0],
          diagram: { type: "rectangle", dimensions: { width: "2(x + 3)", height: 4 } },
          diagramRequired: true,
        },
      ],
    };

    const result = await buildDocxWithDiagramReliability({
      resourceType: "worksheet",
      parsed,
      options: { studentName: "Test Student", subject: "maths", year: 8, answerMode: "none" },
      buildDocx: require("../../src/resources/builder").buildResourceDocx,
    });

    assert.ok(Buffer.isBuffer(result.buffer) && result.buffer.length > 0);
    assert.equal(result.warnings.length, 1);
    assert.equal(result.warnings[0].diagramLabel, "Question 1");
    assert.match(result.warnings[0].detail, /width must be a finite number/);
    assert.equal(result.resource.questions[0].diagram, null);
  });

  it("keeps plain validation errors (non-diagram) failing the build as schema errors", async () => {
    const parsed = {
      ...worksheetJson,
      questions: [{ ...worksheetJson.questions[0], marks: "two" }],
    };

    await assert.rejects(
      () =>
        buildDocxWithDiagramReliability({
          resourceType: "worksheet",
          parsed,
          options: { studentName: "Test Student", subject: "maths", year: 8, answerMode: "none" },
          buildDocx: require("../../src/resources/builder").buildResourceDocx,
        }),
      (err) => {
        assert.match(err.message, /marks must be a finite number/);
        assert.notEqual(err.code, "DIAGRAM_RENDER_ERROR");
        return true;
      }
    );
  });

  it("builds and uploads a worksheet DOCX from AI JSON", async () => {
    const storage = fakeStorage({
      "resources/uploads/tutor-1/reference.txt": Buffer.from("Reference topic: equations"),
    });
    const aiCalls = [];

    const result = await runGenerationPipeline(
      {
        jobId: "job-1",
        attemptId: "attempt-1",
        createdBy: "tutor-1",
        studentName: "Mei Tanaka",
        subject: "maths",
        year: 8,
        resourceType: "worksheet",
        model: "claude-3-5-haiku-20241022",
        customPrompt: "Make it short.",
        uploadedFilePath: "resources/uploads/tutor-1/reference.txt",
        uploadedFileName: "reference.txt",
      },
      {
        storage,
        anthropicApiKey: "test-key",
        clock,
        callAi: async (payload) => {
          aiCalls.push(payload);
          return { parsed: worksheetJson, raw: JSON.stringify(worksheetJson) };
        },
      }
    );

    assert.equal(aiCalls.length, 1);
    assert.equal(aiCalls[0].model, "claude-opus-5-5");
    assert.equal(aiCalls[0].maxTokens, 96000);
    assert.match(aiCalls[0].systemPrompt, /worksheet/);
    assert.match(aiCalls[0].userMessage, /Reference topic: equations/);
    assert.equal(
      result.outputFileName,
      "Worksheet - Mei Tanaka - Year 8 Maths - Linear Equations Worksheet - 2026-05-23.docx"
    );
    assert.equal(
      result.outputPath,
      outputPathForJob("job-1", result.outputFileName, "attempt-1")
    );
    assert.equal(storage.saved[0].path, result.outputPath);
    assert.equal(storage.saved[0].buffer.subarray(0, 2).toString("utf8"), "PK");
    assert.equal(
      storage.saved[0].options.metadata.contentType,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    // The job doc stored "claude-3-5-haiku-20241022" (stale, pre-upgrade), but
    // generation actually ran on the currently configured model. The result
    // must report the model that was actually used, not the stale stored
    // value, so the persisted job doc — and the details the tutor sees — stay
    // an honest record of what generated the resource.
    assert.equal(result.model, "claude-opus-5-5");
  });

  it("builds a question-only worksheet without answer data", async () => {
    const storage = fakeStorage();
    const aiCalls = [];
    const questionOnlyJson = { ...worksheetJson };
    delete questionOnlyJson.answers;

    const result = await runGenerationPipeline(
      {
        jobId: "job-question-only",
        attemptId: "attempt-1",
        createdBy: "tutor-1",
        studentName: "Mei Tanaka",
        subject: "maths",
        year: 8,
        resourceType: "worksheet",
        answerMode: "none",
        model: "claude-sonnet-4-6",
        customPrompt: "",
        uploadedFilePath: null,
        uploadedFileName: null,
      },
      {
        storage,
        anthropicApiKey: "test-key",
        clock,
        callAi: async (payload) => {
          aiCalls.push(payload);
          if (/proof-reading a mark scheme/.test(payload.systemPrompt)) {
            return { parsed: { corrections: [] }, raw: "{\"corrections\":[]}" };
          }
          return {
            parsed: questionOnlyJson,
            raw: JSON.stringify(questionOnlyJson),
          };
        },
      }
    );

    assert.match(aiCalls[0].systemPrompt, /Do not include answers or worked solutions/);
    assert.equal(storage.saved[0].path, result.outputPath);
    assert.equal(storage.saved[0].buffer.subarray(0, 2).toString("utf8"), "PK");
  });

  it("uses a larger output budget when working out is requested", async () => {
    const storage = fakeStorage();
    const aiCalls = [];
    const result = await runGenerationPipeline(
      {
        jobId: "job-1",
        attemptId: "attempt-1",
        createdBy: "tutor-1",
        studentName: "Mei Tanaka",
        subject: "maths",
        year: 8,
        resourceType: "worksheet",
        model: "claude-sonnet-4-6",
        customPrompt: "Show all steps.",
        uploadedFilePath: null,
        uploadedFileName: null,
        includeWorking: true,
      },
      {
        storage,
        anthropicApiKey: "test-key",
        clock,
        callAi: async (payload) => {
          aiCalls.push(payload);
          if (/proof-reading a mark scheme/.test(payload.systemPrompt)) {
            return { parsed: { corrections: [] }, raw: "{\"corrections\":[]}" };
          }
          return {
            parsed: {
              ...worksheetJson,
              answers: [{ questionNumber: 1, partLabel: null, answer: "x = 4", workingOut: "2x + 3 = 11\n2x = 8\nx = 4" }],
            },
            raw: JSON.stringify(worksheetJson),
          };
        },
      }
    );

    assert.equal(aiCalls[0].maxTokens, 96000);
    assert.match(aiCalls[0].systemPrompt, /"workingOut": string/);
    assert.equal(
      result.outputPath,
      outputPathForJob("job-1", result.outputFileName, "attempt-1")
    );
  });

  it("preserves raw AI JSON when DOCX building fails", async () => {
    const raw = JSON.stringify(worksheetJson);
    await assert.rejects(
      () =>
        runGenerationPipeline(
          {
            jobId: "job-1",
            createdBy: "tutor-1",
            studentName: "Mei Tanaka",
            subject: "maths",
            year: 8,
            resourceType: "worksheet",
            model: "claude-sonnet-4-6",
            customPrompt: "",
            uploadedFilePath: null,
            uploadedFileName: null,
          },
          {
            storage: fakeStorage(),
            anthropicApiKey: "test-key",
            clock,
            callAi: async () => ({ parsed: worksheetJson, raw }),
            buildDocx: async () => {
              throw new Error("DOCX build failed");
            },
          }
        ),
      (err) =>
        err.rawAiText === raw &&
        err.resourceInfrastructure === "docx" &&
        /DOCX build failed/.test(err.message)
    );
  });
});

describe("resource repair pipeline", () => {
  it("uses the working-output budget when repairing a working job", async () => {
    const aiCalls = [];
    await runRepairPipeline(
      {
        jobId: "job-1",
        createdBy: "tutor-1",
        studentName: "Mei Tanaka",
        subject: "maths",
        year: 8,
        resourceType: "worksheet",
        model: "claude-sonnet-4-6",
        customPrompt: "Show all steps.",
        uploadedFilePath: null,
        uploadedFileName: null,
        includeWorking: true,
        generatedJson: "{ title: 'Broken worksheet' }",
        error: "AI response was truncated",
      },
      {
        storage: fakeStorage(),
        anthropicApiKey: "test-key",
        clock,
        callAi: async (payload) => {
          aiCalls.push(payload);
          // A working job must come back with working: RES-36 rejects one without.
          const worked = {
            ...worksheetJson,
            answers: [{ ...worksheetJson.answers[0], workingOut: "2x + 3 = 11\n2x = 8\nx = 4" }],
          };
          return { parsed: worked, raw: JSON.stringify(worked) };
        },
      }
    );

    assert.equal(aiCalls[0].maxTokens, 96000);
  });

  it("repairs stored model output without re-reading uploaded content", async () => {
    const storage = fakeStorage({
      "resources/uploads/tutor-1/reference.txt": Buffer.from("Do not read me"),
    });
    const aiCalls = [];

    const result = await runRepairPipeline(
      {
        jobId: "job-1",
        createdBy: "tutor-1",
        studentName: "Mei Tanaka",
        subject: "maths",
        year: 8,
        resourceType: "worksheet",
        model: "claude-sonnet-4-6",
        customPrompt: "Make it short.",
        uploadedFilePath: "resources/uploads/tutor-1/reference.txt",
        uploadedFileName: "reference.txt",
        generatedJson: "{ title: 'Broken worksheet' }",
        error: "AI response was not valid JSON",
      },
      {
        storage,
        anthropicApiKey: "test-key",
        clock,
        callAi: async (payload) => {
          aiCalls.push(payload);
          return { parsed: worksheetJson, raw: JSON.stringify(worksheetJson) };
        },
      }
    );

    assert.equal(aiCalls.length, 1);
    assert.equal(aiCalls[0].model, "claude-opus-5-5");
    assert.match(aiCalls[0].systemPrompt, /Repair mode/);
    assert.match(aiCalls[0].userMessage, /Previous model response/);
    assert.match(aiCalls[0].userMessage, /Broken worksheet/);
    assert.doesNotMatch(aiCalls[0].userMessage, /Do not read me/);
    assert.equal(result.outputPath, outputPathForJob("job-1", result.outputFileName));
    assert.equal(storage.saved.length, 1);
    assert.equal(result.model, "claude-opus-5-5");
  });

  it("uses a focused prompt for required diagram repair", async () => {
    const aiCalls = [];
    await runRepairPipeline(
      {
        jobId: "job-1",
        studentName: "Mei Tanaka",
        subject: "maths",
        year: 8,
        resourceType: "worksheet",
        model: "claude-sonnet-4-6",
        generatedJson: JSON.stringify(worksheetJson),
        lastError: "Required diagram for Q1 could not be rendered",
        repairMode: "diagram",
      },
      {
        storage: fakeStorage(),
        anthropicApiKey: "test-key",
        clock,
        callAi: async (payload) => {
          aiCalls.push(payload);
          return { parsed: worksheetJson, raw: JSON.stringify(worksheetJson) };
        },
      }
    );

    assert.match(aiCalls[0].systemPrompt, /Diagram repair mode/);
    assert.match(aiCalls[0].systemPrompt, /Correct only the failing diagram object/);
    assert.match(aiCalls[0].userMessage, /Required diagram for Q1/);
  });

  it("requires stored generatedJson", async () => {
    await assert.rejects(
      () =>
        runRepairPipeline(
          {
            jobId: "job-1",
            resourceType: "worksheet",
            subject: "maths",
            year: 8,
            generatedJson: "",
          },
          { storage: fakeStorage(), anthropicApiKey: "test-key", clock }
        ),
      /repairable generated JSON/
    );
  });
});

describe("resource queue runner", () => {
  it("exposes the output-token budget decision", () => {
    assert.equal(maxTokensForResourceJob({ includeWorking: false }), 96000);
    assert.equal(maxTokensForResourceJob({ includeWorking: true }), 96000);
  });

  it("generates every resource type with the configured model", () => {
    for (const resourceType of RESOURCE_TYPES) {
      assert.equal(configuredModelForResourceType(resourceType), "claude-opus-5-5");
    }
  });

  // A job queued before a model upgrade stores the old model on its document.
  // Retrying it should use the current model — reproducing the failure on the
  // model that already failed helps nobody.
  it("upgrades a job stored against an older model", () => {
    assert.equal(
      modelForResourceJob({ resourceType: "worksheet", model: "claude-sonnet-4-6" }),
      "claude-opus-5-5"
    );
    assert.equal(
      modelForResourceJob({ resourceType: "worksheet", model: "claude-3-5-haiku-20241022" }),
      "claude-opus-5-5"
    );
  });

  it("uses the current default for an unknown historical model", () => {
    assert.equal(
      modelForResourceJob({ resourceType: "retired-type", model: "claude-sonnet-4-6" }),
      "claude-opus-5-5"
    );
  });

  // RES-39: a config/resourceModels edit reaches every job claimed after it.
  it("follows a live model switch for newly resolved jobs", () => {
    applyModelConfig({ openai: "gpt-6.2-sol" });
    try {
      assert.equal(configuredModelForResourceType("worksheet", "openai"), "gpt-6.2-sol");
      assert.equal(modelForResourceJob({ modelChoice: "openai" }), "gpt-6.2-sol");
      assert.equal(modelForResourceJob({ modelChoice: "anthropic" }), "claude-opus-5-5");
    } finally {
      resetModelConfig();
    }
  });

  it("honours the emergency primary-model override", () => {
    const original = process.env.RESOURCE_LLM_MODEL;
    process.env.RESOURCE_LLM_MODEL = "gpt-6.1-sol";
    try {
      assert.equal(configuredModelForResourceType("worksheet", "claude-opus-5-5"), "gpt-6.1-sol");
    } finally {
      if (original === undefined) delete process.env.RESOURCE_LLM_MODEL;
      else process.env.RESOURCE_LLM_MODEL = original;
    }
  });

  it("processes pending jobs sequentially for a tutor", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1 },
      { id: "job-2", createdBy: "tutor-1", status: "pending", createdAt: 2 },
    ]);
    const processed = [];

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      clock,
      enableFailover: false,
      generationPipeline: async (job) => {
        processed.push(job.jobId);
        return {
          outputPath: `resources/output/${job.jobId}/out.docx`,
          outputFileName: "out.docx",
          generatedJson: "{}",
        };
      },
    });

    assert.deepEqual(processed, ["job-1", "job-2"]);
    assert.deepEqual(
      outcomes.map((outcome) => outcome.status),
      ["complete", "complete"]
    );
    assert.deepEqual(
      db.jobs.map((job) => job.status),
      ["complete", "complete"]
    );
  });

  // The pipeline's returned `model` must reach the Firestore doc, not just the
  // in-memory result — this is what ResourceJobDetailsModal reads to show the
  // tutor which model produced a resource.
  it("persists the model the pipeline reports it used", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);

    await runQueueForTutor("tutor-1", {
      db,
      clock,
      generationPipeline: async (job) => ({
        outputPath: `resources/output/${job.jobId}/out.docx`,
        outputFileName: "out.docx",
        generatedJson: "{}",
        model: "claude-opus-5-5",
      }),
    });

    assert.equal(db.jobs[0].model, "claude-opus-5-5");
  });

  it("marks failed jobs and keeps processing the tutor queue", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1 },
      { id: "job-2", createdBy: "tutor-1", status: "pending", createdAt: 2 },
    ]);

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      clock,
      enableFailover: false,
      generationPipeline: async (job) => {
        if (job.jobId === "job-1") {
          const err = new Error("AI response was not valid JSON");
          err.rawAiText = "not json";
          throw err;
        }
        return {
          outputPath: "resources/output/job-2/out.docx",
          outputFileName: "out.docx",
          generatedJson: "{}",
        };
      },
    });

    assert.deepEqual(
      outcomes.map((outcome) => outcome.status),
      ["failed", "complete"]
    );
    assert.equal(db.jobs[0].status, "failed");
    assert.equal(db.jobs[0].generatedJson, "not json");
    assert.equal(db.jobs[1].status, "complete");
  });

  it("repairs fresh malformed model output before marking the job failed", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);
    const repaired = [];

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      clock,
      generationPipeline: async () => {
        const err = new Error("AI response was not valid JSON");
        err.rawAiText = "{ title: 'Broken' }";
        throw err;
      },
      repairPipeline: async (job) => {
        repaired.push({
          jobId: job.jobId,
          generatedJson: job.generatedJson,
          error: job.error,
        });
        return {
          outputPath: `resources/output/${job.jobId}/repaired.docx`,
          outputFileName: "repaired.docx",
          generatedJson: "{}",
        };
      },
    });

    assert.deepEqual(repaired, [
      {
        jobId: "job-1",
        generatedJson: "{ title: 'Broken' }",
        error: "AI response was not valid JSON",
      },
    ]);
    assert.equal(db.jobs[0].status, "complete");
    assert.equal(db.jobs[0].outputFileName, "repaired.docx");
    assert.equal(db.jobs[0].error, null);
    assert.deepEqual(outcomes, [{ jobId: "job-1", status: "complete", repaired: true }]);
  });

  it("selects diagram repair mode after a required diagram failure", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);
    const repairModes = [];

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      clock,
      generationPipeline: async () => {
        const err = new Error("Required diagram for Q1 could not be rendered");
        err.code = "DIAGRAM_LAYOUT_ERROR";
        err.rawAiText = JSON.stringify(worksheetJson);
        throw err;
      },
      repairPipeline: async (job) => {
        repairModes.push(job.repairMode);
        return {
          outputPath: `resources/output/${job.jobId}/repaired.docx`,
          outputFileName: "repaired.docx",
          generatedJson: "{}",
          warnings: [],
        };
      },
    });

    assert.deepEqual(repairModes, ["diagram"]);
    assert.equal(db.jobs[0].status, "complete");
    assert.deepEqual(outcomes, [{ jobId: "job-1", status: "complete", repaired: true }]);
  });

  it("repairs jobs with stored generatedJson before full regeneration", async () => {
    const db = fakeQueueDb([
      {
        id: "job-1",
        createdBy: "tutor-1",
        status: "pending",
        createdAt: 1,
        generatedJson: "{ title: 'Broken' }",
      },
    ]);
    const repaired = [];
    const regenerated = [];

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      clock,
      repairPipeline: async (job) => {
        repaired.push(job.jobId);
        return {
          outputPath: `resources/output/${job.jobId}/repaired.docx`,
          outputFileName: "repaired.docx",
          generatedJson: "{}",
        };
      },
      generationPipeline: async (job) => {
        regenerated.push(job.jobId);
        throw new Error("Should not regenerate");
      },
    });

    assert.deepEqual(repaired, ["job-1"]);
    assert.deepEqual(regenerated, []);
    assert.equal(db.jobs[0].status, "complete");
    assert.equal(db.jobs[0].outputFileName, "repaired.docx");
    assert.deepEqual(outcomes, [{ jobId: "job-1", status: "complete", repaired: true }]);
  });

  it("falls back to full regeneration when repair fails", async () => {
    const db = fakeQueueDb([
      {
        id: "job-1",
        createdBy: "tutor-1",
        status: "pending",
        createdAt: 1,
        generatedJson: "{ title: 'Broken' }",
      },
    ]);
    const repaired = [];
    const regenerated = [];

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      clock,
      repairPipeline: async (job) => {
        repaired.push(job.jobId);
        throw new Error("Repair failed");
      },
      generationPipeline: async (job) => {
        regenerated.push(job.jobId);
        return {
          outputPath: `resources/output/${job.jobId}/regenerated.docx`,
          outputFileName: "regenerated.docx",
          generatedJson: "{}",
        };
      },
    });

    assert.deepEqual(repaired, ["job-1"]);
    assert.deepEqual(regenerated, ["job-1"]);
    assert.equal(db.jobs[0].status, "complete");
    assert.equal(db.jobs[0].outputFileName, "regenerated.docx");
    assert.deepEqual(outcomes, [
      {
        jobId: "job-1",
        status: "complete",
        repaired: false,
        repairError: "Repair failed",
      },
    ]);
  });
});

describe("processResourceJobImpl", () => {
  it("runs the tutor queue only for pending created jobs", async () => {
    const called = [];
    const pendingResult = await processResourceJobImpl({
      event: { data: { data: () => ({ status: "pending", createdBy: "tutor-1" }) } },
      deps: {
        runQueueForTutor: async (createdBy) => {
          called.push(createdBy);
          return [{ jobId: "job-1", status: "complete" }];
        },
      },
    });
    const completeResult = await processResourceJobImpl({
      event: { data: { data: () => ({ status: "complete", createdBy: "tutor-1" }) } },
      deps: {
        runQueueForTutor: async () => {
          throw new Error("Should not run");
        },
      },
    });

    assert.deepEqual(called, ["tutor-1"]);
    assert.deepEqual(pendingResult, [{ jobId: "job-1", status: "complete" }]);
    assert.equal(completeResult, null);
  });
});

describe("retryResourceJobImpl", () => {
  it("validates retry payloads", () => {
    assert.deepEqual(validateRetryResourceJobPayload({ jobId: "job-1" }), {
      jobId: "job-1",
    });
    assert.throws(() => validateRetryResourceJobPayload({}), /jobId/);
  });

  it("resets failed jobs and starts the tutor queue", async () => {
    const db = fakeQueueDb([
      {
        id: "job-1",
        createdBy: "tutor-1",
        status: "failed",
        error: "Bad JSON",
        errorCode: "DIAGRAM_LAYOUT_ERROR",
        modelChoice: "openai",
        requestedModel: "gpt-6.1-sol",
        activeModel: "claude-opus-5-5",
        effectiveModel: "claude-opus-5-5",
        effectiveProvider: "anthropic",
        attemptedModels: ["gpt-6.1-sol", "claude-opus-5-5"],
        fallbackUsed: true,
        failover: { fromModel: "gpt-6.1-sol", toModel: "claude-opus-5-5" },
        failureAttempts: [{ model: "gpt-6.1-sol" }],
        usageByProvider: { openai: { inputTokens: 10 } },
        startedAt: fromDate(new Date("2026-05-23T00:00:00.000Z")),
        completedAt: fromDate(new Date("2026-05-23T00:01:00.000Z")),
      },
    ]);
    const queued = [];

    const result = await retryResourceJobImpl({
      payload: { jobId: "job-1" },
      actor: { uid: "tutor-1", role: "tutor" },
      deps: {
        db,
        clock,
        runQueueForTutor: async (createdBy) => {
          queued.push(createdBy);
          return [{ jobId: "job-1", status: "complete" }];
        },
      },
    });

    assert.equal(db.jobs[0].status, "pending");
    assert.equal(db.jobs[0].error, null);
    assert.equal(db.jobs[0].errorCode, null);
    assert.equal(db.jobs[0].lastError, "Bad JSON");
    assert.equal(db.jobs[0].lastErrorCode, "DIAGRAM_LAYOUT_ERROR");
    assert.equal(db.jobs[0].startedAt, null);
    assert.equal(db.jobs[0].completedAt, null);
    assert.equal(db.jobs[0].modelChoice, "openai");
    assert.equal(db.jobs[0].requestedModel, "gpt-6.1-sol");
    assert.equal(db.jobs[0].activeModel, "gpt-6.1-sol");
    assert.equal(db.jobs[0].effectiveModel, null);
    assert.equal(db.jobs[0].effectiveProvider, null);
    assert.deepEqual(db.jobs[0].attemptedModels, []);
    assert.equal(db.jobs[0].fallbackUsed, false);
    assert.equal(db.jobs[0].failover, null);
    assert.deepEqual(db.jobs[0].failureAttempts, []);
    assert.deepEqual(db.jobs[0].usageByProvider, {});
    assert.deepEqual(queued, ["tutor-1"]);
    assert.deepEqual(result.outcomes, [{ jobId: "job-1", status: "complete" }]);
  });

  it("starts afresh after a content failure but resumes after a timeout or busy provider", async () => {
    const cases = [
      [{ errorCode: "RESOURCE_CONTENT_INVALID" }, false],
      [{ errorCode: "DIAGRAM_LAYOUT_ERROR", failureAttempts: [{ reasonCode: "REQUIRED_DIAGRAM" }] }, true],
      [{ errorCode: null, failureAttempts: [{ reasonCode: "SCHEMA_INVALID" }, { reasonCode: "PROVIDER_BUSY" }] }, true],
      [{ errorCode: "RESOURCE_STAGE_TIMEOUT", failureAttempts: [{ reasonCode: "MODEL_FAILURE" }] }, false],
      [{ errorCode: null, failureAttempts: [{ reasonCode: "PROVIDER_BUSY" }, { reasonCode: "PROVIDER_NETWORK" }] }, false],
    ];
    for (const [failure, discards] of cases) {
      const db = fakeQueueDb([{ id: "job-1", createdBy: "tutor-1", status: "failed", progress: { completedStages: 1 }, ...failure }]);
      const storage = fakeStorage();
      await retryResourceJobImpl({
        payload: { jobId: "job-1" },
        actor: { uid: "tutor-1", role: "tutor" },
        deps: { db, clock, storage, durableStages: true },
      });
      assert.deepEqual(storage.deletedPrefixes, discards ? ["resources/checkpoints/job-1/"] : [], JSON.stringify(failure));
      assert.deepEqual(db.jobs[0].progress, discards ? null : { completedStages: 1 });
      assert.equal(db.jobs[0].status, "pending");
    }
  });

  // RES-70. A pre-planning job whose single generation call ran out of time
  // timed out again on every resume; Retry now moves it to planned generation.
  it("moves a timed-out legacy job to planned generation, only when planning is on", async () => {
    const cases = [
      [{ generationVersion: 0, errorCode: "RESOURCE_STAGE_TIMEOUT" }, true, 1],
      [{ errorCode: "RESOURCE_STAGE_LIMIT" }, true, 1],
      [{ generationVersion: 0, errorCode: "RESOURCE_STAGE_TIMEOUT" }, false, 0],
      [{ generationVersion: 0, errorCode: null, failureAttempts: [{ reasonCode: "PROVIDER_BUSY" }] }, true, 0],
      [{ generationVersion: 1, errorCode: "RESOURCE_STAGE_TIMEOUT" }, true, 1],
    ];
    for (const [failure, plannedOn, expectedVersion] of cases) {
      const db = fakeQueueDb([{ id: "job-1", createdBy: "tutor-1", status: "failed", progress: { completedStages: 1 }, ...failure }]);
      const storage = fakeStorage();
      await retryResourceJobImpl({
        payload: { jobId: "job-1" },
        actor: { uid: "tutor-1", role: "tutor" },
        deps: { db, clock, storage, durableStages: true, plannedGenerationEnabled: plannedOn },
      });
      const label = JSON.stringify({ failure, plannedOn });
      assert.equal(db.jobs[0].generationVersion || 0, expectedVersion, label);
      const upgraded = expectedVersion === 1 && (failure.generationVersion || 0) === 0;
      if (upgraded) {
        assert.deepEqual(storage.deletedPrefixes, ["resources/checkpoints/job-1/"], label);
        assert.equal(db.jobs[0].stageRecoveryCount, 0, label);
      }
    }
  });

  it("answers a double-clicked Retry once and leaves the second request with nothing to do", async () => {
    const db = fakeQueueDb([{ id: "job-1", createdBy: "tutor-1", status: "failed", runId: "run-1", errorCode: "DIAGRAM_LAYOUT_ERROR", failureAttempts: [{ reasonCode: "REQUIRED_DIAGRAM" }] }]);
    const storage = fakeStorage();
    const deps = { db, clock, storage, durableStages: true };
    const actor = { uid: "tutor-1", role: "tutor" };
    const first = await retryResourceJobImpl({ payload: { jobId: "job-1" }, actor, deps });
    const second = await retryResourceJobImpl({ payload: { jobId: "job-1" }, actor, deps });
    assert.equal(first.status, "pending");
    assert.equal(second.status, "pending");
    assert.deepEqual(storage.deletedPrefixes, ["resources/checkpoints/job-1/"], "saved stages deleted once");
    assert.equal(db.jobs[0].runId, db.jobs[0].retryClaim.toRunId);
  });

  it("lets a later failure be retried, and an expired claim never blocks a retry", async () => {
    const actor = { uid: "tutor-1", role: "tutor" };
    // The retried run failed again: a new failure, so Retry works again.
    const again = fakeQueueDb([{ id: "job-1", createdBy: "tutor-1", status: "failed", runId: "run-2",
      retryClaim: { fromRunId: "run-1", toRunId: "run-2", atMs: clock().getTime() } }]);
    await retryResourceJobImpl({ payload: { jobId: "job-1" }, actor, deps: { db: again, clock, storage: fakeStorage(), durableStages: true } });
    assert.notEqual(again.jobs[0].runId, "run-2");
    // A claim left by a retry that crashed part-way expires after a minute.
    const stale = fakeQueueDb([{ id: "job-1", createdBy: "tutor-1", status: "failed", runId: "run-1",
      retryClaim: { fromRunId: "run-1", toRunId: "never-written", atMs: clock().getTime() - 61 * 1000 } }]);
    await retryResourceJobImpl({ payload: { jobId: "job-1" }, actor, deps: { db: stale, clock, storage: fakeStorage(), durableStages: true } });
    assert.equal(stale.jobs[0].status, "pending");
    assert.notEqual(stale.jobs[0].runId, "run-1");
  });

  it("ignores saved files another request already deleted, but not other storage errors", async () => {
    const actor = { uid: "tutor-1", role: "tutor" };
    const storageFailing = (errors) => ({ bucket: () => ({ deleteFiles: async () => { throw errors; } }) });
    const goneDb = fakeQueueDb([{ id: "job-1", createdBy: "tutor-1", status: "failed", runId: "run-1", errorCode: "DIAGRAM_LAYOUT_ERROR", failureAttempts: [{ reasonCode: "REQUIRED_DIAGRAM" }] }]);
    await retryResourceJobImpl({ payload: { jobId: "job-1" }, actor,
      deps: { db: goneDb, clock, durableStages: true, storage: storageFailing([Object.assign(new Error("No such object"), { code: 404 })]) } });
    assert.equal(goneDb.jobs[0].status, "pending");
    const brokenDb = fakeQueueDb([{ id: "job-1", createdBy: "tutor-1", status: "failed", runId: "run-1", errorCode: "DIAGRAM_LAYOUT_ERROR", failureAttempts: [{ reasonCode: "REQUIRED_DIAGRAM" }] }]);
    await assert.rejects(retryResourceJobImpl({ payload: { jobId: "job-1" }, actor,
      deps: { db: brokenDb, clock, durableStages: true, storage: storageFailing([Object.assign(new Error("forbidden"), { code: 403 })]) } }), /forbidden/);
    // The failed request released its claim, so the next Retry really queues the job.
    assert.equal(brokenDb.jobs[0].retryClaim, null);
    await retryResourceJobImpl({ payload: { jobId: "job-1" }, actor, deps: { db: brokenDb, clock, durableStages: true, storage: fakeStorage() } });
    assert.equal(brokenDb.jobs[0].status, "pending");
    assert.notEqual(brokenDb.jobs[0].runId, "run-1");
  });

  it("rejects retries by another tutor", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "failed" },
    ]);

    await assert.rejects(
      () =>
        retryResourceJobImpl({
          payload: { jobId: "job-1" },
          actor: { uid: "tutor-2", role: "tutor" },
          deps: { db, clock },
        }),
      (err) => err.code === "permission-denied"
    );
  });
});

describe("deleteResourceJobImpl", () => {
  it("validates delete payloads", () => {
    assert.deepEqual(validateDeleteResourceJobPayload({ jobId: "job-1" }), {
      jobId: "job-1",
    });
    assert.throws(() => validateDeleteResourceJobPayload({}), /jobId/);
  });

  it("lets admins delete completed jobs, storage objects, and writes an audit log", async () => {
    const db = fakeQueueDb([
      {
        id: "job-1",
        createdBy: "tutor-1",
        studentId: "student-1",
        studentName: "Alice Able",
        status: "complete",
        resourceType: "worksheet",
        outputFileName: "worksheet.docx",
        outputPath: "resources/output/job-1/worksheet.docx",
        uploadedFiles: [
          {
            path: "resources/uploads/tutor-1/reference.pdf",
            name: "reference.pdf",
          },
          {
            path: "resources/uploads/tutor-1/scope.docx",
            name: "scope.docx",
          },
        ],
      },
    ]);
    const storage = fakeStorage();

    const result = await deleteResourceJobImpl({
      payload: { jobId: "job-1" },
      actor: {
        uid: "admin-1",
        email: "admin@example.com",
        role: "admin",
        claims: { role: "admin" },
      },
      deps: { db, storage, clock },
    });

    assert.equal(result.deleted, true);
    assert.deepEqual(db.deletes, [{ id: "job-1" }]);
    assert.equal(db.jobs.length, 0);
    assert.deepEqual(storage.deleted, [
      "resources/output/job-1/worksheet.docx",
      "resources/uploads/tutor-1/reference.pdf",
      "resources/uploads/tutor-1/scope.docx",
    ]);
    assert.equal(db.adds[0].collection, "adminAuditLogs");
    assert.equal(db.adds[0].data.action, "resource.delete");
    assert.equal(db.adds[0].data.targetId, "job-1");
    assert.equal(db.adds[0].data.actorUid, "admin-1");
  });

  it("allows admins to delete another tutor's failed jobs", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "failed", error: "Bad JSON" },
    ]);
    const storage = fakeStorage();

    const result = await deleteResourceJobImpl({
      payload: { jobId: "job-1" },
      actor: { uid: "admin-1", role: "admin" },
      deps: { db, storage, clock },
    });

    assert.equal(result.deleted, true);
    assert.deepEqual(db.deletes, [{ id: "job-1" }]);
  });

  it("rejects deletes by another tutor", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "complete" },
    ]);

    await assert.rejects(
      () =>
        deleteResourceJobImpl({
          payload: { jobId: "job-1" },
          actor: { uid: "tutor-2", role: "tutor" },
          deps: { db, storage: fakeStorage(), clock },
        }),
      (err) => err.code === "permission-denied"
    );
    assert.equal(db.deletes.length, 0);
  });

  it("rejects deletes by the tutor who created the job", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "complete" },
    ]);

    await assert.rejects(
      () =>
        deleteResourceJobImpl({
          payload: { jobId: "job-1" },
          actor: { uid: "tutor-1", role: "tutor" },
          deps: { db, storage: fakeStorage(), clock },
        }),
      (err) => err.code === "permission-denied"
    );
    assert.equal(db.deletes.length, 0);
  });

  it("rejects active jobs", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "processing" },
    ]);

    await assert.rejects(
      () =>
        deleteResourceJobImpl({
          payload: { jobId: "job-1" },
          actor: { uid: "admin-1", role: "admin" },
          deps: { db, storage: fakeStorage(), clock },
        }),
      (err) => err.code === "failed-precondition"
    );
    assert.equal(db.deletes.length, 0);
  });
});

describe("recoverStuckResourceJobsImpl", () => {
  it("resets old processing jobs without running generation in the scheduler", async () => {
    const db = fakeQueueDb([
      {
        id: "stuck-1",
        createdBy: "tutor-1",
        status: "processing",
        attemptId: "attempt-stuck",
        startedAt: fromDate(new Date("2026-05-23T00:00:00.000Z")),
        leaseExpiresAt: fromDate(new Date("2026-05-23T00:10:00.000Z")),
      },
      {
        id: "fresh-1",
        createdBy: "tutor-2",
        status: "processing",
        attemptId: "attempt-fresh",
        startedAt: fromDate(new Date("2026-05-23T00:07:00.000Z")),
        leaseExpiresAt: fromDate(new Date("2026-05-23T00:17:00.000Z")),
      },
      {
        id: "legacy-stuck",
        createdBy: "tutor-3",
        status: "processing",
        startedAt: fromDate(new Date("2026-05-22T23:59:00.000Z")),
      },
      {
        id: "pending-1",
        createdBy: "tutor-4",
        status: "pending",
        startedAt: null,
      },
    ]);
    const queued = [];
    const storage = fakeStorage();

    const result = await recoverStuckResourceJobsImpl({
      deps: {
        db,
        storage,
        clock: () => new Date("2026-05-23T00:11:00.000Z"),
        runQueueForTutor: async (createdBy) => {
          queued.push(createdBy);
          return [];
        },
      },
    });

    assert.deepEqual(result, {
      recoveredJobIds: ["stuck-1", "legacy-stuck"],
      tutorsQueued: ["tutor-1", "tutor-3"],
    });
    assert.equal(db.jobs[0].status, "pending");
    assert.equal(db.jobs[0].attemptId, null);
    assert.equal(db.jobs[0].lastAttemptId, "attempt-stuck");
    assert.equal(db.jobs[0].leaseExpiresAt, null);
    assert.equal(db.jobs[0].startedAt, null);
    assert.equal(db.jobs[0].error, "Job recovered after worker lease expired");
    assert.equal(db.jobs[1].status, "processing");
    assert.equal(db.jobs[2].status, "pending");
    assert.equal(db.jobs[2].attemptId, null);
    assert.deepEqual(storage.deletedPrefixes, [
      "resources/output/stuck-1/attempt-stuck_",
    ]);
    assert.deepEqual(queued, []);
  });

  it("recovers an abandoned fallback handoff without changing its backup model", async () => {
    const db = fakeQueueDb([{
      id: "fallback-stuck",
      createdBy: "tutor-1",
      status: "fallback_pending",
      modelChoice: "anthropic",
      activeModel: "gpt-6.1-sol",
      attemptedModels: ["claude-opus-5-5"],
      failover: {
        fromModel: "claude-opus-5-5",
        toModel: "gpt-6.1-sol",
        queuedAt: fromDate(new Date("2026-05-23T00:00:00.000Z")),
      },
    }]);
    const queued = [];

    const result = await recoverStuckResourceJobsImpl({
      deps: {
        db,
        storage: fakeStorage(),
        clock: () => new Date("2026-05-23T00:11:00.000Z"),
        runQueueForTutor: async (createdBy) => {
          queued.push(createdBy);
          return [];
        },
      },
    });

    assert.deepEqual(result.recoveredJobIds, ["fallback-stuck"]);
    assert.deepEqual(queued, []);
    assert.equal(db.jobs[0].status, "pending");
    assert.equal(db.jobs[0].activeModel, "gpt-6.1-sol");
    assert.equal(db.jobs[0].error, "Fallback handoff recovered after its worker did not start");
  });
});

describe("English stimulus sourcing in the generation pipeline", () => {
  const sourcedPoem = {
    ok: true,
    passage: "verse one\nverse two",
    selection: { title: "Real Poem", author: "Real Poet", type: "poem" },
    sourceName: "Wikisource",
    sourceUrl: "https://en.wikisource.org/wiki/x",
  };

  // Run an English generation with sourcing enabled and capture the resource
  // handed to the DOCX builder (after any sourced-stimulus overwrite). A
  // stub planner decides whether/what to source; sourceText fetches.
  async function runEnglish({
    resourceType,
    parsed,
    sourceText,
    planStimulus,
    callAi = async () => ({ parsed, raw: JSON.stringify(parsed) }),
    job = {},
    storageFiles = {},
    includeResult = false,
  }) {
    const storage = fakeStorage(storageFiles);
    let captured = null;
    const result = await runGenerationPipeline(
      {
        jobId: "job-en",
        attemptId: "attempt-1",
        createdBy: "tutor-1",
        studentName: "Emily",
        subject: "english",
        year: 10,
        resourceType,
        model: "claude-sonnet-4-6",
        answerMode: "none",
        customPrompt: "growing up",
        uploadedFilePath: null,
        uploadedFileName: null,
        ...job,
      },
      {
        storage,
        anthropicApiKey: "test-key",
        clock,
        enablePdTextSourcing: true,
        planStimulus,
        sourceText,
        callAi,
        buildDocx: async (_type, resource) => {
          captured = resource;
          return Buffer.from("PK");
        },
      }
    );
    return includeResult ? { captured, result } : captured;
  }

  const planOnePoem = async () => ({ needed: true, texts: [{ title: "Real Poem", author: "Real Poet", type: "poem" }] });

  it("overwrites the model's stimulus with the verified text when the model presents one", async () => {
    const parsed = {
      title: "Reading Worksheet", subject: "english", year: 10, topic: "Growing up", totalMarks: 4,
      stimulus: [{ label: "Text 1", textType: "poem", title: "Model Title", author: null, source: null, body: "model invented" }],
      questions: [{ number: 1, stem: "Analyse Text 1.", marks: 4, workingLines: 4, parts: null }],
    };
    const captured = await runEnglish({ resourceType: "worksheet", parsed, planStimulus: planOnePoem, sourceText: async () => sourcedPoem });
    assert.equal(captured.stimulus.length, 1);
    assert.equal(captured.stimulus[0].body, "verse one\nverse two");
    assert.equal(captured.stimulus[0].title, "Real Poem");
  });

  it("counts sourcing usage once and tags every AI call for PostHog (RES-42)", async () => {
    const parsed = {
      title: "Reading Worksheet", subject: "english", year: 10, topic: "Growing up", totalMarks: 4,
      stimulus: [{ label: "Text 1", textType: "poem", title: "Model Title", author: null, source: null, body: "model invented" }],
      questions: [{ number: 1, stem: "Analyse Text 1.", marks: 4, workingLines: 4, parts: null }],
    };
    const aiCalls = [];
    const callAi = async (request) => {
      aiCalls.push(request);
      return {
        parsed,
        raw: JSON.stringify(parsed),
        provider: "anthropic",
        usage: { inputTokens: 1000, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 0, reasoningTokens: 0 },
      };
    };
    const { result } = await runEnglish({
      resourceType: "worksheet",
      parsed,
      planStimulus: planOnePoem,
      includeResult: true,
      callAi,
      // A sourcing step that makes its own AI call. Its usage reaches the job
      // through the planner, so the pipeline must not count the call itself.
      sourceText: async ({ callAi: sourcingCallAi }) => {
        await sourcingCallAi({ model: "claude-sonnet-4-6", systemPrompt: "S", userMessage: "U" });
        return sourcedPoem;
      },
    });

    assert.equal(aiCalls.length, 2);
    for (const request of aiCalls) {
      assert.equal(request.posthogDistinctId, "tutor-1");
      assert.equal(request.posthogTraceId, "attempt-1");
      assert.equal(request.posthogProperties.$ai_session_id, "resource-job:job-en");
    }
    assert.equal(result.usageByProvider.anthropic.inputTokens, 1000);
  });

  it("fetches nothing and adds no stimulus when the planner says none is needed", async () => {
    const parsed = {
      title: "Apostrophes Worksheet", subject: "english", year: 10, topic: "Apostrophes", totalMarks: 4,
      questions: [{ number: 1, stem: "Add the apostrophe.", marks: 4, workingLines: 2, parts: null }],
    };
    let fetchCalls = 0;
    const captured = await runEnglish({
      resourceType: "worksheet",
      parsed,
      planStimulus: async () => ({ needed: false, texts: [] }),
      sourceText: async () => { fetchCalls += 1; return sourcedPoem; },
    });
    assert.equal(fetchCalls, 0);
    assert.ok(!captured.stimulus || captured.stimulus.length === 0);
  });

  it("still sources for a practice paper with uploaded reference files, showing them to the planner", async () => {
    // Regression: uploads (assessment notification, past paper, stimulus
    // booklet) used to disable sourcing entirely, so the model shipped
    // AI-invented stimulus texts. The planner must now run and see the uploads.
    const parsed = {
      title: "Practice Paper", subject: "english", year: 10, focus: "Growing up", totalMarks: 4, timeAllowed: "45 minutes",
      stimulus: [{ label: "Text 1", textType: "poem", title: "Invented", author: null, source: null, body: "model invented" }],
      sections: [{ title: "Section I", questions: [{ number: 1, stem: "Analyse Text 1.", marks: 4, workingLines: 4, parts: null }] }],
      markingGuide: [],
    };
    let plannerUploads = null;
    const captured = await runEnglish({
      resourceType: "practice-paper",
      parsed,
      job: {
        uploadedFiles: [{ path: "resources/uploads/tutor-1/booklet.txt", name: "booklet.txt" }],
      },
      storageFiles: {
        "resources/uploads/tutor-1/booklet.txt": Buffer.from("A poem about belonging, by A. Poet (2019)"),
      },
      planStimulus: async ({ uploadedContent }) => {
        plannerUploads = uploadedContent;
        return { needed: true, texts: [{ title: "Real Poem", author: "Real Poet", type: "poem" }] };
      },
      sourceText: async ({ selection }) => ({ ...sourcedPoem, selection }),
    });
    assert.equal(plannerUploads.length, 1);
    assert.equal(plannerUploads[0].fileName, "booklet.txt");
    assert.match(plannerUploads[0].content, /poem about belonging/);
    assert.equal(captured.stimulus.length, 1);
    assert.equal(captured.stimulus[0].body, "verse one\nverse two");
    assert.equal(captured.stimulus[0].title, "Real Poem");
  });

  it("keeps the model's stimulus when uploads exist and the planner stands down (set text)", async () => {
    const parsed = {
      title: "Practice Paper", subject: "english", year: 10, focus: "Set text", totalMarks: 4, timeAllowed: "45 minutes",
      stimulus: [{ label: "Text 1", textType: "prose", title: "Uploaded Extract", author: "Set Author", source: null, body: "from the uploaded text" }],
      sections: [{ title: "Section I", questions: [{ number: 1, stem: "Analyse Text 1.", marks: 4, workingLines: 4, parts: null }] }],
      markingGuide: [],
    };
    let fetchCalls = 0;
    const captured = await runEnglish({
      resourceType: "practice-paper",
      parsed,
      job: {
        uploadedFiles: [{ path: "resources/uploads/tutor-1/settext.txt", name: "settext.txt" }],
      },
      storageFiles: {
        "resources/uploads/tutor-1/settext.txt": Buffer.from("The set text students must study."),
      },
      planStimulus: async () => ({ needed: false, texts: [] }),
      sourceText: async () => { fetchCalls += 1; return sourcedPoem; },
    });
    assert.equal(fetchCalls, 0);
    assert.equal(captured.stimulus[0].title, "Uploaded Extract");
    assert.equal(captured.stimulus[0].body, "from the uploaded text");
  });

  it("always applies the sourced booklet for a practice paper, even if the draft omitted it", async () => {
    const parsed = {
      title: "Practice Paper", subject: "english", year: 10, focus: "Growing up", totalMarks: 4, timeAllowed: "45 minutes",
      sections: [{ title: "Section I", questions: [{ number: 1, stem: "Analyse Text 1.", marks: 4, workingLines: 4, parts: null }] }],
      markingGuide: [{ questionNumber: 1, suggestedResponse: "x", markingCriteria: ["y"], marks: 4 }],
    };
    const captured = await runEnglish({
      resourceType: "practice-paper",
      parsed,
      planStimulus: planOnePoem,
      sourceText: async ({ selection }) => ({ ...sourcedPoem, selection }),
    });
    assert.ok(Array.isArray(captured.stimulus) && captured.stimulus.length >= 1);
    assert.equal(captured.stimulus[0].body, "verse one\nverse two");
  });

  it("sources and renders tutor-requested texts in a topic booklet", async () => {
    const content = {
      title: "Poetry Topic Booklet",
      subject: "english",
      year: 10,
      topic: "Growing up in poetry",
      learningObjectives: ["Analyse how poets represent growing up."],
      nesaOutcomes: null,
      frontStimulusSourceNumbers: [1],
      subTopics: [{
        title: "Close reading",
        explanation: "Study the selected line.",
        sourceUses: [{ sourceNumber: 1, display: "excerpt", startUnit: 2, endUnit: 2 }],
        definitions: null,
        modelAnalysis: null,
        exemplarParagraph: null,
        tip: null,
        commonMistake: null,
        practiceQuestions: [],
      }],
      quickReference: null,
    };
    const assessment = {
      endQuiz: { sections: [] },
      markingGuide: [],
    };
    let generationCall = 0;
    const seenSchemas = [];
    const { captured, result } = await runEnglish({
      resourceType: "topic-booklet",
      parsed: content,
      planStimulus: planOnePoem,
      sourceText: async ({ selection }) => ({ ...sourcedPoem, selection }),
      job: { customPrompt: "Use a public-domain poem as the source text." },
      includeResult: true,
      callAi: async ({ responseSchema }) => {
        seenSchemas.push(responseSchema);
        const response = generationCall++ === 0 ? content : assessment;
        return { parsed: response, raw: JSON.stringify(response) };
      },
    });

    assert.ok("frontStimulusSourceNumbers" in seenSchemas[0].properties);
    assert.ok(!("frontStimulusSourceNumbers" in seenSchemas[1].properties));
    assert.equal(captured.stimulus.length, 1);
    assert.equal(captured.stimulus[0].body, "verse one\nverse two");
    assert.equal(captured.stimulus[0].title, "Real Poem");
    assert.equal(captured.subTopics[0].stimulus[0].body, "verse two");
    assert.equal(captured.subTopics[0].stimulus[0].title, "Line 2 from Real Poem");
    const stored = JSON.parse(result.generatedJson);
    assert.equal(stored.sourceLibrary[0].body, "verse one\nverse two");
    assert.equal(stored.subTopics[0].stimulus[0].body, "verse two");
  });
});

describe("runQueueForTutor routes revisions (RES-23)", () => {
  const revisionJob = {
    id: "job-v2",
    createdBy: "tutor-1",
    status: "pending",
    createdAt: 1,
    resourceType: "worksheet",
    derivation: "revision",
    derivedFromJobId: "job-original",
    revisionInstruction: "Replace Q2",
    generatedJson: null,
  };

  function completion(job) {
    return {
      outputPath: outputPathForJob(job.jobId, "worksheet.docx", job.attemptId),
      outputFileName: "worksheet.docx",
      generatedJson: "{}",
      warnings: [],
    };
  }

  it("sends a revision job to the revision pipeline, not generation", async () => {
    const db = fakeQueueDb([revisionJob]);
    const seen = [];

    await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      generationPipeline: async (job) => {
        seen.push("generation");
        return completion(job);
      },
      revisionPipeline: async (job) => {
        seen.push("revision");
        return completion(job);
      },
    });

    assert.deepEqual(seen, ["revision"]);
    assert.equal(db.jobs[0].status, "complete");
  });

  it("sends an ordinary job to the generation pipeline", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1, resourceType: "worksheet" },
    ]);
    const seen = [];

    await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      generationPipeline: async (job) => {
        seen.push("generation");
        return completion(job);
      },
      revisionPipeline: async (job) => {
        seen.push("revision");
        return completion(job);
      },
    });

    assert.deepEqual(seen, ["generation"]);
  });

  it("does not divert a fresh revision to the repair pipeline", async () => {
    // canRepairJob() fires on any unfinished job carrying generatedJson, so a
    // revision must not store the resource it is revising there. This guards
    // the arrangement that keeps the two apart.
    const db = fakeQueueDb([revisionJob]);
    const seen = [];

    await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      repairPipeline: async (job) => {
        seen.push("repair");
        return completion(job);
      },
      revisionPipeline: async (job) => {
        seen.push("revision");
        return completion(job);
      },
      generationPipeline: async (job) => {
        seen.push("generation");
        return completion(job);
      },
    });

    assert.deepEqual(seen, ["revision"]);
  });

  it("still repairs a revision whose own output failed to parse", async () => {
    const db = fakeQueueDb([{ ...revisionJob, generatedJson: "{ broken" }]);
    const seen = [];

    await runQueueForTutor("tutor-1", {
      db,
      storage: fakeStorage(),
      clock,
      repairPipeline: async (job) => {
        seen.push("repair");
        return completion(job);
      },
      revisionPipeline: async (job) => {
        seen.push("revision");
        return completion(job);
      },
    });

    assert.deepEqual(seen, ["repair"]);
  });
});

// RES-34. Diagrams now get their own bounded repair loop inside the pipeline,
// so by the time a diagram failure reaches the queue it has already had three
// attempts at a better specification. The whole-document repair path — which
// rewrites every question to fix one picture — must not then run on top of it.
describe("diagram repair routing (RES-34)", () => {
  function exhaustedDiagramFailure() {
    const err = new Error(
      "Required diagram for Question 1 could not be produced after 3 repair attempts: " +
        "rectangle diagram layout failed"
    );
    err.code = "DIAGRAM_RENDER_ERROR";
    err.diagramRequired = true;
    err.diagramRepairExhausted = true;
    err.diagramRepairs = {
      checked: 1,
      attempted: 1,
      repaired: 0,
      omitted: 0,
      failed: 1,
      calls: 3,
      attempts: [{ diagramLabel: "Question 1", outcome: "failed", attempts: 3 }],
    };
    err.rawAiText = JSON.stringify({ title: "Measurement" });
    return err;
  }

  it("does not re-repair a diagram that already exhausted its attempts", async () => {
    const db = fakeQueueDb([
      { id: "job-1", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);
    const repairCalls = [];

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      clock,
      enableFailover: false,
      generationPipeline: async () => {
        throw exhaustedDiagramFailure();
      },
      repairPipeline: async (job) => {
        repairCalls.push(job.jobId);
        throw new Error("the whole-document repair should not have been reached");
      },
    });

    assert.deepEqual(repairCalls, []);
    assert.equal(outcomes[0].status, "failed");
    assert.equal(db.jobs[0].status, "failed");
    assert.match(db.jobs[0].error, /couldn't be generated, and the question needs it/);
    assert.equal(db.jobs[0].diagramRepairExhausted, true);
    assert.equal(db.jobs[0].diagramRepairs.failed, 1);
    assert.equal(db.jobs[0].diagramRepairs.calls, 3);
  });

  it("still repairs a failure the diagram pass never saw", async () => {
    const db = fakeQueueDb([
      { id: "job-2", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);
    const repairCalls = [];

    await runQueueForTutor("tutor-1", {
      db,
      clock,
      enableFailover: false,
      generationPipeline: async () => {
        const err = new Error("questions[0].marks must be a finite number");
        err.rawAiText = JSON.stringify({ title: "Measurement" });
        throw err;
      },
      repairPipeline: async (job) => {
        repairCalls.push(job.repairMode);
        return {
          outputPath: "resources/output/job-2/out.docx",
          outputFileName: "out.docx",
          generatedJson: "{}",
        };
      },
    });

    assert.deepEqual(repairCalls, ["schema"]);
    assert.equal(db.jobs[0].status, "complete");
    assert.equal(db.jobs[0].diagramRepairExhausted, false);
  });

  it("regenerates rather than repairs when a retried job carries the exhausted flag", async () => {
    const db = fakeQueueDb([
      {
        id: "job-3",
        createdBy: "tutor-1",
        status: "pending",
        createdAt: 1,
        generatedJson: JSON.stringify({ title: "Measurement" }),
        diagramRepairExhausted: true,
        lastErrorCode: "DIAGRAM_RENDER_ERROR",
      },
    ]);
    const reached = [];

    await runQueueForTutor("tutor-1", {
      db,
      clock,
      enableFailover: false,
      repairPipeline: async () => {
        reached.push("repair");
        throw new Error("the whole-document repair should not have been reached");
      },
      generationPipeline: async () => {
        reached.push("generation");
        return {
          outputPath: "resources/output/job-3/out.docx",
          outputFileName: "out.docx",
          generatedJson: "{}",
        };
      },
    });

    assert.deepEqual(reached, ["generation"]);
    // A clean run clears the verdict it inherited, so the next failure is judged
    // on its own generation rather than on one two attempts ago.
    assert.equal(db.jobs[0].diagramRepairExhausted, false);
    assert.equal(db.jobs[0].diagramRepairs, null);
  });

  it("records what the repairs cost on a job that completed because of them", async () => {
    const db = fakeQueueDb([
      { id: "job-4", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      clock,
      enableFailover: false,
      generationPipeline: async () => ({
        outputPath: "resources/output/job-4/out.docx",
        outputFileName: "out.docx",
        generatedJson: "{}",
        warnings: [
          {
            code: "OPTIONAL_DIAGRAM_OMITTED",
            diagramLabel: "Question 2",
            diagramType: "rectangle",
            message: "Optional diagram for Question 2 was omitted: layout failed",
          },
        ],
        diagramRepairs: { checked: 4, attempted: 2, repaired: 1, omitted: 1, failed: 0, calls: 5 },
      }),
    });

    assert.equal(db.jobs[0].diagramRepairs.repaired, 1);
    assert.equal(db.jobs[0].diagramRepairs.omitted, 1);
    assert.equal(db.jobs[0].warnings[0].code, "OPTIONAL_DIAGRAM_OMITTED");
    assert.equal(outcomes[0].warnings.length, 1);
  });

  // Two workers on one job: the one that lost the lease must not land its
  // document, its warnings, or its repair record on top of the one that won.
  it("discards a superseded worker's repaired output and its record", async () => {
    const db = fakeQueueDb([
      { id: "job-5", createdBy: "tutor-1", status: "pending", createdAt: 1 },
    ]);
    const storage = fakeStorage();

    const outcomes = await runQueueForTutor("tutor-1", {
      db,
      storage,
      clock,
      attemptIdFactory: () => "attempt-stale",
      enableFailover: false,
      generationPipeline: async (job) => {
        // A second worker claims the job while this one is repairing diagrams.
        db.jobs[0].status = "processing";
        db.jobs[0].attemptId = "attempt-winner";
        return {
          outputPath: outputPathForJob(job.jobId, "worksheet.docx", job.attemptId),
          outputFileName: "worksheet.docx",
          generatedJson: "{}",
          diagramRepairs: { checked: 1, attempted: 1, repaired: 1, omitted: 0, failed: 0, calls: 1 },
        };
      },
    });

    assert.deepEqual(outcomes, [{ jobId: "job-5", status: "superseded" }]);
    assert.equal(db.jobs[0].attemptId, "attempt-winner");
    assert.ok(!db.jobs[0].diagramRepairs, "the loser's record is not written");
    assert.deepEqual(storage.deleted, [
      "resources/output/job-5/attempt-stale_worksheet.docx",
    ]);
  });
});

describe("RES-44 durable stages", () => {
  it("finishes a slow 180-question worksheet once per batch across recovery runs", async () => {
    let currentMs = Date.parse("2026-10-20T00:00:00Z");
    const testClock = () => new Date(currentMs);
    const db = fakeQueueDb([{ id: "large", jobId: "large", createdBy: "tutor", status: "pending",
      createdAt: fromDate(testClock()), resourceType: "worksheet", subject: "maths", year: 9,
      customPrompt: "180 worked questions on indices", answerMode: "worked" }]);
    const objects = new Map();
    const storage = { bucket: () => ({
      file: (path) => ({
        download: async () => { if (!objects.has(path)) throw Object.assign(new Error("missing"), { code: 404 }); return [Buffer.from(objects.get(path))]; },
        save: async (data) => { objects.set(path, data); },
        delete: async () => objects.delete(path),
      }), deleteFiles: async () => {},
    }) };
    let generations = 0;
    let verifications = 0;
    let built;
    const deps = { db, storage, clock: testClock, durableStages: true, enableFailover: false,
      callAi: async (request) => {
        currentMs += 350_000;
        await Promise.all([recoverStuckResourceJobsImpl({ deps: { db, storage, clock: testClock } }),
          recoverStuckResourceJobsImpl({ deps: { db, storage, clock: testClock } })]);
        assert.equal(db.jobs[0].status, "processing");
        if (request.systemPrompt.includes("proof-reading")) {
          verifications += 1;
          return { parsed: { corrections: [] } };
        }
        generations += 1;
        const [, first, last] = request.userMessage.match(/ONLY questions (\d+)–(\d+)/);
        const numbers = Array.from({ length: Number(last) - Number(first) + 1 }, (_, i) => Number(first) + i);
        const parsed = { title: "Indices", topic: "Indices", subject: "maths", year: 9, totalMarks: numbers.length,
          questions: numbers.map((number) => ({ number, stem: `Simplify x^${number}`, marks: 1, diagram: null })),
          answers: numbers.map((questionNumber) => ({ questionNumber, answer: "x", workingOut: "Use the index rule." })) };
        return { parsed, raw: JSON.stringify(parsed) };
      },
      buildDocx: async (_type, parsed) => { built = parsed; return Buffer.from("docx"); },
    };
    for (let i = 0; i < 30 && db.jobs[0].status !== "complete"; i += 1) {
      const before = generations + verifications;
      await runQueueForTutor("tutor", deps);
      assert.ok(generations + verifications - before <= 1);
      assert.notEqual(db.jobs[0].status, "failed", db.jobs[0].error);
    }
    assert.equal(db.jobs[0].status, "complete");
    assert.equal(db.jobs[0].attemptCount, 1);
    assert.equal(generations, 12);
    assert.equal(verifications, 12);
    assert.equal(built.questions.length, 180);
    assert.equal(built.answers.length, 180);
    assert.equal(db.jobs[0].recoveryCount, undefined);
  });

  it("rejects unsupported counts before any generation", () => {
    assert.throws(() => validateSubmitResourceJobPayload({ studentId: "s", subject: "maths", year: 9,
      resourceType: "worksheet", customPrompt: "201 worked questions" }), /up to 200 questions/);
  });

  it("gives a later tutor job a turn after saving a stage", async () => {
    const db = fakeQueueDb([
      { id: "large", createdBy: "t", status: "pending", createdAt: 1, queueTurnAt: 3, resourceType: "worksheet" },
      { id: "small", createdBy: "t", status: "pending", createdAt: 2, resourceType: "worksheet" },
    ]);
    const claimed = await claimNextPendingJobForTutor({ db, createdBy: "t", clock });
    assert.equal(claimed.jobId, "small");
  });
});

it("retains schema-repair input when a stage yields before the repair call", async () => {
  const db = fakeQueueDb([{ id: "repair-stage", createdBy: "t", status: "pending", createdAt: 1,
    resourceType: "worksheet", subject: "maths", year: 9 }]);
  let generations = 0;
  let repairs = 0;
  const deps = { db, storage: fakeStorage(), durableStages: true, enableFailover: false,
    generationPipeline: async () => {
      generations += 1;
      throw Object.assign(new Error("Invalid resource JSON"), { rawAiText: '{"title":"saved"}' });
    },
    repairPipeline: async (job) => {
      repairs += 1;
      if (repairs === 1) throw Object.assign(new Error("yield"), { resourceControl: true, code: "RESOURCE_STAGE_YIELD" });
      assert.equal(job.generatedJson, '{"title":"saved"}');
      assert.equal(job.lastError, "Invalid resource JSON");
      return { outputPath: "repaired.docx" };
    },
  };
  await runQueueForTutor("t", deps);
  assert.equal(db.jobs[0].status, "pending");
  await runQueueForTutor("t", deps);
  assert.equal(db.jobs[0].status, "complete");
  assert.equal(generations, 1);
});

it("keeps a cancel requested mid-attempt when the stage yields", async () => {
  const db = fakeQueueDb([{ id: "cancel-yield", createdBy: "t", status: "pending", createdAt: 1,
    resourceType: "worksheet", subject: "maths", year: 9 }]);
  let generations = 0;
  const deps = { db, storage: fakeStorage(), durableStages: true, enableFailover: false,
    // The watcher has not seen the flag yet: only the job document has it.
    startCancelWatcher: () => ({ signal: new AbortController().signal, isCancelled: () => false, stop: () => {} }),
    generationPipeline: async () => {
      generations += 1;
      db.jobs[0].cancelRequested = true;
      throw Object.assign(new Error("yield"), { resourceControl: true, code: "RESOURCE_STAGE_YIELD" });
    },
  };
  const outcomes = await runQueueForTutor("t", deps);
  assert.equal(db.jobs[0].status, "cancelled");
  assert.equal(db.jobs[0].cancelRequested, false);
  assert.deepEqual(outcomes.map((o) => o.status), ["cancelled"]);
  await runQueueForTutor("t", deps);
  assert.equal(generations, 1, "a cancelled job is never claimed again");
});

// RES-71. The question bank runs before any diagram is drawn: a question it
// fills is not drawn, and its answer (checked twice against the textbook
// diagram) is not sent to the answer checker, which cannot see the crop.
describe("question bank before drawing", () => {
  it("draws only what the bank did not fill and leaves bank answers unchecked", async () => {
    const sharp = require("sharp");
    const crop = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#fff" } }).png().toBuffer();
    const generated = {
      title: "Area", subject: "maths", year: 9, topic: "Area", totalMarks: 4,
      questions: [1, 2].map((number) => ({ number, stem: `Find the area of rectangle ${number}.`, type: "short-answer", options: null, marks: 2, workingLines: 2, diagram: null, diagramType: "rectangle", diagramRequired: true, parts: null })),
      answers: [1, 2].map((number) => ({ questionNumber: number, partLabel: null, answer: `${number} cm²`, workingOut: "generated working" })),
    };
    const aiCalls = [];
    const bankCalls = [];
    const storage = fakeStorage({});
    const result = await runGenerationPipeline(
      { jobId: "job-bank", attemptId: "a1", createdBy: "tutor-1", studentName: "Test Student", subject: "maths", year: 9, resourceType: "worksheet", answerMode: "worked", includeWorking: true, customPrompt: "Two area questions." },
      {
        storage, anthropicApiKey: "k", openaiApiKey: "k", clock,
        applyQuestionBank: async ({ parsed }) => {
          bankCalls.push(parsed.questions.map((q) => q.diagramType || q.diagram?.type));
          const question = parsed.questions[0];
          question.stem = "Find the area of this rectangle.";
          question.diagram = { type: "source-image", image: crop, width: 60, height: 40, storagePath: "questionBank/diagrams/q1_1.png", questionBankId: "q1" };
          delete question.diagramType;
          parsed.answers[0].answer = "24 cm²";
          parsed.answers[0].workingOut = "bank working";
          return { mode: "first", slots: 2, used: [{ questionNumber: 1, questionId: "q1", kind: "original" }], skipped: [{ questionNumber: 2, reason: "none_suitable" }], answerRows: [parsed.answers[0]] };
        },
        callAi: async (payload) => {
          aiCalls.push(payload);
          if (/producing "rectangle" diagram/.test(payload.systemPrompt)) {
            return { parsed: { diagrams: [{ index: 1, diagram: { type: "rectangle", dimensions: { width: 4, height: 3 }, unit: "cm", dimensionLabels: null } }] } };
          }
          if (/proof-reading a mark scheme/.test(payload.systemPrompt)) {
            return { parsed: { corrections: [{ index: 1, answer: "12 cm²", workingOut: "checked working" }] } };
          }
          return { parsed: structuredClone(generated), raw: JSON.stringify(generated) };
        },
      }
    );

    assert.deepEqual(bankCalls, [["rectangle", "rectangle"]], "the bank sees the questions before any diagram is drawn");
    const fills = aiCalls.filter((c) => /producing "rectangle" diagram/.test(c.systemPrompt));
    assert.equal(fills.length, 1);
    assert.match(fills[0].userMessage, /1 item\(s\)/, "only the question the bank did not fill is drawn");
    assert.match(fills[0].userMessage, /rectangle 2/);
    const verify = aiCalls.find((c) => /proof-reading a mark scheme/.test(c.systemPrompt));
    assert.doesNotMatch(verify.userMessage, /24 cm²/, "the bank answer is not sent to the checker");
    const stored = JSON.parse(result.generatedJson);
    assert.equal(stored.questions[0].diagram.type, "source-image");
    assert.equal(stored.questions[0].diagram.image, undefined, "image bytes never reach stored JSON");
    assert.equal(stored.questions[1].diagram.type, "rectangle");
    assert.equal(stored.answers[0].answer, "24 cm²");
    assert.equal(stored.answers[1].answer, "12 cm²");
    assert.equal(result.questionBankUsage.used.length, 1);
    assert.deepEqual(result.questionBankUsage.skipped, [{ questionNumber: 2, reason: "none_suitable" }]);
  });
});

"use strict";

const { AsyncLocalStorage } = require("node:async_hooks");
const { randomUUID } = require("node:crypto");
const logger = require("firebase-functions/logger");
const { isCancellationError } = require("./cancellation");
const { failureFields } = require("./failureName");
const context = new AsyncLocalStorage();
// What an event may carry. Anything else is left out of the log: a provider
// sometimes echoes a prompt, and a booklet's words or a student's name must
// never reach it. RES-162: a field a caller passes that is not listed here
// used to vanish without notice (twenty did); the tests now run with
// RESOURCE_LOG_STRICT=1, where that throws.
const FIELDS = new Set(`
  jobId runId attemptId invocationId stageId stageExecutionId purpose optional checkpointVersion batchIndex batchCount event
  outcome reason errorCode httpStatus recoveryDecision failedStage healthCheck generationVersion
  durationMs timeoutMs remainingMs totalElapsedMs activeElapsedMs queueElapsedMs activeMs wallMs queueWaitMs queueCap extraTurn
  completedStages stageCount retryCount fallbackCount recoveryCount leaseRecoveryCount providerCallCount attempt
  model provider responseId inputTokens outputTokens reasoningTokens cachedInputTokens
  questionCount questionsDone questionsChanged questionLabel questions fieldPath sentences sectionCount
  requiredTopicCount coveredTopicCount missingTopicCount excludedTopicCount topicsReassigned topicsAdded unmatchedEvidence
  estimatedMinutes requestedMinutes overrun issueCount scopePass timingPass difficultyPass reviewStatus warningCount
  progressPhase progressFraction etaMs expectedTotalMs modelEtaMs tailAllowanceMs countsDone hintedTotal requestedTotal
  planStartMs writeStartMs diagramsStartMs checkStartMs finishStartMs
  diagramType diagramCount diagramsDone diagramLabel fixes fixedCount replacedCount fromBankCount drawnCount droppedCount
  repairRound printEngine pagesLooked pagesSaved
  referenceKind referenceBytes visionPages source sourceKind slot wordCount
  added removed renumbered retitled stillNamed required action
  recipientKind surface
  subject year resourceType answerMode revision warningCodes editorOutcome
`.trim().split(/\s+/));
const MAX_TEXT = 300;

/** A value the log may hold: a plain one, or a short list of them as text. */
function loggable(value) {
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value;
  if (Array.isArray(value) && value.length && value.every((item) => ["string", "number"].includes(typeof item))) return loggable(value.join(", "));
  return undefined;
}

function resourceEvent(job, event, fields = {}, severity = "info") {
  const { job: _stageJob, ...current } = context.getStore() || {};
  const data = {
    schemaVersion: 1, event, timestamp: new Date().toISOString(),
    jobId: job?.jobId, runId: job?.runId || job?.jobId,
    attemptId: job?.attemptId, invocationId: job?.invocationId || current.invocationId,
    // A weekly health-check job (scripts/resourceHealthCheck.js), not a tutor's.
    ...(job?.healthCheck === true ? { healthCheck: true } : {}),
    ...current, ...fields,
  };
  const safe = { schemaVersion: 1, timestamp: data.timestamp };
  for (const [key, value] of Object.entries(data)) {
    if (!FIELDS.has(key)) {
      if (process.env.RESOURCE_LOG_STRICT === "1" && key !== "schemaVersion" && key !== "timestamp") throw new TypeError(`resourceEvent("${event}") was given "${key}", which the log does not keep. Add it to FIELDS in resourceLog.js or rename it.`);
      continue;
    }
    const kept = value === undefined || value === null ? undefined : loggable(value);
    if (kept !== undefined) safe[key] = kept;
  }
  // In the event itself too: a local replay's events.jsonl has no log level
  // beside it, and a trace must still tell a warning from a routine line.
  if (severity !== "info") safe.level = severity;
  (job?.resourceLogSink || logger[severity] || logger.info)("resource_lifecycle", safe);
}

/**
 * RES-162. An event from code that is not handed the job (the document
 * build, the diagram renderer): it is logged against the job whose stage it
 * is running in, where before it was a free-form line with no job id at all.
 */
function resourceNote(event, fields = {}, severity = "info") {
  resourceEvent(context.getStore()?.job || null, event, fields, severity);
}

async function resourceStage(job, stageId, fn, fields = {}, outcomeFor = null) {
  const stageExecutionId = randomUUID();
  const started = Date.now();
  // RES-162. What a model call is for travels with everything logged inside it.
  const purpose = fields?.purpose ? { purpose: fields.purpose } : {};
  return context.run({ ...context.getStore(), invocationId: job?.invocationId || context.getStore()?.invocationId || randomUUID(), stageId, stageExecutionId, ...purpose, job }, async () => {
    resourceEvent(job, "stage.started", fields);
    try {
      const result = await fn();
      resourceEvent(job, "stage.completed", { ...fields, durationMs: Date.now() - started, outcome: outcomeFor ? outcomeFor(result) : "complete" });
      return result;
    } catch (err) {
      const yielded = err?.code === "RESOURCE_STAGE_YIELD";
      const stopped = yielded || err?.code === "RESOURCE_SUPERSEDED" || isCancellationError(err);
      // RES-134. Every failure carries a specific code and a reason that is
      // safe to log, never UNCLASSIFIED. The innermost stage that failed is
      // kept on the error, so the job's final event can say where it broke.
      if (!stopped && err && typeof err === "object" && !err.failedStage) {
        // A call with no id of its own is known by what it was for, not its hash.
        const name = fields?.purpose && /^[0-9a-f]{32,}$/.test(String(stageId)) ? fields.purpose : stageId;
        try { err.failedStage = String(name).slice(0, 80); } catch { /* a frozen error keeps no note */ }
      }
      resourceEvent(job, yielded ? "stage.yielded" : stopped ? "stage.stopped" : "stage.failed",
        { ...fields, durationMs: Date.now() - started, ...failureFields(err), outcome: yielded ? "pending" : isCancellationError(err) ? "cancelled" : err?.code === "RESOURCE_SUPERSEDED" ? "superseded" : "failed" },
        // A step the booklet can do without is a warning when it fails.
        stopped ? "info" : fields?.optional ? "warn" : "error");
      throw err;
    }
  });
}

function timestampMs(value) {
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string") return Date.parse(value);
  return Number(value) || 0;
}

function terminalFields(job, outcome, at = new Date()) {
  const started = timestampMs(job.runStartedAt || job.createdAt);
  const total = started ? Math.max(0, timestampMs(at) - started) : 0;
  return { outcome, totalElapsedMs: total,
    activeElapsedMs: job.activeElapsedMs || 0, queueElapsedMs: job.queueElapsedMs || (!job.stageCount ? total : 0),
    completedStages: job.progress?.completedStages || 0, stageCount: job.stageCount || 0,
    retryCount: job.stageRetryCount || 0, recoveryCount: job.stageRecoveryCount || 0,
    leaseRecoveryCount: job.recoveryCount || 0,
    fallbackCount: (job.stageFallbackCount || 0) + (job.failover ? 1 : 0), providerCallCount: job.providerCallCount || 0 };
}

module.exports = { FIELDS, resourceEvent, resourceNote, resourceStage, terminalFields, timestampMs };

"use strict";

// RES-162. Reads one resource job's log as a story: what kind of request it
// was, how it ended and where, how long each step took, what every model call
// was for, and each decision and repair along the way. A long job is carried
// by many workers and each one logs the steps it replays, so a job's raw log
// runs to thousands of lines; this folds the repeats away.
//
// Pure functions only: scripts/traceResourceJob.js fetches the entries.

const NOISE = /^(job\.queued$|stage\.(started|completed|yielded|stopped)|provider\.(started|completed)|checkpoint\.|progress\.reported|worker\.(claimed|continued))/;
const TERMINAL = /^job\.(completed|failed|cancelled|superseded)$/;
const IDENTITY = new Set(["timestamp", "schemaVersion", "invocationId", "stageExecutionId", "attemptId", "runId", "jobId", "durationMs", "level", "severity", "message", "completedStages"]);
const HASH = /^[0-9a-f]{32,}$/;

/** A log entry as gcloud or a local events.jsonl gives it → one flat event. */
function normalise(entry) {
  const payload = entry?.jsonPayload || entry || {};
  const level = payload.level || { WARNING: "warn", ERROR: "error", CRITICAL: "error" }[entry?.severity] || "info";
  return { ...payload, timestamp: payload.timestamp || entry?.timestamp || null, level, structured: payload.message === "resource_lifecycle" || (!payload.message && Boolean(payload.event)) };
}

const ms = (event) => Date.parse(event.timestamp) || 0;

function duration(value) {
  const total = Math.max(0, Math.round(Number(value) / 1000));
  if (!Number.isFinite(total)) return "";
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  return minutes < 60 ? `${minutes}m ${String(total % 60).padStart(2, "0")}s` : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** The name a model call goes by: its purpose, else its stage without the batch number. */
function callName(event) {
  if (event.purpose) return String(event.purpose);
  const stage = String(event.stageId || "");
  if (!stage || HASH.test(stage)) return "(unnamed)";
  return stage.replace(/\.r?\d+(?=\.|$)/g, "").replace(/\.\d+$/, "");
}

/** What an event says beyond its name, as "key value" pairs. */
function detail(event) {
  return Object.entries(event)
    .filter(([key, value]) => !IDENTITY.has(key) && !["event", "structured", "healthCheck"].includes(key) && value !== undefined && value !== null && value !== "")
    .filter(([key, value]) => !(key === "stageId" && HASH.test(String(value))))
    .map(([key, value]) => `${key}=${value}`).join(" ");
}

function summariseTrace(entries) {
  const all = entries.map(normalise).filter((event) => event.timestamp).sort((a, b) => ms(a) - ms(b));
  const events = all.filter((event) => event.structured);
  const notes = all.filter((event) => !event.structured);
  const start = events.length ? ms(events[0]) : notes.length ? ms(notes[0]) : 0;
  const at = (event) => duration(ms(event) - start);

  const shaped = events.find((event) => event.subject || event.resourceType) || {};
  // A job that failed and was retried logs both runs under one job id. The
  // outcome is the latest run's: a final event followed by a retry, or by
  // lines from another run, is an earlier run's and says nothing about now.
  const finalAt = events.findLastIndex((event) => TERMINAL.test(event.event));
  const final = finalAt < 0 ? null : events[finalAt];
  const superseded = Boolean(final) && events.slice(finalAt + 1).some((event) => /^job\.(retry_queued|queued)$/.test(event.event) || (event.runId && final.runId && event.runId !== final.runId));
  const terminal = superseded ? null : final;
  const earlier = superseded ? { outcome: final.event.replace("job.", ""), at: at(final), failedStage: final.failedStage || null, errorCode: final.errorCode || null, reason: final.reason || null } : null;
  const last = events[events.length - 1] || null;
  const workers = new Set(events.filter((event) => /^worker\.(claimed|continued)$/.test(event.event)).map((event) => event.invocationId || event.timestamp)).size;

  // A retry by hand starts a new run of the same job, sometimes hours later.
  const runs = new Set(events.map((event) => event.runId).filter(Boolean)).size;

  // Steps: a named stage is logged again by every worker that replays it.
  // The longest run is the one that did the work.
  const steps = new Map();
  for (const event of events) {
    if (!/^stage\.(completed|failed|skipped)$/.test(event.event)) continue;
    const id = String(event.stageId || "");
    if (!id || HASH.test(id) || id === "validation") continue;
    const step = steps.get(id) || { id, first: at(event), runs: 0, longestMs: 0, outcome: null, reason: null, errorCode: null };
    step.runs += 1;
    step.longestMs = Math.max(step.longestMs, Number(event.durationMs) || 0);
    const outcome = event.event === "stage.skipped" ? "skipped" : event.event === "stage.failed" ? "failed" : "complete";
    // A failure is the news; after that, work done beats a skip.
    if (outcome === "failed" || !step.outcome || (step.outcome === "skipped" && outcome === "complete")) {
      step.outcome = outcome;
      step.reason = event.reason || null;
      step.errorCode = event.errorCode || null;
    }
    steps.set(id, step);
  }

  // Model calls, by what each was for.
  const calls = new Map();
  const call = (event) => {
    const name = callName(event);
    if (!calls.has(name)) calls.set(name, { name, started: 0, completed: 0, failed: 0, retried: 0, reused: 0, ms: 0, inputTokens: 0, outputTokens: 0, models: new Set() });
    return calls.get(name);
  };
  for (const event of events) {
    if (event.event === "provider.started") call(event).started += 1;
    else if (event.event === "provider.completed") {
      const row = call(event);
      row.completed += 1;
      row.ms += Number(event.durationMs) || 0;
      row.inputTokens += Number(event.inputTokens) || 0;
      row.outputTokens += Number(event.outputTokens) || 0;
      if (event.model) row.models.add(String(event.model));
    } else if (event.event === "provider.failed") call(event).failed += 1;
    else if (event.event === "provider.retried") call(event).retried += 1;
    else if (event.event === "checkpoint.reused") call(event).reused += 1;
  }

  // Decisions and repairs: everything that is not plumbing, each said once.
  const decisions = new Map();
  for (const event of events) {
    if (NOISE.test(event.event) || TERMINAL.test(event.event)) continue;
    if (/^stage\.(failed|skipped)$/.test(event.event) && !HASH.test(String(event.stageId || "")) && !event.purpose) continue; // in Steps
    const text = detail(event);
    const key = `${event.event} ${text}`;
    const seen = decisions.get(key);
    if (seen) seen.times += 1;
    else decisions.set(key, { at: at(event), event: event.event, level: event.level, text, times: 1 });
  }
  const decided = [...decisions.values()];

  return {
    jobId: (events[0] || notes[0] || {}).jobId || null,
    shape: { subject: shaped.subject || null, year: shaped.year || null, resourceType: shaped.resourceType || null, answerMode: shaped.answerMode || null, revision: shaped.revision === true },
    eventCount: events.length,
    terminal: terminal ? {
      outcome: terminal.event.replace("job.", ""), at: at(terminal), failedStage: terminal.failedStage || null, errorCode: terminal.errorCode || null, reason: terminal.reason || null,
      questionLabel: terminal.questionLabel || null, fieldPath: terminal.fieldPath || null, warningCount: terminal.warningCount ?? null, warningCodes: terminal.warningCodes || null,
      totalMs: terminal.totalElapsedMs ?? null, activeMs: terminal.activeElapsedMs ?? null, queueMs: terminal.queueElapsedMs ?? null, providerCalls: terminal.providerCallCount ?? null,
      retries: terminal.retryCount ?? null, fallbacks: terminal.fallbackCount ?? null, replaced: terminal.replacedCount ?? null, dropped: terminal.droppedCount ?? null,
      fromBank: terminal.fromBankCount ?? null, editorOutcome: terminal.editorOutcome || null, reviewStatus: terminal.reviewStatus || null,
    } : null,
    last: last ? { at: at(last), event: last.event, stageId: HASH.test(String(last.stageId || "")) ? (last.purpose || null) : (last.stageId || null) } : null,
    earlier,
    workers,
    runs,
    steps: [...steps.values()],
    calls: [...calls.values()].map((row) => ({ ...row, models: [...row.models] })).sort((a, b) => b.started - a.started || a.name.localeCompare(b.name)),
    unnamedCalls: calls.get("(unnamed)")?.started || 0,
    decisions: decided.filter((row) => row.level === "info"),
    problems: decided.filter((row) => row.level !== "info"),
    notes: notes.map((note) => ({ at: at(note), level: note.level, message: String(note.message || note.textPayload || "").slice(0, 200), text: detail({ ...note, message: undefined, textPayload: undefined }) })),
  };
}

const pad = (value, width) => String(value ?? "").padEnd(width);
const num = (value) => Number(value || 0).toLocaleString("en-AU");

function formatTrace(summary, { verbose = false } = {}) {
  const lines = [];
  const { shape, terminal } = summary;
  lines.push(`Job ${summary.jobId || "(unknown)"} · ${[shape.subject, shape.year ? `Year ${shape.year}` : null, shape.resourceType, shape.answerMode ? `answers: ${shape.answerMode}` : null, shape.revision ? "revision" : null].filter(Boolean).join(" · ") || "request shape not in the log"}`);
  if (!summary.eventCount) {
    lines.push("No events found. Check the job id, the project and how far back --days reaches (Cloud Logging keeps 30 days).");
    return lines.join("\n");
  }
  if (!terminal) {
    lines.push(`Outcome: no final event yet. Last seen ${summary.last.at} in: ${summary.last.event}${summary.last.stageId ? ` (${summary.last.stageId})` : ""}`);
  } else if (terminal.outcome === "failed") {
    lines.push(`Outcome: FAILED at ${terminal.failedStage || "an unnamed step"} · ${[terminal.errorCode, terminal.reason ? `(${terminal.reason})` : null, terminal.questionLabel, terminal.fieldPath].filter(Boolean).join(" · ")}`);
  } else {
    lines.push(`Outcome: ${terminal.outcome}${terminal.warningCount ? ` with ${terminal.warningCount} warning${terminal.warningCount === 1 ? "" : "s"}${terminal.warningCodes ? ` (${terminal.warningCodes})` : ""}` : ""}${terminal.reviewStatus && terminal.reviewStatus !== "passed" ? ` · review ${terminal.reviewStatus}` : ""}${terminal.editorOutcome ? ` · editor ${terminal.editorOutcome}` : ""}`);
  }
  if (terminal) {
    lines.push(`Time: ${duration(terminal.totalMs)} total · ${duration(terminal.activeMs)} working · ${duration(terminal.queueMs)} queued · ${summary.workers} worker${summary.workers === 1 ? "" : "s"} · ${num(terminal.providerCalls)} model calls · ${num(terminal.retries)} retries · ${num(terminal.fallbacks)} fallbacks`);
    if (terminal.replaced || terminal.dropped || terminal.fromBank) lines.push(`Booklet: ${num(terminal.fromBank)} textbook questions · ${num(terminal.replaced)} questions replaced · ${num(terminal.dropped)} diagrams left out`);
  } else lines.push(`So far: ${summary.workers} worker${summary.workers === 1 ? "" : "s"} · ${num(summary.calls.reduce((total, row) => total + row.started, 0))} model calls`);
  if (summary.earlier) lines.push(`Earlier run: ${summary.earlier.outcome}${summary.earlier.outcome === "failed" ? ` at ${summary.earlier.failedStage || "an unnamed step"} · ${[summary.earlier.errorCode, summary.earlier.reason ? `(${summary.earlier.reason})` : null].filter(Boolean).join(" · ")}` : ""}, ${summary.earlier.at} in. It was retried, and the retry has not finished.`);
  if (summary.runs > 1) lines.push(`Note: ${summary.runs} runs of this job (it was retried). The left column counts from the first run's first line, so a gap is the wait between runs.`);
  if (summary.unnamedCalls) lines.push(`Note: ${summary.unnamedCalls} model call${summary.unnamedCalls === 1 ? " has" : "s have"} no name (made before RES-162, or a call site without a purpose).`);

  lines.push("", "Steps (the longest run of each; a step repeats once for every worker that replays it)");
  for (const step of summary.steps) {
    const outcome = step.outcome === "failed" ? `FAILED ${step.errorCode || ""}${step.reason ? ` (${step.reason})` : ""}` : step.outcome === "skipped" ? `skipped${step.reason ? ` (${step.reason})` : ""}` : duration(step.longestMs);
    lines.push(`  ${pad(step.first, 9)}${pad(step.id, 30)}${pad(outcome, 44)}${step.runs > 1 ? `×${step.runs}` : ""}`.trimEnd());
  }

  lines.push("", "Model calls by purpose");
  lines.push(`  ${pad("purpose", 26)}${pad("calls", 7)}${pad("failed", 8)}${pad("retried", 9)}${pad("time", 10)}${pad("tokens in", 12)}${pad("tokens out", 12)}model`);
  for (const row of summary.calls) {
    if (!row.started && !verbose) continue;
    lines.push(`  ${pad(row.name, 26)}${pad(row.started, 7)}${pad(row.failed || "", 8)}${pad(row.retried || "", 9)}${pad(duration(row.ms), 10)}${pad(num(row.inputTokens), 12)}${pad(num(row.outputTokens), 12)}${row.models.join(", ")}`.trimEnd());
  }

  const section = (title, rows) => {
    if (!rows.length) return;
    lines.push("", title);
    for (const row of rows) lines.push(`  ${pad(row.at, 9)}${row.level && row.level !== "info" ? `${row.level.toUpperCase()} ` : ""}${row.event || row.message} ${row.text}${row.times > 1 ? `  ×${row.times}` : ""}`.trimEnd());
  };
  section("Problems (warnings and errors)", summary.problems);
  section("Decisions and repairs", summary.decisions);
  section("Other log lines that name this job", verbose ? summary.notes : summary.notes.filter((note) => note.level !== "info"));
  return lines.join("\n");
}

/** Recent failed jobs, newest first, and what they have in common. */
function summariseFailures(entries) {
  const failed = entries.map(normalise).filter((event) => event.event === "job.failed").sort((a, b) => ms(b) - ms(a));
  const tally = {};
  for (const event of failed) {
    const key = `${event.failedStage || "unknown step"} · ${event.errorCode || "UNKNOWN"}`;
    tally[key] = (tally[key] || 0) + 1;
  }
  return { failed, tally: Object.entries(tally).sort((a, b) => b[1] - a[1]) };
}

function formatFailures({ failed, tally }, { days }) {
  if (!failed.length) return `No failed resource jobs in the last ${days} day${days === 1 ? "" : "s"}.`;
  const lines = [`${failed.length} failed resource job${failed.length === 1 ? "" : "s"} in the last ${days} day${days === 1 ? "" : "s"}`, "", "Where they failed"];
  for (const [key, count] of tally) lines.push(`  ${pad(count, 5)}${key}`);
  lines.push("", `  ${pad("when (UTC)", 18)}${pad("job", 24)}${pad("request", 34)}${pad("failed at", 28)}reason`);
  for (const event of failed) {
    const request = [event.subject, event.year ? `Y${event.year}` : null, event.resourceType].filter(Boolean).join(" ") || "-";
    lines.push(`  ${pad(String(event.timestamp).slice(0, 16).replace("T", " "), 18)}${pad(event.jobId, 24)}${pad(request, 34)}${pad(event.failedStage || "-", 28)}${[event.errorCode, event.reason, event.questionLabel].filter(Boolean).join(" · ")}`);
  }
  lines.push("", "Trace one with: npm run resources:trace -- <job id>");
  return lines.join("\n");
}

module.exports = { callName, duration, formatFailures, formatTrace, normalise, summariseFailures, summariseTrace };

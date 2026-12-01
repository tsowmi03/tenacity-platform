"use strict";

/*
 * Weekly health check of the live resource generator.
 *
 * Submits a fixed set of real requests to production, as if a tutor had,
 * waits for them to finish and reports how each went. In a quiet week (school
 * holidays) no tutor generates anything, so a deploy, provider or settings
 * change that breaks the generator would go unseen until term starts. These
 * jobs go through the deployed system end to end: the queue, the Functions,
 * the models, the question bank, the PDF and the alert.
 *
 * The jobs are flagged `healthCheck: true`. The resource portal never shows
 * them (queue, history, suggestions), and the ETA, bank gaps and print health
 * leave them out. Their lifecycle logs carry `healthCheck: true`, so the
 * weekly report can tell them from tutors' resources. They stay in
 * Firestore, so one week can be compared with the last.
 *
 * The requests are taken from the quality benchmark
 * (scripts/qualityBenchmark/requests.json) by id. No student is involved: the
 * jobs name a placeholder student that has no record.
 *
 * Usage:
 *   node scripts/resourceHealthCheck.js --projectId=tenacity-tutoring-b8eb2              # dry run
 *   node scripts/resourceHealthCheck.js --projectId=tenacity-tutoring-b8eb2 --commit --yes
 *   node scripts/resourceHealthCheck.js --projectId=tenacity-tutoring-b8eb2 --report-only   # last run again
 *
 * Flags:
 *   --projectId=ID       REQUIRED. Never inferred: this script writes.
 *   --only=id,id         A subset of the requests below.
 *   --timeout-min=N      How long to wait for the jobs (default 90).
 *   --out=DIR            Where to write summary.json and summary.md.
 *   --commit --yes       Submit. Without them, print what would be submitted.
 *   --report-only        Report on the most recent run without submitting.
 *
 * Uses Application Default Credentials. Exits 1 when any job fails.
 */

const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

// The production parameter is on; a script has no runtime to read it from.
process.env.RESOURCE_PLANNED_GENERATION_ENABLED = process.env.RESOURCE_PLANNED_GENERATION_ENABLED || "true";

const REQUESTS_FILE = path.join(__dirname, "qualityBenchmark", "requests.json");

/**
 * One of each kind of work the generator does: drawn and bank diagrams, a
 * planned paper, a long booklet, English texts from the bank or the public
 * domain, and a sourced image.
 */
const DEFAULT_REQUESTS = Object.freeze([
  "m03-y7-parallel-lines-worksheet",
  "m06-y9-trig-practice-paper",
  "m08-y10-quadratics-booklet",
  "e05-y9-reading-practice-paper",
  "e08-y9-visual-text-worksheet",
]);

const ACTOR = Object.freeze({ uid: "resource-health-check", name: "Health check", email: null });
const STUDENT_ID = "resource-health-check";
const STUDENT = Object.freeze({ firstName: "Health", lastName: "check" });
const TERMINAL = new Set(["complete", "failed", "cancelled"]);
const POLL_MS = 30_000;

function parseArgs(argv) {
  const args = { projectId: "", only: null, timeoutMin: 90, out: "", commit: false, yes: false, reportOnly: false };
  for (const raw of argv.slice(2)) {
    if (raw === "--commit") args.commit = true;
    else if (raw === "--yes" || raw === "-y") args.yes = true;
    else if (raw === "--report-only") args.reportOnly = true;
    else if (raw.startsWith("--projectId=")) args.projectId = raw.split("=")[1].trim();
    else if (raw.startsWith("--only=")) args.only = raw.split("=")[1].split(",").map((id) => id.trim()).filter(Boolean);
    else if (raw.startsWith("--timeout-min=")) args.timeoutMin = Number(raw.split("=")[1]);
    else if (raw.startsWith("--out=")) args.out = raw.split("=").slice(1).join("=").trim();
    else throw new Error(`Unknown argument: ${raw}`);
  }
  if (!args.projectId) throw new Error("--projectId is required.");
  if (args.commit && !args.yes) throw new Error("--commit needs --yes.");
  if (!Number.isFinite(args.timeoutMin) || args.timeoutMin < 5 || args.timeoutMin > 240) throw new Error("--timeout-min must be 5–240.");
  return args;
}

function loadRequests(ids) {
  const all = JSON.parse(fs.readFileSync(REQUESTS_FILE, "utf8")).requests || [];
  return ids.map((id) => {
    const found = all.find((request) => request.id === id);
    if (!found) throw new Error(`No benchmark request with id ${id}`);
    return found;
  });
}

/**
 * The job document a tutor's submission of `request` would create, flagged as
 * a health check. The request goes through the same validator as the portal's
 * submission, so it gets the same defaults (the model a tutor gets when they
 * choose none, no attachment fields left undefined for Firestore to refuse).
 */
function healthCheckJob({ request, jobId, runId, buildResourceJobDoc, validateSubmitResourceJobPayload, now }) {
  const payload = validateSubmitResourceJobPayload({
    studentId: STUDENT_ID,
    subject: request.subject,
    year: request.year,
    resourceType: request.resourceType,
    ...(request.modelChoice ? { modelChoice: request.modelChoice } : {}),
    ...(request.answerMode ? { answerMode: request.answerMode } : {}),
    ...(typeof request.showMarks === "boolean" ? { showMarks: request.showMarks } : {}),
    customPrompt: request.customPrompt || "",
  });
  const doc = buildResourceJobDoc({ jobId, payload, actor: ACTOR, actorUserData: { firstName: "Health", lastName: "check" }, studentData: STUDENT, clock: () => now });
  return { ...doc, healthCheck: true, healthCheckRun: runId, healthCheckRequest: request.id };
}

function millis(value) {
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return Number(value) || 0;
}

/** What one finished job says about the generator: everything here is metadata, never content. */
function describeJob(job) {
  const warnings = Array.isArray(job.warnings) ? job.warnings : [];
  const bank = job.questionBankUsage || {};
  return {
    request: job.healthCheckRequest,
    jobId: job.jobId,
    status: job.status,
    errorCode: job.errorCode || null,
    errorStage: job.errorStage || null,
    error: job.status === "failed" ? String(job.error || "").slice(0, 300) : null,
    reviewStatus: job.reviewStatus || null,
    warnings: warnings.map((warning) => warning?.code || "WARNING"),
    replacedQuestions: (job.replacedQuestions || []).map((entry) => `${entry.label} (${entry.with})`),
    diagramsLeftOut: (job.omittedDiagrams || []).length,
    requiredDiagramsLost: job.diagramRepairs?.requiredOmitted || 0,
    bankUsed: (bank.used || []).length,
    bankDrawn: (bank.skipped || []).length,
    pdf: Boolean(job.previewPath),
    docx: Boolean(job.outputPath),
    minutes: job.activeElapsedMs ? Math.round(job.activeElapsedMs / 6000) / 10 : null,
    providerCalls: job.providerCallCount || 0,
    fallbackUsed: Boolean(job.fallbackUsed),
  };
}

/** A failed job, or a finished one that came back without its files, is a fault. */
function isFault(row) {
  return row.status !== "complete" || !row.docx || !row.pdf;
}

function verdict(rows, timedOut) {
  if (!rows.length) return "No health-check jobs found.";
  const faults = rows.filter(isFault);
  if (timedOut.length) return `Not holding: ${timedOut.length} of ${rows.length} jobs did not finish in time.`;
  if (faults.length) return `Not holding: ${faults.length} of ${rows.length} jobs failed or came back without a file.`;
  const noisy = rows.filter((row) => row.replacedQuestions.length || row.requiredDiagramsLost || row.warnings.length);
  return noisy.length
    ? `Holding, with notes: all ${rows.length} finished; ${noisy.length} needed a replacement or carried a warning.`
    : `Holding: all ${rows.length} finished cleanly.`;
}

function markdown({ runId, startedAt, rows, timedOut, previous }) {
  const lines = [
    `# Resource generator health check, ${startedAt.slice(0, 10)}`,
    "",
    `**${verdict(rows, timedOut)}**`,
    "",
    `Run \`${runId}\`.`,
    "",
    "| Request | Status | Minutes | Warnings | Replaced | Bank / drawn | PDF |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row.request} | ${row.status}${row.errorCode ? ` (${row.errorCode}${row.errorStage ? ` at ${row.errorStage}` : ""})` : ""} | ${row.minutes ?? "–"} | ${row.warnings.join(", ") || "–"} | ${row.replacedQuestions.join(", ") || "–"} | ${row.bankUsed} / ${row.bankDrawn} | ${row.pdf ? "yes" : "no"} |`),
  ];
  if (previous?.length) {
    const before = previous.filter((row) => !isFault(row)).length;
    lines.push("", `Previous run: ${before} of ${previous.length} finished cleanly.`);
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  const args = parseArgs(process.argv);
  const requests = loadRequests(args.only || DEFAULT_REQUESTS);
  const admin = require("firebase-admin");
  if (!admin.apps.length) admin.initializeApp({ projectId: args.projectId, storageBucket: `${args.projectId}.firebasestorage.app` });
  const db = admin.firestore();
  const bucket = admin.storage().bucket();

  // Every earlier health-check job, grouped by run. One field, so no index.
  const loadRuns = async () => {
    const snap = await db.collection("resourceJobs").where("healthCheck", "==", true).get();
    const runs = new Map();
    for (const doc of snap.docs) {
      const job = { ...doc.data(), jobId: doc.id };
      if (!runs.has(job.healthCheckRun)) runs.set(job.healthCheckRun, []);
      runs.get(job.healthCheckRun).push(job);
    }
    return [...runs.entries()]
      .map(([runId, jobs]) => ({ runId, jobs, startedAt: Math.min(...jobs.map((job) => millis(job.createdAt))) }))
      .sort((a, b) => a.startedAt - b.startedAt);
  };

  let runId;
  let jobIds;
  let startedAt;
  const earlier = await loadRuns();

  if (args.reportOnly) {
    const last = earlier.at(-1);
    if (!last) throw new Error("No health-check run to report on.");
    runId = last.runId;
    jobIds = last.jobs.map((job) => job.jobId);
    startedAt = new Date(last.startedAt).toISOString();
  } else {
    const { buildResourceJobDoc, validateSubmitResourceJobPayload } = require("../src/resources");
    runId = `health-${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 6)}`;
    startedAt = new Date().toISOString();
    const now = new Date();
    const planned = requests.map((request) => {
      const ref = db.collection("resourceJobs").doc();
      return { ref, doc: healthCheckJob({ request, jobId: ref.id, runId, buildResourceJobDoc, validateSubmitResourceJobPayload, now }) };
    });
    console.log(`Project:  ${args.projectId}`);
    console.log(`Run:      ${runId}`);
    for (const { doc } of planned) console.log(`Request:  ${doc.healthCheckRequest} (${doc.subject}, Year ${doc.year}, ${doc.resourceType}, ${doc.answerMode || "no answers"})`);
    if (!args.commit) {
      console.log("\nDry run. Re-run with --commit --yes to submit these to production.");
      return;
    }
    // One at a time, as a tutor would: the queue runs a tutor's jobs in order.
    for (const { ref, doc } of planned) await ref.set(doc);
    jobIds = planned.map(({ ref }) => ref.id);
    console.log(`\nSubmitted ${jobIds.length} jobs. Waiting up to ${args.timeoutMin} minutes.`);
  }

  // Wait for every job to finish, or for the time to run out.
  const deadline = Date.now() + args.timeoutMin * 60_000;
  let jobs = [];
  for (;;) {
    const snaps = await db.getAll(...jobIds.map((id) => db.collection("resourceJobs").doc(id)));
    jobs = snaps.filter((snap) => snap.exists).map((snap) => ({ ...snap.data(), jobId: snap.id }));
    const open = jobs.filter((job) => !TERMINAL.has(job.status));
    if (!open.length || args.reportOnly || Date.now() > deadline) break;
    console.log(`${new Date().toISOString().slice(11, 19)}  ${jobs.length - open.length} of ${jobs.length} finished`);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }

  const rows = jobs.map(describeJob).sort((a, b) => String(a.request).localeCompare(String(b.request)));
  // A file the job names must be there.
  for (const row of rows) {
    const job = jobs.find((candidate) => candidate.jobId === row.jobId);
    if (row.docx) row.docx = (await bucket.file(job.outputPath).exists())[0];
    if (row.pdf) row.pdf = (await bucket.file(job.previewPath).exists())[0];
  }
  const timedOut = rows.filter((row) => !TERMINAL.has(row.status)).map((row) => row.request);
  const previousRun = earlier.filter((run) => run.runId !== runId).at(-1);
  const previous = previousRun ? previousRun.jobs.map(describeJob) : null;
  const summary = { runId, startedAt, verdict: verdict(rows, timedOut), jobs: rows, timedOut, previousRunId: previousRun?.runId || null };

  const out = args.out || path.join(require("node:os").tmpdir(), "resource-health-check", runId);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "summary.json"), JSON.stringify(summary, null, 2));
  const md = markdown({ runId, startedAt, rows, timedOut, previous });
  fs.writeFileSync(path.join(out, "summary.md"), md);
  console.log(`\n${md}\nWritten to ${out}`);
  if (timedOut.length || rows.some(isFault)) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err?.message || err);
    process.exitCode = 1;
  });
}

module.exports = { ACTOR, DEFAULT_REQUESTS, STUDENT_ID, describeJob, healthCheckJob, isFault, loadRequests, markdown, parseArgs, verdict };

#!/usr/bin/env node
"use strict";

/**
 * RES-162. Where did a resource job go wrong?
 *
 *   npm run resources:trace -- <jobId>            one job's story, from Cloud Logging
 *   npm run resources:trace -- --failures         failed jobs of the last 7 days
 *   npm run resources:trace -- --file events.jsonl   a local replay's or benchmark's events
 *
 * Options: --staging (or --project <id>), --days <n> (how far back to read;
 * Cloud Logging keeps 30), --verbose (every free-form line too), --json.
 *
 * Reads only. Needs gcloud signed in with access to the project's logs. The
 * job id is the document id in resourceJobs: it is in the portal's address
 * bar when a resource's details are open, and on every log line.
 */

const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { formatFailures, formatTrace, summariseFailures, summariseTrace } = require("./lib/resourceTrace");

const PRODUCTION = "tenacity-tutoring-b8eb2";
const STAGING = "tenacity-tutoring-staging";

function parseArgs(argv) {
  const options = { jobId: null, project: PRODUCTION, days: null, failures: false, file: null, verbose: false, json: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--failures") options.failures = true;
    else if (arg === "--verbose") options.verbose = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--staging") options.project = STAGING;
    else if (arg === "--project") options.project = argv[++i];
    else if (arg === "--days") options.days = Number(argv[++i]);
    else if (arg === "--file") options.file = argv[++i];
    else if (arg.startsWith("--")) throw new Error(`Unknown option ${arg}`);
    else if (!options.jobId) options.jobId = arg;
    else throw new Error(`Unexpected argument ${arg}`);
  }
  if (options.days !== null && (!Number.isInteger(options.days) || options.days < 1 || options.days > 30)) throw new Error("--days must be a whole number from 1 to 30");
  if (!/^[a-z0-9-]{4,40}$/.test(String(options.project))) throw new Error("--project is not a project id");
  // The id goes into a log filter, so it is held to what a document id can be.
  if (options.jobId && !/^[A-Za-z0-9_-]{4,80}$/.test(options.jobId)) throw new Error("That is not a job id");
  if (!options.help && !options.failures && !options.file && !options.jobId) throw new Error("Give a job id, --failures or --file <events.jsonl>. --help shows the options.");
  return options;
}

function readLogs({ filter, project, days, limit }) {
  let out;
  try {
    out = execFileSync("gcloud", ["logging", "read", filter, `--project=${project}`, `--freshness=${days}d`, `--limit=${limit}`, "--format=json(jsonPayload,severity,timestamp)"],
      { maxBuffer: 1024 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    const said = String(err?.stderr || err?.message || "").trim().split("\n").slice(-3).join(" ");
    throw new Error(`Cloud Logging could not be read (${said || "gcloud failed"}). Sign in with "gcloud auth login" and check access to ${project}.`);
  }
  return JSON.parse(out.toString() || "[]");
}

function readFile(file) {
  return fs.readFileSync(file, "utf8").split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(fs.readFileSync(__filename, "utf8").split("*/")[0].split("\n").slice(4).map((line) => line.replace(/^ \* ?/, "")).join("\n"));
    return;
  }
  if (options.failures) {
    const days = options.days || 7;
    const entries = options.file ? readFile(options.file) : readLogs({ filter: 'jsonPayload.message="resource_lifecycle" AND jsonPayload.event="job.failed"', project: options.project, days, limit: 5000 });
    const summary = summariseFailures(entries);
    console.log(options.json ? JSON.stringify(summary, null, 2) : formatFailures(summary, { days }));
    return;
  }
  const entries = options.file
    ? readFile(options.file)
    : readLogs({ filter: `jsonPayload.jobId="${options.jobId}"`, project: options.project, days: options.days || 30, limit: 100000 });
  const summary = summariseTrace(entries);
  if (options.jobId && !summary.jobId) summary.jobId = options.jobId;
  console.log(options.json ? JSON.stringify(summary, null, 2) : formatTrace(summary, { verbose: options.verbose }));
}

if (require.main === module) {
  try { main(); } catch (err) { console.error(err.message); process.exitCode = 1; }
}

module.exports = { parseArgs };

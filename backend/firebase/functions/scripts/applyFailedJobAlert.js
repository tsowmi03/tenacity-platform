"use strict";

/*
 * Creates, or brings up to date, the Cloud Monitoring alert that emails when a
 * resource booklet fails, is delivered without a diagram it needed
 * (RES-129), or has one question the document build refused (RES-134). The
 * email shows the failure's code, reason, stage and question.
 *
 * A tutor should only ever see Ready, Ready with warnings, or Needs your
 * input. Every job that ends as Failed logs `job.failed`, every booklet that
 * had to leave out a required diagram logs `diagrams.required_omitted`, and
 * every question the build refused logs `document.question_isolated`.
 * This alert turns those log entries into an email, so a failure is looked at
 * the day it happens rather than when a tutor mentions it.
 *
 * Not included: a job that stops to ask the tutor a question
 * (RESOURCE_SCOPE_CLARIFICATION, shown as "Needs your input") and a request
 * over the size limit (RESOURCE_SIZE_LIMIT). Both are answers, not faults.
 *
 * It uses the same email channel as the out-of-memory alert
 * (scripts/applyMemoryAlert.js), found by display name, and creates it when
 * that script has not been run. Idempotent: the policy is found by display
 * name and updated in place. Uses Application Default Credentials.
 *
 * Usage:
 *   node scripts/applyFailedJobAlert.js --projectId=tenacity-tutoring-b8eb2
 *   node scripts/applyFailedJobAlert.js --projectId=tenacity-tutoring-b8eb2 --commit --yes
 *
 * Flags:
 *   --projectId=ID    REQUIRED. Never inferred: this script writes.
 *   --email=ADDRESS   Where alerts go, when the channel has to be created.
 *                     Default admin@tenacitytutoring.com.
 *   --commit          Write. Omit for a dry run (the default).
 *   --yes             Required with --commit.
 */

const { GoogleAuth } = require("google-auth-library");

const CHANNEL_NAME = "Functions alerts (email)";
const POLICY_NAME = "Resource generator: a booklet failed or lost a diagram";
const DEFAULT_EMAIL = "admin@tenacitytutoring.com";

/** Ends that are an answer to the tutor, not a fault. */
const EXPECTED_CODES = ["RESOURCE_SCOPE_CLARIFICATION", "RESOURCE_SIZE_LIMIT"];

const FAILED_FILTER = [
  'resource.type="cloud_run_revision"',
  'jsonPayload.event="job.failed"',
  `NOT jsonPayload.errorCode=(${EXPECTED_CODES.map((code) => `"${code}"`).join(" OR ")})`,
].join(" AND ");

const OMITTED_FILTER = [
  'resource.type="cloud_run_revision"',
  'jsonPayload.event="diagrams.required_omitted"',
].join(" AND ");

// RES-134. A question the document build refused, and that was replaced or
// left out so the booklet could be delivered. The cause still wants fixing.
const ISOLATED_FILTER = [
  'resource.type="cloud_run_revision"',
  'jsonPayload.event="document.question_isolated"',
].join(" AND ");

// A policy with a log-match condition may have only that one condition, so the
// cases share a filter.
const LOG_FILTER = `(${FAILED_FILTER}) OR (${OMITTED_FILTER}) OR (${ISOLATED_FILTER})`;

/**
 * RES-134. What the email shows from the log entry: what happened, the
 * failure's code and safe reason, the stage it failed in, the question when
 * one is to blame, and the job. None of these fields holds content.
 */
const LABEL_EXTRACTORS = Object.freeze({
  event: "EXTRACT(jsonPayload.event)",
  errorCode: "EXTRACT(jsonPayload.errorCode)",
  reason: "EXTRACT(jsonPayload.reason)",
  stage: "EXTRACT(jsonPayload.failedStage)",
  question: "EXTRACT(jsonPayload.questionLabel)",
  jobId: "EXTRACT(jsonPayload.jobId)",
});

function parseArgs(argv) {
  const args = { projectId: "", email: DEFAULT_EMAIL, commit: false, yes: false };
  for (const raw of argv.slice(2)) {
    if (raw === "--commit") args.commit = true;
    else if (raw === "--yes" || raw === "-y") args.yes = true;
    else if (raw.startsWith("--projectId=")) args.projectId = raw.split("=")[1].trim();
    else if (raw.startsWith("--email=")) args.email = raw.split("=")[1].trim();
    else throw new Error(`Unknown argument: ${raw}`);
  }
  if (!args.projectId) throw new Error("--projectId is required.");
  if (args.commit && !args.yes) throw new Error("--commit needs --yes.");
  return args;
}

function policyBody(channelName) {
  return {
    displayName: POLICY_NAME,
    combiner: "OR",
    enabled: true,
    documentation: {
      mimeType: "text/markdown",
      // RES-134. The code is in the subject line, so the cause can be read
      // from the inbox. A field the entry does not carry shows as empty.
      subject: "Resource generator: ${log.extracted_label.event} ${log.extracted_label.errorCode}",
      content: [
        "**What:** `${log.extracted_label.event}`",
        "**Code:** `${log.extracted_label.errorCode}`",
        "**Reason:** `${log.extracted_label.reason}`",
        "**Stage:** `${log.extracted_label.stage}`",
        "**Question:** ${log.extracted_label.question}",
        "**Job:** `${log.extracted_label.jobId}`",
        "",
        "A resource booklet ended as **Failed** (`job.failed`), was delivered",
        "without a diagram one of its questions needed",
        "(`diagrams.required_omitted`), or had one question the document",
        "build refused (`document.question_isolated`).",
        "",
        "Every failure has a specific code (never `UNCLASSIFIED`) and a reason",
        "that is safe to log: a fixed slug, the rule a check refused, or the",
        "place in the code that threw.",
        "",
        "- **Failed:** open the job in the resource portal for the message the",
        "  tutor saw, then read its log trail:",
        "  `jsonPayload.jobId=\"<id>\"` in Logs Explorer. Fix the cause, then",
        "  add the request to `test/unit/resourceFailureCases.test.js` so it",
        "  cannot come back.",
        "- **Lost a diagram:** the booklet was delivered with a warning naming",
        "  the question. Search the job's logs for",
        "  `[resource] diagram repair attempt` to see what each attempt hit.",
        "  A diagram type that keeps appearing here needs a fix in the plotter",
        "  or its prompt.",
        "",
        "- **One question refused by the build:** the booklet was delivered",
        "  with that question replaced, or left out with a warning. `Reason`",
        "  is the rule the build refused; fix what let that question through.",
        "",
        "A job that asks the tutor a question (Needs your input) or is over",
        "the size limit does not raise this alert.",
      ].join("\n"),
    },
    conditions: [
      { displayName: "A booklet failed or lost a required diagram", conditionMatchedLog: { filter: LOG_FILTER, labelExtractors: { ...LABEL_EXTRACTORS } } },
    ],
    alertStrategy: {
      // One email an hour at most, however many jobs are affected.
      notificationRateLimit: { period: "3600s" },
      autoClose: "86400s",
    },
    notificationChannels: [channelName],
  };
}

async function main() {
  const args = parseArgs(process.argv);
  const auth = new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
  const client = await auth.getClient();
  const base = `https://monitoring.googleapis.com/v3/projects/${args.projectId}`;
  const request = async (url, options = {}) => {
    const res = await client.request({ url, headers: { "x-goog-user-project": args.projectId }, ...options });
    return res.data;
  };

  const channels = (await request(`${base}/notificationChannels`)).notificationChannels || [];
  const channel = channels.find((c) => c.displayName === CHANNEL_NAME);
  const policies = (await request(`${base}/alertPolicies`)).alertPolicies || [];
  const policy = policies.find((p) => p.displayName === POLICY_NAME);

  console.log(`Project:  ${args.projectId}`);
  console.log(`Channel:  ${channel ? `reuse ${channel.name}` : `create -> ${args.email}`}`);
  console.log(`Policy:   ${policy ? `update ${policy.name}` : "create"}`);
  console.log(`Failed:   ${FAILED_FILTER}`);
  console.log(`Omitted:  ${OMITTED_FILTER}`);
  console.log(`Isolated: ${ISOLATED_FILTER}`);
  console.log(`Email shows: ${Object.keys(LABEL_EXTRACTORS).join(", ")}`);

  if (!args.commit) {
    console.log("\nDry run. Re-run with --commit --yes to apply.");
    return;
  }

  const savedChannel = channel || await request(`${base}/notificationChannels`, {
    method: "POST",
    data: { type: "email", displayName: CHANNEL_NAME, labels: { email_address: args.email }, enabled: true },
  });
  const savedPolicy = policy
    ? await request(`https://monitoring.googleapis.com/v3/${policy.name}`, { method: "PATCH", data: policyBody(savedChannel.name) })
    : await request(`${base}/alertPolicies`, { method: "POST", data: policyBody(savedChannel.name) });

  console.log(`\nUsing:   ${savedChannel.name}`);
  console.log(`Applied: ${savedPolicy.name}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err?.response?.data || err);
    process.exitCode = 1;
  });
}

module.exports = { EXPECTED_CODES, FAILED_FILTER, ISOLATED_FILTER, LABEL_EXTRACTORS, LOG_FILTER, OMITTED_FILTER, POLICY_NAME, parseArgs, policyBody };

"use strict";

/*
 * Creates, or brings up to date, the Cloud Monitoring alert that emails when
 * the daily print check finds something wrong (RES-128).
 *
 * `checkResourcePrintHealth` runs once a day: it prints a canary booklet
 * through the real converter, prints again the booklets that passed the
 * check, and counts the week's held-back and fallback prints
 * (src/resources/print/printHealth.js). When anything is wrong it logs an
 * error named resource_print_health_alert, with the problems listed. This
 * alert turns that log entry into an email.
 *
 * It uses the same email channel as the out-of-memory alert
 * (scripts/applyMemoryAlert.js), found by display name, and creates it when
 * that script has not been run. Idempotent: the policy is found by display
 * name and updated in place. Uses Application Default Credentials.
 *
 * Usage:
 *   node scripts/applyPrintHealthAlert.js --projectId=tenacity-tutoring-b8eb2
 *   node scripts/applyPrintHealthAlert.js --projectId=tenacity-tutoring-b8eb2 --commit --yes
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
const POLICY_NAME = "Resource generator: booklets not printing cleanly";
const DEFAULT_EMAIL = "admin@tenacitytutoring.com";

const LOG_FILTER = [
  'resource.type="cloud_run_revision"',
  "severity>=ERROR",
  'jsonPayload.message="resource_print_health_alert"',
].join(" AND ");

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
      content: [
        "The daily print check found a problem with how resource booklets",
        "print. The log entry lists what it found (`jsonPayload.problems`);",
        "the full report is in Firestore at `resourcePrintHealth/<date>`.",
        "",
        "- **The canary fell back to LibreOffice, or printed code:** the PDF",
        "  converter or the print typesetter changed. See",
        "  `docs/operations/resource-pdf-converter.md`.",
        "- **A booklet that passed the check no longer prints cleanly:** a",
        "  code change broke something that worked. The job id is in the",
        "  problem.",
        "- **Booklets held back this week:** the automatic repair is failing.",
        "  Open the held-back jobs in the resource portal; each names the",
        "  page and what was printed.",
      ].join("\n"),
    },
    conditions: [
      {
        displayName: "Print check reported a problem",
        conditionMatchedLog: { filter: LOG_FILTER },
      },
    ],
    alertStrategy: {
      // The check runs once a day, so one email a day at most.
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
  console.log(`Filter:   ${LOG_FILTER}`);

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

module.exports = { LOG_FILTER, POLICY_NAME, parseArgs, policyBody };

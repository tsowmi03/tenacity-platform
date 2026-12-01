"use strict";

/** The weekly health check of the live resource generator: what it submits and how it judges a run. */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { DEFAULT_REQUESTS, describeJob, healthCheckJob, isFault, loadRequests, parseArgs, verdict } = require("../../scripts/resourceHealthCheck");
const { buildResourceJobDoc, validateSubmitResourceJobPayload } = require("../../src/resources");
const { defaultSubmissionChoice } = require("../../src/resources/modelRegistry");
const { resourceEvent } = require("../../src/resources/resourceLog");

describe("resource health check", () => {
  it("submits each fixed request as a tutor would, flagged and naming no real student", () => {
    for (const request of loadRequests(DEFAULT_REQUESTS)) {
      const doc = healthCheckJob({ request, jobId: "job-1", runId: "run-1", buildResourceJobDoc, validateSubmitResourceJobPayload, now: new Date("2026-12-07T00:00:00Z") });
      // Review on #425: Firestore refuses undefined fields, and a tutor who
      // chooses no model gets the submission default, so the check must too.
      assert.deepEqual(Object.entries(doc).filter(([, value]) => value === undefined).map(([key]) => key), []);
      assert.equal(doc.modelChoice, defaultSubmissionChoice());
      assert.equal(doc.status, "pending", "the production trigger picks it up");
      assert.equal(doc.healthCheck, true);
      assert.equal(doc.healthCheckRun, "run-1");
      assert.equal(doc.healthCheckRequest, request.id);
      assert.equal(doc.studentId, "resource-health-check");
      assert.equal(doc.createdBy, "resource-health-check");
      assert.equal(doc.customPrompt, request.customPrompt);
      assert.deepEqual([doc.subject, doc.year, doc.resourceType], [request.subject, request.year, request.resourceType]);
    }
  });

  it("covers both subjects, a planned paper and a booklet", () => {
    const requests = loadRequests(DEFAULT_REQUESTS);
    assert.deepEqual([...new Set(requests.map((r) => r.subject))].sort(), ["english", "maths"]);
    assert.ok(requests.some((r) => r.resourceType === "practice-paper"));
    assert.ok(requests.some((r) => r.resourceType === "topic-booklet"));
  });

  it("refuses to write without a project, or without --yes", () => {
    assert.throws(() => parseArgs(["node", "s"]), /--projectId is required/);
    assert.throws(() => parseArgs(["node", "s", "--projectId=p", "--commit"]), /--commit needs --yes/);
    assert.equal(parseArgs(["node", "s", "--projectId=p"]).commit, false);
  });

  it("judges a run by whether every job finished with its files", () => {
    const ok = describeJob({ healthCheckRequest: "m03", jobId: "a", status: "complete", outputPath: "x.docx", previewPath: "x.pdf", warnings: [], activeElapsedMs: 300000 });
    const warned = describeJob({ healthCheckRequest: "m06", jobId: "b", status: "complete", outputPath: "x.docx", previewPath: "x.pdf", warnings: [{ code: "OPTIONAL_DIAGRAM_OMITTED" }] });
    const failed = describeJob({ healthCheckRequest: "e05", jobId: "c", status: "failed", errorCode: "PROVIDER_SERVER", errorStage: "plan.v2", error: "busy" });
    const noPdf = describeJob({ healthCheckRequest: "e08", jobId: "d", status: "complete", outputPath: "x.docx", previewPath: null });
    assert.equal(ok.minutes, 5);
    assert.deepEqual([ok, warned, failed, noPdf].map(isFault), [false, false, true, true]);
    assert.match(verdict([ok], []), /^Holding: all 1 finished cleanly/);
    assert.match(verdict([ok, warned], []), /^Holding, with notes/);
    assert.match(verdict([ok, failed], []), /^Not holding: 1 of 2 jobs failed/);
    assert.match(verdict([ok], ["e05"]), /^Not holding: 1 of 1 jobs did not finish/);
  });

  it("tags the job's lifecycle logs, so reports can leave it out of tutors' numbers", () => {
    const events = [];
    resourceEvent({ jobId: "j", healthCheck: true, resourceLogSink: (_m, e) => events.push(e) }, "job.completed", {});
    resourceEvent({ jobId: "k", resourceLogSink: (_m, e) => events.push(e) }, "job.completed", {});
    assert.equal(events[0].healthCheck, true);
    assert.equal("healthCheck" in events[1], false);
  });
});

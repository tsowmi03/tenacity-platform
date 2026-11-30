"use strict";

// RES-128. The daily print check: a canary through both print paths, saved
// booklets printed again, and the week's counts.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { CANARY_QUESTIONS, LIMITS, canaryResource, runPrintHealthCheck, weekSummary } = require("../../src/resources/print/printHealth");
const { buildResourceDocx } = require("../../src/resources/builder");
const { docxToHtml } = require("../../src/resources/print/docxToHtml");

const NOW = new Date("2026-12-02T18:00:00Z");
const daysAgo = (days) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
const stamp = (date) => ({ toMillis: () => date.getTime() });

const worksheet = JSON.stringify({
  title: "Linear Equations", subject: "maths", year: 8, topic: "Equations", totalMarks: 2,
  questions: [{ number: 1, stem: "Solve 2x + 3 = 11.", marks: 2, type: "calculation", options: null, parts: null }],
  answers: [{ questionNumber: 1, partLabel: null, answer: "x = 4" }],
});

const job = (jobId, extra = {}) => ({
  jobId, status: "complete", resourceType: "worksheet", subject: "maths", year: 8, studentName: "Mei", answerMode: "none",
  createdAt: stamp(daysAgo(1)), generatedJson: worksheet, visualCheck: { engine: "chromium", faults: 0, rounds: 0, warned: 0 }, ...extra,
});

function fakeDb(jobs, health = {}) {
  const writes = {};
  const collection = (name) => ({
    orderBy: () => ({ limit: () => ({ get: async () => ({ docs: jobs.map((data) => ({ id: data.jobId, data: () => data })) }) }) }),
    doc: (id) => ({
      async get() {
        const data = name === "resourceJobs" ? jobs.find((entry) => entry.jobId === id) : health[id];
        return { exists: Boolean(data), data: () => data };
      },
      async set(value) { writes[`${name}/${id}`] = value; },
    }),
  });
  return { collection, writes };
}

const storage = { bucket: () => ({ file: () => ({ download: async () => [Buffer.from("")] }) }) };

// Stands in for the converter: the "PDF" is the page it was given, and
// reading its pages returns what that page would print.
function fakeConverter({ chromium = true, libreoffice = true, leak = null } = {}) {
  return {
    printEngine: "chromium",
    async convertHtml({ html }) {
      if (!chromium) throw new Error("PDF converter responded 503");
      return Buffer.from(`chromium\n${html.slice(html.indexOf("<body>")).replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, "\n")}${leak ? `\n${leak}` : ""}`);
    },
    async convert() {
      if (!libreoffice) throw new Error("libreoffice down");
      return Buffer.from("libreoffice\nPrintcheck canary booklet\n1. Expand and simplify");
    },
  };
}
const readPages = async (pdf) => [pdf.toString()];
const quiet = () => { const calls = []; return { calls, info: (name, data) => calls.push(["info", name, data]), error: (name, data) => calls.push(["error", name, data]) }; };

describe("the canary booklet", () => {
  it("builds with no maths the builder cannot typeset, and prints as a page", async () => {
    const mathIssues = [];
    const docx = await buildResourceDocx("worksheet", canaryResource(), { studentName: "Print Check", subject: "maths", year: 10, answerMode: "worked", showMarks: true, mathIssues });
    assert.deepEqual(mathIssues, []);
    const page = await docxToHtml(docx);
    assert.ok(page.stats.equations > 20, `${page.stats.equations} equations`);
    // The worksheet that started RES-128 is its first question.
    assert.match(CANARY_QUESTIONS[0], /\(2x\^\{2\} - 3x \+ 1\)\(x\^\{2\} \+ 2x - 4\)/);
  });
});

describe("the daily print check", () => {
  it("passes, stores the report and logs it when everything prints cleanly", async () => {
    const db = fakeDb([job("a"), job("b")]);
    const logger = quiet();
    const report = await runPrintHealthCheck({ db, storage, pdfConverter: fakeConverter(), now: NOW, readPages, logger });
    assert.equal(report.healthy, true, JSON.stringify(report.problems));
    assert.deepEqual(report.problems, []);
    assert.equal(report.canary.chromium.engine, "chromium");
    assert.equal(report.replay.count, 2);
    assert.equal(report.replay.failed, 0);
    assert.equal(db.writes["resourcePrintHealth/2026-12-02"], report);
    assert.deepEqual(logger.calls.map((call) => call.slice(0, 2)), [["info", "resource_print_health_ok"]]);
  });

  it("raises the alert when the print typesetter falls back to LibreOffice", async () => {
    const logger = quiet();
    const report = await runPrintHealthCheck({ db: fakeDb([]), storage, pdfConverter: fakeConverter({ chromium: false }), now: NOW, readPages, logger });
    assert.equal(report.healthy, false);
    assert.match(report.problems[0], /fell back to LibreOffice \(PRINT_CHROMIUM_FAILED\)/);
    assert.equal(logger.calls[0][0], "error");
    assert.equal(logger.calls[0][1], "resource_print_health_alert");
    assert.equal(logger.calls[0][2].problemCount, report.problems.length);
  });

  it("raises the alert when the canary prints code", async () => {
    const report = await runPrintHealthCheck({ db: fakeDb([]), storage, pdfConverter: fakeConverter({ leak: "y ¿(2x + 1)" }), now: NOW, readPages, logger: quiet() });
    assert.ok(report.problems.some((problem) => /print typesetter printed code in the canary: page 1 “y ¿\(2x \+ 1\)”/.test(problem)), JSON.stringify(report.problems));
  });

  it("raises the alert when the fallback path is down, before a booklet needs it", async () => {
    const report = await runPrintHealthCheck({ db: fakeDb([]), storage, pdfConverter: fakeConverter({ libreoffice: false }), now: NOW, readPages, logger: quiet() });
    assert.ok(report.problems.some((problem) => /LibreOffice fallback could not print the canary/.test(problem)));
  });

  it("keeps every booklet the check had to repair as a case, and prints the cases again", async () => {
    const repaired = job("repaired", { visualCheck: { engine: "chromium", faults: 2, rounds: 1, warned: 0 } });
    const old = job("old-case", { createdAt: stamp(daysAgo(90)) });
    const db = fakeDb([job("a"), repaired, old], { faultCases: { jobIds: ["old-case", "deleted-job"] } });
    const report = await runPrintHealthCheck({ db, storage, pdfConverter: fakeConverter(), now: NOW, readPages, logger: quiet() });
    assert.deepEqual(db.writes["resourcePrintHealth/faultCases"].jobIds, ["repaired", "old-case", "deleted-job"]);
    assert.deepEqual(report.replay.rows.filter((row) => row.as === "case").map((row) => row.jobId), ["repaired", "old-case"]);
    assert.equal(report.cases, 3);
    assert.equal(report.healthy, true);
  });

  it("only prints again a booklet that passed the check, and skips content that no longer builds", async () => {
    const before = job("before-res-128", { visualCheck: { faults: 0 } });
    const failed = job("failed", { status: "failed", errorCode: "MODEL_FAILURE" });
    const broken = job("broken", { generatedJson: "{not json" });
    const report = await runPrintHealthCheck({ db: fakeDb([before, failed, broken, job("good")]), storage, pdfConverter: fakeConverter(), now: NOW, readPages, logger: quiet() });
    assert.deepEqual(report.replay.rows.map((row) => row.jobId), ["broken", "good"]);
    assert.equal(report.replay.skipped, 1);
    assert.equal(report.healthy, true);
  });

  it("does nothing where there is no converter", async () => {
    const report = await runPrintHealthCheck({ db: fakeDb([]), storage, pdfConverter: null, now: NOW });
    assert.equal(report.skipped, "converter_unconfigured");
  });
});

describe("the week's counts", () => {
  const held = (id) => job(id, { status: "failed", errorCode: "RESOURCE_PRINT_CHECK_FAILED", visualCheck: null });

  it("counts held back, fallback and repaired booklets from the last seven days only", () => {
    const jobs = [
      job("a"), job("b", { visualCheck: { engine: "libreoffice", faults: 0, rounds: 0, warned: 0 } }),
      job("c", { visualCheck: { engine: "chromium", faults: 1, rounds: 1, warned: 1 } }),
      held("d"), job("old", { createdAt: stamp(daysAgo(9)) }), job("running", { status: "processing" }),
    ];
    const { week, problems } = weekSummary(jobs, NOW.getTime());
    assert.deepEqual(week, { finished: 4, complete: 3, heldBack: 1, printUnavailable: 0, checked: 3, fallbacks: 1, repaired: 1, withWarnings: 1 });
    assert.deepEqual(problems, []);
  });

  it("flags a week with too many held back, and a fallback that has become the norm", () => {
    const manyHeld = [...Array.from({ length: LIMITS.heldBack }, (_, index) => held(`h${index}`)), job("a")];
    assert.match(weekSummary(manyHeld, NOW.getTime()).problems[0], /3 of 4 booklets in the last seven days were held back/);
    const fallbacks = Array.from({ length: 6 }, (_, index) => job(`f${index}`, { visualCheck: { engine: index < 2 ? "libreoffice" : "chromium" } }));
    assert.match(weekSummary(fallbacks, NOW.getTime()).problems[0], /2 of 6 booklets .* LibreOffice fallback/);
  });
});

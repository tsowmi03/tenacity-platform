"use strict";

// RES-158: the booklet editor reads the PDF a tutor would download, has what
// it finds put right, and keeps the repaired booklet only when a second read
// is better. These tests hold what it is told, what it may change, and that
// it can never fail a booklet or deliver a worse one.
// RES-161: one booklet prints to one file, so a later worker finds the steps
// an earlier one saved.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { runVisualCheck } = require("../../src/resources");
const { controlError, createDurableCaller } = require("../../src/resources/durableStages");
const { findLayoutFaults } = require("../../src/resources/visualCheck");
const { houseRules, answerModeText } = require("../../src/resources/houseRules");
const { NOTES_CODE, NOTES_SYSTEM_PROMPT, AUTO_REPAIRED, fixResource } = require("../../src/resources/resourceFixer");
const { parseQuestionRef } = require("../../src/resources/visualCheck");
const {
  EDITOR_ROUNDS, EDITOR_SCHEMA, MAX_EDITOR_STARTS, better, contentKey, editBooklet, editorStore, editorSummary, editorUserText, editorWarnings,
  readBooklet, repairable,
} = require("../../src/resources/bookletEditor");

const JOB = { jobId: "job-158", subject: "maths", year: 7, resourceType: "worksheet", answerMode: "worked", showMarks: false, customPrompt: "Ten questions on parallel lines." };
const finding = (over = {}) => ({ page: 2, severity: "major", kind: "answer_wrong", question: "3", quote: "x = 70", problem: "The answer should be 110.", fix: "Give 110.", ...over });
const minor = (over = {}) => finding({ severity: "minor", kind: "wording", question: "5", quote: "teh", problem: "A typing error.", fix: "the", ...over });

function worksheet() {
  return {
    title: "Parallel lines", subject: "maths", year: 7, topic: "Angles",
    questions: [
      { number: 1, stem: "Find x.", marks: 1, workingLines: 2, parts: null },
      { number: 2, stem: "Find y.", marks: 1, workingLines: 2, parts: null },
      { number: 3, stem: "Find z when the co-interior angle is 70 degrees.", marks: 1, workingLines: 2, parts: null },
    ],
    answers: [
      { questionNumber: 1, partLabel: null, answer: "40" },
      { questionNumber: 2, partLabel: null, answer: "65" },
      { questionNumber: 3, partLabel: null, answer: "70" },
    ],
  };
}

function memoryBucket(files = new Map()) {
  return {
    files,
    file: (name) => ({
      async download() { if (!files.has(name)) throw Object.assign(new Error("missing"), { code: 404 }); return [Buffer.from(files.get(name))]; },
      async save(data) { files.set(name, String(data)); },
    }),
  };
}

describe("house rules", () => {
  it("keeps ETA out of Years 5 and 6 and expects it from Year 7", () => {
    const year5 = houseRules({ subject: "english", year: 5, resourceType: "worksheet" }).join("\n");
    assert.match(year5, /Years 5 and 6 are not taught the terms "ETA" or "TETAL"/);
    const year8 = houseRules({ subject: "english", year: 8, resourceType: "worksheet" }).join("\n");
    assert.match(year8, /From Year 7, students know "ETA"/);
    assert.doesNotMatch(year8, /not taught/);
  });

  it("gives each subject and type its own deliberate choices", () => {
    const maths = houseRules({ subject: "maths", year: 9, resourceType: "worksheet" }).join("\n");
    assert.match(maths, /blank grid/);
    assert.doesNotMatch(maths, /marking guide/i);
    const english = houseRules({ subject: "english", year: 9, resourceType: "essay-scaffold" }).join("\n");
    assert.match(english, /dot-point plan/);
    assert.match(english, /analytical writing only/);
    assert.match(english, /planning template/);
    assert.match(houseRules({ subject: "maths", year: 9 }).join("\n"), /black and white/);
  });

  it("says what an answer mode means for the subject", () => {
    assert.match(answerModeText({ subject: "english", answerMode: "answers" }), /deliberately without the answers/);
    assert.equal(answerModeText({ subject: "maths", answerMode: "worked" }), "Answers with working out");
    assert.equal(answerModeText({ subject: "maths", answerMode: "odd" }), "odd");
  });
});

describe("the read", () => {
  it("sends the printed booklet with the request and the house rules, as an optional stage with its own time", async () => {
    let sent;
    const findings = await readBooklet({
      pdfBuffer: Buffer.from("%PDF-1.4 pages"), job: { ...JOB, revisionInstruction: "Make question 2 harder." }, model: "claude-opus-5-5",
      callAi: async (request) => { sent = request; return { parsed: { findings: [], verdict: "Ready." } }; },
    });
    assert.deepEqual(findings, []);
    assert.equal(sent.model, "claude-opus-5-5");
    assert.equal(sent.bestEffort, true);
    assert.ok(sent.stageTimeoutMs > 120_000);
    assert.equal(sent.responseSchema, EDITOR_SCHEMA);
    const [document, text] = sent.messages[0].content;
    assert.equal(document.type, "document");
    assert.equal(Buffer.from(document.source.data, "base64").toString(), "%PDF-1.4 pages");
    assert.match(text.text, /Year 7 maths worksheet/);
    assert.match(text.text, /Answers with working out/);
    assert.match(text.text, /Ten questions on parallel lines\./);
    assert.match(text.text, /Make question 2 harder\./);
    assert.match(text.text, /never a fault/);
    assert.match(sent.systemPrompt, /Solve each question yourself/);
    assert.match(sent.systemPrompt, /Do not report page layout/);
  });

  it("cleans what comes back: known kinds only, once each, the serious first", async () => {
    const findings = await readBooklet({
      pdfBuffer: Buffer.from("%PDF"), job: JOB, model: "m",
      callAi: async () => ({ parsed: { findings: [
        minor(),
        finding(),
        finding(),
        { ...finding(), kind: "made_up" },
        { ...finding(), problem: "  " },
        finding({ page: 0, question: "", kind: "off_request", problem: "Only eight questions." }),
      ] } }),
    });
    assert.deepEqual(findings.map((item) => [item.severity, item.kind, item.page]), [["major", "answer_wrong", 2], ["major", "off_request", null], ["minor", "wording", 2]]);
  });

  it("needs a model, a caller and a PDF", async () => {
    await assert.rejects(readBooklet({ pdfBuffer: Buffer.from("%PDF"), job: JOB, model: null, callAi: async () => ({}) }), { code: "EDITOR_UNAVAILABLE" });
    await assert.rejects(readBooklet({ pdfBuffer: Buffer.from(""), job: JOB, model: "m", callAi: async () => ({}) }), TypeError);
  });

  it("tells the request and the job apart from the PDF's bytes when filing a read", () => {
    const resource = worksheet();
    const withImage = { ...worksheet(), image: Buffer.from("png bytes") };
    assert.equal(contentKey(resource, JOB), contentKey(JSON.parse(JSON.stringify(resource)), JOB));
    assert.equal(contentKey(resource, JOB), contentKey(withImage, JOB));
    const changed = worksheet();
    changed.answers[2].answer = "110";
    assert.notEqual(contentKey(resource, JOB), contentKey(changed, JOB));
    assert.notEqual(contentKey(resource, JOB), contentKey(resource, { ...JOB, customPrompt: "Twelve questions." }));
  });
});

describe("which repair is kept", () => {
  it("wants no more major faults and fewer faults in all", () => {
    assert.equal(better([], [finding()]), true);
    assert.equal(better([minor()], [finding()]), true);
    assert.equal(better([finding()], [finding()]), false);
    assert.equal(better([finding({ question: "4" })], [minor(), minor({ question: "6" }), minor({ question: "7" }), minor({ question: "8" })]), false);
    assert.equal(better([minor(), minor({ question: "6" })], [minor()]), false);
  });

  it("sends back only what a change to the content can put right", () => {
    const list = [finding(), finding({ kind: "stimulus_unfit" }), finding({ kind: "off_request" }), minor()];
    assert.deepEqual(repairable(list).map((item) => item.kind), ["answer_wrong", "wording"]);
  });
});

describe("read, repair, read again", () => {
  const start = () => ({ built: { buffer: Buffer.from("PK first"), warnings: [], resource: worksheet() }, pdf: Buffer.from("%PDF first"), faults: [] });
  const parts = (over = {}) => {
    const log = { fixes: [], undone: 0, events: [] };
    let builds = 0;
    return {
      log,
      args: {
        start: start(),
        clone: (resource) => JSON.parse(JSON.stringify(resource)),
        fix: async ({ resource, notes, round }) => { log.fixes.push({ round, notes }); resource.answers[2].answer = `110 (round ${round})`; return { changed: 1, revised: ["Question 3"], warnings: [], replaced: [] }; },
        rebuild: async (resource) => { builds += 1; return { buffer: Buffer.from(`PK ${builds}`), warnings: [], resource }; },
        print: async (buffer) => Buffer.from(`%PDF of ${buffer}`),
        checkPages: async () => ({ faults: [], blocking: false }),
        mark: () => () => { log.undone += 1; },
        onEvent: (name, fields) => log.events.push({ name, ...fields }),
        ...over,
      },
    };
  };

  it("delivers a clean booklet untouched", async () => {
    const { args, log } = parts({ read: async () => [] });
    const result = await editBooklet(args);
    assert.equal(result.pdf.toString(), "%PDF first");
    assert.equal(log.fixes.length, 0);
    assert.deepEqual([result.rounds, result.kept, result.discarded], [0, 0, 0]);
  });

  it("keeps a repair the second read finds better", async () => {
    const reads = [[finding(), minor()], []];
    const { args, log } = parts({ read: async () => reads.shift() });
    const result = await editBooklet(args);
    assert.equal(result.pdf.toString(), "%PDF of PK 1");
    assert.equal(result.built.resource.answers[2].answer, "110 (round 1)");
    assert.deepEqual([result.rounds, result.kept, result.discarded], [1, 1, 0]);
    assert.deepEqual(result.revised, ["Question 3"]);
    assert.equal(result.first.length, 2);
    assert.equal(result.findings.length, 0);
    assert.equal(result.fixes.length, 1);
    assert.equal(log.undone, 0);
    assert.equal(log.events[0].outcome, "kept");
  });

  it("throws away a repair that reads no better, and delivers the booklet it was given", async () => {
    const reads = [[finding()], [finding({ question: "1", problem: "Now question 1 is wrong." })]];
    const { args, log } = parts({ read: async () => reads.shift() });
    const result = await editBooklet(args);
    assert.equal(result.pdf.toString(), "%PDF first");
    assert.equal(result.built.resource.answers[2].answer, "70");
    assert.deepEqual([result.rounds, result.kept, result.discarded, result.reason], [1, 0, 1, "not_better"]);
    assert.equal(result.findings[0].question, "3");
    assert.deepEqual(result.revised, []);
    assert.equal(log.undone, 1);
  });

  it("takes a second round on what the first left, and no third", async () => {
    const reads = [[finding(), finding({ question: "1" }), minor()], [finding({ question: "1" }), minor()], [minor()], []];
    const { args, log } = parts({ read: async () => reads.shift() });
    const result = await editBooklet(args);
    assert.equal(EDITOR_ROUNDS, 2);
    assert.deepEqual(log.fixes.map((entry) => entry.round), [1, 2]);
    assert.equal(log.fixes[1].notes.length, 2);
    assert.equal(result.pdf.toString(), "%PDF of PK 2");
    assert.deepEqual([result.rounds, result.kept], [2, 2]);
    assert.equal(result.findings.length, 1);
  });

  it("only reads when repairs are off, or when nothing found can be repaired", async () => {
    const off = parts({ read: async () => [finding()], repair: false });
    assert.equal((await editBooklet(off.args)).findings.length, 1);
    assert.equal(off.log.fixes.length, 0);
    const unfit = parts({ read: async () => [finding({ kind: "stimulus_unfit", question: "" })] });
    const result = await editBooklet(unfit.args);
    assert.equal(unfit.log.fixes.length, 0);
    assert.equal(result.pdf.toString(), "%PDF first");
  });

  it("keeps the booklet it read when a repair changes nothing, fails, will not print or leaves code on the page", async () => {
    const cases = [
      [{ fix: async () => ({ changed: 0 }) }, "nothing_changed", 0],
      [{ fix: async () => { throw Object.assign(new Error("overloaded"), { status: 529 }); } }, "repair_failed", 1],
      [{ print: async () => null }, "print_failed", 1],
      [{ checkPages: async () => ({ faults: [{ kind: "raw_markup", confirmed: true }], blocking: true }) }, "page_check", 1],
    ];
    for (const [over, reason, discarded] of cases) {
      const { args } = parts({ read: async () => [finding()], ...over });
      const result = await editBooklet(args);
      assert.equal(result.pdf.toString(), "%PDF first", reason);
      assert.equal(result.reason, reason);
      assert.equal(result.discarded, discarded, reason);
      assert.equal(result.kept, 0);
    }
  });

  it("keeps the booklet it read when the second read does not come back", async () => {
    let reads = 0;
    const { args, log } = parts({ read: async () => { reads += 1; if (reads > 1) throw new Error("timed out"); return [finding()]; } });
    const result = await editBooklet(args);
    assert.equal(result.pdf.toString(), "%PDF first");
    assert.equal(result.reason, "reread_failed");
    assert.equal(log.undone, 1);
  });

  it("passes on a signal that stops or hands on the job", async () => {
    const stop = (err) => Boolean(err?.resourceControl);
    const { args } = parts({ read: async () => [finding()], fix: async () => { throw controlError("RESOURCE_STAGE_YIELD", "handing on"); }, mustPropagate: stop });
    await assert.rejects(editBooklet(args), { code: "RESOURCE_STAGE_YIELD" });
    const first = parts({ read: async () => { throw new Error("no read"); } });
    await assert.rejects(editBooklet(first.args), /no read/);
  });
});

describe("what the tutor and the job are told", () => {
  it("names what was corrected in one line and each major fault left", () => {
    const warnings = editorWarnings({ findings: [finding({ question: "4", problem: "The diagram shows 90 degrees.", fix: "Redraw it at 70." }), minor()], revised: ["Question 3", "Question 7", "Question 3"] });
    assert.deepEqual(warnings.map((warning) => warning.code), ["EDITOR_REVISED", "EDITOR_FINDING"]);
    assert.equal(warnings[0].message, "A final read-through corrected Question 3 and Question 7 before printing.");
    assert.equal(warnings[1].questionLabel, "Question 4");
    assert.match(warnings[1].message, /^Question 4: The diagram shows 90 degrees\. Redraw it at 70\. Check it before printing\.$/);
    assert.deepEqual(editorWarnings({ findings: [minor()], revised: [] }), []);
    assert.match(editorWarnings({ findings: [finding({ question: "", page: 6 })] })[0].message, /^Page 6: /);
  });

  it("records counts, kinds and the editor's notes", () => {
    const summary = editorSummary({ outcome: "revised", first: [finding(), minor()], last: [minor()], rounds: 1, kept: 1, durationMs: 9 });
    assert.deepEqual(summary.found, { major: 1, minor: 1 });
    assert.deepEqual(summary.left, { major: 0, minor: 1 });
    assert.deepEqual(summary.kinds, ["answer_wrong", "wording"]);
    assert.equal(summary.notes.length, 2);
    assert.equal(summary.notes[0].problem, "The answer should be 110.");
    assert.equal(editorSummary({ outcome: "clean" }).notes, undefined);
  });

  it("keeps its steps beside the job's other saved steps, and survives a store that fails", async () => {
    const bucket = memoryBucket();
    const store = editorStore({ bucket, jobId: "job-158" });
    assert.equal(await store.load("starts"), null);
    await store.save("starts", { count: 2 });
    assert.deepEqual(await store.load("starts"), { count: 2 });
    assert.deepEqual([...bucket.files.keys()], ["resources/checkpoints/job-158/editor-starts.json"]);
    const broken = editorStore({ bucket: { file: () => ({ async download() { throw new Error("down"); }, async save() { throw new Error("down"); } }) }, jobId: "j" });
    await broken.save("starts", { count: 1 });
    assert.equal(await broken.load("starts"), null);
  });
});

describe("after the page check", () => {
  const job = { ...JOB, createdAt: new Date("2026-12-10T00:00:00Z") };
  const converter = () => ({ async convert({ docxBuffer }) { return Buffer.from(`%PDF of ${docxBuffer}`); } });
  const built = () => ({ buffer: Buffer.from("PK first"), warnings: [], resource: worksheet() });
  function editor(reads, over = {}) {
    const log = { reads: 0, fixes: 0, undone: 0 };
    const bucket = over.bucket || memoryBucket();
    return {
      log, bucket,
      editor: {
        repair: true,
        store: editorStore({ bucket, jobId: job.jobId }),
        read: async () => { log.reads += 1; const next = reads.shift(); if (next instanceof Error) throw next; return next; },
        fix: async ({ resource, notes }) => { log.fixes += 1; log.notes = notes; resource.answers[2].answer = "110"; return { changed: 1, revised: ["Question 3"], warnings: [], replaced: [{ label: "Question 3" }] }; },
        mark: () => () => { log.undone += 1; },
        ...over.editor,
      },
    };
  }
  const check = (parts, over = {}) => runVisualCheck({
    job, built: built(), fileName: "a.docx", pdfConverter: converter(), callAi: null, readPages: async () => ["1. Find x."],
    rebuild: async (resource) => ({ buffer: Buffer.from("PK edited"), warnings: [], resource }), editor: parts.editor, ...over,
  });

  it("delivers the repaired booklet with one line for the tutor and a record on the job", async () => {
    const parts = editor([[finding()], []]);
    const told = [];
    const result = await check(parts, { onFixed: (outcome) => told.push(outcome) });
    assert.equal(result.pdf.toString(), "%PDF of PK edited");
    assert.equal(result.built.resource.answers[2].answer, "110");
    assert.deepEqual(result.warnings.map((warning) => warning.code), ["EDITOR_REVISED"]);
    assert.equal(result.summary.outcome, "passed");
    assert.equal(result.summary.editor.outcome, "revised");
    assert.deepEqual(result.summary.editor.found, { major: 1, minor: 0 });
    assert.deepEqual(result.summary.editor.left, { major: 0, minor: 0 });
    assert.equal(told.length, 1);
    assert.equal(parts.log.notes[0].question, "3");
  });

  it("warns the tutor of a major fault it could not put right, on the booklet it was given", async () => {
    const parts = editor([[finding()], [finding(), finding({ question: "1" })]]);
    const told = [];
    const result = await check(parts, { onFixed: (outcome) => told.push(outcome) });
    assert.equal(result.pdf.toString(), "%PDF of PK first");
    assert.deepEqual(result.warnings.map((warning) => warning.code), ["EDITOR_FINDING"]);
    assert.equal(result.summary.editor.outcome, "notes");
    assert.equal(result.summary.editor.discarded, 1);
    assert.equal(told.length, 0);
    assert.equal(parts.log.undone, 1);
  });

  it("does each step once, however many workers come through", async () => {
    const bucket = memoryBucket();
    const first = editor([[finding()], []], { bucket });
    await check(first);
    assert.equal(first.log.reads, 2);
    const later = editor([], { bucket });
    const result = await check(later);
    assert.equal(later.log.reads, 0);
    assert.equal(later.log.fixes, 1);
    assert.equal(result.pdf.toString(), "%PDF of PK edited");
    assert.equal(JSON.parse(bucket.files.get(`resources/checkpoints/${job.jobId}/editor-starts.json`)).count, 2);
  });

  it("delivers the booklet as it was when the read fails or times out, and passes a hand-over on", async () => {
    for (const err of [Object.assign(new Error("overloaded"), { status: 529 }), controlError("RESOURCE_STAGE_TIMEOUT", "too slow")]) {
      const result = await check(editor([err]));
      assert.equal(result.pdf.toString(), "%PDF of PK first");
      assert.equal(result.summary.editor.outcome, "unavailable");
      assert.deepEqual(result.warnings, []);
    }
    await assert.rejects(check(editor([controlError("RESOURCE_STAGE_YIELD", "handing on")])), { code: "RESOURCE_STAGE_YIELD" });
  });

  it("stops coming back once it has started too many times", async () => {
    const bucket = memoryBucket(new Map([[`resources/checkpoints/${job.jobId}/editor-starts.json`, JSON.stringify({ count: MAX_EDITOR_STARTS })]]));
    const parts = editor([[finding()]], { bucket });
    const result = await check(parts);
    assert.equal(parts.log.reads, 0);
    assert.equal(result.summary.editor.outcome, "skipped");
    assert.equal(result.summary.editor.reason, "too_many_starts");
  });

  it("reads a tutor's revision without changing it, and leaves a draft alone", async () => {
    const readOnly = editor([[finding()]], { editor: { repair: false } });
    const result = await check(readOnly);
    assert.equal(readOnly.log.fixes, 0);
    assert.deepEqual(result.warnings.map((warning) => warning.code), ["EDITOR_FINDING"]);
    const draft = editor([[finding()]]);
    const kept = await check(draft, { draft: true });
    assert.equal(draft.log.reads, 0);
    assert.equal(kept.summary.editor, undefined);
  });

  it("runs only when an editor is passed", async () => {
    const result = await check({ editor: null });
    assert.equal(result.summary.editor, undefined);
    assert.equal(result.pdf.toString(), "%PDF of PK first");
  });
});

describe("the repair, given the editor's notes", () => {
  const notes = [finding({ quote: "70", problem: "Co-interior angles add to 180, so z is 110.", fix: "Give 110 with the working." })];

  it("is shown the notes and the whole of a small booklet, and may write an answer again", async () => {
    const resource = worksheet();
    let sent;
    const outcome = await fixResource({
      resource, notes, job: JOB, model: "m", round: 1, parseQuestionRef,
      callAi: async (request) => {
        sent = request;
        return { parsed: { diagnosis: "Corrected the answer to question 3.", edits: [{ path: "answers[2].answer", kind: "text", text: "z = 180 - 70 = 110 degrees, because co-interior angles between parallel lines are supplementary.", list: [] }], replaceQuestions: [], removeDiagrams: [], leaveOutQuestions: [3] } };
      },
    });
    assert.equal(sent.systemPrompt, NOTES_SYSTEM_PROMPT);
    assert.equal(sent.bestEffort, true);
    assert.match(sent.userMessage, /The editor's notes:/);
    assert.match(sent.userMessage, /1\. Question 3, page 2 \(major, answer_wrong\): Co-interior angles add to 180/);
    assert.match(sent.userMessage, /The editor suggests: Give 110 with the working\./);
    assert.match(sent.userMessage, /answers\[2\]\.answer = "70"/);
    // A note filed under one question may describe a fault that recurs.
    assert.match(sent.userMessage, /Every field of the resource follows/);
    assert.match(sent.userMessage, /answers\[0\]\.answer/);
    assert.match(resource.answers[2].answer, /110 degrees/);
    assert.equal(resource.questions.length, 3, "a note never leaves a question out");
    assert.equal(outcome.changed, 1);
    assert.deepEqual(outcome.revised, ["Question 3"]);
    assert.deepEqual(outcome.warnings.filter((warning) => warning.code === AUTO_REPAIRED), []);
  });

  it("is shown only the questions the notes name when the booklet is too long to show whole", async () => {
    const resource = worksheet();
    resource.questions[0].stem = `${resource.questions[0].stem} ${"A long passage of working. ".repeat(2600)}`;
    let sent;
    await fixResource({ resource, notes, job: JOB, model: "m", round: 1, parseQuestionRef, callAi: async (request) => { sent = request; return { parsed: { diagnosis: "", edits: [], replaceQuestions: [], removeDiagrams: [], leaveOutQuestions: [] } }; } });
    assert.match(sent.userMessage, /The fields the notes concern/);
    assert.match(sent.userMessage, /answers\[2\]\.answer = "70"/);
    assert.doesNotMatch(sent.userMessage, /answers\[0\]\.answer/);
  });

  it("still refuses to empty a text, and keeps a failure's stricter rule for a failure", async () => {
    const resource = worksheet();
    const emptied = await fixResource({
      resource, notes, job: JOB, model: "m", parseQuestionRef,
      callAi: async () => ({ parsed: { diagnosis: "d", edits: [{ path: "answers[2].answer", kind: "text", text: " ", list: [] }], replaceQuestions: [], removeDiagrams: [], leaveOutQuestions: [] } }),
    });
    assert.equal(emptied.changed, 0);
    assert.equal(resource.answers[2].answer, "70");
    assert.equal(NOTES_CODE, "RESOURCE_EDITOR_NOTE");
  });
});

describe("a step saved under the booklet it read (RES-161)", () => {
  // Each caller is one worker; they share the job's saved steps.
  function workers(callAi) {
    const values = new Map();
    const current = { status: "processing", attemptId: "a" };
    const db = { runTransaction: async (fn) => fn({ get: async () => ({ exists: true, data: () => current }), update: (_ref, patch) => Object.assign(current, patch) }) };
    const storage = { bucket: () => ({ file: (path) => ({
      download: async () => { if (!values.has(path)) throw Object.assign(new Error("missing"), { code: 404 }); return [Buffer.from(values.get(path))]; },
      save: async (data) => values.set(path, data),
    }) }) };
    return () => createDurableCaller({ job: { jobId: "j", attemptId: "a", ref: {} }, db, storage, callAi, timeoutMs: 400, optionalTimeoutMs: 100 });
  }
  const look = (pdf, key) => ({
    model: "m", systemPrompt: "Check the pages.", stageId: "visual.check.v1", bestEffort: true,
    messages: [{ role: "user", content: [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(pdf).toString("base64") } }] }],
    ...(key ? { checkpointKey: key } : {}),
  });

  it("is found by a later worker whose print of the same booklet has different bytes", async () => {
    const asked = [];
    const worker = workers(async (request) => { asked.push(request); return { parsed: { faults: [`look ${asked.length}`] } }; });
    assert.deepEqual((await worker()(look("%PDF images in one order", "booklet-1"))).parsed, { faults: ["look 1"] });
    assert.deepEqual((await worker()(look("%PDF images in another order", "booklet-1"))).parsed, { faults: ["look 1"] });
    assert.equal(asked.length, 1);
    assert.equal("checkpointKey" in asked[0], false);
  });

  it("is not given to another booklet, another stage or another prompt", async () => {
    const asked = [];
    const worker = workers(async (request) => { asked.push(request); return { parsed: { faults: [] } }; });
    await worker()(look("%PDF a", "booklet-1"));
    await worker()(look("%PDF a", "booklet-2"));
    await worker()({ ...look("%PDF a", "booklet-1"), stageId: "editor.read.v1" });
    await worker()({ ...look("%PDF a", "booklet-1"), systemPrompt: "Check the pages again." });
    assert.equal(asked.length, 4);
  });

  it("stays filed under the file's bytes when no booklet is named", async () => {
    const asked = [];
    const worker = workers(async (request) => { asked.push(request); return { parsed: { faults: [] } }; });
    await worker()(look("%PDF a"));
    await worker()(look("%PDF a"));
    await worker()(look("%PDF b"));
    assert.equal(asked.length, 2);
  });

  it("is how the page look and the editor's read are saved", async () => {
    const requests = [];
    const callAi = async (request) => { requests.push(request); return { parsed: { faults: [], findings: [], verdict: "" } }; };
    const pdf = Buffer.from("%PDF-1.4");
    await findLayoutFaults({ pdfBuffer: pdf, job: JOB, callAi, model: "m", sameAs: "booklet-1:chromium" });
    await findLayoutFaults({ pdfBuffer: pdf, job: JOB, callAi, model: "m" });
    await readBooklet({ pdfBuffer: pdf, job: JOB, callAi, model: "m", sameAs: "booklet-1" });
    assert.deepEqual(requests.map((request) => request.checkpointKey), ["booklet-1:chromium", undefined, "booklet-1"]);
  });
});

describe("an optional stage with its own time (RES-158)", () => {
  function harness(callAi) {
    const values = new Map();
    const current = { status: "processing", attemptId: "a" };
    const db = { runTransaction: async (fn) => fn({ get: async () => ({ exists: true, data: () => current }), update: (_ref, patch) => Object.assign(current, patch) }) };
    const storage = { bucket: () => ({ file: (path) => ({
      download: async () => { if (!values.has(path)) throw Object.assign(new Error("missing"), { code: 404 }); return [Buffer.from(values.get(path))]; },
      save: async (data) => values.set(path, data),
    }) }) };
    return createDurableCaller({ job: { jobId: "j", attemptId: "a", ref: {} }, db, storage, callAi, timeoutMs: 400, optionalTimeoutMs: 10 });
  }
  const slow = (ms) => (request) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve({ parsed: { ok: true } }), ms);
    request.signal?.addEventListener("abort", () => { clearTimeout(timer); reject(Object.assign(new Error("aborted"), { name: "AbortError" })); });
  });

  it("is given the time it asks for, up to a stage's own limit, and never sends the setting to the provider", async () => {
    let seen;
    const caller = harness((request) => { seen = request; return slow(60)(request); });
    assert.deepEqual((await caller({ userMessage: "read", model: "m", bestEffort: true, stageTimeoutMs: 300 })).parsed, { ok: true });
    assert.equal("stageTimeoutMs" in seen, false);
    await assert.rejects(harness(slow(60))({ userMessage: "look", model: "m", bestEffort: true }), { code: "RESOURCE_STAGE_TIMEOUT" });
  });
});

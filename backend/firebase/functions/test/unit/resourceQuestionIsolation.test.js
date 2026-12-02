"use strict";

/**
 * RES-134. One question the document build refuses is replaced, or left out
 * with a warning, instead of failing the resource. Five November booklets
 * failed at the build on a single question after every other was written.
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { buildDocxWithDiagramReliability, runGenerationPipeline, runRepairPipeline } = require("../../src/resources/index");
const { buildResourceDocx } = require("../../src/resources/builder");
const { renderQuestion } = require("../../src/resources/builder/common");
const { isolateFailedQuestion, isolationState, leaveOutQuestion, locateQuestion, namesOneQuestion, questionEntries } = require("../../src/resources/questionIsolation");
const { ResourceValidationError } = require("../../src/resources/builder/validation");

const isDocx = (buffer) => Buffer.isBuffer(buffer) && buffer.subarray(0, 2).toString("utf8") === "PK";
const options = { studentName: "Test Student", subject: "maths", year: 8, answerMode: "working" };

function worksheet(count = 4) {
  return {
    title: "Index laws",
    subject: "maths",
    year: 8,
    topic: "Index laws",
    totalMarks: count * 2,
    questions: Array.from({ length: count }, (_, i) => ({ number: i + 1, stem: `Simplify $x^${i + 2} \\times x^3$.`, type: "short-answer", options: null, marks: 2, skill: "multiplying powers", difficulty: "easy", diagram: null, diagramRequired: false, parts: null })),
    answers: Array.from({ length: count }, (_, i) => ({ questionNumber: i + 1, partLabel: null, answer: `$x^${i + 5}$`, workingOut: "Add the powers." })),
  };
}

const build = (parsed, extra = {}) => buildDocxWithDiagramReliability({ resourceType: "worksheet", parsed, options, buildDocx: buildResourceDocx, ...extra });

describe("one bad question does not fail the build (RES-134)", () => {
  it("leaves out a question the build refuses, with its answer, and says which", async () => {
    const parsed = worksheet();
    parsed.questions[2].stem = "";
    const seen = [];
    const built = await build(parsed, { onQuestionIsolated: (outcome) => seen.push(outcome) });

    assert.ok(isDocx(built.buffer));
    assert.deepEqual(built.resource.questions.map((q) => q.number), [1, 2, 4], "the other questions keep their numbers");
    assert.deepEqual(built.resource.answers.map((row) => row.questionNumber), [1, 2, 4]);
    assert.equal(built.resource.totalMarks, 6, "the marks total comes down with it");
    assert.deepEqual(built.warnings, [{
      code: "QUESTION_LEFT_OUT",
      questionLabel: "Question 3",
      detail: "SCHEMA_INVALID · must_be_a_string · worksheet.questions[2].stem",
      message: "Question 3 couldn't be set out and was left out. Check the numbering and the marks total, or use Revise to add a question in its place.",
    }]);
    assert.deepEqual(seen.map(({ action, label, fields }) => ({ action, label, fields })), [{ action: "drop_question", label: "Question 3",
      fields: { errorCode: "SCHEMA_INVALID", reason: "must_be_a_string", questionLabel: "Question 3", fieldPath: "worksheet.questions[2].stem" } }]);
    // The caller's own resource is untouched: the build works on a copy.
    assert.equal(parsed.questions.length, 4);
  });

  it("has the question replaced when a replacement is on offer, and warns about nothing", async () => {
    const parsed = worksheet();
    parsed.questions[2].stem = "   ";
    const built = await build(parsed, {
      replaceQuestion: async ({ question, label, fields }) => {
        assert.equal(label, "Question 3");
        assert.equal(fields.errorCode, "SCHEMA_INVALID");
        question.stem = "Simplify $y^2 \\times y^7$.";
        return { label, with: "written", cause: "build" };
      },
    });

    assert.ok(isDocx(built.buffer));
    assert.deepEqual(built.resource.questions.map((q) => q.number), [1, 2, 3, 4]);
    assert.equal(built.resource.questions[2].stem, "Simplify $y^2 \\times y^7$.");
    assert.equal(built.resource.totalMarks, 8);
    assert.deepEqual(built.warnings, []);
    assert.deepEqual(built.replaced, [{ label: "Question 3", with: "written", cause: "build" }]);
  });

  it("leaves the question out when its replacement is refused too", async () => {
    const parsed = worksheet();
    parsed.questions[1].marks = 0;
    let offered = 0;
    const built = await build(parsed, { replaceQuestion: async ({ question }) => { offered += 1; question.stem = "A new question."; return { label: "Question 2", with: "written" }; } });

    assert.equal(offered, 1, "a question is offered for replacement once");
    assert.deepEqual(built.resource.questions.map((q) => q.number), [1, 3, 4]);
    assert.equal(built.warnings[0].code, "QUESTION_LEFT_OUT");
  });

  it("blames the question for an answer the build refuses", async () => {
    const parsed = worksheet();
    parsed.answers[3].answer = "";
    const built = await build(parsed);

    assert.deepEqual(built.resource.questions.map((q) => q.number), [1, 2, 3]);
    assert.deepEqual(built.resource.answers.map((row) => row.questionNumber), [1, 2, 3]);
    assert.equal(built.warnings[0].questionLabel, "Question 4");
    assert.match(built.warnings[0].detail, /must_not_be_empty · worksheet\.answers\[3\]\.answer/);
  });

  it("leaves out a part's question when one part is refused", async () => {
    const parsed = worksheet();
    parsed.questions[0] = { ...parsed.questions[0], marks: 4, parts: [{ label: "a", stem: "Simplify $a^2 \\times a$.", marks: 2, options: null }, { label: "", stem: "Simplify $b^2 \\times b$.", marks: 2, options: null }] };
    parsed.answers.splice(0, 1, { questionNumber: 1, partLabel: "a", answer: "$a^3$", workingOut: "w" }, { questionNumber: 1, partLabel: "b", answer: "$b^3$", workingOut: "w" });
    parsed.totalMarks = 10;
    const built = await build(parsed);

    assert.deepEqual(built.resource.questions.map((q) => q.number), [2, 3, 4]);
    assert.deepEqual(built.resource.answers.map((row) => row.questionNumber), [2, 3, 4], "both parts' answers go with it");
    assert.equal(built.resource.totalMarks, 6);
  });

  it("still fails, by name, when the fault is not one question's", async () => {
    const parsed = worksheet();
    parsed.title = "";
    await assert.rejects(() => build(parsed), (err) => err.name === "ResourceValidationError" && err.fieldPath === "worksheet.title" && !err.question);
  });

  it("still fails when the only question is the one refused", async () => {
    const parsed = worksheet(1);
    parsed.questions[0].stem = "";
    await assert.rejects(() => build(parsed), (err) => err.questionLabel === "Question 1" && err.safeReason === "must_be_a_string");
  });

  it("stops isolating after three questions: by then the fault is the resource", async () => {
    const parsed = worksheet(8);
    for (const index of [0, 2, 4, 6]) parsed.questions[index].stem = "";
    await assert.rejects(() => build(parsed), (err) => err.name === "ResourceValidationError");
    const three = worksheet(8);
    for (const index of [0, 2, 4]) three.questions[index].stem = "";
    assert.deepEqual((await build(three)).resource.questions.map((q) => q.number), [2, 4, 6, 7, 8]);
  });

  it("does not leave a question out while a whole-document repair is still to come", async () => {
    const parsed = worksheet();
    parsed.questions[2].stem = "";
    await assert.rejects(() => build(parsed, { leaveOutQuestions: false }), (err) => err.questionLabel === "Question 3");
    // A replacement is still taken when one is on offer.
    const built = await build(parsed, { leaveOutQuestions: false, replaceQuestion: async ({ question }) => { question.stem = "Simplify $k^2 \\times k$."; return { label: "Question 3", with: "written" }; } });
    assert.equal(built.replaced.length, 1);
  });

  it("lets a signal that stops or hands on the job through", async () => {
    const parsed = worksheet();
    parsed.questions[2].stem = "";
    const yielding = async () => { throw Object.assign(new Error("continue"), { code: "RESOURCE_STAGE_YIELD", resourceControl: true }); };
    await assert.rejects(() => build(parsed, { replaceQuestion: yielding }), { code: "RESOURCE_STAGE_YIELD" });
  });

  it("names the question when setting it out throws, and isolates it the same way", async () => {
    const blamed = await renderQuestion({ number: 3, stem: "ok", marks: 1, parts: [null] }, {}).catch((err) => err);
    assert.equal(blamed.name, "TypeError");
    assert.equal(blamed.questionLabel, "Question 3");
    assert.equal(Object.keys(blamed).includes("question"), false, "the question is not enumerable, so it is never logged");

    // The builder may set out a copy of the question; its number finds the original.
    const parsed = worksheet();
    let builds = 0;
    const built = await build(parsed, { buildDocx: async (_type, resource) => {
      builds += 1;
      if (resource.questions.some((q) => q.number === 2)) {
        const err = new TypeError("Cannot read properties of undefined (reading 'length')");
        Object.defineProperty(err, "question", { value: { ...resource.questions[1] }, enumerable: false });
        err.questionLabel = "Question 2";
        throw err;
      }
      return Buffer.from("docx");
    } });
    assert.equal(builds, 2);
    assert.deepEqual(built.resource.questions.map((q) => q.number), [1, 3, 4]);
    assert.match(built.warnings[0].detail, /^INTERNAL_ERROR · TypeError at /);
  });

  it("does not treat a diagram, maths in no question or a stop signal as one question's fault", () => {
    const question = {};
    assert.equal(namesOneQuestion(Object.assign(new Error("x"), { question })), true);
    assert.equal(namesOneQuestion(Object.assign(new Error("x"), { question, diagramSpec: {} })), false);
    // Unsettled maths is one question's fault only when it names the question.
    assert.equal(namesOneQuestion(Object.assign(new Error("x"), { question, resourceControl: true, code: "RESOURCE_MATH_UNRESOLVED" })), true);
    assert.equal(namesOneQuestion(Object.assign(new Error("x"), { resourceControl: true, code: "RESOURCE_MATH_UNRESOLVED" })), false);
    assert.equal(namesOneQuestion(Object.assign(new Error("x"), { question, resourceControl: true, code: "RESOURCE_STAGE_YIELD" })), false);
    assert.equal(namesOneQuestion(Object.assign(new Error("x"), { question, name: "AbortError" })), false);
    assert.equal(namesOneQuestion(new Error("x")), false);
  });
});

describe("finding and leaving out a question in every layout (RES-134)", () => {
  const q = (number, marks = 2) => ({ number, stem: `Question ${number}`, marks, parts: null });

  it("finds questions in sections, sub-topics and quiz sections", () => {
    const paper = { sections: [{ title: "A", questions: [q(1), q(2)] }, { title: "B", questions: [q(3)] }] };
    const booklet = { subTopics: [{ title: "One", practiceQuestions: [q(1), q(2)] }, { title: "Two", practiceQuestions: [q(1)] }], endQuiz: { sections: [{ title: "Quiz", questions: [q(1)] }] } };
    assert.deepEqual(questionEntries(paper).map((entry) => entry.number), [1, 2, 3]);
    assert.deepEqual(questionEntries(booklet).map((entry) => entry.number), [1, 2, 1, 1]);
  });

  it("takes a booklet question out of its own sub-topic's answers only", () => {
    const booklet = {
      subTopics: [{ title: "One", practiceQuestions: [q(1), q(2)] }, { title: "Two", practiceQuestions: [q(1), q(2)] }],
      answers: { subTopicAnswers: [
        { questionNumber: 1, subTopicTitle: "One", answer: "a" }, { questionNumber: 2, subTopicTitle: "One", answer: "b" },
        { questionNumber: 1, subTopicTitle: "Two", answer: "c" }, { questionNumber: 2, subTopicTitle: "Two", answer: "d" },
      ], endQuizAnswers: [] },
    };
    const target = booklet.subTopics[1].practiceQuestions[0];
    const entry = locateQuestion(booklet, Object.assign(new ResourceValidationError("topicBooklet.subTopics[1].practiceQuestions[0].stem must not be empty"), { question: target }));
    assert.equal(leaveOutQuestion(booklet, entry), true);
    assert.deepEqual(booklet.subTopics[1].practiceQuestions.map((item) => item.number), [2]);
    assert.deepEqual(booklet.answers.subTopicAnswers.map((row) => row.answer), ["a", "b", "d"]);
  });

  it("cannot tell which question a repeated number means, so leaves the build to fail", async () => {
    const booklet = { subTopics: [{ title: "One", practiceQuestions: [q(1), q(2)] }, { title: "Two", practiceQuestions: [q(1), q(2)] }] };
    const copy = Object.assign(new TypeError("x"), { question: { number: 1 } });
    assert.equal(locateQuestion(booklet, copy), null);
    assert.equal(await isolateFailedQuestion({ resource: booklet, err: copy, state: isolationState() }), null);
  });

  it("removes an English question's marking-guide rows with it", () => {
    const paper = { questions: [q(1), q(2), q(3)], markingGuide: [{ questionNumber: 1 }, { questionNumber: 2 }, { questionNumber: 2, partLabel: "b" }, { questionNumber: 3 }], totalMarks: 6 };
    const entry = questionEntries(paper)[1];
    assert.equal(leaveOutQuestion(paper, entry), true);
    assert.deepEqual(paper.markingGuide.map((row) => row.questionNumber), [1, 3]);
    assert.equal(paper.totalMarks, 4);
  });
});

describe("a refused question in a real job (RES-134)", () => {
  function fakeStorage() {
    const saved = [];
    return { saved, bucket: () => ({ file: (path) => ({ async save(buffer, opts) { saved.push({ path, buffer, opts }); } }) }) };
  }
  const job = { jobId: "isolate-job", attemptId: "a1", createdBy: "tutor-1", studentName: "Test Student", resourceType: "worksheet", subject: "maths", year: 8, answerMode: "working", customPrompt: "Four questions on index laws" };

  it("delivers the booklet with the question replaced, and records which and why", async () => {
    const events = [];
    const storage = fakeStorage();
    const generated = worksheet();
    generated.questions[2].stem = "";
    const result = await runGenerationPipeline({ ...job, resourceLogSink: (_name, fields) => events.push(fields) }, {
      storage,
      anthropicApiKey: "test-key",
      clock: () => new Date("2026-12-01T00:00:00.000Z"),
      callAi: async ({ systemPrompt, userMessage }) => {
        if (/cannot be printed: it could not be set out on the page as written/.test(userMessage)) {
          return { parsed: { stem: "Simplify $m^4 \\times m^5$.", options: [], answer: "$m^9$", workingOut: "Add the powers: $4 + 5 = 9$." } };
        }
        if (/Proposed answer:/.test(userMessage)) return { parsed: { answer: "$m^9$", agrees: true, note: "" } };
        if (systemPrompt.startsWith("You are a senior mathematics teacher")) return { parsed: { corrections: [] } };
        return { parsed: structuredClone(generated), raw: JSON.stringify(generated) };
      },
    });

    assert.ok(isDocx(storage.saved[0].buffer));
    const stored = JSON.parse(result.generatedJson);
    assert.deepEqual(stored.questions.map((item) => item.number), [1, 2, 3, 4]);
    assert.equal(stored.questions[2].stem, "Simplify $m^4 \\times m^5$.");
    assert.equal(stored.answers[2].answer, "$m^9$");
    assert.equal(stored.totalMarks, 8);
    assert.deepEqual(result.warnings, []);
    assert.deepEqual(result.replacedQuestions.map(({ label, with: how, cause, reason, note }) => ({ label, how, cause, reason, note })), [{
      label: "Question 3", how: "written", cause: "build", reason: "SCHEMA_INVALID: must_be_a_string",
      note: "It couldn't be set out as written, so it was replaced with a new question on the same skill.",
    }]);

    const isolated = events.find((event) => event.event === "document.question_isolated");
    assert.deepEqual({ questionLabel: isolated.questionLabel, errorCode: isolated.errorCode, reason: isolated.reason, fieldPath: isolated.fieldPath, recoveryDecision: isolated.recoveryDecision },
      { questionLabel: "Question 3", errorCode: "SCHEMA_INVALID", reason: "must_be_a_string", fieldPath: "worksheet.questions[2].stem", recoveryDecision: "replace_question" });
    assert.equal(events.some((event) => event.event === "stage.failed"), false, "nothing failed");
  });

  const failingReplacement = (generated) => async ({ systemPrompt, userMessage }) => {
    if (/cannot be printed/.test(userMessage)) throw Object.assign(new Error("provider down"), { status: 503 });
    if (systemPrompt.startsWith("You are a senior mathematics teacher")) return { parsed: { corrections: [] } };
    return { parsed: structuredClone(generated), raw: JSON.stringify(generated) };
  };

  // A request small enough to be written in one call has a repair of the
  // whole document behind it, which can put the question right. It gets the
  // question before anything is left out.
  it("hands a question it cannot replace to the whole-document repair, by name, before leaving it out", async () => {
    const storage = fakeStorage();
    const generated = worksheet();
    generated.questions[2].stem = "";
    const err = await runGenerationPipeline({ ...job, resourceLogSink: () => {} }, {
      storage, anthropicApiKey: "test-key", clock: () => new Date("2026-12-01T00:00:00.000Z"), callAi: failingReplacement(generated),
    }).catch((caught) => caught);

    assert.equal(err.name, "ResourceValidationError");
    assert.deepEqual({ questionLabel: err.questionLabel, safeReason: err.safeReason, failedStage: err.failedStage }, { questionLabel: "Question 3", safeReason: "must_be_a_string", failedStage: "document.build" });
    assert.ok(err.rawAiText, "the repair is given the document");
    assert.equal(storage.saved.length, 0);
  });

  it("delivers the booklet without the question, with a warning, when the repair cannot put it right either", async () => {
    const storage = fakeStorage();
    const generated = worksheet();
    generated.questions[2].stem = "";
    const events = [];
    const result = await runRepairPipeline({ ...job, generatedJson: JSON.stringify(generated), error: "Invalid resource JSON", resourceLogSink: (_name, fields) => events.push(fields) }, {
      storage, anthropicApiKey: "test-key", clock: () => new Date("2026-12-01T00:00:00.000Z"), callAi: failingReplacement(generated),
    });

    assert.ok(isDocx(storage.saved[0].buffer));
    const stored = JSON.parse(result.generatedJson);
    assert.deepEqual(stored.questions.map((item) => item.number), [1, 2, 4]);
    assert.deepEqual(stored.answers.map((row) => row.questionNumber), [1, 2, 4]);
    assert.equal(stored.totalMarks, 6);
    assert.deepEqual(result.warnings.map((warning) => warning.code), ["QUESTION_LEFT_OUT"]);
    assert.equal(result.replacedQuestions, undefined);
    assert.equal(events.find((event) => event.event === "document.question_isolated").recoveryDecision, "drop_question");
  });

  it("a planned resource, with no repair behind it, leaves the question out at its own build", async () => {
    // usesPlannedGeneration: a practice paper on generation version 1.
    const planned = { ...job, resourceType: "practice-paper", generationVersion: 1 };
    const parsed = worksheet();
    parsed.questions[2].stem = "";
    const { saveGeneratedResource } = require("../../src/resources/index");
    const storage = fakeStorage();
    // The worksheet builder stands in for the paper's: the rule under test is
    // which build may leave a question out, not how a paper is laid out.
    const result = await saveGeneratedResource({ job: { ...planned, resourceLogSink: () => {} }, parsed, storage, clock: () => new Date("2026-12-01T00:00:00.000Z"), model: "main-model", callAi: null,
      buildDocx: (_type, resource, opts) => buildResourceDocx("worksheet", resource, opts) });
    assert.ok(isDocx(storage.saved[0].buffer));
    assert.deepEqual(JSON.parse(result.generatedJson).questions.map((item) => item.number), [1, 2, 4]);
    assert.deepEqual(result.warnings.map((warning) => warning.code), ["QUESTION_LEFT_OUT"]);
  });
});

"use strict";

/**
 * RES-131. A question whose required diagram cannot be made, and which cannot
 * be reworded to stand without it, is replaced by a new question on the same
 * skill, difficulty and marks: a textbook question with its diagram first,
 * otherwise one that needs no diagram.
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { BANK_DECIDED, refersToFigure, replaceQuestions } = require("../../src/resources/questionReplacement");
const { applyQuestionBank } = require("../../src/resources/questionBankFill");
const { buildDocxWithDiagramReliability } = require("../../src/resources/index");
const { buildResourceDocx } = require("../../src/resources/builder");

const job = { jobId: "replace", subject: "maths", year: 10, resourceType: "worksheet", customPrompt: "Five questions on tangents to curves", resourceLogSink: () => {} };

/** A worksheet as the diagram pass leaves it: Question 2 has lost a diagram it needed. */
function worksheet() {
  return {
    title: "Tangents",
    subject: "maths",
    year: 10,
    topic: "Differentiation",
    totalMarks: 9,
    questions: [
      { number: 1, stem: "Differentiate $y = x^3$.", type: "short-answer", options: null, marks: 2, skill: "power rule", difficulty: "easy", diagram: null, diagramRequired: false, parts: null },
      { number: 2, stem: "The diagram shows the curve and its tangent at P. Find the gradient of the tangent.", type: "short-answer", options: null, marks: 3, skill: "gradient of a tangent", difficulty: "medium", diagram: null, diagramRequired: false, diagramBrief: "The curve y = x√x + 12/√x with a tangent at P(4, 14).", parts: null },
      { number: 3, stem: "A curve is shown.", type: "short-answer", options: null, marks: 4, skill: "equation of a tangent", difficulty: "hard", diagram: null, diagramRequired: false,
        parts: [
          { label: "a", stem: "Find the gradient at A.", marks: 2, options: null, diagram: null, diagramRequired: false },
          { label: "b", stem: "Find the equation of the tangent at A.", marks: 2, options: null, diagram: null, diagramRequired: false },
        ] },
    ],
    answers: [
      { questionNumber: 1, partLabel: null, answer: "$3x^2$", workingOut: "Bring the power down." },
      { questionNumber: 2, partLabel: null, answer: "old", workingOut: "old working" },
      { questionNumber: 3, partLabel: "a", answer: "old a", workingOut: "old working a" },
      { questionNumber: 3, partLabel: "b", answer: "old b", workingOut: "old working b" },
    ],
  };
}

const target = (parsed, number, extra = {}) => ({ owner: parsed.questions[number - 1], label: `Question ${number}`, diagramType: "function-plot", detail: "the diagram could not be drawn", why: "diagram", ...extra });

/** A model that writes the given question and has its check agree. */
function writer(written, { agrees = true } = {}) {
  const calls = [];
  const callAi = async (request) => {
    calls.push(request);
    if (/Proposed answer:/.test(request.userMessage)) return { parsed: { answer: "same", agrees: typeof agrees === "function" ? agrees(calls) : agrees, note: "" } };
    return { parsed: typeof written === "function" ? written(calls) : written };
  };
  return { callAi, calls };
}

const GOOD = { stem: "Find the gradient of the tangent to $y = x^2 + 3x$ at the point where $x = 2$.", options: [], answer: "7", workingOut: "$y' = 2x + 3$\nAt $x = 2$: $y' = 7$" };

describe("a question that cannot work without its diagram is replaced (RES-131)", () => {
  it("writes a new question on the same skill, difficulty and marks, with its answer", async () => {
    const parsed = worksheet();
    const { callAi, calls } = writer(GOOD);
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model", effort: "medium" });

    const question = parsed.questions[1];
    assert.equal(question.stem, GOOD.stem);
    // Numbering, marks, skill and difficulty do not move.
    assert.deepEqual({ number: question.number, marks: question.marks, skill: question.skill, difficulty: question.difficulty }, { number: 2, marks: 3, skill: "gradient of a tangent", difficulty: "medium" });
    assert.equal(question.diagram, null);
    assert.equal(question.diagramRequired, false);
    assert.equal("diagramBrief" in question, false, "the brief described the diagram that is gone");
    assert.deepEqual(parsed.answers[1], { questionNumber: 2, partLabel: null, answer: "7", workingOut: GOOD.workingOut });
    assert.equal(parsed.totalMarks, 9);
    assert.equal(parsed.answers.length, 4);

    // The writer is told what to keep and what the diagram was going to show.
    const prompt = calls[0].userMessage;
    assert.match(prompt, /test "gradient of a tangent", medium for a Year 10 student, worth 3 mark\(s\)/);
    assert.match(prompt, /What its diagram was going to show: The curve y = x√x \+ 12\/√x/);
    assert.match(prompt, /The tutor asked for: "Five questions on tangents to curves"/);
    assert.match(prompt, /1\. Differentiate \$y = x\^3\$\./, "the other questions are listed so it is not a repeat");
    assert.equal(calls.length, 2, "one call to write it, one independent solve to check it");
    assert.equal(calls.every((call) => call.bestEffort === true), true);

    assert.deepEqual(out.failed, []);
    assert.deepEqual(out.replaced, [{
      label: "Question 2", questionNumber: 2, with: "written", reason: "the diagram could not be drawn", cause: "diagram",
      diagramType: "function-plot", skill: "gradient of a tangent",
      note: "Its diagram couldn't be made, so it was replaced with a new question on the same skill that doesn't need one.",
    }]);
  });

  it("is not used when an independent solve disagrees, and tries once more", async () => {
    const parsed = worksheet();
    const second = { ...GOOD, stem: "Find the gradient of the tangent to $y = x^3$ at $x = 1$.", answer: "3" };
    const { callAi, calls } = writer((all) => (all.filter((c) => !/Proposed answer:/.test(c.userMessage)).length === 1 ? GOOD : second),
      { agrees: (all) => all.filter((c) => /Proposed answer:/.test(c.userMessage)).length > 1 });
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model" });

    assert.equal(parsed.questions[1].stem, second.stem);
    assert.equal(parsed.answers[1].answer, "3");
    assert.equal(out.replaced.length, 1);
    assert.match(calls[2].userMessage, /An earlier attempt was not used: an independent solve did not reach its answer/);
  });

  it("keeps the question and its warning when no replacement can be confirmed", async () => {
    const parsed = worksheet();
    const before = structuredClone(parsed);
    const { callAi, calls } = writer(GOOD, { agrees: false });
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model" });

    assert.deepEqual(parsed, before, "nothing is changed by a failed replacement");
    assert.equal(out.replaced.length, 0);
    assert.deepEqual(out.failed.map((entry) => entry.label), ["Question 2"]);
    assert.equal(calls.length, 4, "two attempts, each written and checked");
  });

  it("refuses a new question that still points at a diagram", async () => {
    const parsed = worksheet();
    const pointing = { ...GOOD, stem: "Using the diagram, find the gradient of the tangent at P." };
    const { callAi, calls } = writer((all) => (all.length === 1 ? pointing : GOOD));
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model" });

    assert.equal(parsed.questions[1].stem, GOOD.stem);
    assert.equal(out.replaced.length, 1);
    assert.match(calls[1].userMessage, /it referred to a diagram, and none is printed/);
  });

  // Both seen from the live model on 1 December 2026.
  it("refuses a question split into lettered parts or with marks written in, and drops a part's own letter", async () => {
    const parsed = worksheet();
    const split = { ...GOOD, stem: "A sleeve is a hollow cylinder.\n\n(a) Calculate its length. (4 marks)\n\n(b) Calculate its area. (2 marks)" };
    const marked = { ...GOOD, stem: "Find the gradient of the tangent to $y = x^2$ at $x = 1$. [3 marks]" };
    const { callAi, calls } = writer((all) => [split, marked][all.filter((c) => !/Proposed answer:/.test(c.userMessage)).length - 1]);
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model" });
    assert.equal(out.replaced.length, 0);
    assert.match(calls[1].userMessage, /it was split into lettered parts; it must be one question/);
    assert.match(calls[0].userMessage, /no lettered parts such as \(a\) and \(b\), and no marks written in the question/);

    const again = worksheet();
    const part = again.questions[2].parts[0];
    const lettered = writer({ stem: "(a) Find the gradient where $x = 2$.", options: [], answer: "4", workingOut: "w" });
    await replaceQuestions({ job, parsed: again, targets: [{ owner: part, label: "Question 3 part (a)", diagramType: "function-plot", detail: "x", why: "diagram" }], callAi: lettered.callAi, model: "main-model" });
    assert.equal(part.stem, "Find the gradient where $x = 2$.");
    assert.match(lettered.calls[0].userMessage, /write only that part, without its letter/);
  });

  // Review on #422: the schema allows empty working, the check sees only the
  // answer, and the old question's working was kept under the new question.
  it("refuses a replacement with no working when the resource prints working", async () => {
    const parsed = worksheet();
    const bare = { ...GOOD, workingOut: "" };
    const { callAi, calls } = writer((all) => (all.filter((c) => !/Proposed answer:/.test(c.userMessage)).length === 1 ? bare : GOOD));
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model" });

    assert.equal(out.replaced.length, 1);
    assert.equal(parsed.answers[1].workingOut, GOOD.workingOut);
    assert.match(calls[1].userMessage, /An earlier attempt was not used: it gave no working, and this resource prints the working/);
    assert.equal(calls.filter((c) => /Proposed answer:/.test(c.userMessage)).length, 1, "a question with no working is not sent to the check");

    // If it never gives working, the question is not replaced and the old working is untouched.
    const never = worksheet();
    const failed = await replaceQuestions({ job, parsed: never, targets: [target(never, 2)], callAi: writer(bare).callAi, model: "main-model" });
    assert.equal(failed.replaced.length, 0);
    assert.deepEqual(never.answers[1], { questionNumber: 2, partLabel: null, answer: "old", workingOut: "old working" });

    // A resource made with answers only has no working to print, so none is asked for.
    const answersOnly = worksheet();
    answersOnly.answers.forEach((row) => { row.workingOut = null; });
    const plain = await replaceQuestions({ job, parsed: answersOnly, targets: [target(answersOnly, 2)], callAi: writer(bare).callAi, model: "main-model" });
    assert.equal(plain.replaced.length, 1);
    assert.deepEqual(answersOnly.answers[1], { questionNumber: 2, partLabel: null, answer: "7", workingOut: null });
  });

  it("tells a printed figure from a drawing the student makes", () => {
    for (const text of ["Use the diagram to find x.", "The graph below shows a parabola.", "Find the shaded area, as shown.", "In the figure, AB is a diameter.", "The triangle shown above has sides 3 and 4."]) {
      assert.equal(refersToFigure(text), true, text);
    }
    for (const text of ["Draw a tree diagram for two coin tosses.", "Sketch the graph of $y = x^2$.", "Give your answer to 3 significant figures.", "The table shows the scores.\n| x | y |", "Find the gradient of the tangent at $x = 2$."]) {
      assert.equal(refersToFigure(text), false, text);
    }
  });

  it("replaces a question with parts as one question worth the same marks, with one answer", async () => {
    const parsed = worksheet();
    const { callAi } = writer({ ...GOOD, stem: "Find the equation of the tangent to $y = x^2$ at $(1, 1)$.", answer: "$y = 2x - 1$" });
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 3)], callAi, model: "main-model" });

    const question = parsed.questions[2];
    assert.equal(question.parts, null);
    assert.equal(question.marks, 4);
    assert.deepEqual(parsed.answers.filter((row) => row.questionNumber === 3), [{ questionNumber: 3, partLabel: null, answer: "$y = 2x - 1$", workingOut: GOOD.workingOut }]);
    assert.equal(out.replaced[0].label, "Question 3");
  });

  it("replaces one part and leaves the rest of its question alone", async () => {
    const parsed = worksheet();
    const part = parsed.questions[2].parts[1];
    const { callAi, calls } = writer({ stem: "Find the equation of the tangent at the point where $x = 2$.", options: [], answer: "$y = 4x - 4$", workingOut: "w" });
    const out = await replaceQuestions({ job, parsed, targets: [{ owner: part, label: "Question 3 part (b)", diagramType: "function-plot", detail: "x", why: "diagram" }], callAi, model: "main-model" });

    assert.equal(part.stem, "Find the equation of the tangent at the point where $x = 2$.");
    assert.equal(part.marks, 2);
    assert.equal(parsed.questions[2].parts[0].stem, "Find the gradient at A.");
    assert.equal(parsed.answers[3].answer, "$y = 4x - 4$");
    assert.equal(parsed.answers[2].answer, "old a");
    assert.match(calls[0].userMessage, /It is part \(b\) of a longer question; write only that part/);
    assert.deepEqual({ label: out.replaced[0].label, partLabel: out.replaced[0].partLabel }, { label: "Question 3 part (b)", partLabel: "b" });
  });

  it("settles a part whose whole question was replaced, without a warning of its own", async () => {
    const parsed = worksheet();
    const part = parsed.questions[2].parts[0];
    const { callAi } = writer({ ...GOOD, stem: "Find the equation of the tangent to $y = x^2$ at $(1, 1)$." });
    const out = await replaceQuestions({ job, parsed, callAi, model: "main-model",
      targets: [target(parsed, 3), { owner: part, label: "Question 3 part (a)", diagramType: "function-plot", detail: "x", why: "diagram" }] });

    assert.equal(out.replaced.length, 1);
    assert.deepEqual(out.failed, []);
  });

  it("writes four options for a multiple-choice question", async () => {
    const parsed = worksheet();
    parsed.questions[1].type = "multiple-choice";
    parsed.questions[1].options = ["1", "2", "3", "4"];
    const { callAi, calls } = writer({ ...GOOD, options: ["5", "7", "9", "11"] });
    await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model" });

    assert.deepEqual(parsed.questions[1].options, ["5", "7", "9", "11"]);
    assert.equal(parsed.questions[1].type, "multiple-choice");
    assert.match(calls[0].userMessage, /It is multiple choice: give exactly four options/);
  });

  it("works for a resource made without answers", async () => {
    const parsed = { ...worksheet(), answers: [] };
    const { callAi } = writer(GOOD);
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model" });

    assert.equal(parsed.questions[1].stem, GOOD.stem);
    assert.deepEqual(parsed.answers, []);
    assert.equal(out.replaced.length, 1);
  });

  it("lets a signal that stops or hands on the job through, and nothing else", async () => {
    const parsed = worksheet();
    const yielding = async () => { throw Object.assign(new Error("continue"), { code: "RESOURCE_STAGE_YIELD", resourceControl: true }); };
    await assert.rejects(() => replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi: yielding, model: "m" }), { code: "RESOURCE_STAGE_YIELD" });

    for (const failure of [{ status: 503 }, { code: "RESOURCE_STAGE_TIMEOUT", resourceControl: true }, { code: "RESOURCE_OPTIONAL_SKIPPED", modelFailure: true }, { refusal: true }]) {
      const failing = async () => { throw Object.assign(new Error("failed"), failure); };
      const out = await replaceQuestions({ job, parsed: worksheet(), targets: [target(parsed, 2)], callAi: failing, model: "m" });
      assert.equal(out.replaced.length, 0, JSON.stringify(failure));
    }
  });

  it("leaves an English resource's question to its warning", async () => {
    const parsed = worksheet();
    const out = await replaceQuestions({ job: { ...job, subject: "english" }, parsed, targets: [target(parsed, 2)], callAi: async () => { throw new Error("no call expected"); }, model: "m" });
    assert.deepEqual(out.failed.map((entry) => entry.label), ["Question 2"]);
  });
});

describe("the question bank is asked first, when it has not already decided (RES-131)", () => {
  // A 3x2 PNG header is all the bank reads of a crop.
  function png(width = 300, height = 200) {
    const buffer = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
    buffer.write("IHDR", 12, "ascii");
    buffer.writeUInt32BE(width, 16);
    buffer.writeUInt32BE(height, 20);
    return buffer;
  }
  const bankQuestion = (id) => ({ id, status: "live", sourcePath: `Maths/Year 10/${id}.pdf`, pageNumber: 4, label: "Q1a", stem: "Find the gradient.", text: "", description: "Gradient of a tangent from a graph", figures: [{ storagePath: `questionBank/${id}.png` }], years: [10], difficulty: "medium", diagramType: "calculus_graph", skill: "gradient of a tangent" });
  function memoryBucket() {
    const saved = new Map();
    return { saved, file: (path) => ({
      download: async () => {
        if (saved.has(path)) return [Buffer.from(saved.get(path))];
        if (path.startsWith("resources/checkpoints/")) throw Object.assign(new Error("missing"), { code: 404 });
        return [png()];
      },
      save: async (data) => { saved.set(path, data); },
    }) };
  }
  /** A bank holding `ids`, searched through the same code the job runs. */
  function bankDb(ids) {
    const docs = ids.map((id) => ({ id, data: () => bankQuestion(id), get: (field) => bankQuestion(id)[field] }));
    const query = { where: () => query, findNearest: () => ({ get: async () => ({ docs }) }) };
    return { collection: () => query };
  }
  /** The bank's own calls: choose a crop, check its answer, read its working, check it fits. */
  const bankModel = (choice = 1) => async ({ userMessage, responseSchema }) => {
    const text = Array.isArray(userMessage) ? userMessage.map((block) => block.text || "").join("\n") : userMessage;
    const keys = Object.keys(responseSchema?.properties || {});
    if (keys.includes("choice")) return { parsed: { choice, reason: "", tutorSpecified: false, approach: "adapted", stem: "Find the gradient of the tangent drawn at B.", options: [], answer: "2", workingOut: "Rise over run is 2." } };
    if (keys.includes("agrees")) return { parsed: { answer: "2", agrees: true, note: "" } };
    if (keys.includes("fits")) return { parsed: { fits: true, problems: [], note: "" } };
    if (keys.includes("ok")) return { parsed: { ok: true, problems: [], note: "" } };
    if (/Proposed answer:/.test(text)) return { parsed: { answer: "7", agrees: true, note: "" } };
    return { parsed: GOOD };
  };
  const bank = (previous, ids = ["bank-1", "bank-2"]) => {
    const bucket = memoryBucket();
    const calls = [];
    return { calls, value: (callAi) => ({ previous, apply: (args) => { calls.push(args); return applyQuestionBank({ job, db: bankDb(ids), bucket, callAi, embed: async () => [0.1, 0.2], ...args }); } }) };
  };

  it("takes a textbook question with its diagram when the bank never looked (a revision)", async () => {
    const parsed = worksheet();
    const callAi = bankModel();
    const source = bank(null);
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], bank: source.value(callAi), callAi, model: "main-model" });

    const question = parsed.questions[1];
    assert.equal(question.diagram.type, "source-image");
    assert.equal(question.diagram.questionBankId, "bank-1");
    assert.equal(question.diagramRequired, true);
    assert.equal(question.stem, "Find the gradient of the tangent drawn at B.");
    assert.deepEqual({ number: question.number, marks: question.marks, skill: question.skill }, { number: 2, marks: 3, skill: "gradient of a tangent" });
    assert.equal(parsed.answers[1].answer, "2");
    assert.equal(out.replaced[0].with, "textbook");
    assert.equal(out.replaced[0].questionId, "bank-1");
    assert.match(out.replaced[0].note, /replaced with a textbook question on the same skill, with the textbook's diagram/);
    // The answer checker cannot see the crop, so it is told which rows to leave.
    assert.deepEqual(out.answerRows.map((row) => row.questionNumber), [2]);
    assert.equal(out.bankUsed[0].replacement, true);
    // Only the question being replaced is offered to the bank.
    assert.equal(source.calls[0].only.size, 1);
  });

  it("never reuses a textbook question the resource already prints", async () => {
    const parsed = worksheet();
    parsed.questions[0].diagram = { type: "source-image", questionBankId: "bank-1", storagePath: "questionBank/bank-1.png", width: 300, height: 200, image: png() };
    const callAi = bankModel();
    const source = bank(null);
    await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], bank: source.value(callAi), callAi, model: "main-model" });

    assert.deepEqual(source.calls[0].taken.ids, ["bank-1"]);
    assert.equal(parsed.questions[1].diagram.questionBankId, "bank-2");
  });

  it("does not ask again when the bank already had a full look, or the tutor named the diagram", async () => {
    for (const reason of ["none_suitable", "check_disagreed", "tutor_specified", "no_candidates"]) {
      assert.equal(BANK_DECIDED.has(reason), true);
      const parsed = worksheet();
      const callAi = bankModel();
      const source = bank({ skipped: [{ questionNumber: 2, reason }], families: [] });
      const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], bank: source.value(callAi), callAi, model: "main-model" });
      assert.equal(source.calls.length, 0, reason);
      assert.equal(out.replaced[0].with, "written", reason);
    }
  });

  it("asks again when the first look ran out of time", async () => {
    const parsed = worksheet();
    const callAi = bankModel();
    const source = bank({ skipped: [{ questionNumber: 2, reason: "out_of_time" }], families: [] });
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], bank: source.value(callAi), callAi, model: "main-model" });
    assert.equal(out.replaced[0].with, "textbook");
  });

  it("writes a question when the bank has nothing that suits", async () => {
    const parsed = worksheet();
    const callAi = bankModel(0);
    const source = bank(null);
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], bank: source.value(callAi), callAi, model: "main-model" });

    assert.equal(out.replaced[0].with, "written");
    assert.equal(parsed.questions[1].stem, GOOD.stem);
    assert.equal("diagramType" in parsed.questions[1], false, "the type lent to the bank is taken back");
  });

  it("a bank that throws costs nothing but the textbook question", async () => {
    const parsed = worksheet();
    const { callAi } = writer(GOOD);
    const out = await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model", logger: { warn: () => {} },
      bank: { previous: null, apply: async () => { throw new Error("firestore down"); } } });
    assert.equal(out.replaced[0].with, "written");
  });

  it("the replaced resource builds into a document with no warning", async () => {
    const parsed = worksheet();
    const { callAi } = writer(GOOD);
    await replaceQuestions({ job, parsed, targets: [target(parsed, 2)], callAi, model: "main-model" });
    // Question 3 still says "A curve is shown." with no diagram: give it one it can stand on.
    parsed.questions[2].stem = "Consider the curve $y = x^2$.";
    const built = await buildDocxWithDiagramReliability({ resourceType: "worksheet", parsed, buildDocx: buildResourceDocx,
      options: { studentName: "Test Student", subject: "maths", year: 10, answerMode: "working" } });
    assert.equal(built.buffer.subarray(0, 2).toString("utf8"), "PK");
    assert.deepEqual(built.warnings, []);
  });
});

"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { applyQuestionBank, bankSlots, bankTypesFor, tutorNamesExactDiagram, difficultyAt, levelGap, questionBankModeFor, rankByLevel, slotDifficulty } = require("../../src/resources/questionBankFill");
const { cloneWithSourceImages, loadSourceImages, pngSize, withoutSourceImageBytes } = require("../../src/resources/sourceImages");

// A 3x2 PNG header is all pngSize reads.
function png(width = 300, height = 200) {
  const buffer = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.write("IHDR", 12, "ascii");
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

// As generation leaves it: each question names the diagram it needs, and
// none has been drawn yet (RES-71 runs the bank before drawing).
function worksheet(count = 6) {
  return {
    title: "Pythagoras",
    topic: "Pythagoras' theorem",
    questions: Array.from({ length: count }, (_, i) => ({
      number: i + 1,
      stem: `Find the hypotenuse of triangle ${i + 1}.`,
      type: "short-answer",
      options: null,
      marks: 2,
      diagram: null,
      diagramType: "right-triangle",
      diagramRequired: true,
      parts: null,
    })),
    answers: Array.from({ length: count }, (_, i) => ({ questionNumber: i + 1, partLabel: null, answer: "5 cm", workingOut: "$c^2 = 3^2 + 4^2$" })),
  };
}

// Each bank question is its own printed question (its own source file), so
// none is a sibling part of another unless a test says so.
function bankQuestion(id) {
  return { id, status: "live", sourcePath: `Maths/Year 9/${id}.pdf`, pageNumber: 4, label: "Q1a", stem: "Find x.", text: "", description: "Find the hypotenuse", figures: [{ storagePath: `questionBank/diagrams/${id}_1.png` }] };
}

// Storage: diagram crops download as PNGs; anything the step saves (its
// search record) can be read back by a later run.
function memoryBucket({ hangDownloads = false } = {}) {
  const saved = new Map();
  return {
    saved,
    file: (path) => ({
      download: async () => {
        if (saved.has(path)) return [Buffer.from(saved.get(path))];
        if (path.startsWith("resources/checkpoints/")) throw Object.assign(new Error("missing"), { code: 404 });
        return hangDownloads ? new Promise(() => {}) : [png()];
      },
      save: async (data) => { saved.set(path, data); },
    }),
  };
}

function setup({ choose, check, bucket = memoryBucket() }) {
  const searches = [];
  const db = {
    collection: () => {
      const query = {
        where: () => query,
        findNearest: () => ({ get: async () => ({ docs: [1, 2, 3].map((n) => {
          const q = bankQuestion(`q${searches.length}_${n}`);
          return { id: q.id, data: () => ({ ...q, years: [9], distance: 0.3 }) };
        }) }) }),
      };
      searches.push(1);
      return query;
    },
  };
  const calls = [];
  const callAi = async (request) => {
    calls.push(request);
    const isCheck = request.responseSchema.required.includes("agrees");
    return { parsed: isCheck ? check(request) : choose(request) };
  };
  return { db, bucket, callAi, calls, searches };
}

const embed = async (texts) => texts.map(() => [1]);
const job = { jobId: "j", subject: "maths", year: 9 };
const fits = () => ({ choice: 2, reason: "fits", stem: "Find the length of the hypotenuse.", options: [], answer: "13 cm", workingOut: "$c^2 = 5^2 + 12^2$\\n$c = 13$" });
const agrees = () => ({ answer: "13 cm", agrees: true, note: "" });

describe("question bank fill: choosing slots", () => {
  it("offers every question or part that asks for a diagram, including multiple choice", () => {
    const parsed = worksheet(4);
    parsed.questions[1].parts = [{ label: "a", stem: "Find x.", marks: 1 }, { label: "b", stem: "Find y.", marks: 1 }];
    parsed.answers.splice(1, 1, { questionNumber: 2, partLabel: "a", answer: "1" }, { questionNumber: 2, partLabel: "b", answer: "2" });
    parsed.questions[2].type = "multiple-choice";
    parsed.questions[3].diagramType = "none";
    parsed.questions[3].parts = [{ label: "a", stem: "Find the area.", marks: 2, diagramType: "rectangle" }];
    parsed.answers[parsed.answers.length - 1].partLabel = "a";
    const { slots, ineligible } = bankSlots(parsed);
    assert.deepEqual(slots.map((s) => [s.number, s.kind, s.partLabel || null]), [[1, "question", null], [2, "whole", null], [3, "question", null], [4, "part", "a"]]);
    assert.equal(slots[1].answerRows.length, 2, "a question whose parts share its diagram takes all their answer rows");
    assert.deepEqual(ineligible, []);
  });

  it("covers topic booklets, matching answers by sub-topic and quiz section", () => {
    const question = (n) => ({ number: n, stem: `Q${n}`, type: "short-answer", options: null, marks: 2, diagram: null, diagramType: "cylinder", parts: null });
    const parsed = {
      topic: "Volume",
      subTopics: [{ title: "Prisms", practiceQuestions: [question(1)] }, { title: "Cylinders", practiceQuestions: [question(1)] }],
      endQuiz: { sections: [{ title: "Quiz", questions: [question(1)] }] },
      answers: {
        subTopicAnswers: [{ subTopicTitle: "Prisms", questionNumber: 1, partLabel: null, answer: "a" }, { subTopicTitle: "Cylinders", questionNumber: 1, partLabel: null, answer: "b" }],
        endQuizAnswers: [{ section: "Quiz", questionNumber: 1, partLabel: null, answer: "c" }],
      },
    };
    const { slots, ineligible } = bankSlots(parsed);
    assert.deepEqual(slots.map((s) => [s.group.value, s.answerRows[0].answer]), [["Prisms", "a"], ["Cylinders", "b"], ["Quiz", "c"]]);
    assert.deepEqual(ineligible, []);
  });

  it("keeps a sub-topic and a quiz section apart when they share a title", () => {
    const question = (n) => ({ number: n, stem: `Q${n}`, type: "short-answer", options: null, marks: 2, diagram: null, diagramType: "right-triangle", parts: null });
    const parsed = {
      subTopics: [{ title: "Finding the hypotenuse", practiceQuestions: [question(1)] }],
      endQuiz: { sections: [{ title: "Finding the hypotenuse", questions: [question(1)] }] },
      answers: {
        subTopicAnswers: [{ subTopicTitle: "Finding the hypotenuse", questionNumber: 1, partLabel: null, answer: "a" }],
        endQuizAnswers: [{ section: "Finding the hypotenuse", questionNumber: 1, partLabel: null, answer: "b" }],
      },
    };
    const { slots, ineligible } = bankSlots(parsed);
    assert.deepEqual(slots.map((s) => s.answerRows[0].answer), ["a", "b"]);
    assert.deepEqual(ineligible, []);
  });

  it("names the questions it cannot swap safely, and leaves bank diagrams alone", () => {
    const parsed = worksheet(3);
    parsed.answers.push({ questionNumber: 1, partLabel: null, answer: "again" });
    parsed.questions[2].diagram = { type: "source-image", storagePath: "a.png" };
    delete parsed.questions[2].diagramType;
    const { slots, ineligible } = bankSlots(parsed);
    assert.deepEqual(slots.map((s) => s.number), [2]);
    // RES-74: with the diagram it asked for, so the gaps page can group it.
    assert.deepEqual(ineligible, [{ questionNumber: 1, diagramType: "right-triangle", reason: "answer_row_unclear" }]);
  });

  it("notes what each slot needs before a swap replaces it (RES-74)", () => {
    const parsed = worksheet(2);
    parsed.questions[0].skill = "  finding the hypotenuse ";
    parsed.questions[1].parts = [{ label: "a", stem: "Find x.", marks: 1, diagram: null, diagramType: "circle", diagramRequired: true }];
    parsed.questions[1].skill = "angles in circles";
    parsed.questions[1].diagramType = "none";
    parsed.answers = [{ questionNumber: 1, partLabel: null, answer: "5" }, { questionNumber: 2, partLabel: "a", answer: "40" }];
    const { slots } = bankSlots(parsed);
    assert.deepEqual(slots.map((s) => s.need), [
      { skill: "finding the hypotenuse", diagramType: "right-triangle" },
      // A part takes its question's skill when it has none of its own.
      { skill: "angles in circles", diagramType: "circle" },
    ]);
  });

  // RES-109. A Year 9 paper with no answers had all 12 diagram questions
  // skipped as answer_row_unclear and every diagram drawn.
  it("offers slots in a resource made with no answers", () => {
    const question = (n) => ({ number: n, stem: `Q${n}`, type: "short-answer", options: null, marks: 2, diagram: null, diagramType: "right-triangle", parts: null });
    for (const answers of [[], { subTopicAnswers: [], endQuizAnswers: [] }]) {
      const parsed = { sections: [{ title: "A", questions: [question(1), question(2)] }], answers };
      const { slots, ineligible } = bankSlots(parsed);
      assert.deepEqual(slots.map((s) => s.number), [1, 2]);
      assert.ok(slots.every((s) => s.answers === null && s.answerRows.length === 0), "no answer rows are touched");
      assert.deepEqual(ineligible, []);
    }
  });

  it("asks for harder questions later in the resource", () => {
    assert.deepEqual([0, 3, 6].map((i) => difficultyAt(i, 9)), ["easy", "medium", "hard"]);
    assert.equal(difficultyAt(0, 2), null);
  });

  it("is always on for maths, whatever an older portal sent, and off for English", () => {
    assert.equal(questionBankModeFor({ subject: "maths" }), "first");
    assert.equal(questionBankModeFor({ subject: "maths", questionBank: "none" }), "first");
    assert.equal(questionBankModeFor({ subject: "english", questionBank: "mostly" }), "none");
  });
});

describe("question bank fill: swapping questions", () => {
  it("tries every diagram question and puts the textbook diagram and checked answer in place", async () => {
    const parsed = worksheet(10);
    const env = setup({ choose: fits, check: agrees });
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(result.slots, 10, "no cap");
    assert.equal(result.used.length, 10);
    const question = parsed.questions[1];
    assert.equal(question.stem, "Find the length of the hypotenuse.");
    assert.equal(question.diagram.type, "source-image");
    assert.equal(question.diagram.width, 300);
    assert.equal("diagramType" in question, false, "nothing is drawn for it");
    assert.match(question.diagram.questionBankId, /_2$/);
    assert.equal(parsed.answers[1].answer, "13 cm");
    assert.equal(parsed.answers[1].workingOut, "$c^2 = 5^2 + 12^2$\n$c = 13$");
    assert.equal(result.answerRows.length, 10);
    assert.equal(env.calls[0].userMessage.filter((block) => block.type === "image").length, 3, "the model sees every candidate");
    assert.ok(env.calls.every((call) => call.bestEffort && call.concurrent), "bank calls are best effort and may run side by side");
  });

  it("swaps in textbook diagrams for a resource made with no answers, without adding answers (RES-109)", async () => {
    const parsed = { ...worksheet(3), answers: [] };
    const env = setup({ choose: fits, check: agrees });
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(result.used.length, 3);
    assert.equal(parsed.questions[0].diagram.type, "source-image");
    assert.deepEqual(parsed.answers, []);
  });

  it("replaces a question whose parts share its diagram with one question and one answer", async () => {
    const parsed = worksheet(1);
    parsed.questions[0].marks = 3;
    parsed.questions[0].parts = [{ label: "a", stem: "Find x.", marks: 1 }, { label: "b", stem: "Find y.", marks: 2 }];
    parsed.answers = [{ questionNumber: 1, partLabel: "a", answer: "1", workingOut: "w", marks: 1 }, { questionNumber: 1, partLabel: "b", answer: "2", workingOut: "w", marks: 2 }];
    await applyQuestionBank({ job, parsed, ...setup({ choose: fits, check: agrees }), embed, logger: {} });
    assert.equal(parsed.questions[0].parts, null);
    assert.equal(parsed.questions[0].marks, 3);
    assert.deepEqual(parsed.answers.map((row) => [row.questionNumber, row.partLabel, row.answer, row.marks]), [[1, null, "13 cm", 3]], "the one answer carries the question's total marks");
  });

  it("gives a multiple-choice question textbook options", async () => {
    const parsed = worksheet(1);
    parsed.questions[0].type = "multiple-choice";
    parsed.questions[0].options = ["1", "2", "3", "4"];
    const choose = () => ({ ...fits(), options: ["12 cm", "13 cm", "14 cm", "17 cm"] });
    const env = setup({ choose, check: agrees });
    await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.deepEqual(parsed.questions[0].options, ["12 cm", "13 cm", "14 cm", "17 cm"]);
    assert.match(env.calls[0].userMessage.at(-1).text, /four options/);
    assert.match(env.calls[1].userMessage.at(-1).text, /Options: 12 cm \| 13 cm/);
  });

  it("keeps the generated question to be drawn when no candidate suits or the check disagrees on every crop", async () => {
    for (const { choose, check, reason } of [
      { choose: () => ({ choice: 0, reason: "none fit", stem: "", options: [], answer: "", workingOut: "" }), check: () => assert.fail("no check"), reason: "none_suitable" },
      { choose: () => ({ choice: 1, reason: "", stem: "Find x.", options: [], answer: "12", workingOut: "" }), check: () => ({ answer: "13", agrees: false, note: "x is 13" }), reason: "check_disagreed" },
    ]) {
      const parsed = worksheet(3);
      const before = JSON.stringify(parsed);
      const result = await applyQuestionBank({ job, parsed, ...setup({ choose, check }), embed, logger: {} });
      assert.equal(JSON.stringify(parsed), before);
      assert.equal(result.skipped[0].reason, reason);
      assert.equal(result.skipped[0].questionNumber, 1);
    }
  });

  // RES-82. In 19 of 20 rejected questions reviewed, the check was right and
  // the writer wrong; a fresh third solve repeated the writer's slips.
  it("offers a disagreeing check's own answer to a second check, and uses it only if that agrees", async () => {
    const parsed = worksheet(1);
    const checks = [];
    const solution = "$c^2 = 5^2 + 12^2 - 25$... so the side is 12 cm";
    const env = setup({
      choose: (request) => (request.responseSchema.required.join() === "answered,answer" ? { answered: true, answer: "12 cm" } : fits()),
      check: (request) => { checks.push(request); return checks.length === 1 ? { answer: solution, agrees: false, note: "arithmetic slip" } : { answer: "12 cm", agrees: true, note: "" }; },
    });
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(result.used.length, 1);
    assert.equal(parsed.answers[0].answer, "12 cm");
    assert.equal(parsed.answers[0].workingOut, solution, "the check's solution is the working");
    assert.equal(checks.length, 2, "no third solve");
    const final = env.calls.find((c) => c.responseSchema.required.join() === "answered,answer");
    assert.equal(final.userMessage.some((b) => b.type === "image"), false, "the final answer is read from the solution, text only");
    assert.match(final.userMessage.at(-1).text, /Do not change it/);
    const recheck = checks[1].userMessage.at(-1).text;
    assert.match(recheck, /Proposed answer: 12 cm$/);
    assert.doesNotMatch(recheck, /arithmetic slip|13 cm/, "the second check never sees the earlier answer or note, which the model refused");
    assert.equal(checks[1].effort, "medium", "high effort was refused by the model");
    assert.deepEqual(checks[0].responseSchema.required, ["answer", "agrees", "note"], "the check is not asked to set out its working, which the model refused");
  });

  it("draws the diagram when the check finds the question itself broken", async () => {
    const env = setup({
      choose: (request) => (request.responseSchema.required.join() === "answered,answer" ? { answered: false, answer: "No valid value exists: the conditions are inconsistent" } : { ...fits(), choice: 1 }),
      check: () => ({ answer: "The totals come to 46, never 40, so no value works.", agrees: false, note: "inconsistent" }),
    });
    const result = await applyQuestionBank({ job, parsed: worksheet(1), ...env, embed, logger: {} });
    assert.equal(result.used.length, 0);
    assert.equal(result.skipped[0].reason, "check_disagreed");
    const looks = env.calls.filter((c) => c.responseSchema.required.includes("choice")).length;
    assert.equal(env.calls.filter((c) => c.responseSchema.required.includes("agrees")).length, looks, "a broken question never reaches a second check: one check per crop tried");
  });

  it("draws the diagram when the second check disagrees too", async () => {
    let n = 0;
    const env = setup({ choose: (request) => (request.responseSchema.required.join() === "answered,answer" ? { answered: true, answer: "12 cm" } : { ...fits(), choice: 1 }), check: () => ({ answer: n++ === 0 ? "12 cm" : "11 cm", agrees: false, note: "no" }) });
    const result = await applyQuestionBank({ job, parsed: worksheet(1), ...env, embed, logger: {} });
    assert.equal(result.used.length, 0);
    assert.equal(result.skipped[0].reason, "check_disagreed");
  });

  it("searches on the question and its diagram before the resource's topic", async () => {
    const briefs = [];
    const env = setup({ choose: fits, check: agrees });
    await applyQuestionBank({ job, parsed: worksheet(1), ...env, embed: async (texts) => { briefs.push(...texts); return texts.map(() => [1]); }, logger: {} });
    assert.match(briefs[0], /^Find the hypotenuse of triangle 1\.\nDiagram: right-triangle\nTopic: Pythagoras/);
  });

  it("searches separately for a sub-topic and a quiz question that share a title and number", async () => {
    const question = () => ({ number: 1, stem: "Find the hypotenuse.", type: "short-answer", options: null, marks: 2, diagram: null, diagramType: "right-triangle", parts: null });
    const parsed = {
      topic: "Pythagoras",
      subTopics: [{ title: "Hypotenuse", practiceQuestions: [question()] }],
      endQuiz: { sections: [{ title: "Hypotenuse", questions: [question()] }] },
      answers: {
        subTopicAnswers: [{ subTopicTitle: "Hypotenuse", questionNumber: 1, partLabel: null, answer: "a" }],
        endQuizAnswers: [{ section: "Hypotenuse", questionNumber: 1, partLabel: null, answer: "b" }],
      },
    };
    const env = setup({ choose: fits, check: agrees });
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(env.searches.length, 4, "each slot runs its own two searches (nearest, and its diagram type); neither reuses the other's");
    const ids = result.used.map((u) => u.questionId);
    assert.equal(new Set(ids).size, 2, "never the same textbook question twice");
  });

  it("saves its searches, so a later worker does not search again", async () => {
    const bucket = memoryBucket();
    const first = setup({ choose: fits, check: agrees, bucket });
    await applyQuestionBank({ job, parsed: worksheet(4), ...first, embed, logger: {} });
    const searchesFirst = first.searches.length;
    assert.ok(searchesFirst >= 4);
    const second = setup({ choose: fits, check: agrees, bucket });
    const result = await applyQuestionBank({ job, parsed: worksheet(4), ...second, embed, logger: {} });
    assert.equal(second.searches.length, 0);
    assert.equal(result.used.length, 4);
  });

  it("leaves slots still running when its time is spent to be drawn", async () => {
    const parsed = worksheet(3);
    const env = setup({ choose: () => new Promise(() => {}), check: () => ({}) });
    const result = await applyQuestionBank({ job, parsed, ...env, embed, budgetMs: 20, logger: {} });
    assert.equal(result.used.length, 0);
    assert.ok(result.skipped.every((s) => s.reason === "out_of_time"));
  });

  it("does nothing for English", async () => {
    const result = await applyQuestionBank({ job: { subject: "english", year: 9 }, parsed: worksheet(3), db: {}, bucket: {}, callAi: () => assert.fail() });
    assert.deepEqual(result.used, []);
    assert.equal(result.mode, "none");
  });
});

describe("source images", () => {
  it("keep their bytes through a clone but never in stored JSON", () => {
    const image = png(10, 20);
    const resource = { questions: [{ diagram: { type: "source-image", image, width: 10, height: 20, storagePath: "a.png" } }] };
    const copy = cloneWithSourceImages(resource);
    assert.ok(Buffer.isBuffer(copy.questions[0].diagram.image));
    assert.notEqual(copy.questions[0].diagram, resource.questions[0].diagram);
    const stored = JSON.parse(JSON.stringify(resource, withoutSourceImageBytes));
    assert.equal(stored.questions[0].diagram.image, undefined);
    assert.equal(stored.questions[0].diagram.storagePath, "a.png");
    assert.deepEqual(pngSize(image), { width: 10, height: 20 });
  });

  it("are fetched from Storage when a stored resource is rebuilt", async () => {
    const resource = { questions: [{ diagram: { type: "source-image", width: 1, height: 1, storagePath: "a.png" } }, { diagram: { type: "source-image", width: 1, height: 1, storagePath: "a.png" } }] };
    const downloads = [];
    const fetched = await loadSourceImages(resource, { file: (path) => ({ download: async () => { downloads.push(path); return [png()]; } }) });
    assert.equal(fetched, 1);
    assert.deepEqual(downloads, ["a.png"]);
    assert.ok(Buffer.isBuffer(resource.questions[1].diagram.image));
  });
});

describe("question bank fill: stored records", () => {
  it("never records an undefined field, which Firestore rejects", async () => {
    const parsed = worksheet(3);
    const db = { collection: () => { throw new Error("search down"); } };
    const result = await applyQuestionBank({ job, parsed, db, bucket: memoryBucket(), callAi: async () => ({}), embed, logger: {} });
    const hasUndefined = (value) => value === undefined || (value && typeof value === "object" && !Buffer.isBuffer(value) && Object.values(value).some(hasUndefined));
    assert.ok(result.skipped.length);
    assert.equal(hasUndefined({ used: result.used, skipped: result.skipped }), false);
  });

  it("omits the detail of a slot that timed out", async () => {
    const parsed = worksheet(3);
    const db = { collection: () => { const q = { where: () => q, findNearest: () => ({ get: async () => ({ docs: [{ id: "a", data: () => ({ ...bankQuestion("a"), years: [9] }) }] }) }) }; return q; } };
    const result = await applyQuestionBank({ job, parsed, db, bucket: memoryBucket({ hangDownloads: true }), callAi: async () => ({}), embed, budgetMs: 30, logger: {} });
    assert.ok(result.skipped.some((s) => s.reason === "out_of_time" && !("detail" in s)));
  });
});

describe("question bank fill: time limits", () => {
  it("bounds a search that never returns by the step's budget", async () => {
    const parsed = worksheet(3);
    const db = { collection: () => { const q = { where: () => q, findNearest: () => ({ get: () => new Promise(() => {}) }) }; return q; } };
    const started = Date.now();
    const result = await applyQuestionBank({ job, parsed, db, bucket: memoryBucket(), callAi: async () => ({}), embed, budgetMs: 50, logger: {} });
    assert.ok(Date.now() - started < 1000, "returns within the budget");
    assert.equal(result.used.length, 0);
    assert.ok(result.skipped.every((s) => /timed out|out_of_time/.test(s.reason)));
    assert.equal(JSON.stringify(parsed), JSON.stringify(worksheet(3)), "every generated question stays");
  });
});

// RES-76.
describe("question bank fill: year and difficulty", () => {
  it("takes the generator's difficulty, then the parent's, and position only as a fallback", () => {
    assert.equal(slotDifficulty({ owner: { difficulty: "hard" } }, 0, 9), "hard");
    assert.equal(slotDifficulty({ owner: {}, parent: { difficulty: "easy" } }, 8, 9), "easy");
    assert.equal(slotDifficulty({ owner: { difficulty: "brutal" } }, 8, 9), "hard", "an unknown label falls back to position");
  });

  it("puts year and difficulty on one scale, the student's year either side", () => {
    assert.equal(levelGap({ years: [9], difficulty: "easy" }, 8, "hard"), 0, "Year 9 easy sits level with Year 8 hard");
    assert.equal(levelGap({ years: [8], difficulty: "hard" }, 8, "hard"), 0);
    assert.equal(levelGap({ years: [7], difficulty: "medium" }, 8, "hard"), 1.5);
    assert.equal(levelGap({ years: [10], difficulty: "easy" }, 8, "easy"), Infinity, "two years out is never offered");
    assert.equal(levelGap({ years: [9, 10] }, 9, "medium"), 0, "a multi-year question counts at the student's year, untagged as medium");
  });

  it("ranks by level in half-step bands, by wording within a band, and drops anything a step away", () => {
    const ranked = rankByLevel([
      { id: "near-wording-wrong-level", years: [8], difficulty: "easy" },
      { id: "level", years: [9], difficulty: "easy" },
      { id: "half-step", years: [8], difficulty: "medium" },
      { id: "too-far", years: [7], difficulty: "easy" },
      { id: "level-later", years: [8], difficulty: "hard" },
    ], 8, "hard");
    assert.deepEqual(ranked.map((q) => q.id), ["level", "level-later", "half-step", "near-wording-wrong-level"]);
  });

  it("searches the years either side and tells the model the brief, the difficulty and each candidate's year", async () => {
    const env = setup({ choose: fits, check: agrees });
    const parsed = worksheet(1);
    parsed.questions[0].difficulty = "hard";
    await applyQuestionBank({ job: { ...job, customPrompt: "A tough revision paper for a selective school test" }, parsed, ...env, embed, logger: {} });
    const prompt = env.calls[0].userMessage.at(-1).text;
    assert.match(prompt, /The tutor asked for: "A tough revision paper/);
    assert.match(prompt, /hard for a Year 9 student/);
    assert.match(prompt, /Printed for: Year 9/);
    assert.match(prompt, /taught by Year 9/);
    assert.match(prompt, /approach to "original"/);
  });

  it("records the model's choice of restating or adapting, not a fixed schedule (RES-76)", async () => {
    const env = setup({ choose: () => ({ ...fits(), approach: "adapted" }), check: agrees });
    const result = await applyQuestionBank({ job, parsed: worksheet(3), ...env, embed, logger: {} });
    assert.ok(result.used.length > 0);
    assert.ok(result.used.every((u) => u.kind === "new"));
    assert.ok(result.used.every((u) => u.questionYear === 9 && typeof u.difficulty === "string"));
  });
});

// RES-80. The generated question only sets the slot's skill, difficulty and
// marks; the textbook diagram decides the question.
describe("question bank fill: diagram first", () => {
  // Every search returns the same crops, best first, as a real bank does for
  // several questions on one skill.
  function sharedBank({ choose, check = agrees, crops = 6, refuse = 0 }) {
    const searches = [];
    const db = {
      collection: () => {
        const query = {
          where: (...args) => { searches.at(-1).where.push(args); return query; },
          findNearest: () => ({ get: async () => ({ docs: Array.from({ length: crops }, (_, i) => {
            const q = bankQuestion(`crop${i + 1}`);
            return { id: q.id, data: () => ({ ...q, years: [9], distance: 0.1 + i / 100 }) };
          }) }) }),
        };
        searches.push({ where: [] });
        return query;
      },
    };
    const calls = [];
    let refusals = refuse;
    const callAi = async (request) => {
      calls.push(request);
      if (request.responseSchema.required.includes("choice") && refusals > 0) {
        refusals -= 1;
        throw Object.assign(new Error("AI declined to generate this resource (reasoning_extraction)."), { refusal: true });
      }
      return { parsed: request.responseSchema.required.includes("agrees") ? check(request) : choose(request) };
    };
    return { db, bucket: memoryBucket(), callAi, calls, searches };
  }
  const shownIds = (request) => [...request.userMessage.at(-1).text.matchAll(/^Candidate \d+ \(image \d+\): .*$/gm)].length;
  const pickFirst = () => ({ ...fits(), choice: 1 });

  // RES-115: every crop is checked against its final question text before use.
  function withFitCheck(env, verdicts) {
    let n = 0;
    const inner = env.callAi;
    const fitCalls = [];
    env.callAi = async (request) => {
      if (request.responseSchema.required.includes("fits")) {
        fitCalls.push(request);
        const v = verdicts[Math.min(n++, verdicts.length - 1)];
        if (v instanceof Error) throw v;
        return { parsed: v };
      }
      return inner(request);
    };
    return fitCalls;
  }
  const unfit = { fits: false, problems: ["labels_differ", "value_missing"], note: "The question asks for b; the diagram labels the side y and gives one length." };
  const fine = { fits: true, problems: [], note: "" };

  it("swaps a crop that doesn't fit its question for the next one (RES-115)", async () => {
    const env = sharedBank({ choose: pickFirst });
    const fitCalls = withFitCheck(env, [unfit, fine]);
    const parsed = worksheet(1);
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(fitCalls.length, 2);
    assert.match(fitCalls[0].userMessage.at(-1).text, /Question: Find the length of the hypotenuse\./);
    assert.equal(fitCalls[0].userMessage[0].type, "image");
    assert.equal(result.used.length, 1);
    assert.equal(result.used[0].questionId, "crop2", "the unfit crop1 was ruled out");
  });

  it("keeps the drawn question when no crop fits (RES-115)", async () => {
    const env = sharedBank({ choose: pickFirst, crops: 2 });
    withFitCheck(env, [unfit]);
    const parsed = worksheet(1);
    const before = JSON.stringify(parsed.questions[0]);
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(result.used.length, 0);
    assert.equal(result.skipped[0].reason, "crop_unfit");
    assert.match(result.skipped[0].detail, /labels_differ, value_missing/);
    assert.equal(JSON.stringify(parsed.questions[0]), before);
  });

  it("uses the crop when the fit check itself fails (RES-115)", async () => {
    const env = sharedBank({ choose: pickFirst });
    withFitCheck(env, [new Error("provider down")]);
    const result = await applyQuestionBank({ job, parsed: worksheet(1), ...env, embed, logger: {} });
    assert.equal(result.used.length, 1);
    assert.equal(result.used[0].questionId, "crop1");
  });

  it("searches on the skill and diagram type, and writes the question from the diagram, not the generated one", async () => {
    const parsed = worksheet(1);
    parsed.questions[0].skill = "lengths in right-angled triangles";
    const briefs = [];
    const env = sharedBank({ choose: pickFirst });
    await applyQuestionBank({ job, parsed, ...env, embed: async (texts) => { briefs.push(...texts); return texts.map(() => [1]); }, logger: {} });
    assert.match(briefs[0], /^lengths in right-angled triangles\nDiagram: right-triangle\nTopic: Pythagoras/);
    const prompt = env.calls[0].userMessage.at(-1).text;
    assert.match(prompt, /needs a question testing lengths in right-angled triangles/);
    assert.doesNotMatch(prompt, /Find the hypotenuse of triangle 1/, "the generated question is not a target to match");
    assert.doesNotMatch(prompt, /near miss is worse/, "a crop no longer has to test the generated question's exact skill");
    assert.match(prompt, /never to a table, row or other question/);
  });

  it("takes a part's skill from its question when the part has none", async () => {
    const parsed = worksheet(1);
    parsed.questions[0].diagramType = "none";
    parsed.questions[0].skill = "area of composite shapes";
    parsed.questions[0].parts = [{ label: "a", stem: "Find the area.", marks: 2, diagramType: "L-shape" }];
    parsed.answers[0].partLabel = "a";
    const env = sharedBank({ choose: pickFirst });
    await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.match(env.calls[0].userMessage.at(-1).text, /testing area of composite shapes/);
  });

  it("falls back to the generated question for a question written without a skill", async () => {
    const env = sharedBank({ choose: pickFirst });
    await applyQuestionBank({ job, parsed: worksheet(1), ...env, embed, logger: {} });
    assert.match(env.calls[0].userMessage.at(-1).text, /The question it replaces:\nFind the hypotenuse of triangle 1\./);
  });

  it("holds nothing back in the search, so the last slots are not left with the weakest crops", async () => {
    const env = sharedBank({ choose: pickFirst });
    await applyQuestionBank({ job, parsed: worksheet(3), ...env, embed, logger: {} });
    assert.equal(env.searches.length, 6, "two searches a slot: nearest, and its diagram type");
    assert.ok(env.searches.every((s) => !s.where.some(([field]) => field === "__name__")), "no search excludes another slot's crops");
  });

  it("fills the hardest slots first and never uses a crop twice", async () => {
    const parsed = worksheet(3);
    parsed.questions[0].difficulty = "easy";
    parsed.questions[1].difficulty = "medium";
    parsed.questions[2].difficulty = "hard";
    const env = sharedBank({ choose: pickFirst });
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    const byNumber = Object.fromEntries(result.used.map((u) => [u.questionNumber, u.questionId]));
    assert.equal(byNumber[3], "crop1", "the hard slot gets the best crop");
    assert.equal(new Set(Object.values(byNumber)).size, 3);
    assert.equal(result.used.length, 3, "a slot that lost its crop to a harder one tries again with the rest");
  });

  it("frees a crop a slot looked at but did not keep", async () => {
    const parsed = worksheet(5);
    // The hardest slot looks at crops 1-4 first and keeps none; the others
    // can still use all of them, and it takes the one crop it has not seen.
    let first = true;
    const env = sharedBank({ choose: () => {
      if (first) { first = false; return { choice: 0, reason: "none fit", stem: "", options: [], answer: "", workingOut: "" }; }
      return pickFirst();
    }, crops: 5 });
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(result.used.length, 5, "the slot that found none suitable looked again and took the fifth crop");
    assert.ok(result.used.some((u) => u.questionId === "crop1"), "a crop the first slot passed over was used");
    assert.ok(env.calls.filter((c) => c.responseSchema.required.includes("choice")).every((c) => shownIds(c) >= 1));
  });

  it("never uses two parts of one textbook question", async () => {
    const env = sharedBank({ choose: pickFirst, crops: 4 });
    // crop1 and crop2 are parts a and b of one printed question; crop3 and crop4 are others.
    const db = env.db;
    env.db = { collection: () => {
      const query = db.collection();
      const nearest = query.findNearest;
      query.findNearest = (...args) => ({ get: async () => {
        const snap = await nearest(...args).get();
        return { docs: snap.docs.map((doc, i) => ({ id: doc.id, data: () => ({ ...doc.data(), sourcePath: "Maths/Year 9/Book.pdf", label: ["Exercise 8G Q4a", "Exercise 8G Q4d", "Q5", "Q6"][i] }) })) };
      } });
      return query;
    } };
    const result = await applyQuestionBank({ job, parsed: worksheet(2), ...env, embed, logger: {} });
    assert.deepEqual(result.used.map((u) => u.questionId).sort(), ["crop1", "crop3"]);
  });

  it("records what each slot needed and where it sits in the bank, used or drawn (RES-74)", async () => {
    let first = true;
    const env = sharedBank({ choose: () => {
      if (first) { first = false; return { choice: 0, reason: "none fit", stem: "", options: [], answer: "", workingOut: "" }; }
      return pickFirst();
    }, crops: 4 });
    // The bank tags every question with its diagram type and skill.
    const db = env.db;
    env.db = { collection: () => {
      const query = db.collection();
      const nearest = query.findNearest;
      query.findNearest = (...args) => ({ get: async () => {
        const snap = await nearest(...args).get();
        return { docs: snap.docs.map((doc) => ({ id: doc.id, data: () => ({ ...doc.data(), diagramType: "right_triangle", skill: "find_hypotenuse" }) })) };
      } });
      return query;
    } };
    const parsed = worksheet(2);
    parsed.questions.forEach((question) => { question.skill = "finding the hypotenuse"; });
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(result.used.length, 1);
    assert.equal(result.skipped.length, 1);
    const need = { skill: "finding the hypotenuse", diagramType: "right-triangle", bankDiagramType: "right_triangle", bankSkill: "find_hypotenuse" };
    for (const entry of [result.used[0], result.skipped[0]]) {
      assert.deepEqual(Object.fromEntries(Object.keys(need).map((key) => [key, entry[key]])), need);
    }
    assert.equal(result.skipped[0].reason, "none_suitable");
    // The swap still clears the question's own request for a drawn diagram.
    assert.ok(parsed.questions.some((question) => question.diagram?.type === "source-image" && !("diagramType" in question)));
  });

  // RES-136. A resource needs a kind of diagram, not a particular one.
  describe("any diagram of the right kind (RES-136)", () => {
    const none = () => ({ choice: 0, reason: "none fit", tutorSpecified: false, stem: "", options: [], answer: "", workingOut: "" });
    const chooseCalls = (env) => env.calls.filter((c) => c.responseSchema.required.includes("choice"));
    const shown = (request) => [...request.userMessage.at(-1).text.matchAll(/^Candidate \d+ \(image \d+\): Maths\/Year 9\/(\w+)\.pdf/gm)].map((m) => m[1]);

    // A bank whose nearest-in-wording search and diagram-type search return
    // different crops, as they do when the wording is far from the diagram.
    function typedBank({ choose, check = agrees, nearest = 2, ofType = 6, typeError = false }) {
      const searches = [];
      const docs = (prefix, count, type) => Array.from({ length: count }, (_, i) => {
        const q = bankQuestion(`${prefix}${i + 1}`);
        return { id: q.id, data: () => ({ ...q, years: [9], distance: 0.1 + i / 100, diagramType: type, skill: "sketch_from_equation" }) };
      });
      const db = { collection: () => {
        const search = { where: [] };
        searches.push(search);
        const query = {
          where: (...args) => { search.where.push(args); return query; },
          findNearest: (options) => ({ get: async () => {
            search.nearest = options.limit;
            const typed = search.where.some(([field]) => field === "diagramType");
            if (typed && typeError) throw new Error("index missing");
            return { docs: typed ? docs("type", ofType, "parabola") : docs("near", nearest, "other_curve") };
          } }),
        };
        return query;
      } };
      const calls = [];
      const callAi = async (request) => {
        calls.push(request);
        if (request.responseSchema.required.includes("fits")) return { parsed: { fits: true, problems: [], note: "" } };
        return { parsed: request.responseSchema.required.includes("agrees") ? check(request) : choose(request) };
      };
      return { db, bucket: memoryBucket(), callAi, calls, searches };
    }
    // The tutor's example: a graph of y = x² + 2x + 3 the bank does not have.
    function parabolaSheet() {
      const parsed = worksheet(1);
      Object.assign(parsed.questions[0], { stem: "The graph shows y = x² + 2x + 3. Find its vertex.", diagramType: "function-plot", skill: "features of a parabola from its graph" });
      parsed.topic = "Quadratics";
      return parsed;
    }

    it("searches the bank for the slot's diagram type as well as its wording", async () => {
      const env = typedBank({ choose: pickFirst });
      await applyQuestionBank({ job, parsed: parabolaSheet(), ...env, embed, logger: {} });
      assert.equal(env.searches.length, 2);
      assert.deepEqual(env.searches.map((s) => s.where.filter(([field]) => field === "diagramType").map(([, , value]) => value)), [[], ["parabola"]]);
    });

    // RES-138: when the nearest questions are already of the slot's type,
    // both searches used to return the same sixteen.
    it("reads further down the ranking in the diagram-type search than in the wording search", async () => {
      const env = typedBank({ choose: pickFirst });
      await applyQuestionBank({ job, parsed: parabolaSheet(), ...env, embed, logger: {} });
      assert.deepEqual(env.searches.map((s) => s.nearest), [320, 480]);
    });

    it("tells the writer not to ask for what the diagram prints, and to use its letters (RES-138)", async () => {
      const env = typedBank({ choose: pickFirst });
      await applyQuestionBank({ job, parsed: parabolaSheet(), ...env, embed, logger: {} });
      const prompt = chooseCalls(env)[0].userMessage.at(-1).text;
      assert.match(prompt, /must use the diagram's own letters and axis names/);
      assert.match(prompt, /must not ask for anything the diagram prints \(if the coordinates of an intersection or the size of an angle are printed, ask for something else the diagram supports\), nor ask the student to draw something already drawn/);
    });

    it("embeds a slot's brief once for both searches", async () => {
      const briefs = [];
      const env = typedBank({ choose: pickFirst });
      await applyQuestionBank({ job, parsed: parabolaSheet(), ...env, embed: async (texts) => { briefs.push(...texts); return texts.map(() => [1]); }, logger: {} });
      assert.equal(briefs.length, 1);
    });

    it("swaps a specific graph the bank lacks for another parabola, with the question rewritten to fit it", async () => {
      // The nearest crops are other curves and do not suit; a bank parabola does.
      let look = 0;
      const env = typedBank({ choose: () => (look++ === 0 ? none() : { ...fits(), choice: 1, approach: "adapted", stem: "Find the vertex of the parabola shown.", answer: "(1, -4)" }) });
      const parsed = parabolaSheet();
      const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
      const [first, second] = chooseCalls(env);
      assert.deepEqual(shown(first), ["near1", "near2", "type1", "type2"], "the nearest crops lead, then the slot's diagram type");
      assert.deepEqual(shown(second), ["type3", "type4", "type5", "type6"], "the second look shows only crops the slot has not seen");
      assert.equal(result.skipped.length, 0);
      assert.deepEqual({ ...result.used[0] }, { questionNumber: 1, skill: "features of a parabola from its graph", diagramType: "function-plot", bankDiagramType: "parabola", bankSkill: "sketch_from_equation", questionId: "type3", kind: "new", questionYear: 9, match: "type", looks: 2, skillRelaxed: true });
      assert.doesNotMatch(first.userMessage.at(-1).text, /closest skill/);
      assert.match(second.userMessage.at(-1).text, /could not carry a question on exactly "features of a parabola from its graph"\. If none of these can either, write the question on the closest skill within the resource's topic/);
      assert.match(second.userMessage.at(-1).text, /must stay on the resource's topic:/);
      assert.equal(parsed.questions[0].stem, "Find the vertex of the parabola shown.");
      assert.equal(parsed.questions[0].diagram.type, "source-image");
      assert.equal(parsed.answers[0].answer, "(1, -4)");
    });

    it("tells the model any diagram of the right kind will do", async () => {
      const env = typedBank({ choose: pickFirst });
      await applyQuestionBank({ job: { ...job, customPrompt: "Quadratics revision" }, parsed: parabolaSheet(), ...env, embed, logger: {} });
      const prompt = chooseCalls(env)[0].userMessage.at(-1).text;
      assert.match(prompt, /needs this kind of diagram, not a particular one/);
      assert.match(prompt, /the question is written to fit it/);
      assert.ok(chooseCalls(env)[0].responseSchema.required.includes("tutorSpecified"));
      assert.doesNotMatch(prompt, /one exception/, "a request that names nothing exact is not asked about one");
    });

    it("ignores a claim that the tutor named the diagram when the request names nothing exact", async () => {
      // Live test, 2026-12-01: "questions featuring circles" was read as naming a diagram.
      let look = 0;
      const env = typedBank({ choose: () => (look++ === 0 ? { ...none(), tutorSpecified: true } : pickFirst()) });
      const result = await applyQuestionBank({ job: { ...job, customPrompt: "Give me questions with relationships and angles, featuring circles" }, parsed: parabolaSheet(), ...env, embed, logger: {} });
      assert.equal(result.used.length, 1, "the slot looked again and was filled");
      assert.equal(result.skipped.length, 0);
    });

    it("knows a request that names an exact function or measurement", () => {
      for (const text of ["Graph y = x² + 2x + 3 and ask for its vertex", "f(x) = 2x - 1", "Graph y = |x - 2|", "Graph y = √(x - 2)", "Draw x² + y² = 25", "y=-x+4", "a rectangle 3 cm by 4 cm", "a 40° angle at the centre"]) assert.equal(tutorNamesExactDiagram(text), true, text);
      for (const text of ["Give me questions with relationships and angles, featuring circles", "Quadratics revision, 20 questions", "Year 9 trigonometry", "", null]) assert.equal(tutorNamesExactDiagram(text), false, String(text));
    });

    it("draws a diagram the tutor's request names exactly, without trying other crops", async () => {
      const env = typedBank({ choose: () => ({ ...none(), tutorSpecified: true, reason: "The tutor asked for y = x² + 2x + 3; no candidate shows it." }) });
      const parsed = parabolaSheet();
      const before = JSON.stringify(parsed);
      const result = await applyQuestionBank({ job: { ...job, customPrompt: "Graph y = x² + 2x + 3 and ask for its vertex" }, parsed, ...env, embed, logger: {} });
      assert.equal(chooseCalls(env).length, 1);
      assert.equal(result.skipped[0].reason, "tutor_specified");
      assert.equal(JSON.stringify(parsed), before);
    });

    it("tries the next crop when the answer check disagrees", async () => {
      let checks = 0;
      const env = typedBank({ choose: (request) => (request.responseSchema.required.join() === "answered,answer" ? { answered: false, answer: "" } : pickFirst()), check: () => (checks++ === 0 ? { answer: "", agrees: false, note: "x is 13" } : agrees()) });
      const result = await applyQuestionBank({ job, parsed: parabolaSheet(), ...env, embed, logger: {} });
      assert.equal(result.used.length, 1);
      assert.equal(result.used[0].questionId, "near2", "the crop whose answer was not confirmed is ruled out");
      assert.equal(result.used[0].looks, 2);
    });

    it("stops after four looks and leaves the diagram to be drawn", async () => {
      const env = typedBank({ choose: none, nearest: 8, ofType: 8 });
      const result = await applyQuestionBank({ job, parsed: parabolaSheet(), ...env, embed, logger: {} });
      assert.equal(chooseCalls(env).length, 4);
      assert.deepEqual(chooseCalls(env).map((c) => shown(c).length), [4, 4, 4, 4]);
      assert.equal(new Set(chooseCalls(env).flatMap(shown)).size, 16, "no crop is shown twice");
      assert.equal(result.skipped[0].reason, "none_suitable");
      assert.equal(result.skipped[0].looks, 4);
    });

    it("searches each of a slot's bank categories on its own and merges them nearest first", async () => {
      const parsed = parabolaSheet();
      parsed.questions[0].skill = "equations of tangents to polynomial curves";
      const env = typedBank({ choose: pickFirst });
      await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
      assert.deepEqual(env.searches.map((s) => s.where.filter(([field]) => field === "diagramType").map(([, , value]) => value)), [[], ["calculus_graph"], ["parabola"], ["other_curve"]]);
      assert.deepEqual(shown(chooseCalls(env)[0]), ["near1", "near2", "type1", "type2"], "a crop two categories return is offered once");
    });

    it("carries on with the nearest crops when the diagram-type search fails", async () => {
      const env = typedBank({ choose: pickFirst, typeError: true });
      const result = await applyQuestionBank({ job, parsed: parabolaSheet(), ...env, embed, logger: {} });
      assert.equal(result.used[0].questionId, "near1");
      assert.equal(result.used[0].match, undefined);
    });

    it("maps each drawn diagram to the bank categories that hold its kind", () => {
      assert.deepEqual(bankTypesFor("function-plot", "sketching parabolas"), ["parabola"]);
      assert.deepEqual(bankTypesFor("coordinate-plane", "sketching square functions"), ["parabola"], "a graph asked for as a number plane");
      assert.deepEqual(bankTypesFor("function-plot", "equations of tangents to polynomial curves"), ["calculus_graph", "parabola", "other_curve"]);
      assert.deepEqual(bankTypesFor("function-plot", "gradient and y-intercept of a line"), ["straight_line"]);
      assert.deepEqual(bankTypesFor("function-plot", "graphs of sin x"), ["trig_graph"]);
      assert.deepEqual(bankTypesFor("coordinate-plane", "graphing linear inequalities"), ["region_inequality"]);
      assert.deepEqual(bankTypesFor("function-plot", "exponential growth"), ["other_curve", "parabola", "straight_line"]);
      assert.deepEqual(bankTypesFor("coordinate-plane", "coordinates and directions on grid maps"), ["number_plane", "straight_line"]);
      assert.deepEqual(bankTypesFor("function-plot", "recognising systems with no solution", "Simultaneous equations"), ["straight_line"], "the topic decides when the skill does not say");
      assert.deepEqual(bankTypesFor("function-plot", "sketching parabolas", "Simultaneous equations"), ["parabola"], "the skill comes first");
      assert.deepEqual(bankTypesFor("circle", "angles in semicircles and triangles"), ["circle_geometry"]);
      assert.deepEqual(bankTypesFor("circle", "area of a circle"), ["shape_2d"]);
      assert.deepEqual(bankTypesFor("cylinder", "volume"), ["solid_3d"]);
      assert.deepEqual(bankTypesFor("right-triangle", ""), ["right_triangle"]);
      assert.deepEqual(bankTypesFor("number-line", "ordering fractions"), [], "no bank category: only the wording search runs");
      assert.deepEqual(bankTypesFor("", "anything"), []);
    });
  });

  it("retries a refused call once, then looks at other crops, and draws only when every look is refused", async () => {
    const once = sharedBank({ choose: pickFirst, refuse: 1 });
    const filled = await applyQuestionBank({ job, parsed: worksheet(1), ...once, embed, logger: {} });
    assert.equal(filled.used.length, 1, "the second attempt goes through");
    assert.equal(filled.used[0].looks, undefined);
    // RES-138: two refusals cost the look, not the slot.
    const twice = sharedBank({ choose: pickFirst, refuse: 2, crops: 8 });
    const second = await applyQuestionBank({ job, parsed: worksheet(1), ...twice, embed, logger: {} });
    assert.equal(second.used.length, 1);
    assert.equal(second.used[0].questionId, "crop5", "the second look shows crops the refused look did not");
    assert.equal(second.used[0].looks, 2);
    const always = sharedBank({ choose: pickFirst, refuse: 99, crops: 8 });
    const drawn = await applyQuestionBank({ job, parsed: worksheet(1), ...always, embed, logger: {} });
    assert.equal(drawn.used.length, 0);
    assert.match(drawn.skipped[0].reason, /^failed: AI declined/);
  });

  it("asks the generator for a broad skill on every maths question", () => {
    const { buildResponseSchema } = require("../../src/resources/responseSchema");
    const { buildSystemPrompt } = require("../../src/resources/promptBuilder");
    const schema = buildResponseSchema("worksheet", { subject: "maths", answerMode: "answers" });
    assert.equal(schema.properties.questions.items.properties.skill.type, "string");
    assert.ok(schema.properties.questions.items.required.includes("skill"));
    const english = buildResponseSchema("worksheet", { subject: "english", answerMode: "answers" });
    assert.equal(english.properties.questions.items.properties.skill, undefined);
    assert.match(buildSystemPrompt("worksheet", { year: 9, subject: "maths", answerMode: "answers" }), /set "skill" on the same question or part to the broad skill/);
  });
});

// RES-63. A textbook question with the book's own answer is settled against it:
// one solve, then a second if needed; the solves win only when they agree with
// each other, and every disagreement is flagged for an admin.
describe("question bank fill: the book's answer", () => {
  function bookSetup({ first, second }) {
    const flags = [];
    const calls = [];
    const db = {
      collection: (name) => {
        if (name === "questionBankFlags") return { doc: () => ({ id: "flag" }) };
        const query = {
          where: () => query,
          doc: (id) => ({ id }),
          findNearest: () => ({ get: async () => ({ docs: [1, 2].map((n) => {
            const q = { ...bankQuestion(`b${n}`), bookAnswer: { answer: "13 cm" } };
            return { id: q.id, data: () => ({ ...q, years: [9], distance: 0.2 }) };
          }) }) }),
        };
        return query;
      },
      batch: () => ({ set: (_ref, data) => flags.push(data), update: () => {}, commit: async () => {} }),
    };
    let chooseCalls = 0;
    const callAi = async (request) => {
      calls.push(request);
      const fields = request.responseSchema.required.join();
      // `first` may list one answer per crop tried, in order (RES-114).
      if (fields.includes("choice")) {
        const answer = Array.isArray(first) ? first[Math.min(chooseCalls++, first.length - 1)] : first;
        return { parsed: { choice: 1, reason: "fits", stem: "Find x.", options: [], answer, workingOut: "first working" } };
      }
      if (fields === "answer,workingOut") return { parsed: { answer: second, workingOut: "second working" } };
      if (fields === "same") return { parsed: { same: false } };
      throw new Error("no plain check when the book has the answer");
    };
    return { env: { db, bucket: memoryBucket(), callAi }, flags, calls };
  }

  for (const { name, first, second, answer, working, source, flagged } of [
    { name: "first solve agrees with the book", first: "13 cm", second: null, answer: "13 cm", working: "first working", source: "book", flagged: false },
    { name: "second solve agrees with the book", first: "12 cm", second: "13", answer: "13 cm", working: "second working", source: "book", flagged: false },
    { name: "the two solves agree against the book", first: "12 cm", second: "12", answer: "12 cm", working: "first working", source: "solves", flagged: true },
  ]) {
    it(name, async () => {
      const { env, flags } = bookSetup({ first, second });
      const parsed = worksheet(1);
      const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
      assert.equal(result.used.length, 1);
      assert.equal(result.used[0].answerSource, source);
      assert.equal(result.used[0].kind, "original", "a candidate with a book answer is restated, never a new question");
      assert.equal(parsed.answers[0].answer, answer);
      if (working instanceof RegExp) assert.match(parsed.answers[0].workingOut, working); else assert.equal(parsed.answers[0].workingOut, working);
      assert.equal(flags.length, flagged ? 1 : 0);
      if (flagged) assert.equal(flags[0].reason, "answer");
    });
  }

  // RES-114: when the book and both solves disagree, nothing unconfirmed is
  // printed. The slot tries the next crop, and keeps the drawn question if no
  // crop can be confirmed. Every crop ruled out is flagged for review.
  it("all three disagree: tries the next crop and uses it when it checks out", async () => {
    const { env, flags } = bookSetup({ first: ["12 cm", "13 cm"], second: "11 cm" });
    const parsed = worksheet(1);
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(result.used.length, 1);
    assert.equal(result.used[0].questionId, "b2");
    assert.equal(result.used[0].answerSource, "book");
    assert.equal(parsed.answers[0].answer, "13 cm");
    assert.doesNotMatch(JSON.stringify(parsed), /Not confirmed|not confirmed|Check before use/);
    assert.equal(flags.length, 1, "the ruled-out crop is flagged");
  });

  it("all three disagree on every crop: keeps the drawn question and prints no note", async () => {
    const { env, flags } = bookSetup({ first: "12 cm", second: "11 cm" });
    const parsed = worksheet(1);
    const before = JSON.stringify(parsed.answers);
    const result = await applyQuestionBank({ job, parsed, ...env, embed, logger: {} });
    assert.equal(result.used.length, 0);
    assert.equal(result.skipped[0].reason, "answer_unconfirmed");
    assert.match(result.skipped[0].detail, /all disagree/);
    assert.equal(JSON.stringify(parsed.answers), before, "the generator's own question and answer stay");
    assert.doesNotMatch(JSON.stringify(parsed), /Not confirmed|not confirmed|Check before use/);
    assert.equal(flags.length, 2, "both ruled-out crops are flagged");
    assert.ok(flags.every((f) => f.reason === "answer"));
  });
});

// RES-137. The answer is checked; the working printed under it was not.
describe("question bank fill: the worked solution (RES-137)", () => {
  const { answerRefersElsewhere, readWorking, workingLooksUnsettled } = require("../../src/resources/questionBankWorking");
  // The working the 1 December live test printed under a correct 90°.
  const MUDDLED = "Join DB. Angle ABD is the angle in a semicircle on diameter AD, so $\\angle ABD = 90^\\circ$.\nSo $\\alpha + \\beta - \\gamma = 90^\\circ$.\nTherefore $\\alpha + \\beta + \\gamma = 90^\\circ + 2\\gamma$, which is not a fixed value, so check the segment used.\nCorrect step: C and D are on the same side of AB.\nHence the value is $90^\\circ + 2\\gamma$.";
  const CLEAN = "Angle ABD is an angle in a semicircle, so it is $90^\\circ$.\n$\\alpha + \\beta + \\gamma = 90^\\circ$";

  // One bank with three crops; each kind of call is answered by its own handler.
  function bank(handlers) {
    const db = { collection: () => {
      const query = { where: () => query, findNearest: () => ({ get: async () => ({ docs: [1, 2, 3].map((n) => {
        const q = { ...bankQuestion(`crop${n}`), ...(handlers.bookAnswer ? { bookAnswer: { answer: handlers.bookAnswer } } : {}) };
        return { id: q.id, data: () => ({ ...q, years: [9], distance: 0.1 + n / 100 }) };
      }) }) }) };
      return query;
    } };
    const calls = [];
    const kindOf = (request) => {
      const required = request.responseSchema.required;
      if (required.includes("choice")) return "choose";
      if (required.includes("agrees")) return "check";
      if (required.includes("fits")) return "fit";
      if (required.includes("ok")) return "working";
      if (required.includes("answered")) return "final";
      if (required.includes("same")) return "same";
      return "resolve";
    };
    const defaults = {
      choose: () => ({ choice: 1, reason: "", tutorSpecified: false, approach: "adapted", stem: "Find the value of $\\alpha + \\beta + \\gamma$.", options: [], answer: "$90^\\circ$", workingOut: CLEAN }),
      check: () => ({ answer: "The angle in a semicircle is $90^\\circ$, so the sum is $90^\\circ$.", agrees: true, note: "" }),
      fit: () => ({ fits: true, problems: [], note: "" }),
      working: () => ({ ok: true, problems: [], note: "" }),
      final: () => ({ answered: true, answer: "$90^\\circ$" }),
      same: () => ({ same: true }),
      resolve: () => ({ answer: "$90^\\circ$", workingOut: CLEAN }),
    };
    const callAi = async (request) => {
      const kind = kindOf(request);
      calls.push({ kind, request });
      return { parsed: (handlers[kind] || defaults[kind])(request, calls.filter((c) => c.kind === kind).length) };
    };
    return { db, bucket: memoryBucket(), callAi, calls, count: (kind) => calls.filter((c) => c.kind === kind).length };
  }
  const run = (env, parsed = worksheet(1)) => applyQuestionBank({ job, parsed, ...env, embed, logger: {} }).then((result) => ({ result, parsed }));

  it("reads the working once, as text, and prints it when it is clean", async () => {
    const env = bank({});
    const { result, parsed } = await run(env);
    assert.equal(env.count("working"), 1);
    const request = env.calls.find((c) => c.kind === "working").request;
    assert.equal(request.userMessage.some((block) => block.type === "image"), false);
    assert.equal(request.effort, "low");
    assert.match(request.userMessage.at(-1).text, /Answer: \$90\^\\circ\$\n\nWorked solution: Angle ABD/);
    assert.equal(parsed.answers[0].workingOut, CLEAN);
    assert.equal(result.used[0].workingSource, undefined);
  });

  it("never prints working that argues with itself: the check's own solution is used instead", async () => {
    const env = bank({ choose: () => ({ choice: 1, reason: "", tutorSpecified: false, approach: "adapted", stem: "Find the value of $\\alpha + \\beta + \\gamma$.", options: [], answer: "$90^\\circ$", workingOut: MUDDLED }) });
    const { result, parsed } = await run(env);
    assert.equal(workingLooksUnsettled(MUDDLED), true);
    assert.equal(parsed.answers[0].workingOut, "The angle in a semicircle is $90^\\circ$, so the sum is $90^\\circ$.");
    assert.equal(result.used[0].workingSource, "second_solve");
    assert.equal(env.count("working"), 1, "the muddled working is ruled out by its wording, without a call");
  });

  it("replaces working the reader finds contradicts the answer", async () => {
    const env = bank({ working: (request, n) => (n === 1 ? { ok: false, problems: ["contradicts_answer"], note: "It ends at 100°." } : { ok: true, problems: [], note: "" }) });
    const { result, parsed } = await run(env);
    assert.equal(result.used.length, 1);
    assert.equal(result.used[0].workingSource, "second_solve");
    assert.match(parsed.answers[0].workingOut, /^The angle in a semicircle/);
  });

  it("solves once more for clean working when none is to hand, and uses it only if it reaches the answer", async () => {
    const reader = () => ({ ok: false, problems: ["self_correcting"], note: "It restarts." });
    const fresh = "A fresh, clean solution ending at $90^\\circ$.";
    const env = bank({ working: (request) => (request.userMessage.at(-1).text.includes(fresh) ? { ok: true, problems: [], note: "" } : reader()), resolve: () => ({ answer: "$90^\\circ$", workingOut: fresh }) });
    const { result, parsed } = await run(env);
    assert.equal(parsed.answers[0].workingOut, fresh);
    assert.equal(result.used[0].workingSource, "fresh_solve");

    const other = bank({ working: reader, resolve: () => ({ answer: "$100^\\circ$", workingOut: fresh }), same: () => ({ same: false }) });
    const drawn = await run(other);
    assert.equal(drawn.result.used.length, 0);
    assert.equal(drawn.result.skipped[0].reason, "working_unclear");
    assert.match(drawn.result.skipped[0].detail, /No clean worked solution: self_correcting/);
    assert.equal(other.count("choose"), 3, "each crop is tried before the diagram is drawn");
  });

  it("when two solves outvote the book, prints the second solve's working if the first is muddled", async () => {
    const env = bank({
      bookAnswer: "$80^\\circ$",
      choose: () => ({ choice: 1, reason: "", tutorSpecified: false, approach: "original", stem: "Find the value of $\\alpha + \\beta + \\gamma$.", options: [], answer: "$90^\\circ$", workingOut: MUDDLED }),
      same: (request) => ({ same: !/80/.test(request.userMessage.at(-1).text) }),
    });
    const { result, parsed } = await run(env);
    assert.equal(result.used[0].answerSource, "solves");
    assert.equal(parsed.answers[0].workingOut, CLEAN);
    assert.equal(result.used[0].workingSource, "second_solve");
  });

  it("writes out an answer that only points at the working", async () => {
    const env = bank({
      choose: () => ({ choice: 1, reason: "", tutorSpecified: false, approach: "adapted", stem: "Where do you finish?", options: [], answer: "Finish at B2 (hexagon)... see working", workingOut: "Start at D4. Two columns left is B, two rows down is 2. The hexagon is at B2. The heart is at G1, to the south-east." }),
      final: () => ({ answered: true, answer: "B2, the hexagon; the heart is at G1, to the south-east" }),
    });
    const { parsed } = await run(env);
    assert.equal(parsed.answers[0].answer, "B2, the hexagon; the heart is at G1, to the south-east");
    assert.match(env.calls.find((c) => c.kind === "final").request.userMessage.at(-1).text, /Solution: Start at D4/);
  });

  // Review on #420: working can end at a different value from the answer the
  // checks confirmed, so the written-out answer is checked again.
  it("does not print an answer written out from working that disagrees with the independent solve", async () => {
    const env = bank({
      choose: () => ({ choice: 1, reason: "", tutorSpecified: false, approach: "adapted", stem: "Find the angle.", options: [], answer: "90°, see working", workingOut: "So the angle is 100°." }),
      check: () => ({ answer: "The angle in a semicircle is 90°.", agrees: true, note: "" }),
      final: (request) => ({ answered: true, answer: /100°/.test(request.userMessage.at(-1).text) ? "100°" : "90°" }),
      same: () => ({ same: false }),
    });
    const { result, parsed } = await run(env);
    assert.equal(result.used.length, 0, "100° from unchecked working never prints");
    assert.equal(result.skipped[0].reason, "working_unclear");
    assert.match(result.skipped[0].detail || "", /does not agree with the confirmed answer/);
    assert.equal(parsed.answers[0].answer, "5 cm", "the generated question is kept to be drawn");
  });

  it("prints the written-out answer when it agrees with the independent solve", async () => {
    const env = bank({
      choose: () => ({ choice: 1, reason: "", tutorSpecified: false, approach: "adapted", stem: "Find the angle.", options: [], answer: "90°, see working", workingOut: "Angle in a semicircle, so the angle is 90°." }),
      check: () => ({ answer: "The angle in a semicircle is 90°.", agrees: true, note: "" }),
      final: () => ({ answered: true, answer: "90°" }),
    });
    const { result, parsed } = await run(env);
    assert.equal(result.used.length, 1);
    assert.equal(parsed.answers[0].answer, "90°");
    assert.equal(env.count("final"), 2, "written out from the writer's working and from the check's solution");
  });

  it("does not use a question whose answer points at working it cannot write out", async () => {
    const env = bank({
      choose: () => ({ choice: 1, reason: "", tutorSpecified: false, approach: "adapted", stem: "Where do you finish?", options: [], answer: "See working", workingOut: "" }),
      check: () => ({ answer: "", agrees: true, note: "" }),
    });
    const { result } = await run(env);
    assert.equal(result.used.length, 0);
    assert.equal(result.skipped[0].reason, "working_unclear");
  });

  it("reads no working for a resource that prints none", async () => {
    const parsed = worksheet(1);
    parsed.answers = [];
    const env = bank({});
    const { result } = await run(env, parsed);
    assert.equal(result.used.length, 1);
    assert.equal(env.count("working"), 0);
  });

  it("tries the next crop when a call fails while the working is being settled", async () => {
    let solves = 0;
    const env = bank({
      working: (request, n) => (n === 1 ? { ok: false, problems: ["incomplete"], note: "It trails off." } : { ok: true, problems: [], note: "" }),
      check: () => ({ answer: "", agrees: true, note: "" }),
      resolve: () => { solves += 1; throw Object.assign(new Error("AI declined"), { code: "RESOURCE_OPTIONAL_SKIPPED" }); },
    });
    const { result } = await run(env);
    assert.equal(solves, 1);
    assert.equal(result.used.length, 1, "the slot was not failed by one refused call");
    assert.equal(result.used[0].questionId, "crop2");
    assert.equal(result.used[0].looks, 2);
  });

  it("uses the working when the reader itself fails", async () => {
    const env = bank({ working: () => { throw new Error("provider down"); } });
    const { result, parsed } = await run(env);
    assert.equal(result.used.length, 1);
    assert.equal(parsed.answers[0].workingOut, CLEAN);
  });

  it("knows thinking aloud and pointing elsewhere from ordinary working and answers", () => {
    for (const text of [MUDDLED, "x = 4. No, wait: x = 5.", "Let me check that again.", "Instead: use the cosine rule."]) assert.equal(workingLooksUnsettled(text), true, text);
    for (const text of [CLEAN, "Check: $3^2 + 4^2 = 25$, so the answer is correct.", "Use the sine rule instead of the cosine rule.", "", null]) assert.equal(workingLooksUnsettled(text), false, String(text));
    for (const text of ["Finish at B2 (hexagon)... see working", "See the working out", "As above", "Refer to the solution", "(a) Oval at G4? No: the oval is at G5. (a) Circle... Final:", "x = 4. Wait, x = 5", "The pentagon at F4. Final answer:"]) assert.equal(answerRefersElsewhere(text), true, text);
    for (const text of ["$x = 0.333...$", "5 cm", "The point lies above the line", "See-saw B is higher", "No, because the lines are parallel", "Yes: both angles are 90°", "Is it a function? It is, by the vertical line test.", null]) assert.equal(answerRefersElsewhere(text), false, String(text));
    assert.deepEqual(readWorking(null), { ok: true, problems: [], note: "working check unavailable" });
    assert.equal(readWorking({ ok: true, problems: ["incomplete"], note: "" }).ok, false, "a problem listed outweighs an ok");
  });
});

describe("a swapped part belongs under its question's stem (RES-154)", () => {
  const { choosePrompt, sharedStemOf } = require("../../src/resources/questionBankFill");
  const { fitPrompt, readFit, FIT_SCHEMA } = require("../../src/resources/questionBankFit");
  const job = { year: 10, customPrompt: "" };
  const candidates = [{ sourcePath: "Maths/Book.pdf", pageNumber: 3, label: "Q1", description: "a tree diagram" }];
  const parent = { number: 7, stem: "A die is rolled and then a coin is tossed.", parts: [] };
  const part = { label: "a", stem: "Draw a tree diagram.", marks: 2, type: "short-answer", skill: "two-step tree diagrams" };
  const partSlot = { kind: "part", owner: part, parent, number: 7, partLabel: "a" };
  const questionSlot = { kind: "question", owner: { ...part, number: 3 }, number: 3 };

  it("shows the writer the stem a part is printed under, and lets it decline", () => {
    const prompt = choosePrompt({ job, topic: "Probability", slot: partSlot, candidates, difficulty: "medium" });
    assert.match(prompt, /It is part \(a\) of a question/);
    assert.match(prompt, /"A die is rolled and then a coin is tossed\."/);
    assert.match(prompt, /must not contradict that stem/);
    assert.match(prompt, /what to find, the units, the rounding/);
    assert.match(prompt, /If no candidate can carry a part that belongs under that stem, return choice 0/);
  });

  it("says nothing about a stem for a whole question or a part with no stem above it", () => {
    assert.doesNotMatch(choosePrompt({ job, topic: "Probability", slot: questionSlot, candidates, difficulty: "medium" }), /It is part \(/);
    assert.equal(sharedStemOf({ ...partSlot, parent: { number: 7, stem: "  " } }), "");
    assert.equal(sharedStemOf(questionSlot), "");
    assert.equal(sharedStemOf({ ...partSlot, parent: { stem: "x".repeat(900) } }).length, 600);
  });

  it("has the fit check reject a part that contradicts its stem", () => {
    const prompt = fitPrompt({ stem: "Three coins are tossed. Find P(two heads).", options: [], sharedStem: sharedStemOf(partSlot) });
    assert.match(prompt, /one part of a larger question, printed under this stem, which all its parts share: "A die is rolled and then a coin is tossed\."/);
    assert.match(prompt, /what to find, the units, the rounding/);
    assert.doesNotMatch(fitPrompt({ stem: "Find x.", options: [] }), /larger question/);
    assert.ok(FIT_SCHEMA.properties.problems.items.enum.includes("stem_conflict"));
    assert.deepEqual(readFit({ fits: false, problems: ["stem_conflict"], note: "Different experiment." }), { fits: false, problems: ["stem_conflict"], note: "Different experiment." });
  });
});

describe("a swapped part is solved under its question's stem (RES-154)", () => {
  const { questionAsPrinted } = require("../../src/resources/questionBankFill");
  const parent = { number: 4, stem: "Find each length in centimetres, correct to one decimal place.", parts: [] };
  it("puts the shared stem above the part for every independent solve", () => {
    const slot = { kind: "part", owner: { label: "b", stem: "Find x." }, parent, number: 4, partLabel: "b" };
    assert.equal(questionAsPrinted("Find x.", slot), "Find each length in centimetres, correct to one decimal place.\nFind x.");
  });
  it("leaves a whole question, and a part with no stem above it, as written", () => {
    assert.equal(questionAsPrinted("Find x.", { kind: "question", owner: { stem: "Find x." }, number: 3 }), "Find x.");
    assert.equal(questionAsPrinted("Find x.", { kind: "part", owner: {}, parent: { number: 4, stem: "  " }, number: 4, partLabel: "a" }), "Find x.");
  });
});

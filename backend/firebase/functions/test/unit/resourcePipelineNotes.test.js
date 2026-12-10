"use strict";
const { it, describe } = require("node:test");
const assert = require("node:assert/strict");
const { stripMarkAnnotations, stripMarkTags, stripPipelineNotes, stripNoteSentences, hasNote } = require("../../src/resources/pipelineNotes");

describe("pipeline notes (RES-114)", () => {
  it("removes the notes seen in the RES-113 baseline and keeps the rest of the text", () => {
    const resource = {
      generalGuidance: [
        "The supplied poem, 'The Tyger (2nd draft)', is by William Blake and is a different text. This scaffold follows the requested essay on Shelley's 'Ozymandias'. Use your class copy of 'Ozymandias' to select quotations.",
        "The suggested word counts are for the finished essay.",
      ],
      answers: [{ questionNumber: 6, answer: "6 cm", workingOut: "Not confirmed: two independent solves disagreed with the book's answer, which is shown. Check before use.\nThe two shorter sides are 8 cm and y." }],
    };
    const removed = stripPipelineNotes(resource);
    assert.deepEqual(resource.generalGuidance, [
      "Use your class copy of 'Ozymandias' to select quotations.",
      "The suggested word counts are for the finished essay.",
    ]);
    assert.doesNotMatch(JSON.stringify(resource), /Not confirmed|Check before use|supplied poem|requested essay/);
    assert.match(resource.answers[0].workingOut, /The two shorter sides are 8 cm and y\./);
    assert.ok(removed.length >= 3);
    assert.equal(removed[0].path.startsWith("answers[0].workingOut") || removed.some((r) => r.path === "generalGuidance[0]"), true);
  });

  it("drops an array item that was only a note", () => {
    const resource = { tips: ["This paper follows the request from your tutor.", "Read each question twice."] };
    stripPipelineNotes(resource);
    assert.deepEqual(resource.tips, ["Read each question twice."]);
  });

  it("leaves ordinary teaching text and decimals alone", () => {
    const text = "A ladder 4.5 m long leans against a wall. Find the height, correct to 1 d.p. Check your answer makes sense.";
    assert.equal(hasNote(text), false);
    assert.deepEqual(stripNoteSentences(text), { text, removed: [] });
    for (const ok of ["Compare the two poems.", "Use the formula sheet.", "Explain how the poet presents power.", "Choose a different word for 'big'."]) {
      assert.equal(hasNote(ok), false, ok);
    }
  });

  it("never touches verified source texts or diagram specs", () => {
    const resource = {
      stimulus: [{ title: "A real text", sourceUrl: "https://example.org", passage: "The question bank of the river was not confirmed: so the story goes." }],
      questions: [{ stem: "Find x.", diagram: { labels: { a: "the generator" } } }],
    };
    const before = JSON.stringify(resource);
    assert.deepEqual(stripPipelineNotes(resource), []);
    assert.equal(JSON.stringify(resource), before);
  });
});

// Codex review on #372: the check must run on the real build path, not only in
// isolation. This builds a real DOCX and reads its text back.
describe("pipeline notes on the build path (RES-114)", () => {
  const mammoth = require("mammoth");
  const { buildDocxWithDiagramReliability } = require("../../src/resources");
  const { buildResourceDocx } = require("../../src/resources/builder");

  it("keeps notes out of the built document and the saved resource", async () => {
    const parsed = {
      title: "Pythagoras",
      subject: "maths",
      year: 8,
      topic: "Pythagoras",
      totalMarks: 2,
      questions: [{ number: 1, stem: "Find the hypotenuse of a right-angled triangle with legs 6 cm and 8 cm.", marks: 2, workingLines: 2, parts: null }],
      answers: [{ questionNumber: 1, answer: "10 cm", workingOut: "Not confirmed: two independent solves disagreed with the book's answer, which is shown. Check before use.\nAdd the squares of the two legs, then take the square root." }],
    };
    const built = await buildDocxWithDiagramReliability({
      resourceType: "worksheet",
      parsed,
      options: { studentName: "Test Student", subject: "maths", year: 8, answerMode: "worked" },
      buildDocx: buildResourceDocx,
    });
    const { value: text } = await mammoth.extractRawText({ buffer: built.buffer });
    assert.doesNotMatch(text, /Not confirmed|Check before use|independent solves/);
    assert.match(text, /Add the squares of the two legs, then take the square root\./);
    assert.doesNotMatch(JSON.stringify(built.resource), /Not confirmed/);
    assert.match(parsed.answers[0].workingOut, /^Not confirmed/, "the caller's copy isn't changed");
  });

  it("tells the generator not to write such notes", () => {
    const { AUTHORSHIP_RULES } = require("../../src/resources/humanStyle");
    assert.match(AUTHORSHIP_RULES, /Never put notes about how the resource was made/);
  });
});

describe("mark annotations in a resource without marks (RES-151)", () => {
  it("takes out the marks the 10 Dec 2026 benchmark printed (m03, m07)", () => {
    const resource = {
      questions: [{ number: 7, stem: "Two parallel lines are cut by a transversal.", parts: [{ label: "a", stem: "Find x. (1 mark)" }, { label: "b", stem: "Give the reason why the two angles are equal. (1 mark)" }] }],
      answers: [
        { questionNumber: 3, answer: "Line through (0, 8)", workingOut: "Plot these points and join them with a straight line (1 mark).\nCompare with y = mx + c: gradient m = 2, y-intercept c = 8 (1 mark)." },
        { questionNumber: 8, answer: "Gradient 2", workingOut: "Plot (0, 4) and (−6, 0) and draw a straight line through them.\nMarks: 1 gradient, 1 y-intercept, 1 x-intercept, 1 correct straight line sketch." },
      ],
    };
    const removed = stripMarkAnnotations(resource);
    assert.equal(removed.length, 5);
    assert.deepEqual(resource.questions[0].parts.map((p) => p.stem), ["Find x.", "Give the reason why the two angles are equal."]);
    assert.equal(resource.answers[0].workingOut, "Plot these points and join them with a straight line.\nCompare with y = mx + c: gradient m = 2, y-intercept c = 8.");
    assert.equal(resource.answers[1].workingOut, "Plot (0, 4) and (−6, 0) and draw a straight line through them.");
  });

  it("keeps the line breaks of a worked solution and handles each, half and bracketed marks", () => {
    assert.equal(stripMarkTags("Step one.\n\nStep two [2 marks]\nParts (a)–(c) (1.5 marks each).").text, "Step one.\n\nStep two\nParts (a)–(c).");
  });

  it("leaves marks that are what the sentence is about, and source texts", () => {
    for (const text of ["A test has 20 marks. Sam scored 15 marks.", "Each part is worth (2 marks).", "She remarked on the marks on the wall.", "Find x (to 1 d.p.)."]) {
      assert.deepEqual(stripMarkTags(text), { text, removed: [] }, text);
    }
    const resource = { stimulus: [{ sourceUrl: "https://example.org", passage: "He lost (2 marks) for lateness." }] };
    assert.deepEqual(stripMarkAnnotations(resource), []);
  });
});

describe("marks that are a question's data (RES-151)", () => {
  const { stripMarkTags } = require("../../src/resources/pipelineNotes");
  it("keeps a list of marks to work with, and still removes how the marks are shared out", () => {
    const data = "Find the median of these test results.\nMarks: 40, 50, 60, 70, 80.";
    assert.deepEqual(stripMarkTags(data), { text: data, removed: [] });
    const both = stripMarkTags("Marks: 12, 15 and 19. Find the mean. (2 marks)\nMarks: 1 for the sum, 1 for the mean.");
    assert.equal(both.text, "Marks: 12, 15 and 19. Find the mean.");
    assert.equal(both.removed.length, 2);
  });
});

describe("marking criteria without their marks (RES-160)", () => {
  it("takes the marks off the front of a criterion and keeps what earns them", () => {
    assert.deepEqual(stripMarkTags("1 mark: a thesis that answers how the wording helps."), { text: "A thesis that answers how the wording helps.", removed: ["1 mark:"] });
    assert.deepEqual(stripMarkTags("- 2 marks: identifies a technique (1 mark each)."), { text: "- Identifies a technique.", removed: ["2 marks:", "(1 mark each)"] });
    assert.equal(stripMarkTags("Step one (1 mark).\n2 marks: selects the correct answer").text, "Step one.\nSelects the correct answer");
  });

  it("leaves data and sentences that only mention marks", () => {
    for (const text of ["3 marks: 40, 50 and 60 are the scores.", "The 5 marks: how are they shared?", "Marks: 40, 50, 60, 70, 80."]) {
      assert.deepEqual(stripMarkTags(text), { text, removed: [] }, text);
    }
  });

  it("reaches a marking guide's criteria when marks are off", () => {
    const resource = { markingGuide: [{ questionNumber: 1, markingCriteria: ["1 mark: a thesis that answers the question.", "2 marks: names a technique and explains it."] }] };
    assert.equal(stripMarkAnnotations(resource).length, 2);
    assert.deepEqual(resource.markingGuide[0].markingCriteria, ["A thesis that answers the question.", "Names a technique and explains it."]);
  });
});


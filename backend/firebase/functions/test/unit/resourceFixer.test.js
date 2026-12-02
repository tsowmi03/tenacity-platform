"use strict";

// RES-144: a failure at the document build or the print check that no
// handler settles goes to one general repair before the booklet fails. The
// model picks from a fixed set of actions; these tests hold the limits on
// what it is shown, what it may change, and when it is asked.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { buildResourceDocx } = require("../../src/resources/builder");
const { buildDocxWithDiagramReliability, runGenerationPipeline, runVisualCheck } = require("../../src/resources");
const { controlError } = require("../../src/resources/durableStages");
const { parseQuestionRef } = require("../../src/resources/visualCheck");
const {
  AUTO_REPAIRED, FIXER_ROUNDS, applyEdit, buildRequest, canFix, fixResource, fixScope, keepsTheText, keepsWhatWasThere, listFields, parsePath, pathString,
} = require("../../src/resources/resourceFixer");

const OPTIONS = { studentName: "Test Student", subject: "maths", year: 9, answerMode: "included" };
const JOB = { jobId: "job-1", subject: "maths", year: 9, resourceType: "worksheet" };
const BROKEN = "Broken x^{2 + 1 here.";

function worksheet(over = {}) {
  return {
    title: "Index Laws",
    subject: "maths",
    year: 9,
    topic: "Index laws",
    totalMarks: 3,
    questions: [
      { number: 1, stem: "Simplify x^2 \\times x^3.", marks: 1, workingLines: 1, parts: null },
      { number: 2, stem: "Write the rule used when two powers are multiplied.", marks: 1, workingLines: 1, parts: null },
      { number: 3, stem: "Evaluate 2^5.", marks: 1, workingLines: 1, parts: null },
    ],
    answers: [
      { questionNumber: 1, partLabel: null, answer: "x^5" },
      { questionNumber: 2, partLabel: null, answer: "Add the indices." },
      { questionNumber: 3, partLabel: null, answer: "32" },
    ],
    ...over,
  };
}

const edit = (path, text, kind = "text", list = []) => ({ path, kind, text, list });
const answer = (over = {}) => ({ parsed: { diagnosis: "A fault.", edits: [], replaceQuestions: [], removeDiagrams: [], leaveOutQuestions: [], ...over } });
/** A model that gives each answer in turn, and records what it was asked. */
function model(...answers) {
  const calls = [];
  const callAi = async (request) => { calls.push(request); return answers[Math.min(calls.length, answers.length) - 1]; };
  return { callAi, calls };
}
const build = (parsed, extra = {}) => buildDocxWithDiagramReliability({
  resourceType: "worksheet", parsed, options: OPTIONS, buildDocx: buildResourceDocx, ...extra,
});
const fixerFor = (callAi, more = {}) => (args) => fixResource({ ...args, job: JOB, callAi, model: "m", parseQuestionRef, ...more });
const validationError = async (parsed) => {
  try { await buildResourceDocx("worksheet", parsed, OPTIONS); } catch (err) { return err; }
  return assert.fail("the builder should have refused this");
};

describe("paths", () => {
  it("reads and writes the paths the fields are listed by", () => {
    assert.deepEqual(parsePath("questions[3].parts[1].stem"), ["questions", 3, "parts", 1, "stem"]);
    assert.equal(pathString(["questions", 3, "parts", 1, "stem"]), "questions[3].parts[1].stem");
    assert.deepEqual(parsePath("title"), ["title"]);
    assert.deepEqual(parsePath("questions[3"), []);
    assert.deepEqual(parsePath("not a path"), []);
    assert.deepEqual(parsePath(""), []);
  });
});

describe("what the repair is shown", () => {
  it("lists every field with its question, and leaves out diagrams, verified source text and the tutor's selections", () => {
    const resource = worksheet({
      stimulus: [{ title: "The Poem", body: "The <b>author's</b> own words", verbatim: true }, { title: "Notes", body: "Our own notes" }],
    });
    resource.questions[0].diagram = { type: "number-plane", points: [{ label: "P" }] };
    const fields = listFields(resource);
    const paths = fields.map((field) => field.path);
    assert.ok(paths.includes("questions[0].stem"));
    assert.ok(paths.includes("answers[1].answer"));
    assert.ok(paths.includes("stimulus[1].body"));
    assert.ok(!paths.some((path) => path.includes("diagram")));
    assert.ok(!paths.includes("stimulus[0].body"));
    assert.ok(!paths.includes("subject") && !paths.includes("year"));
    assert.equal(fields.find((field) => field.path === "questions[1].stem").question, 2);
    assert.equal(fields.find((field) => field.path === "answers[1].answer").question, 2);
    assert.equal(fields.find((field) => field.path === "title").question, null);
  });

  it("shows the question a failure names, with its answers and nothing else", async () => {
    const resource = worksheet();
    resource.questions[1].marks = "one";
    const scope = fixScope({ resource, err: await validationError(resource), parseQuestionRef });
    assert.equal(scope.placed, true);
    assert.equal(scope.refused, "questions[1].marks");
    assert.deepEqual([...new Set(scope.fields.map((field) => field.question))], [2]);
    assert.ok(scope.fields.some((field) => field.path === "answers[1].answer"));
  });

  it("shows the field a check refused, with the fields beside it", async () => {
    const resource = worksheet({ title: "" });
    const scope = fixScope({ resource, err: await validationError(resource), parseQuestionRef });
    assert.equal(scope.refused, "title");
    const paths = scope.fields.map((field) => field.path);
    assert.ok(paths.includes("title") && paths.includes("topic"));
    assert.ok(!paths.includes("questions[0].stem"));
  });

  it("shows the field holding the text a failure quotes, wherever the failure says it is", () => {
    // A title repeated above the answers is reported as the last answer.
    const resource = worksheet({ title: "Index laws x^{2 + 1" });
    const err = Object.assign(controlError("RESOURCE_MATH_UNRESOLVED", "Some maths couldn't be formatted"), { mathIssues: [{ location: "Answer Q3", source: "x^{2" }] });
    const paths = fixScope({ resource, err, parseQuestionRef }).fields.map((field) => field.path);
    assert.ok(paths.includes("title"));
    assert.ok(paths.includes("answers[2].answer"));
    assert.ok(!paths.includes("questions[0].stem"));
  });

  it("shows the whole resource, code-like text first, when a failure places nothing", () => {
    const resource = worksheet();
    const scope = fixScope({ resource, faults: [{ page: 2, kind: "raw_markup", question: "", excerpt: "" }], parseQuestionRef });
    assert.equal(scope.placed, false);
    assert.equal(scope.partial, false);
    assert.equal(scope.fields.length, listFields(resource).length);
    const long = worksheet({ questions: Array.from({ length: 400 }, (_, i) => ({ number: i + 1, stem: `Plain words only ${"word ".repeat(60)}`, marks: 1, workingLines: 1, parts: null })), answers: [] });
    long.questions[399].stem = "Solve \\frac{x}{2} = 4.";
    const cut = fixScope({ resource: long, faults: [{ page: 2, kind: "raw_markup" }], parseQuestionRef });
    assert.equal(cut.partial, true);
    assert.ok(cut.fields.some((field) => field.path === "questions[399].stem"));
  });

  it("tells the model the failure, what is available and what has been tried", async () => {
    const resource = worksheet({ title: "" });
    const err = await validationError(resource);
    const text = buildRequest({
      job: JOB, err, faults: [], scope: fixScope({ resource, err, parseQuestionRef }), round: 2, attempt: 1,
      history: [{ diagnosis: "The title was missing.", did: ["set topic"] }], canReplace: false, canLeaveOut: true,
    });
    assert.match(text, /Repair round 2 of 3, attempt 1\./);
    assert.match(text, /Resource: Year 9 maths worksheet\./);
    assert.match(text, /Code: SCHEMA_INVALID/);
    assert.match(text, /worksheet\.title must not be empty/);
    assert.match(text, /Field refused: title/);
    assert.match(text, /replaceQuestions: not available\. leaveOutQuestions: available\./);
    assert.match(text, /1\. The title was missing\. Did: set topic\./);
    assert.match(text, /^title = ""$/m);
  });
});

describe("which failures go to the repair", () => {
  it("takes a document check, unsettled maths and an error thrown while setting out content", async () => {
    assert.equal(canFix(await validationError(worksheet({ title: "" }))), true);
    assert.equal(canFix(controlError("RESOURCE_MATH_UNRESOLVED", "x")), true);
    const thrown = new TypeError("x is not iterable");
    thrown.stack = "TypeError: x is not iterable\n    at questionBlock (/workspace/src/resources/builder/worksheet.js:142:7)";
    assert.equal(canFix(thrown), true);
  });

  it("leaves a stop signal, a diagram, the provider, storage and a bug outside the builder alone", () => {
    assert.equal(canFix(controlError("RESOURCE_STAGE_YIELD", "x")), false);
    assert.equal(canFix(controlError("RESOURCE_STAGE_TIMEOUT", "x")), false);
    assert.equal(canFix(Object.assign(new Error("x"), { name: "AbortError" })), false);
    assert.equal(canFix(Object.assign(new Error("x"), { diagramSpec: {} })), false);
    assert.equal(canFix(Object.assign(new Error("overloaded"), { status: 529 })), false);
    assert.equal(canFix(Object.assign(new Error("x"), { modelFailure: true })), false);
    assert.equal(canFix(Object.assign(new Error("x"), { resourceInfrastructure: "storage" })), false);
    const elsewhere = new TypeError("x is not iterable");
    elsewhere.stack = "TypeError: x is not iterable\n    at save (/workspace/src/resources/index.js:1900:7)";
    assert.equal(canFix(elsewhere), false);
    assert.equal(canFix(null), false);
  });
});

describe("what the repair may change", () => {
  const offer = (resource, paths = null) => {
    const fields = listFields(resource).filter((field) => !paths || paths.includes(field.path));
    return {
      listed: new Map(fields.map((field) => [field.path, field])),
      listedParents: new Map(fields.map((field) => [pathString(field.segments.slice(0, -1)), field.question])),
      sources: new Set(["stimulus.0.body"]),
    };
  };

  it("sets a listed field, a missing one beside it, a number and a list", () => {
    const resource = worksheet();
    resource.questions[0].options = ["x^5", "x^6"];
    const tools = offer(resource);
    assert.deepEqual(applyEdit(resource, edit("questions[0].stem", "Simplify x^{2} \\times x^{3}."), tools), { path: "questions[0].stem", question: 1 });
    assert.equal(resource.questions[0].stem, "Simplify x^{2} \\times x^{3}.");
    assert.ok(applyEdit(resource, edit("questions[0].marks", "2", "number"), tools));
    assert.equal(resource.questions[0].marks, 2);
    assert.ok(applyEdit(resource, edit("questions[0].options", "", "list", ["x^5", "x^6", "x^8"]), tools));
    assert.deepEqual(resource.questions[0].options, ["x^5", "x^6", "x^8"]);
    assert.ok(applyEdit(resource, edit("questions[0].hint", "Add the indices."), tools));
    assert.equal(resource.questions[0].hint, "Add the indices.");
    assert.ok(applyEdit(resource, edit("questions[0].parts", "", "null"), tools) === null, "already null: nothing to change");
    // An empty list has no values to list; it can still be filled or cleared.
    resource.questions[1].options = [];
    assert.ok(applyEdit(resource, edit("questions[1].options", "", "null"), offer(resource)));
    assert.equal(resource.questions[1].options, null);
  });

  it("refuses a field it was not shown, a diagram, verified source text and the tutor's selections", () => {
    const resource = worksheet({ stimulus: [{ body: "The author's words", verbatim: true }] });
    resource.questions[0].diagram = { type: "number-plane", title: "Graph" };
    const tools = offer(resource, ["questions[0].stem", "questions[0].marks"]);
    assert.equal(applyEdit(resource, edit("questions[1].stem", "Something else entirely."), tools), null);
    assert.equal(applyEdit(resource, edit("questions[0].diagram.title", "Changed"), tools), null);
    assert.equal(applyEdit(resource, edit("stimulus[0].body", "Rewritten"), offer(resource)), null);
    assert.equal(applyEdit(resource, edit("subject", "english"), offer(resource)), null);
    assert.equal(applyEdit(resource, edit("questions", "", "null"), offer(resource)), null);
    assert.equal(applyEdit(resource, edit("questions[9].stem", "No such question."), offer(resource)), null);
    assert.equal(applyEdit(resource, edit("not a path", "x"), offer(resource)), null);
    assert.equal(resource.questions[1].stem, worksheet().questions[1].stem);
  });

  it("refuses to empty a text, to rewrite it wholesale, or to turn it into another kind of value", () => {
    const resource = worksheet();
    const tools = offer(resource);
    assert.equal(applyEdit(resource, edit("questions[1].stem", "  "), tools), null);
    assert.equal(applyEdit(resource, edit("questions[1].stem", "Factorise the quadratic expression shown and state both of its real roots."), tools), null);
    assert.equal(applyEdit(resource, edit("questions[1].stem", "", "list", ["a", "b"]), tools), null);
    assert.equal(applyEdit(resource, edit("questions[1].marks", "many", "number"), tools), null);
    assert.equal(applyEdit(resource, edit("questions[1].stem", "x", "object"), tools), null);
    assert.equal(keepsTheText("Find x.", "Find the value of x."), true, "a short text has no wording to keep");
    assert.equal(keepsTheText("Find x.", "x".repeat(400)), false);
  });
});

describe("what a repair must keep", () => {
  // A field the builder treats as optional can be cleared without the build
  // or the print check noticing: the passage is just not printed.
  it("never clears a text, or turns it into a flag or a list", () => {
    const resource = { title: "Notes", subTopics: [{ tip: "Remember that the indices are added only when the bases are the same.", questions: [] }], exemplarParagraph: "A short model." };
    const fields = listFields(resource);
    const tools = {
      listed: new Map(fields.map((field) => [field.path, field])),
      listedParents: new Map(fields.map((field) => [pathString(field.segments.slice(0, -1)), field.question])),
      sources: new Set(),
    };
    for (const kind of ["null", "true", "false"]) {
      assert.equal(applyEdit(resource, edit("subTopics[0].tip", "", kind), tools), null, kind);
      assert.equal(applyEdit(resource, edit("exemplarParagraph", "", kind), tools), null, kind);
    }
    assert.equal(applyEdit(resource, edit("exemplarParagraph", "", "list", ["A short model."]), tools), null);
    assert.equal(applyEdit(resource, edit("subTopics[0].tip", "7", "number"), tools), null);
    assert.equal(resource.subTopics[0].tip, "Remember that the indices are added only when the bases are the same.");
    assert.equal(resource.exemplarParagraph, "A short model.");
  });

  it("lets a number written as a word become a number, and an empty text be filled or cleared", () => {
    assert.equal(keepsWhatWasThere("two", 2), true);
    assert.equal(keepsWhatWasThere("", null), true);
    assert.equal(keepsWhatWasThere("   ", "Index Laws"), true);
    assert.equal(keepsWhatWasThere(null, "Index Laws"), true);
    assert.equal(keepsWhatWasThere(undefined, 3), true);
    assert.equal(keepsWhatWasThere(2, null), true);
  });

  it("keeps at least half of a list, and never empties or drops one", () => {
    const options = ["x^5", "x^6", "Option 3", "x^8"];
    assert.equal(keepsWhatWasThere(options, ["x^5", "x^6", "x^8"]), true);
    assert.equal(keepsWhatWasThere(options, ["x^5", "x^6", "x^9", "x^8"]), true);
    assert.equal(keepsWhatWasThere(options, ["a", "b", "c", "x^8"]), false);
    assert.equal(keepsWhatWasThere(options, []), false);
    assert.equal(keepsWhatWasThere(options, null), false);
    assert.equal(keepsWhatWasThere(options, "x^5"), false);
    assert.equal(keepsWhatWasThere([], ["x^5", "x^6"]), true);
    assert.equal(keepsWhatWasThere(3, ["a"]), false);
  });
});

describe("one repair round", () => {
  it("applies the edits, warns for each question changed and records what it did", async () => {
    const resource = worksheet();
    resource.questions[1].stem = BROKEN;
    const history = [];
    const { callAi, calls } = model(answer({
      diagnosis: "A brace was never closed.",
      edits: [edit("questions[1].stem", "Broken x^{2 + 1} here."), edit("title", "Index Laws (Year 9)"), edit("questions[2].stem", "Unrelated and not offered.")],
    }));
    const err = Object.assign(controlError("RESOURCE_MATH_UNRESOLVED", "Some maths couldn't be formatted"), { mathIssues: [{ location: "Q2", source: "x^{2 + 1 here." }] });
    const result = await fixResource({ resource, err, job: JOB, callAi, model: "m", history, parseQuestionRef });
    assert.equal(result.changed, 1);
    assert.equal(resource.questions[1].stem, "Broken x^{2 + 1} here.");
    assert.equal(resource.title, "Index Laws", "the title was not shown, so it is not changed");
    assert.deepEqual(result.warnings.map((warning) => [warning.code, warning.questionLabel]), [[AUTO_REPAIRED, "Question 2"]]);
    assert.match(result.warnings[0].message, /^Question 2 was changed by the automatic repair so the booklet could be made\. Check it before printing\.$/);
    assert.equal(result.warnings[0].detail, "RESOURCE_MATH_UNRESOLVED · questions[1].stem");
    assert.deepEqual(history, [{ diagnosis: "A brace was never closed.", did: ["set questions[1].stem"] }]);
    assert.equal(calls.length, 1);
    assert.match(calls[0].userMessage, /- Q2: "x\^\{2 \+ 1 here\."/);
    assert.doesNotMatch(calls[0].userMessage, /Evaluate 2\^5/);
    assert.equal(calls[0].responseSchema.required.includes("leaveOutQuestions"), true);
  });

  it("warns about text outside the questions by its field", async () => {
    const resource = worksheet({ title: "" });
    const { callAi } = model(answer({ edits: [edit("title", "Index Laws")] }));
    const result = await fixResource({ resource, err: await validationError(resource), job: JOB, callAi, model: "m", parseQuestionRef });
    assert.equal(resource.title, "Index Laws");
    assert.match(result.warnings[0].message, /^Text outside the questions \(title\) was changed by the automatic repair/);
    assert.equal(result.warnings[0].questionLabel, undefined);
  });

  it("has a question written afresh only when that is available, and skips its edits", async () => {
    const resource = worksheet();
    resource.questions[1].marks = "one";
    const err = await validationError(resource);
    const asked = answer({ edits: [edit("questions[1].marks", "1", "number")], replaceQuestions: [2, 2, 7] });
    const without = await fixResource({ resource: structuredClone(resource), err, job: JOB, callAi: model(asked).callAi, model: "m", parseQuestionRef });
    assert.deepEqual(without.counts, { fixes: 1, replacedCount: 0, droppedCount: 0, diagramCount: 0 });

    const replacedWith = [];
    const result = await fixResource({
      resource, err, job: JOB, callAi: model(asked).callAi, model: "m", parseQuestionRef,
      replaceQuestion: async ({ question, label, fields }) => { replacedWith.push([label, fields.errorCode]); question.marks = 1; return { label }; },
    });
    assert.deepEqual(replacedWith, [["Question 2", "SCHEMA_INVALID"]]);
    assert.deepEqual(result.counts, { fixes: 0, replacedCount: 1, droppedCount: 0, diagramCount: 0 });
    assert.deepEqual(result.replaced, [{ label: "Question 2" }]);
    assert.deepEqual(result.did, ["replaced Question 2"]);
  });

  it("leaves a diagram out with the warning a missing diagram always had", async () => {
    const resource = worksheet();
    resource.questions[0].diagram = { type: "number-plane" };
    resource.questions[0].diagramRequired = true;
    const { callAi } = model(answer({ removeDiagrams: [1, 2] }));
    const result = await fixResource({ resource, faults: [{ page: 1, kind: "raw_markup", question: "1", excerpt: "\\frac" }], job: JOB, callAi, model: "m", parseQuestionRef });
    assert.equal(resource.questions[0].diagram, null);
    assert.equal(resource.questions[0].diagramRequired, false);
    assert.deepEqual(result.warnings.map((warning) => warning.code), ["OPTIONAL_DIAGRAM_OMITTED"]);
    assert.equal(result.changed, 1);
  });

  it("leaves a question out only when allowed, one at most, and never the last in its list", async () => {
    const asked = answer({ leaveOutQuestions: [2, 3] });
    const faults = [{ page: 1, kind: "raw_markup", question: "2", excerpt: "\\frac" }];
    const kept = worksheet();
    assert.equal((await fixResource({ resource: kept, faults, job: JOB, callAi: model(asked).callAi, model: "m", parseQuestionRef })).changed, 0);
    assert.equal(kept.questions.length, 3);

    const resource = worksheet();
    const result = await fixResource({ resource, faults, job: JOB, callAi: model(asked).callAi, model: "m", parseQuestionRef, allowLeaveOut: true });
    assert.deepEqual(resource.questions.map((question) => question.number), [1, 3]);
    assert.deepEqual(resource.answers.map((row) => row.questionNumber), [1, 3]);
    assert.equal(resource.totalMarks, 2);
    assert.deepEqual(result.warnings.map((warning) => warning.code), ["QUESTION_LEFT_OUT"]);

    const only = worksheet({ questions: [worksheet().questions[0]], answers: [worksheet().answers[0]] });
    const refused = await fixResource({ resource: only, faults: [], err: null, job: JOB, callAi: model(answer({ leaveOutQuestions: [1] })).callAi, model: "m", parseQuestionRef, allowLeaveOut: true });
    assert.equal(refused.changed, 0);
    assert.equal(only.questions.length, 1);
  });

  it("changes nothing when the model returns no actions, or nothing usable", async () => {
    const resource = worksheet({ title: "" });
    const err = await validationError(resource);
    for (const reply of [answer(), { parsed: null }, { parsed: { edits: "none" } }, answer({ edits: [edit("title", "")] })]) {
      const result = await fixResource({ resource, err, job: JOB, callAi: model(reply).callAi, model: "m", parseQuestionRef });
      assert.equal(result.changed, 0);
    }
    assert.equal(resource.title, "");
  });
});

describe("at the document build", () => {
  it("repairs a fault that names no question, and tells the tutor once the booklet builds", async () => {
    const { callAi, calls } = model(answer({ diagnosis: "The title was empty.", edits: [edit("title", "Index Laws")] }));
    const told = [];
    const built = await build(worksheet({ title: "" }), { fixFailure: fixerFor(callAi), onFixed: (outcome) => told.push(outcome) });
    assert.equal(built.resource.title, "Index Laws");
    assert.equal(calls.length, 1);
    assert.deepEqual(built.warnings.map((warning) => warning.code), [AUTO_REPAIRED]);
    assert.equal(told.length, 1);
    assert.equal(told[0].counts.fixes, 1);
  });

  it("fails with the first failure's code when the repair changes nothing", async () => {
    const { callAi, calls } = model(answer());
    const told = [];
    await assert.rejects(build(worksheet({ title: "" }), { fixFailure: fixerFor(callAi), onFixed: (outcome) => told.push(outcome) }), { name: "ResourceValidationError" });
    assert.equal(calls.length, 1);
    assert.deepEqual(told, []);
  });

  it("stops after its rounds, each told what the last one tried", async () => {
    // Each round sets the topic, which is not what the build refuses.
    let round = 0;
    const calls = [];
    const callAi = async (request) => { calls.push(request); round += 1; return answer({ diagnosis: `Guess ${round}.`, edits: [edit("topic", `Index laws ${round}`)] }); };
    await assert.rejects(build(worksheet({ title: "" }), { fixFailure: fixerFor(callAi) }), /worksheet\.title must not be empty/);
    assert.equal(calls.length, FIXER_ROUNDS);
    assert.match(calls[2].userMessage, /1\. Guess 1\. Did: set topic\.\n2\. Guess 2\. Did: set topic\./);
  });

  it("repairs maths that names no question after the maths repair gives up", async () => {
    const { callAi, calls } = model(answer({ edits: [edit("topic", "Index laws x^{2 + 1}")] }));
    const built = await build(worksheet({ topic: "Index laws x^{2 + 1" }), { repairMath: async () => 0, fixFailure: fixerFor(callAi) });
    assert.equal(built.resource.topic, "Index laws x^{2 + 1}");
    assert.match(calls[0].userMessage, /Code: RESOURCE_MATH_UNRESOLVED/);
    assert.match(calls[0].userMessage, /^topic = "Index laws x\^\{2 \+ 1"$/m);
  });

  it("does not blame the last answer for maths in a title printed above the answers", async () => {
    // The builder reports the title's maths as "Answer Q3". Without the check
    // on where the text is, three sound questions were replaced or left out.
    const replaced = [];
    const { callAi } = model(answer({ edits: [edit("title", "Index laws x^{2 + 1}")] }));
    const built = await build(worksheet({ title: "Index laws x^{2 + 1" }), {
      repairMath: async () => 0,
      replaceQuestion: async ({ label }) => { replaced.push(label); return null; },
      fixFailure: fixerFor(callAi),
    });
    assert.deepEqual(replaced, []);
    assert.equal(built.resource.questions.length, 3);
    assert.equal(built.resource.title, "Index laws x^{2 + 1}");
  });

  it("gets a question the build refuses before it is left out, and keeps it when the repair works", async () => {
    const parsed = worksheet();
    parsed.questions[1].marks = "one";
    const { callAi } = model(answer({ edits: [edit("questions[1].marks", "1", "number")] }));
    const built = await build(parsed, { fixFailure: fixerFor(callAi) });
    assert.deepEqual(built.resource.questions.map((question) => question.number), [1, 2, 3]);
    assert.equal(built.resource.questions[1].marks, 1);
    assert.deepEqual(built.warnings.map((warning) => warning.code), [AUTO_REPAIRED]);
  });

  it("still leaves the question out, as before, when the repair cannot settle it", async () => {
    const parsed = worksheet();
    parsed.questions[1].marks = "one";
    const built = await build(parsed, { fixFailure: fixerFor(model(answer()).callAi) });
    assert.deepEqual(built.resource.questions.map((question) => question.number), [1, 3]);
    assert.deepEqual(built.warnings.map((warning) => warning.code), ["QUESTION_LEFT_OUT"]);
  });

  it("lets the first failure stand when the repair itself fails, and passes a stop signal on", async () => {
    const parsed = worksheet();
    parsed.questions[1].marks = "one";
    const down = await build(parsed, { fixFailure: async () => { throw Object.assign(new Error("overloaded"), { status: 529 }); } });
    assert.deepEqual(down.warnings.map((warning) => warning.code), ["QUESTION_LEFT_OUT"]);
    await assert.rejects(
      build(worksheet({ title: "" }), { fixFailure: async () => { throw controlError("RESOURCE_STAGE_YIELD", "handing on"); } }),
      { code: "RESOURCE_STAGE_YIELD" }
    );
  });

  it("is not asked about a failure a change to the content cannot settle", async () => {
    let asked = 0;
    await assert.rejects(build(worksheet(), {
      buildDocx: async () => { throw Object.assign(new Error("bucket unavailable"), { resourceInfrastructure: "storage" }); },
      fixFailure: async () => { asked += 1; return { changed: 0 }; },
    }), /bucket unavailable/);
    assert.equal(asked, 0);
  });
});

describe("at the print check", () => {
  const job = { jobId: "job-1", subject: "maths", year: 8, resourceType: "worksheet" };
  const converter = (log = []) => ({ async convert({ docxBuffer }) { log.push(docxBuffer.toString()); return Buffer.from(`%PDF of ${docxBuffer}`); } });
  const pagesOf = (layouts) => async (pdf) => layouts[pdf.toString()];
  const leaked = "3. Evaluate 2^{5.";
  const clean = "3. Evaluate two to the power of five.";
  const built = () => ({ buffer: Buffer.from("PK first"), warnings: [], resource: worksheet() });

  it("repairs code the placed repair could not move, and reports it once the repaired booklet prints", async () => {
    const sent = [];
    const told = [];
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(), callAi: null,
      readPages: pagesOf({ "%PDF of PK first": [leaked], "%PDF of PK fixed": [clean] }),
      repairPrint: async () => 0,
      fixPrint: async ({ resource, faults, round }) => {
        sent.push({ round, faults });
        resource.questions[2].stem = "Evaluate two to the power of five.";
        return { changed: 1, warnings: [{ code: AUTO_REPAIRED, message: "Question 3 was changed." }], replaced: [] };
      },
      onFixed: (outcome) => told.push(outcome),
      rebuild: async (resource) => ({ buffer: Buffer.from("PK fixed"), warnings: [], resource }),
    });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].round, 1);
    assert.equal(sent[0].faults[0].confirmed, true);
    assert.equal(result.pdf.toString(), "%PDF of PK fixed");
    assert.equal(result.summary.outcome, "fixed");
    assert.equal(told.length, 1);
  });

  it("takes its own rounds after the placed repair has used its three, then holds the booklet back", async () => {
    const converted = [];
    let builds = 0;
    let fixes = 0;
    const told = [];
    await assert.rejects(runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(converted), callAi: null,
      readPages: async () => [leaked],
      repairPrint: async ({ resource, round }) => { resource.questions[2].stem = `attempt ${round}`; return 1; },
      fixPrint: async ({ resource }) => { fixes += 1; resource.questions[2].stem = `fix ${fixes}`; return { changed: 1, warnings: [], replaced: [] }; },
      onFixed: (outcome) => told.push(outcome),
      rebuild: async (resource) => { builds += 1; return { buffer: Buffer.from(`PK round ${builds}`), warnings: [], resource }; },
    }), { code: "RESOURCE_PRINT_CHECK_FAILED" });
    assert.equal(fixes, FIXER_ROUNDS);
    assert.equal(converted.length, 1 + 3 + FIXER_ROUNDS);
    assert.equal(told.length, FIXER_ROUNDS);
  });

  it("is not asked about a fault that does not hold the booklet back", async () => {
    let asked = 0;
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(),
      callAi: async () => ({ parsed: { faults: [{ page: 3, kind: "raw_markup", question: "3", excerpt: "2^{5", description: "d" }] } }),
      repairPrint: async () => 0,
      fixPrint: async () => { asked += 1; return { changed: 0, warnings: [], replaced: [] }; },
      rebuild: async () => assert.fail("nothing to rebuild"),
    });
    assert.equal(asked, 0);
    assert.equal(result.summary.outcome, "warnings");
  });
});

describe("in a generation run", () => {
  const job = {
    jobId: "job-144", attemptId: "attempt-1", attemptCount: 1, createdBy: "tutor-1", studentName: "Test Student",
    subject: "maths", year: 9, resourceType: "worksheet", answerMode: "included", customPrompt: "Index laws.",
  };
  const clock = () => new Date("2026-12-02T00:00:00.000Z");
  function fakeStorage() {
    const saved = [];
    return { saved, bucket: () => ({ file: (path) => ({ async download() { return [Buffer.from("")]; }, async save(buffer, options) { saved.push({ path, buffer, options }); } }) }) };
  }
  const generated = () => worksheet({ topic: "Index laws x^{2 + 1" });
  const run = (storage, sink, onFix) => runGenerationPipeline({ ...job, resourceLogSink: (_, entry) => sink.push(entry) }, {
    storage, clock,
    callAi: async (request) => {
      if (/^Fixing maths/.test(request.stageLabel || "")) return { parsed: { fixes: [] } };
      if (/^Repairing a fault/.test(request.stageLabel || "")) return onFix(request);
      return { parsed: generated(), raw: JSON.stringify(generated()) };
    },
  });

  it("delivers the booklet with the repair's change, warns the tutor and logs what was done", async () => {
    const storage = fakeStorage();
    const events = [];
    const asked = [];
    const result = await run(storage, events, (request) => { asked.push(request); return answer({ edits: [edit("topic", "Index laws x^{2 + 1}")] }); });
    assert.equal(asked.length, 1);
    assert.equal(asked[0].responseSchema.properties.edits.type, "array");
    assert.equal(JSON.parse(result.generatedJson).topic, "Index laws x^{2 + 1}");
    assert.equal(storage.saved.length, 1);
    assert.deepEqual(result.warnings.filter((warning) => warning.code === AUTO_REPAIRED).map((warning) => warning.message),
      ["Text outside the questions (topic) was changed by the automatic repair so the booklet could be made. Check it before printing."]);
    const logged = events.filter((entry) => entry.event === "document.auto_fix");
    assert.equal(logged.length, 1);
    assert.deepEqual({ stageId: logged[0].stageId, errorCode: logged[0].errorCode, fixes: logged[0].fixes, outcome: logged[0].outcome, repairRound: logged[0].repairRound },
      { stageId: "document.fix", errorCode: "RESOURCE_MATH_UNRESOLVED", fixes: 1, outcome: "changed", repairRound: 1 });
    // Positions and counts only: never the text that was changed.
    assert.doesNotMatch(JSON.stringify(logged), /Index laws/);
  });

  it("still fails with the maths named when the repair finds nothing to change", async () => {
    const storage = fakeStorage();
    await assert.rejects(run(storage, [], () => answer()), { code: "RESOURCE_MATH_UNRESOLVED" });
    assert.deepEqual(storage.saved, []);
  });
});

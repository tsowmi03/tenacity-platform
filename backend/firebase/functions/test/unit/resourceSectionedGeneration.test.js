"use strict";
// RES-145. On 2 December 2026 a Year 10 English Custom booklet asking for
// "roughly six weeks of work" failed after 18 minutes with nothing saved: it
// was written in one model call, which ran out the six-minute stage limit on
// every attempt, and the size check only read amounts given in hours. Long
// content resources are now outlined and written a section at a time, and a
// single call that runs out of time is handed to sections.
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { createDurableCaller } = require("../../src/resources/durableStages");
const { longWorkRequested, requestedWorkSpan, requestedWorkloadMinutes } = require("../../src/resources/contentVerification");
const { canWriteInSections, generateSectionedResource, longRequestReason, usesSectionedGeneration, validateOutline, writeBookletAssessment, writtenInSections } = require("../../src/resources/sectionedGeneration");
const { phaseForStage } = require("../../src/resources/progressModel");
const { validateCustomResource } = require("../../src/resources/builder/custom");
const { validateTopicBookletResource } = require("../../src/resources/builder/topicBooklet");
const { validateStudyGuideResource } = require("../../src/resources/builder/studyGuide");
const { validateDiagnosticTestResource } = require("../../src/resources/builder/diagnosticTest");

// The request that failed, as the tutor wrote it.
const SIX_WEEKS = `Create a substantial holiday homework booklet for a Year 10 student preparing for Year 11 English (HSC pathway). It should represent roughly six weeks of work, about 4 to 5 short sessions plus one longer task per week, but do not divide it by week, number weeks or label days. Sequence the content so skills build naturally, using thematic headings only.

Cover: (1) creative writing and reflective writing; (2) HSC-style analytical comprehension on unseen written and visual texts; (3) close reading and language analysis; (4) analytical essay writing; (5) comparing two texts and synthesising ideas; (6) a timed extended response to finish.`;

function harness(extra = {}) {
  const values = new Map();
  const events = [];
  const current = { jobId: "job", runId: "run", status: "processing", attemptId: "a", invocationId: "i", generationVersion: 1,
    resourceType: "custom", subject: "english", year: 10, answerMode: "answers", createdBy: "tutor", customPrompt: SIX_WEEKS, ...extra };
  const job = () => ({ ...current, ref: {}, resourceLogSink: (_m, data) => events.push(data) });
  const db = { collection: () => ({ doc: () => ({}) }), runTransaction: async (fn) => fn({ get: async () => ({ exists: true, data: () => current }), update: (_ref, patch) => Object.assign(current, patch) }) };
  const storage = { bucket: () => ({ file: (key) => ({ download: async () => {
    if (!values.has(key)) throw Object.assign(new Error("missing"), { code: 404 });
    return [Buffer.from(values.get(key))];
  }, save: async (data) => values.set(key, data) }) }) };
  return { current, values, events, job, db, storage,
    // The worker gives the pipeline and its caller the same job, which is how
    // the pipeline's counts reach the progress display.
    caller(callAi, options = {}, forJob = job()) { return createDurableCaller({ job: forJob, db, storage, callAi, ...options }); } };
}

const question = (number, { tag = "", ...extra } = {}) => ({ number, stem: `Task ${tag}${number}`, type: "short-answer", options: null, marks: 2, parts: null, ...extra });
const timeout = () => Object.assign(new Error("timed out"), { code: "RESOURCE_STAGE_TIMEOUT", resourceControl: true });

// What a call is for, read from the request the way the provider sees it.
function kindOf(req) {
  if (req.systemPrompt.startsWith("Plan the sections")) return "outline";
  if (req.systemPrompt.startsWith("You are finishing")) return "reference";
  if (req.systemPrompt.includes("Write the end-of-topic quiz")) return "quiz";
  if (req.userMessage.includes("ITS PRACTICE QUESTIONS:")) return "rows";
  if (req.userMessage.includes("SECTION PLAN")) return "section";
  if (req.userMessage.includes("SAVED PLAN")) return "batch";
  return "whole";
}
const sectionOf = (req) => ({
  number: Number(req.userMessage.match(/Write ONLY section (\d+), /)[1]),
  items: JSON.parse(req.userMessage.match(/nothing that belongs to another section:\n(\[.*\])/)[1]),
  continues: /The start of this section is already written/.test(req.userMessage),
});

async function run(h, provider, options = {}) {
  for (let i = 0; i < 120; i++) {
    h.current.invocationId = String(i);
    try {
      const job = h.job();
      return await generateSectionedResource({ job, callAi: h.caller(provider, options, job),
        request: { model: "gpt-test", effort: "high", systemPrompt: "whole resource", maxTokens: 96000, userMessage: h.current.customPrompt } });
    } catch (err) { assert.equal(err.code, "RESOURCE_STAGE_YIELD", err.stack); }
  }
  throw new Error("did not finish");
}

const CUSTOM_OUTLINE = { title: "Year 10 Holiday English Booklet", topic: "Preparing for Year 11 English", sections: [
  { title: "Finding a Voice", items: ["Explain narrative voice in three steps", "Exemplar paragraph with a strong voice", "Task: rewrite a flat paragraph", "Task: a 150-word piece"] },
  { title: "Reading Closely", items: ["Explain technique, effect, purpose", "Model analysis of two sentences", "Short-answer tasks, easy to hard"] },
  { title: "Building an Argument", items: ["Explain a thesis", "Exemplar paragraph", "Planning task"] },
] };

function customProvider(calls, { omitHeading = [], fail = () => false } = {}) {
  return async (req) => {
    const kind = kindOf(req);
    calls.push({ kind, req });
    if (kind === "outline") return { parsed: structuredClone(CUSTOM_OUTLINE), provider: "openai" };
    const section = sectionOf(req);
    if (fail(section, req)) throw timeout();
    const title = CUSTOM_OUTLINE.sections[section.number - 1].title;
    const tag = `${section.number}${section.continues ? "b" : ""}-`;
    return { provider: "openai", parsed: { title: "Section", subject: "english", year: 10, resourceType: "custom", topic: null, blocks: [
      ...(section.continues || omitHeading.includes(section.number) ? [] : [{ type: "heading", text: title }]),
      { type: "paragraph", text: `Teaching for ${section.items.join("; ")}` },
      { type: "questionSet", questions: [question(1, { tag }), question(2, { tag })] },
      { type: "markingGuideSection", title: "Guide", guidance: [
        { questionNumber: 1, partLabel: null, markingCriteria: [`criteria ${tag}1`] },
        { questionNumber: 2, partLabel: null, markingCriteria: [`criteria ${tag}2`] }] },
    ] } };
  };
}

describe("a long request is recognised however its size is worded (RES-145)", () => {
  it("reads work given in weeks, days or sessions, and leaves a schedule alone", () => {
    assert.deepEqual(requestedWorkSpan(SIX_WEEKS), { weeks: 6 });
    assert.deepEqual(requestedWorkSpan("two weeks' worth of practice"), { weeks: 2 });
    assert.deepEqual(requestedWorkSpan("a couple of weeks of homework"), { weeks: 2 });
    assert.deepEqual(requestedWorkSpan("10 sessions of revision and 14 days of work"), { sessions: 10, days: 14 });
    assert.deepEqual(requestedWorkSpan("enough for 3 weeks"), { weeks: 3 });
    for (const prompt of ["8 weeks, 4-5 a week", "An essay scaffold for the novel we studied for five weeks", "Exam in 3 weeks", "Week 6 homework", ""]) {
      assert.equal(requestedWorkSpan(prompt), null, prompt);
    }
    assert.equal(longWorkRequested(SIX_WEEKS), "6 weeks");
    assert.equal(longWorkRequested("enough for 8 hours worth"), "8 hours");
    assert.equal(longWorkRequested("about 2 hours worth"), null);
    assert.equal(longWorkRequested("a week of homework"), null);
    // The hours-only reading is unchanged: it never saw this request's size.
    assert.equal(requestedWorkloadMinutes(SIX_WEEKS), null);
  });

  it("writes the long content types in sections, and a short request in one go", () => {
    for (const resourceType of ["custom", "topic-booklet", "study-guide", "diagnostic-test"]) {
      assert.equal(usesSectionedGeneration({ generationVersion: 1, resourceType, customPrompt: SIX_WEEKS }), true, resourceType);
      assert.equal(usesSectionedGeneration({ generationVersion: 1, resourceType, customPrompt: "A lesson on similes with five questions" }), false, resourceType);
      assert.equal(usesSectionedGeneration({ generationVersion: 0, resourceType, customPrompt: SIX_WEEKS }), false, resourceType);
    }
    assert.equal(longRequestReason({ customPrompt: SIX_WEEKS }), "stated_workload");
    assert.equal(longRequestReason({ customPrompt: "A week of homework on fractions" }), "stated_span");
    assert.equal(longRequestReason({ customPrompt: "60 questions across all Year 9 topics" }), "question_count");
    assert.equal(longRequestReason({ customPrompt: "A holiday booklet on Year 9 algebra" }), "long_wording");
    assert.equal(longRequestReason({ customPrompt: "30 minutes a day for two weeks" }), "long_wording");
    assert.equal(longRequestReason({ customPrompt: "Twelve questions on Pythagoras" }), null);
    // One essay and one passage have no sections to write.
    for (const resourceType of ["essay-scaffold", "annotation-task", "worksheet", "mixed-review", "practice-paper"]) {
      assert.equal(canWriteInSections({ generationVersion: 1, resourceType }), false, resourceType);
    }
  });

  it("files the new stages under planning and writing", () => {
    assert.equal(phaseForStage({ stageId: "outline.v1" }), "plan");
    for (const stageId of ["sections.3", "sections.3.a", "closing.reference", "closing.quiz.1", "solutions.subtopic.2"]) assert.equal(phaseForStage({ stageId }), "write", stageId);
  });
});

describe("a long Custom resource is written a section at a time (RES-145)", () => {
  it("outlines it, writes each section in its own saved call and joins them into one booklet", async () => {
    const h = harness();
    const calls = [];
    const { parsed, raw } = await run(h, customProvider(calls, { omitHeading: [2] }));
    assert.deepEqual(calls.map((c) => c.kind), ["outline", "section", "section", "section"]);
    assert.equal(parsed.title, "Year 10 Holiday English Booklet");
    assert.equal(parsed.topic, "Preparing for Year 11 English");
    // Every section sits under its planned heading, added when a response left it out.
    assert.deepEqual(parsed.blocks.filter((b) => b.type === "heading").map((b) => b.text), ["Finding a Voice", "Reading Closely", "Building an Argument"]);
    // Each response numbered from 1; the booklet's questions run 1 to 6.
    const questions = parsed.blocks.filter((b) => b.type === "questionSet").flatMap((b) => b.questions);
    assert.deepEqual(questions.map((q) => q.number), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(questions.map((q) => q.stem), ["Task 1-1", "Task 1-2", "Task 2-1", "Task 2-2", "Task 3-1", "Task 3-2"]);
    // The tutor copy is one block at the end, following its questions' new numbers.
    assert.equal(parsed.blocks.at(-1).type, "markingGuideSection");
    assert.equal(parsed.blocks.filter((b) => b.type === "markingGuideSection").length, 1);
    assert.deepEqual(parsed.blocks.at(-1).guidance.map((row) => [row.questionNumber, row.markingCriteria[0]]),
      [[1, "criteria 1-1"], [2, "criteria 1-2"], [3, "criteria 2-1"], [4, "criteria 2-2"], [5, "criteria 3-1"], [6, "criteria 3-2"]]);
    assert.deepEqual(JSON.parse(raw), parsed);
    validateCustomResource(parsed, { answerMode: "answers" });
  });

  it("tells each section the whole plan, its own items and what is already written", async () => {
    const h = harness();
    const calls = [];
    await run(h, customProvider(calls));
    const [outline, first, second] = calls.map((c) => c.req);
    assert.match(outline.userMessage, /roughly six weeks of work/);
    assert.match(outline.systemPrompt, /Never shrink the request/);
    assert.equal(outline.responseSchema.properties.sections.items.properties.items.type, "array");
    assert.match(first.userMessage, /The whole plan:\n\[\{"section":1,"title":"Finding a Voice"/);
    assert.match(first.userMessage, /Write ONLY section 1, "Finding a Voice"\./);
    assert.match(first.userMessage, /Start with a heading block holding exactly "Finding a Voice"/);
    assert.match(first.userMessage, /one markingGuideSection block at the end/);
    assert.doesNotMatch(first.userMessage, /Already written, in order/);
    assert.match(second.userMessage, /Already written, in order[^\n]*\n\[\{"section":1,"title":"Finding a Voice","holds":\["Finding a Voice","Task 1-1","Task 1-2"\]\}\]/);
    // The section is written with the type's own prompt and schema.
    assert.match(first.systemPrompt, /polished custom educational resource/);
    assert.ok(first.responseSchema.properties.blocks);
    assert.ok(first.maxTokens <= 32000);
    // Prose written from a plan needs less thinking than a whole resource.
    assert.equal(outline.effort, "medium");
    assert.equal(first.effort, "medium");
  });

  it("leaves the tutor copy out when the tutor asked for none", async () => {
    const h = harness({ answerMode: "none" });
    const calls = [];
    await run(h, customProvider(calls));
    assert.doesNotMatch(calls[1].req.userMessage, /markingGuideSection block at the end/);
  });

  it("never writes a finished section twice, and counts sections for the progress display", async () => {
    const h = harness();
    const calls = [];
    await run(h, customProvider(calls));
    assert.equal(h.current.progress.countUnit, "sections");
    assert.equal(h.current.progress.questionCount, 3);
    // A later worker replays the saved stages without a model call.
    const again = [];
    const { parsed } = await run(h, customProvider(again));
    assert.equal(again.length, 0);
    assert.equal(parsed.blocks.filter((b) => b.type === "questionSet").length, 3);
    assert.ok(h.events.some((e) => e.event === "outline.resolved" && e.sectionCount === 3));
  });

  it("splits a section that runs out of time in two, keeping the finished ones", async () => {
    const h = harness();
    const calls = [];
    // Section 1 cannot be written whole; its halves can.
    const provider = customProvider(calls, { fail: (section) => section.number === 1 && section.items.length === 4 });
    const { parsed } = await run(h, provider);
    const sections = calls.filter((c) => c.kind === "section").map((c) => sectionOf(c.req));
    assert.deepEqual(sections.map((s) => [s.number, s.items.length, s.continues]), [[1, 4, false], [1, 2, false], [1, 2, true], [2, 3, false], [3, 3, false]]);
    assert.match(calls.find((c) => c.kind === "section" && sectionOf(c.req).continues).req.userMessage, /Do not repeat the section's heading/);
    // One heading for the split section, and its questions still run on.
    assert.deepEqual(parsed.blocks.filter((b) => b.type === "heading").map((b) => b.text), ["Finding a Voice", "Reading Closely", "Building an Argument"]);
    const questions = parsed.blocks.filter((b) => b.type === "questionSet").flatMap((b) => b.questions);
    assert.deepEqual(questions.map((q) => q.number), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.deepEqual(parsed.blocks.at(-1).guidance.map((row) => row.markingCriteria[0]).slice(0, 4), ["criteria 1-1", "criteria 1-2", "criteria 1b-1", "criteria 1b-2"]);
    assert.equal(h.current.stageRecoveryCount, 1);
    validateCustomResource(parsed, { answerMode: "answers" });
  });

  it("sends back a section the build would refuse, with the rule and the field, and keeps the others", async () => {
    const h = harness({ answerMode: "none" });
    const calls = [];
    const good = customProvider(calls);
    let attempts = 0;
    const provider = async (req) => {
      const result = await good(req);
      // Section 2's first attempt has an empty paragraph.
      if (kindOf(req) === "section" && sectionOf(req).number === 2 && attempts++ === 0) result.parsed.blocks[1] = { type: "paragraph", text: "" };
      return result;
    };
    const { parsed } = await run(h, provider, { fallbackModel: "claude-test" });
    const second = calls.filter((c) => c.kind === "section" && sectionOf(c.req).number === 2);
    assert.equal(second.length, 2);
    assert.match(second[1].req.userMessage, /The prior response failed validation \(section_not_printable: must_be_a_string at custom\.content\[0\]\.text; every block, question and field must have its content\)/);
    assert.equal(calls.filter((c) => c.kind === "section").length, 4);
    validateCustomResource(parsed, { answerMode: "none" });
  });

  it("leaves a block out on the last attempt rather than lose the section", async () => {
    const h = harness({ answerMode: "none" });
    const calls = [];
    const good = customProvider(calls);
    const provider = async (req) => {
      const result = await good(req);
      // Section 2 has an empty list every time.
      if (kindOf(req) === "section" && sectionOf(req).number === 2) result.parsed.blocks.splice(1, 0, { type: "bulletList", items: [] });
      return result;
    };
    const { parsed, warnings } = await run(h, provider, { fallbackModel: "claude-test" });
    // The tutor is told, and still told when a later worker replays the saved section.
    assert.deepEqual(warnings.map((w) => w.code), ["RESOURCE_SECTION_CONTENT_LEFT_OUT"]);
    assert.match(warnings[0].message, /Part of the section "Reading Closely" couldn't be set out and was left out/);
    assert.deepEqual((await run(h, provider, { fallbackModel: "claude-test" })).warnings, warnings);
    assert.equal(JSON.stringify(parsed).includes("blocksLeftOut"), false);
    assert.equal(calls.filter((c) => c.kind === "section" && sectionOf(c.req).number === 2).length, 3);
    assert.equal(parsed.blocks.some((b) => b.type === "bulletList"), false);
    assert.deepEqual(parsed.blocks.filter((b) => b.type === "heading").map((b) => b.text), ["Finding a Voice", "Reading Closely", "Building an Argument"]);
    assert.ok(h.events.some((e) => e.event === "sections.blocks_left_out" && e.droppedCount === 1));
    validateCustomResource(parsed, { answerMode: "none" });
  });

  it("does not check a maths question for a diagram that is drawn later", async () => {
    const h = harness({ subject: "maths", answerMode: "none" });
    const calls = [];
    const good = customProvider(calls);
    const provider = async (req) => {
      const result = await good(req);
      if (kindOf(req) === "section") {
        result.parsed.blocks = result.parsed.blocks.filter((b) => b.type !== "markingGuideSection");
        result.parsed.blocks.find((b) => b.type === "questionSet").questions[0] = { ...question(1), diagramType: "right-triangle", diagramRequired: true, diagram: null, diagramBrief: "legs 3 and 4" };
      }
      return result;
    };
    const { parsed } = await run(h, provider);
    assert.equal(calls.filter((c) => c.kind === "section").length, 3);
    assert.equal(parsed.blocks.filter((b) => b.type === "questionSet").flatMap((b) => b.questions).filter((q) => q.diagramType === "right-triangle").length, 3);
  });

  it("fills in a subject or year a response left blank", async () => {
    const h = harness({ answerMode: "none" });
    const good = customProvider([]);
    const { parsed } = await run(h, async (req) => {
      const result = await good(req);
      if (kindOf(req) === "section") Object.assign(result.parsed, { subject: "", year: 0 });
      return result;
    });
    assert.equal(parsed.subject, "english");
    assert.equal(parsed.year, 10);
    validateCustomResource(parsed, { answerMode: "none" });
  });

  it("is never handed to the one-call rewrite that repairs a short resource", () => {
    const { canRepairJob } = require("../../src/resources");
    const job = { generationVersion: 1, resourceType: "custom", generatedJson: "{}", outputPath: null };
    assert.equal(canRepairJob({ ...job, customPrompt: "Five questions on similes" }), true);
    assert.equal(canRepairJob({ ...job, customPrompt: SIX_WEEKS }), false);
    // Handed to sections after its single call ran out of time.
    assert.equal(writtenInSections({ ...job, customPrompt: "Everything for Year 11", stageRecovery: { abc: { failures: 1, split: true } } }), true);
    assert.equal(canRepairJob({ ...job, customPrompt: "Everything for Year 11", stageRecovery: { abc: { failures: 1, split: true } } }), false);
    assert.equal(writtenInSections({ ...job, resourceType: "essay-scaffold", customPrompt: SIX_WEEKS }), false);
  });

  it("asks again for a plan it cannot use, with the reason", () => {
    const job = { resourceType: "custom" };
    const reason = (parsed) => { try { validateOutline({ parsed }, job); return null; } catch (err) { return `${err.code}: ${err.reason}`; } };
    assert.equal(reason(structuredClone(CUSTOM_OUTLINE)), null);
    assert.match(reason({ title: "T", sections: [] }), /RESOURCE_PLAN_INVALID: outline_sections_empty/);
    assert.match(reason({ title: "T", sections: [{ title: "A", items: [] }] }), /outline_section_items_empty/);
    assert.match(reason({ title: "T", sections: [{ title: "A", items: ["x"] }, { title: "a ", items: ["y"] }] }), /outline_section_titles_repeat/);
    assert.match(reason({ title: "T", sections: Array.from({ length: 41 }, (_, i) => ({ title: `S${i}`, items: ["x"] })) }), /outline_too_many_sections/);
    assert.throws(() => validateOutline({ parsed: { title: "T", topics: [], sections: [{ title: "A", items: Array.from({ length: 201 }, (_, i) => `q${i}`) }] } }, { resourceType: "diagnostic-test" }), { code: "RESOURCE_SIZE_LIMIT" });
  });
});

const BOOKLET_OUTLINE = { title: "Quadratics", topic: "Quadratic equations", learningObjectives: ["Factorise quadratics", "Solve quadratic equations"], nesaOutcomes: null, sections: [
  { title: "Factorising", items: ["Explain common factors", "Worked example", "Practice questions"] },
  { title: "Solving", items: ["Explain the null factor law", "Worked example", "Practice questions"] },
  { title: "Graphing", items: ["Explain the parabola", "Worked example", "Practice questions"] },
] };

function bookletProvider(calls, { failQuiz = () => false } = {}) {
  return async (req) => {
    const kind = kindOf(req);
    calls.push({ kind, req });
    if (kind === "outline") return { parsed: structuredClone(BOOKLET_OUTLINE) };
    if (kind === "reference") return { parsed: { quickReference: [{ concept: "Null factor law", summary: "If ab = 0 then a = 0 or b = 0." }] } };
    if (kind === "rows") {
      const questions = JSON.parse(req.userMessage.split("ITS PRACTICE QUESTIONS:\n")[1]);
      return { parsed: { subTopicAnswers: questions.map((q) => ({ subTopicTitle: "whatever the model called it", questionNumber: q.number, partLabel: null, answer: `answer ${q.number}`, workingOut: null })) } };
    }
    if (kind === "quiz") {
      const covers = JSON.parse(req.userMessage.split("already written:\n\n")[1].split("\n\nNumber this part")[0].split("\n\nThe prior response")[0]);
      if (failQuiz(covers)) throw timeout();
      const start = Number(req.userMessage.match(/Number this part's quiz questions from (\d+)/)?.[1] || 1);
      const questions = covers.map((subTopic, i) => question(start + i, { stem: `Quiz on ${subTopic.title}` }));
      return { parsed: { endQuiz: { sections: [{ title: "Short answer", questions }] },
        answers: { subTopicAnswers: [], endQuizAnswers: questions.map((q) => ({ section: "Short answer", questionNumber: q.number, partLabel: null, answer: "x", workingOut: null })) } } };
    }
    const section = sectionOf(req);
    return { parsed: { title: "Part", subject: "maths", year: 10, topic: "Part", learningObjectives: [], nesaOutcomes: null, quickReference: null,
      subTopics: [{ title: `A different title ${section.number}`, explanation: `Explains ${section.items[0]}`, definitions: [{ term: `term ${section.number}`, definition: "d" }],
        workedExamples: null, tip: null, commonMistake: null,
        // The response numbers carelessly; the booklet numbers each sub-topic from 1.
        practiceQuestions: [question(4, { stem: `Practice ${section.number}a` }), question(4, { stem: `Practice ${section.number}b` })] }] } };
  };
}

describe("a long topic booklet is written a sub-topic at a time (RES-145)", () => {
  it("writes each sub-topic, its answers, the quick reference and the quiz as separate saved stages", async () => {
    const h = harness({ resourceType: "topic-booklet", subject: "maths", answerMode: "answers" });
    const calls = [];
    const { parsed } = await run(h, bookletProvider(calls));
    assert.deepEqual(calls.map((c) => c.kind), ["outline", "section", "section", "section", "reference", "rows", "rows", "rows", "quiz"]);
    assert.equal(parsed.title, "Quadratics");
    assert.deepEqual(parsed.learningObjectives, ["Factorise quadratics", "Solve quadratic equations"]);
    // The planned titles win, and each sub-topic's questions run from 1.
    assert.deepEqual(parsed.subTopics.map((s) => s.title), ["Factorising", "Solving", "Graphing"]);
    assert.deepEqual(parsed.subTopics.map((s) => s.practiceQuestions.map((q) => q.number)), [[1, 2], [1, 2], [1, 2]]);
    assert.deepEqual(parsed.quickReference, [{ concept: "Null factor law", summary: "If ab = 0 then a = 0 or b = 0." }]);
    // Every practice answer is filed under its sub-topic's real title.
    assert.deepEqual(parsed.answers.subTopicAnswers.map((row) => [row.subTopicTitle, row.questionNumber]),
      [["Factorising", 1], ["Factorising", 2], ["Solving", 1], ["Solving", 2], ["Graphing", 1], ["Graphing", 2]]);
    assert.equal(parsed.endQuiz.sections[0].questions.length, 3);
    assert.equal(parsed.answers.endQuizAnswers.length, 3);
    validateTopicBookletResource(parsed, { answerMode: "answers" });

    const section = calls[1].req;
    // Maths sections keep the generator's own thinking depth.
    assert.equal(section.effort, "high");
    assert.match(section.userMessage, /"subTopics" must hold exactly one sub-topic, titled exactly "Factorising"/);
    assert.match(section.systemPrompt, /Do not write the end-of-topic quiz or the marking guide/);
    assert.ok(section.responseSchema.properties.subTopics && !section.responseSchema.properties.endQuiz);
    const quiz = calls.at(-1).req;
    assert.match(quiz.systemPrompt, /tutor copy for the quiz\./);
    assert.match(quiz.systemPrompt, /leave "subTopicAnswers" empty/);
    assert.ok(quiz.responseSchema.properties.endQuiz);
  });

  it("writes a sub-topic again when the build would refuse it", async () => {
    const h = harness({ resourceType: "topic-booklet", subject: "maths", answerMode: "none" });
    const calls = [];
    const good = bookletProvider(calls);
    let attempts = 0;
    const { parsed } = await run(h, async (req) => {
      const result = await good(req);
      if (kindOf(req) === "section" && sectionOf(req).number === 1 && attempts++ === 0) result.parsed.subTopics[0].explanation = "";
      return result;
    }, { fallbackModel: "claude-test" });
    const first = calls.filter((c) => c.kind === "section" && sectionOf(c.req).number === 1);
    assert.equal(first.length, 2);
    assert.match(first[1].req.userMessage, /section_not_printable: \w+ at topicBooklet\.subTopics\[0\]\.explanation/);
    assert.equal(parsed.subTopics[0].explanation, "Explains Explain common factors");
  });

  it("writes no practice answers when the tutor asked for none", async () => {
    const h = harness({ resourceType: "topic-booklet", subject: "maths", answerMode: "none" });
    const calls = [];
    const { parsed } = await run(h, bookletProvider(calls));
    assert.equal(calls.filter((c) => c.kind === "rows").length, 0);
    assert.deepEqual(parsed.answers.subTopicAnswers, []);
  });

  it("splits the quiz between sub-topics when it runs out of time, numbering it through", async () => {
    const h = harness({ resourceType: "topic-booklet", subject: "maths", answerMode: "answers" });
    const calls = [];
    const { parsed } = await run(h, bookletProvider(calls, { failQuiz: (covers) => covers.length === 3 }));
    assert.equal(calls.filter((c) => c.kind === "quiz").length, 3);
    // Both parts used the same heading: one printed section, numbered 1 to 3.
    assert.equal(parsed.endQuiz.sections.length, 1);
    assert.deepEqual(parsed.endQuiz.sections[0].questions.map((q) => [q.number, q.stem]), [[1, "Quiz on Factorising"], [2, "Quiz on Solving"], [3, "Quiz on Graphing"]]);
    assert.deepEqual(parsed.answers.endQuizAnswers.map((row) => row.questionNumber), [1, 2, 3]);
    validateTopicBookletResource(parsed, { answerMode: "answers" });
  });

  it("sends back a quiz the build would refuse", async () => {
    const h = harness({ resourceType: "topic-booklet", subject: "maths", answerMode: "none" });
    const calls = [];
    const good = bookletProvider(calls);
    let attempts = 0;
    const { parsed } = await run(h, async (req) => {
      const result = await good(req);
      if (kindOf(req) === "quiz" && attempts++ === 0) result.parsed.endQuiz.sections[0].title = " ";
      if (kindOf(req) === "quiz" && attempts === 2) result.parsed.endQuiz.sections[0].questions[0].stem = "";
      return result;
    }, { fallbackModel: "claude-test" });
    const quizzes = calls.filter((c) => c.kind === "quiz");
    assert.equal(quizzes.length, 3);
    assert.match(quizzes[1].req.userMessage, /quiz_section_title_missing: give quiz section 1 a title/);
    assert.match(quizzes[2].req.userMessage, /section_not_printable: \w+ at topicBooklet\.endQuiz\.sections\[0\]\.questions\[0\]\.stem/);
    validateTopicBookletResource(parsed, { answerMode: "none" });
  });

  it("writes an English booklet's marking guide by section title", async () => {
    const h = harness({ resourceType: "topic-booklet", subject: "english", answerMode: "answers" });
    const content = { title: "Poetry", subject: "english", year: 10, topic: "Poetry", learningObjectives: ["x"], nesaOutcomes: null, quickReference: null,
      subTopics: [{ title: "Imagery", explanation: "e", definitions: null, modelAnalysis: null, exemplarParagraph: null, tip: null, commonMistake: null, practiceQuestions: [question(1), question(2)] }] };
    const provider = async (req) => (kindOf(req) === "rows"
      ? { parsed: { markingGuide: [1, 2].map((n) => ({ section: "x", questionNumber: n, partLabel: null, markingCriteria: ["c"] })) } }
      : { parsed: { endQuiz: { sections: [{ title: "Quiz", questions: [question(1)] }] }, markingGuide: [{ section: "Quiz", questionNumber: 1, partLabel: null, markingCriteria: ["c"] }] } });
    let assessment;
    for (let i = 0; i < 10 && !assessment; i++) {
      h.current.invocationId = String(i);
      assessment = await writeBookletAssessment({ job: h.job(), callAi: h.caller(provider), content,
        request: { model: "gpt-test", systemPrompt: "whole", maxTokens: 96000, userMessage: "poetry" } }).catch((err) => { assert.equal(err.code, "RESOURCE_STAGE_YIELD", err.stack); });
    }
    assert.deepEqual(assessment.markingGuide.map((row) => [row.section, row.questionNumber]), [["Imagery", 1], ["Imagery", 2], ["Quiz", 1]]);
    validateTopicBookletResource({ ...content, ...assessment }, { answerMode: "answers" });
  });
});

describe("a long study guide and diagnostic test (RES-145)", () => {
  it("writes a study guide a section at a time, then its quick reference", async () => {
    const h = harness({ resourceType: "study-guide", subject: "maths", answerMode: "none" });
    const outline = { title: "Year 10 Maths", topics: ["Algebra", "Trigonometry"], sections: [
      { title: "Algebra", items: ["Summary", "Key points"] }, { title: "Trigonometry", items: ["Summary", "Key points"] }] };
    const calls = [];
    const { parsed } = await run(h, async (req) => {
      const kind = kindOf(req);
      calls.push({ kind, req });
      if (kind === "outline") return { parsed: structuredClone(outline) };
      if (kind === "reference") return { parsed: { quickReference: null } };
      const section = sectionOf(req);
      return { parsed: { title: "Part", subject: "maths", year: 10, topics: ["Part"], quickReference: null,
        sections: [{ title: "Renamed", summary: `Summary ${section.number}`, keyPoints: [`Point ${section.number}`], definitions: null, formulas: null }] } };
    });
    assert.deepEqual(calls.map((c) => c.kind), ["outline", "section", "section", "reference"]);
    assert.match(calls[1].req.userMessage, /"sections" must hold exactly one section, titled exactly "Algebra"/);
    assert.deepEqual(parsed.sections.map((s) => [s.title, s.summary]), [["Algebra", "Summary 1"], ["Trigonometry", "Summary 2"]]);
    assert.deepEqual(parsed.topics, ["Algebra", "Trigonometry"]);
    assert.equal(parsed.quickReference, null);
    assert.match(calls[2].req.userMessage, /"holds":\["Point 1"\]/);
    validateStudyGuideResource(parsed, {});
  });

  it("writes a diagnostic test in numbered batches of its planned questions", async () => {
    const h = harness({ resourceType: "diagnostic-test", subject: "maths", answerMode: "answers", customPrompt: "A diagnostic of 24 questions across Year 9, enough for 5 hours of work" });
    const outline = { title: "Year 9 Diagnostic", topics: ["Number", "Algebra"], sections: [
      { title: "Number", items: Array.from({ length: 12 }, (_, i) => `number skill ${i + 1}`) },
      { title: "Algebra", items: Array.from({ length: 12 }, (_, i) => `algebra skill ${i + 1}`) }] };
    const calls = [];
    const provider = async (req) => {
      const kind = kindOf(req);
      calls.push({ kind, req });
      if (kind === "outline") return { parsed: structuredClone(outline) };
      const wanted = JSON.parse(req.userMessage.match(/SAVED PLAN .*?: (\[.*\])/)[1]);
      // The first batch of ten cannot be written whole.
      if (wanted.length === 10 && wanted[0].number === 1) throw timeout();
      return { parsed: { title: "Batch", subject: "maths", year: 9, topics: ["Batch"], totalMarks: wanted.length,
        questions: wanted.map((spec) => ({ number: spec.number, subTopic: "wrong", stem: `Q on ${spec.skill}`, type: "short-answer", options: null, marks: 1, diagram: null, diagramRequired: false })),
        answers: wanted.map((spec) => ({ questionNumber: spec.number, subTopic: spec.subTopic, answer: "1", note: null, workingOut: null })) } };
    };
    const { parsed } = await run(h, provider);
    assert.deepEqual(calls.filter((c) => c.kind === "batch").map((c) => JSON.parse(c.req.userMessage.match(/SAVED PLAN .*?: (\[.*\])/)[1]).map((s) => s.number)).map((n) => [n[0], n.at(-1)]),
      [[1, 10], [1, 5], [6, 10], [11, 20], [21, 24]]);
    assert.deepEqual(parsed.questions.map((q) => q.number), Array.from({ length: 24 }, (_, i) => i + 1));
    assert.deepEqual([...new Set(parsed.questions.map((q) => q.subTopic))], ["Number", "Algebra"]);
    assert.equal(parsed.answers.length, 24);
    assert.equal(parsed.totalMarks, 24);
    assert.equal(parsed.title, "Year 9 Diagnostic");
    assert.equal(h.current.progress.questionCount, 24);
    assert.equal(h.current.progress.countUnit, undefined);
    validateDiagnosticTestResource(parsed, { answerMode: "answers" });
  });

  it("sends a batch back when it is not the questions that were planned", async () => {
    const h = harness({ resourceType: "diagnostic-test", subject: "maths", answerMode: "answers" });
    const outline = { title: "D", topics: ["Number"], sections: [{ title: "Number", items: ["a", "b"] }] };
    const provider = async (req) => (kindOf(req) === "outline" ? { parsed: structuredClone(outline) }
      : { parsed: { title: "B", subject: "maths", year: 9, topics: [], totalMarks: 1, questions: [{ number: 1, subTopic: "Number", stem: "only one", type: "short-answer", options: null, marks: 1 }], answers: [] } });
    let last;
    for (let i = 0; i < 6; i++) {
      h.current.invocationId = String(i);
      last = await generateSectionedResource({ job: h.job(), callAi: h.caller(provider, { fallbackModel: "claude-test" }),
        request: { model: "gpt-test", systemPrompt: "whole", maxTokens: 96000, userMessage: "diagnostic" } }).catch((err) => err);
      if (last.code !== "RESOURCE_STAGE_YIELD") break;
    }
    assert.equal(last.code, "RESOURCE_RECOVERY_EXHAUSTED");
    assert.match(Object.values(h.current.stageRecovery)[0].lastReason, /batch_questions_mismatch: write exactly questions 1 to 2/);
  });
});

describe("the worker chooses sections, and falls back to them (RES-145)", () => {
  const { runGenerationPipeline } = require("../../src/resources");
  const stop = () => Object.assign(new Error("stop"), { code: "STOP_HERE" });

  for (const resourceType of ["custom", "topic-booklet", "study-guide", "diagnostic-test"]) {
    it(`outlines a six-week ${resourceType} instead of refusing it or writing it in one call`, async () => {
      const h = harness({ resourceType, answerMode: "none" });
      const seen = [];
      const err = await runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, enablePdTextSourcing: false,
        callAi: h.caller(async (req) => { seen.push(kindOf(req)); throw stop(); }) }).catch((e) => e);
      assert.notEqual(err.code, "RESOURCE_SIZE_LIMIT");
      assert.deepEqual(seen, ["outline"]);
    });
  }

  for (const resourceType of ["essay-scaffold", "annotation-task"]) {
    it(`still refuses a six-week ${resourceType} before any model call, and says where a long booklet goes`, async () => {
      const h = harness({ resourceType, answerMode: "none" });
      let calls = 0;
      await assert.rejects(runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, enablePdTextSourcing: false, callAi: h.caller(async () => { calls++; return { parsed: {} }; }) }),
        (err) => err.code === "RESOURCE_SIZE_LIMIT" && /about 6 weeks of work, more than this resource type can hold.*use a Custom resource, Topic booklet, Mixed review, Worksheet or Practice paper/.test(err.message));
      assert.equal(calls, 0);
    });
  }

  it("writes a short Custom request in one call", async () => {
    const h = harness({ answerMode: "none", customPrompt: "A one-page lesson on similes with five questions" });
    const seen = [];
    await runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, enablePdTextSourcing: false,
      callAi: h.caller(async (req) => { seen.push(kindOf(req)); throw stop(); }) }).catch(() => {});
    assert.deepEqual(seen, ["whole"]);
  });

  for (const resourceType of ["custom", "topic-booklet", "study-guide", "diagnostic-test"]) {
    it(`hands a ${resourceType} whose single call ran out of time to sections, not to the same call again`, async () => {
      // A long request whose size the check cannot read.
      const h = harness({ resourceType, answerMode: "none", customPrompt: "Everything a Year 10 student needs before Year 11, in full depth." });
      const seen = [];
      const provider = async (req) => {
        seen.push(kindOf(req));
        throw kindOf(req) === "whole" ? timeout() : stop();
      };
      const attempt = () => runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, enablePdTextSourcing: false, callAi: h.caller(provider, { fallbackModel: "claude-test" }) }).catch((e) => e);
      assert.equal((await attempt()).code, "RESOURCE_STAGE_YIELD");
      assert.equal(Object.values(h.current.stageRecovery)[0].split, true);
      assert.equal((await attempt()).code, "STOP_HERE");
      // One call timed out; the next worker went straight to the outline.
      assert.deepEqual(seen, ["whole", "outline"]);
      assert.ok(h.events.some((e) => e.event === "sections.fallback" && e.reason === "one_call_timed_out"));
    });
  }

  it("keeps a booklet's finished content when only its quiz and tutor copy ran out of time", async () => {
    const h = harness({ resourceType: "topic-booklet", subject: "maths", answerMode: "answers", customPrompt: "A booklet on quadratics." });
    const seen = [];
    const content = { title: "Quadratics", subject: "maths", year: 10, topic: "Quadratics", learningObjectives: ["x"], nesaOutcomes: null, quickReference: null,
      subTopics: [{ title: "Factorising", explanation: "e", definitions: null, workedExamples: null, tip: null, commonMistake: null, practiceQuestions: [question(1)] }] };
    const provider = async (req) => {
      const kind = kindOf(req);
      // The one-call assessment is the "quiz" prompt with the whole booklet's tutor copy.
      const whole = kind === "quiz" && /tutor copy for the whole booklet/.test(req.systemPrompt);
      seen.push(whole ? "assessment" : kind);
      if (kind === "whole") return { parsed: structuredClone(content) };
      if (whole) throw timeout();
      throw stop();
    };
    const attempt = () => runGenerationPipeline(h.job(), { db: h.db, storage: h.storage, enablePdTextSourcing: false, callAi: h.caller(provider, { fallbackModel: "claude-test" }) }).catch((e) => e);
    let last;
    for (let i = 0; i < 6; i++) { last = await attempt(); if (last.code !== "RESOURCE_STAGE_YIELD") break; }
    assert.equal(last.code, "STOP_HERE");
    // The content was written once; its answers are written in parts against it.
    assert.deepEqual(seen, ["whole", "assessment", "rows"]);
    assert.ok(h.events.some((e) => e.event === "sections.fallback" && e.reason === "assessment_timed_out"));
  });
});

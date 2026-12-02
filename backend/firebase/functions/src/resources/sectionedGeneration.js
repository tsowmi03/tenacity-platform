"use strict";

/**
 * RES-145. A long content resource is written one section at a time.
 *
 * On 2 December 2026 a Year 10 English Custom booklet asking for "roughly six
 * weeks of work" failed after 18 minutes with nothing saved: one model call
 * could not write it inside the six-minute stage limit, and the retry and the
 * backup model were sent the same call. RES-140 had moved mixed reviews to
 * saved batches of questions, but a Custom resource, topic booklet or study
 * guide is teaching content, with no list of questions to batch.
 *
 * These types, and the diagnostic test, are now outlined first (a title and
 * the items for each section) and then written a section at a time. Each
 * section is its own saved stage, so a finished one is never written again; a
 * section that runs out of time is split in two where its shape allows. The
 * sections are joined into the same document a single call returns, so the
 * rest of the pipeline (diagrams, sourced texts, checks, the build) is
 * unchanged.
 *
 * A request is written this way when it reads as long, and also when its
 * single call runs out of time, so a size worded in a way the check does not
 * read still finishes.
 */

const { controlError, requestedQuestionCount, MAX_QUESTIONS } = require("./durableStages");
const { longWorkRequested, requestedWorkSpan } = require("./contentVerification");
const { buildSystemPrompt, isEnglishSubject } = require("./promptBuilder");
const { buildResponseSchema, buildSplitResponseSchemas, arrayOf, nullable, obj, str } = require("./responseSchema");
const { validateAnswers } = require("./plannedGeneration");
const { noteProgress } = require("./progressModel");
const { resourceEvent } = require("./resourceLog");
const { failureFields } = require("./failureName");
const { validateCustomResource } = require("./builder/custom");
const { validateDiagnosticTestResource } = require("./builder/diagnosticTest");
const { validateStudyGuideResource } = require("./builder/studyGuide");
const { validateSubTopic } = require("./builder/topicBooklet");
const { validateQuestionArray } = require("./builder/validation");

const LABELS = Object.freeze({
  custom: "custom resource",
  "topic-booklet": "topic booklet",
  "study-guide": "study guide",
  "diagnostic-test": "diagnostic test",
});
const MAX_SECTIONS = 40;
const MAX_ITEMS = 8;
const SECTION_MAX_TOKENS = 32000;
// Thinking depth for the outline and for English sections. At the generator's
// usual "high", the first live run of the request that failed spent 255 s on
// its outline and 232 s on one section, over half of each on reasoning: two
// thirds of the six-minute stage limit, and two and a half hours for the
// booklet's 36 sections. A section is written from a detailed plan, which is
// prose, not problem-solving. Maths sections keep "high": their worked
// examples are calculated, and nothing checks those afterwards.
const SECTION_EFFORT = "medium";
const TUTOR_COPY_MAX_TOKENS = 16000;
// Past this many questions a single call is the long way round whatever the
// request says about time.
const LONG_QUESTION_COUNT = 30;
// A section whose items can be shared between two calls. A sub-topic or a
// study-guide section is one object, and is retried whole instead.
const SPLITTABLE = new Set(["custom"]);
const DIGEST_LIMIT = 16;

// Wordings of a long booklet that give no amount of work the size check can
// read. Only used to choose sections up front: a wrong guess costs a few short
// calls, never a refusal.
const WEEK_COUNT = String.raw`(?:\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|a\s+few|a\s+couple\s+of)`;
const LONG_HINTS = [
  /\bholiday\s+(?:homework\s+|work\s+|revision\s+|study\s+)?(?:booklet|pack|package|program(?:me)?)\b/i,
  /\b(?:term|semester|year)['’]?s?\s+(?:worth|of\s+(?:work|homework|revision|content))\b/i,
  /\b(?:whole|entire|full)\s+(?:term|semester|holidays?)\b/i,
  new RegExp(String.raw`\b(?:for|over|across|spanning|lasting)\s+(?:the\s+)?(?:next\s+|about\s+|roughly\s+)?${WEEK_COUNT}\s+weeks\b`, "i"),
];

function canWriteInSections(job) {
  return job?.generationVersion === 1 && Object.hasOwn(LABELS, job.resourceType);
}

/** Why a request reads as too long for one call, or null. */
function longRequestReason(job) {
  const prompt = job?.customPrompt || "";
  if (longWorkRequested(prompt)) return "stated_workload";
  const span = requestedWorkSpan(prompt) || {};
  if (span.weeks >= 1 || span.days >= 4 || span.sessions >= 5) return "stated_span";
  if (requestedQuestionCount(prompt) > LONG_QUESTION_COUNT) return "question_count";
  return LONG_HINTS.some((hint) => hint.test(prompt)) ? "long_wording" : null;
}

function usesSectionedGeneration(job) {
  return canWriteInSections(job) && Boolean(longRequestReason(job));
}

/**
 * Whether this job's content was (or is being) written in sections: chosen up
 * front, or handed over when a single call ran out of time. Such a resource is
 * never rewritten whole in one call to repair it: that is the call that
 * cannot finish.
 */
function writtenInSections(job) {
  return canWriteInSections(job) && (Boolean(longRequestReason(job)) || Object.values(job.stageRecovery || {}).some((entry) => entry?.split === true));
}

const invalid = (code, message, reason) => { throw Object.assign(controlError(code, message), { reason }); };

// A copy without its diagram fields. Diagrams are drawn after the writing, so
// a question that names one does not have it yet and is not checked for it.
const DIAGRAM_KEYS = new Set(["diagram", "diagramType", "diagramRequired", "diagramBrief"]);
function withoutDiagrams(node) {
  if (Array.isArray(node)) return node.map(withoutDiagrams);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => !DIAGRAM_KEYS.has(key)).map(([key, value]) => [key, withoutDiagrams(value)]));
}

/**
 * Why the document build would refuse this content, or null. The build's own
 * checks are run on each section as it is written, so a section with an empty
 * block or a question with no text is written again by itself, with the
 * reason, instead of failing a long booklet at the build once every section
 * is done. The reason is the rule and the field, never the content.
 */
function buildRefuses(check) {
  try {
    check();
    return null;
  } catch (err) {
    if (err?.name !== "ResourceValidationError") throw err;
    const { reason, fieldPath } = failureFields(err);
    return `section_not_printable: ${[reason || "invalid", fieldPath].filter(Boolean).join(" at ")}; every block, question and field must have its content`;
  }
}
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const text = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");
const sameTitle = (a, b) => text(a).toLowerCase() === text(b).toLowerCase();

// ---------------------------------------------------------------------------
// The outline
// ---------------------------------------------------------------------------

function outlineSchema(job, hasTopicSources) {
  const extras = {
    custom: { topic: nullable(str) },
    "topic-booklet": { topic: str, learningObjectives: arrayOf(str), nesaOutcomes: nullable(arrayOf(str)),
      ...(hasTopicSources ? { frontStimulusSourceNumbers: arrayOf({ type: "integer" }) } : {}) },
    "study-guide": { topics: arrayOf(str) },
    "diagnostic-test": { topics: arrayOf(str) },
  }[job.resourceType];
  return obj({ title: str, ...extras, sections: arrayOf(obj({ title: str, items: arrayOf(str) })) });
}

const OUTLINE_RULES = Object.freeze({
  custom: `Each section is one part of the resource under its own heading: the tutor's own parts in the tutor's order, with a long part planned as several sections. Give any opening or closing the tutor asks for (an introduction, a checklist, goal-setting) its own section. "topic" is the resource's overall topic, or null.`,
  "topic-booklet": `Each section is one sub-topic that teaches something new: its explanation, key terms, worked examples or model analysis, and its practice questions. Never plan a quiz, review, revision or mixed-practice section: the end-of-topic quiz is written separately. "topic" is the booklet's topic. "learningObjectives" lists what the whole booklet teaches. Set "nesaOutcomes" to null unless formal NESA outcomes are supplied in the tutor's instructions or reference material, or are clearly inferable from them.`,
  "study-guide": `Each section is one revision section of the guide: its summary, key points, definitions and the formulas, quotations or context it needs. "topics" lists the topics the guide covers.`,
  "diagnostic-test": `Each section is one sub-topic the test checks, titled with the sub-topic's plain name. Each of its items is ONE question: the skill it tests and how hard it is. Plan one or two questions for each sub-topic unless the tutor asks for more, covering breadth, not depth. "topics" lists the topics the test covers.`,
});

function outlinePrompt(job, hasTopicSources) {
  const type = job.resourceType;
  return `Plan the sections of a ${LABELS[type]} for a Year ${job.year} ${job.subject} student at Tenacity Tutoring; do not write its content. Return the supplied JSON schema.
The resource is too long to write in one go, so it is written one section at a time from this plan and the sections are joined in order into one document.
Work out how much the tutor asked for (a total working time, or a number of weeks, sessions, topics or questions) and plan enough sections to hold all of it. Never shrink the request to make it easier to write. ${type === "diagnostic-test" ? "" : "A section is one stretch of work a student does in one sitting: about 20 to 40 minutes, or up to 90 minutes for a longer task the tutor asks for. "}Plan at most ${MAX_SECTIONS} sections: when the request needs more, make each section hold more.
${OUTLINE_RULES[type]}
Give each section a "title", the heading the student sees. Follow every rule the tutor gives about structure and headings (for example, not dividing or labelling the work by week or day). Give each section its "items": ${type === "diagnostic-test" ? "one short line for each question" : `2 to ${MAX_ITEMS - 2} lines, in the order they appear, each naming one thing the section contains and what it is about (an explanation and the concept it breaks down, a model or exemplar and what it shows, a reading text and its kind, each task with its skill and difficulty)`}. Keep every item to one line of at most 15 words. Items are instructions to the writer and are never printed.
Sequence the sections as the tutor asks; where they do not say, build from easier to harder. No two sections may teach or test the same thing, and every section title must be different. "title" is the title of the whole resource.${hasTopicSources ? `\nThe verified texts in the user message are numbered. Put a source number in "frontStimulusSourceNumbers" when the complete text should appear once in the opening Stimulus booklet (one shared text used across several sub-topics); use [] when every source belongs beside its own sub-topic.` : ""}`;
}

function validateOutline(result, job) {
  const outline = result?.parsed;
  const bad = (reason) => invalid("RESOURCE_PLAN_INVALID", "The section plan was not usable. Retry this stage.", reason);
  if (!isObject(outline) || !text(outline.title)) bad("outline_title_missing");
  const sections = outline.sections;
  if (!Array.isArray(sections) || !sections.length) bad("outline_sections_empty: plan at least one section");
  if (sections.length > MAX_SECTIONS) bad(`outline_too_many_sections: plan at most ${MAX_SECTIONS} sections, each holding more`);
  for (const [i, section] of sections.entries()) {
    if (!isObject(section) || !text(section.title)) bad(`outline_section_title_missing: section ${i + 1}`);
    if (!Array.isArray(section.items) || !section.items.some(text)) bad(`outline_section_items_empty: section ${i + 1} needs its items`);
  }
  const titles = sections.map((section) => text(section.title).toLowerCase());
  if (new Set(titles).size !== titles.length) bad("outline_section_titles_repeat: every section title must be different");
  if (job.resourceType === "topic-booklet" && !(Array.isArray(outline.learningObjectives) && outline.learningObjectives.some(text))) bad("outline_learning_objectives_empty");
  if (job.resourceType === "diagnostic-test" && sections.reduce((n, section) => n + section.items.filter(text).length, 0) > MAX_QUESTIONS) {
    throw controlError("RESOURCE_SIZE_LIMIT", `The resolved request exceeds ${MAX_QUESTIONS} questions. Split it into smaller resources.`);
  }
}

// The saved outline with its titles trimmed and blank items dropped.
function tidyOutline(outline) {
  return { ...outline, title: text(outline.title),
    sections: outline.sections.map((section) => ({ title: text(section.title), items: section.items.map(text).filter(Boolean) })) };
}

// ---------------------------------------------------------------------------
// Joining
// ---------------------------------------------------------------------------

// What a written section holds, in a few short lines, so a later section does
// not repeat it.
function covered(node, out = []) {
  if (Array.isArray(node)) { node.forEach((child) => covered(child, out)); return out; }
  if (!isObject(node)) return out;
  const add = (value) => { if (text(value) && out.length < DIGEST_LIMIT) out.push(text(value).slice(0, 100)); };
  if (node.type === "heading") add(node.text);
  if (node.type === "noteBox" || Array.isArray(node.steps)) add(node.title);
  add(node.stem);
  add(node.term);
  add(node.quote);
  if (Array.isArray(node.keyPoints)) node.keyPoints.slice(0, 4).forEach(add);
  Object.values(node).forEach((child) => covered(child, out));
  return out;
}

const isTextEntry = (entry) => isObject(entry) && entry.kind !== "image";
function addedStimulus(parsed, existing) {
  return (Array.isArray(parsed?.stimulus) ? parsed.stimulus : []).filter(isTextEntry)
    .filter((entry) => !existing.some((have) => (text(have.title) && sameTitle(have.title, entry.title)) || (text(have.body) && text(have.body) === text(entry.body))));
}

/**
 * Custom sections joined into one resource. Each response numbered its own
 * questions from 1, so the questions are renumbered through the whole
 * resource and each response's tutor copy follows its questions. The tutor
 * copy is gathered at the end, where a single call puts it.
 */
function joinCustom(outline, parts, first) {
  const blocks = [];
  const tutor = { answerSection: [], markingGuideSection: [] };
  let next = 1;
  let dropped = 0;
  for (const part of parts) {
    const numbers = new Map();
    const rows = [];
    const body = [];
    for (const block of Array.isArray(part.parsed.blocks) ? part.parsed.blocks : []) {
      if (!isObject(block)) continue;
      if (block.type === "questionSet") {
        const questions = (Array.isArray(block.questions) ? block.questions : []).filter(isObject).map((question) => {
          const number = next++;
          if (!numbers.has(question.number)) numbers.set(question.number, number);
          return { ...question, number };
        });
        if (questions.length) body.push({ ...block, questions });
      } else if (Object.hasOwn(tutor, block.type)) {
        for (const row of [block.guidance, block.answers].find(Array.isArray) || []) if (isObject(row)) rows.push({ type: block.type, row });
      } else body.push(block);
    }
    for (const { type, row } of rows) {
      if (numbers.has(row.questionNumber)) tutor[type].push({ ...row, questionNumber: numbers.get(row.questionNumber) });
      else dropped += 1;
    }
    const title = outline.sections[part.index].title;
    const headed = body[0]?.type === "heading" && sameTitle(body[0].text, title);
    if (part.continues && headed) body.shift();
    else if (!part.continues && !headed) body.unshift({ type: "heading", text: title });
    blocks.push(...body);
  }
  if (tutor.answerSection.length) blocks.push({ type: "answerSection", title: "Answers", answers: tutor.answerSection });
  if (tutor.markingGuideSection.length) blocks.push({ type: "markingGuideSection", title: "Marking Guide", guidance: tutor.markingGuideSection });
  return { parsed: { ...first, title: outline.title, resourceType: "custom", topic: outline.topic ?? first.topic ?? null, blocks }, dropped };
}

// The fields every resource carries, from the first response, or from the job
// where a response left one blank.
function baseFields(first, job) {
  return { subject: text(first.subject) || job.subject, year: Number.isInteger(first.year) && first.year >= 1 ? first.year : Number(job.year) };
}

// ---------------------------------------------------------------------------
// The topic booklet's quiz and tutor copy, written in parts
// ---------------------------------------------------------------------------

/**
 * The end-of-topic quiz and the tutor copy for a booklet whose teaching
 * content is written. One call wrote both for the whole booklet, which for a
 * long booklet is the largest call in the run: the tutor copy for each
 * sub-topic's practice questions is its own stage, and the quiz is split
 * between sub-topics if it runs out of time.
 */
async function writeBookletAssessment({ job, request, callAi, content, hasStimulus = false, stimulusImages = [] }) {
  const english = isEnglishSubject(job.subject);
  const options = { year: job.year, subject: job.subject, answerMode: job.answerMode, hasStimulus, stimulusImages };
  const schemas = buildSplitResponseSchemas("topic-booklet", { subject: job.subject, answerMode: job.answerMode, hasStimulus });
  const rowsKey = english ? "markingGuide" : "subTopicAnswers";
  const owner = english ? "section" : "subTopicTitle";
  const rowsSchema = obj({ [rowsKey]: english ? schemas.assessment.properties.markingGuide : schemas.assessment.properties.answers.properties.subTopicAnswers });
  const subTopics = (Array.isArray(content?.subTopics) ? content.subTopics : []).filter(isObject);

  async function practiceRows(subTopic, questions, path) {
    const { practiceQuestions: _questions, ...teaching } = subTopic;
    try {
      const result = await callAi({ ...request, stageId: `solutions.${path}`,
        checkpointContract: { version: 1, inputs: [request.userMessage, "topic-booklet", job.answerMode, teaching, questions] },
        splitAllowed: questions.length > 1,
        stageLabel: `Writing the ${english ? "marking guide" : "answers"} for "${text(subTopic.title).slice(0, 60)}"`,
        maxTokens: TUTOR_COPY_MAX_TOKENS, responseSchema: rowsSchema,
        validateStageResult: (r) => validateAnswers(r, questions, rowsKey),
        userMessage: `${request.userMessage}\n\nThis topic booklet's teaching content is already written. Write ONLY the "${rowsKey}" rows for the practice questions of the sub-topic "${subTopic.title}". Do not rewrite or renumber the questions. Include exactly one row per question, or one per labelled part for a multipart question, each with "${owner}" set to "${subTopic.title}". ${job.answerMode === "worked" ? "Give complete worked solutions/model responses." : "Give final answers/marking criteria only."}\n\nTHE SUB-TOPIC:\n${JSON.stringify(teaching)}\n\nITS PRACTICE QUESTIONS:\n${JSON.stringify(questions)}` });
      validateAnswers(result, questions, rowsKey);
      return result.parsed[rowsKey];
    } catch (err) {
      if (err?.code !== "RESOURCE_STAGE_SPLIT") throw err;
      const mid = Math.ceil(questions.length / 2);
      return [...await practiceRows(subTopic, questions.slice(0, mid), `${path}.a`), ...await practiceRows(subTopic, questions.slice(mid), `${path}.b`)];
    }
  }

  const quizQuestions = (quiz) => (quiz?.endQuiz?.sections || []).flatMap((section) => (Array.isArray(section?.questions) ? section.questions : []));
  // Checked as the build will check it, so a quiz the build would refuse is
  // written again by itself: a booklet written in sections has no
  // whole-document repair behind it.
  const validateQuiz = (result) => {
    const bad = (reason) => invalid("RESOURCE_BATCH_INVALID", "The quiz did not pass its checks. Retry this stage.", reason);
    if (!quizQuestions(result?.parsed).length) bad("quiz_empty: write the end-of-topic quiz questions");
    const sections = result.parsed.endQuiz.sections.filter(isObject);
    for (const [i, section] of sections.entries()) {
      if (!text(section.title)) bad(`quiz_section_title_missing: give quiz section ${i + 1} a title`);
      const reason = buildRefuses(() => validateQuestionArray(withoutDiagrams(section.questions), `topicBooklet.endQuiz.sections[${i}].questions`));
      if (reason) bad(reason);
    }
  };
  async function writeQuiz(covers, path, start) {
    const whole = covers.length === subTopics.length;
    try {
      const result = await callAi({ ...request, stageId: `closing.quiz.${path}`,
        checkpointContract: { version: 1, inputs: [request.userMessage, job.answerMode, hasStimulus, covers, start] },
        splitAllowed: covers.length > 1,
        stageLabel: "Writing the end-of-topic quiz",
        maxTokens: SECTION_MAX_TOKENS, responseSchema: schemas.assessment, validateStageResult: validateQuiz,
        systemPrompt: buildSystemPrompt("topic-booklet", { ...options, section: "quiz" }),
        userMessage: [request.userMessage, "---",
          whole ? "The booklet's teaching content, already written:" : "The booklet is long, so its quiz is written in parts. This part covers only these sub-topics, already written:",
          JSON.stringify(covers, null, 2),
          start > 1 ? `Number this part's quiz questions from ${start}.` : ""].filter(Boolean).join("\n\n") });
      validateQuiz(result);
      return result.parsed;
    } catch (err) {
      if (err?.code !== "RESOURCE_STAGE_SPLIT") throw err;
      const mid = Math.ceil(covers.length / 2);
      const a = await writeQuiz(covers.slice(0, mid), `${path}.a`, start);
      const b = await writeQuiz(covers.slice(mid), `${path}.b`, start + quizQuestions(a).length);
      // Two parts may both use a heading ("Multiple choice"): one printed
      // section per heading, in the order first used.
      const sections = [];
      for (const section of [...a.endQuiz.sections, ...b.endQuiz.sections]) {
        const have = sections.find((s) => sameTitle(s.title, section.title));
        if (have) have.questions = [...have.questions, ...(section.questions || [])];
        else sections.push({ ...section, questions: [...(section.questions || [])] });
      }
      return english
        ? { endQuiz: { sections }, markingGuide: [...(a.markingGuide || []), ...(b.markingGuide || [])] }
        : { endQuiz: { sections }, answers: { subTopicAnswers: [], endQuizAnswers: [...(a.answers?.endQuizAnswers || []), ...(b.answers?.endQuizAnswers || [])] } };
    }
  }

  const rows = [];
  if (job.answerMode !== "none") {
    for (const [i, subTopic] of subTopics.entries()) {
      const questions = (Array.isArray(subTopic.practiceQuestions) ? subTopic.practiceQuestions : []).filter(isObject);
      if (!questions.length) continue;
      // The title is the booklet's own, whatever the response called it.
      rows.push(...(await practiceRows(subTopic, questions, `subtopic.${i + 1}`)).map((row) => ({ ...row, [owner]: subTopic.title })));
    }
  }
  const quiz = await writeQuiz(subTopics, "1", 1);
  return english
    ? { endQuiz: quiz.endQuiz, markingGuide: [...rows, ...(Array.isArray(quiz.markingGuide) ? quiz.markingGuide : [])] }
    : { endQuiz: quiz.endQuiz, answers: { subTopicAnswers: rows, endQuizAnswers: Array.isArray(quiz.answers?.endQuizAnswers) ? quiz.answers.endQuizAnswers : [] } };
}

// ---------------------------------------------------------------------------
// The generator
// ---------------------------------------------------------------------------

async function generateSectionedResource({ job, request, callAi, hasStimulus = false, stimulusImages = [], reason = "long_request" }) {
  const type = job.resourceType;
  const english = isEnglishSubject(job.subject);
  const options = { year: job.year, subject: job.subject, answerMode: job.answerMode, hasStimulus, stimulusImages };
  const hasTopicSources = type === "topic-booklet" && english && hasStimulus;
  // The stimulus field: reading texts the first response writes for the whole
  // resource. A booklet places sourced texts by number instead; a custom
  // resource has no such field.
  const carriesStimulus = english && hasStimulus && (type === "study-guide" || type === "diagnostic-test");

  const validatePlan = (result) => validateOutline(result, job);
  const planned = await callAi({ ...request, stageId: "outline.v1", stageLabel: "Planning the sections",
    checkpointContract: { version: 1, inputs: [request.userMessage, job.subject, job.year, type, job.answerMode, hasStimulus] },
    maxTokens: SECTION_MAX_TOKENS, effort: SECTION_EFFORT, responseSchema: outlineSchema(job, hasTopicSources), validateStageResult: validatePlan,
    systemPrompt: outlinePrompt(job, hasTopicSources) });
  validatePlan(planned);
  const outline = tidyOutline(planned.parsed);
  const total = outline.sections.length;
  resourceEvent(job, "outline.resolved", { stageId: "outline.v1", sectionCount: total, reason, generationVersion: 1 });

  let fixedStimulus = null;
  const stimulusNote = () => {
    if (!carriesStimulus) return "";
    if (!fixedStimulus) return `This response also writes the stimulus for the WHOLE resource: put in "stimulus" every reading text that any section in the plan needs, in the order the resource uses them.`;
    return `The stimulus is already written. Refer to its texts by these numbers, and set "stimulus" to null in this response unless it needs a reading text the stimulus does not have: then put ONLY that new text in "stimulus" and refer to it as Text ${fixedStimulus.length + 1}. Never rewrite or repeat a text already there.\n${JSON.stringify(fixedStimulus.map((entry, i) => ({ text: i + 1, ...entry })))}`;
  };
  const keepStimulus = (parsed, stageId) => {
    if (!carriesStimulus) return;
    const added = addedStimulus(parsed, fixedStimulus || []);
    if (!added.length) return;
    if (fixedStimulus) resourceEvent(job, "stimulus.text_added", { stageId, added: added.length });
    fixedStimulus = [...(fixedStimulus || []), ...added];
  };

  // Sections that lost a block the build would have refused.
  const shortened = [];

  if (type === "diagnostic-test") return diagnostic();

  // One object per response: a booklet's sub-topic, a study guide's section.
  const listKey = { "topic-booklet": "subTopics", "study-guide": "sections" }[type] || null;
  const systemPrompt = buildSystemPrompt(type, { ...options, ...(type === "topic-booklet" ? { section: "content" } : {}) });
  const responseSchema = type === "topic-booklet"
    ? buildSplitResponseSchemas(type, { subject: job.subject, answerMode: job.answerMode, hasStimulus }).content
    : buildResponseSchema(type, { subject: job.subject, answerMode: job.answerMode, hasStimulus });
  const planList = JSON.stringify(outline.sections.map((section, i) => ({ section: i + 1, title: section.title, items: section.items })));
  const tutorBlock = english ? "markingGuideSection" : "answerSection";
  const typeRule = (section, continues) => (type === "custom"
    ? `Put the section's content in "blocks". ${continues ? "Do not repeat the section's heading." : `Start with a heading block holding exactly "${section.title}".`} Do not write a title, contents list, introduction or conclusion for the whole resource unless it is one of this section's items. Number the questions in this response from 1: they are renumbered when the sections are joined, so never refer to a question by its number from outside its own question set.${job.answerMode === "none" ? "" : ` Put the tutor copy for this response's questions, and only those, in one ${tutorBlock} block at the end of "blocks".`}`
    : type === "topic-booklet"
    ? `"subTopics" must hold exactly one sub-topic, titled exactly "${section.title}" and written in full. Number its practice questions from 1. Set "learningObjectives" to [] and "quickReference" to null in this response: they are written separately.${hasTopicSources ? ` "frontStimulusSourceNumbers" is already decided as ${JSON.stringify(outline.frontStimulusSourceNumbers || [])}: return it unchanged, and give this sub-topic its "sourceUses".` : ""}`
    : `"sections" must hold exactly one section, titled exactly "${section.title}" and written in full. Set "quickReference" to null in this response: it is written separately.`);
  const shell = { title: "Section", subject: job.subject, year: 1 };
  const validateSection = (result, { finalAttempt = false } = {}) => {
    const parsed = result?.parsed;
    const list = parsed?.[listKey || "blocks"];
    const bad = (reason) => invalid("RESOURCE_BATCH_INVALID", "A section did not pass its checks. Retry this stage.", reason);
    if (!Array.isArray(list) || !list.some(isObject)) bad(`section_empty: write this section's content in "${listKey || "blocks"}"`);
    if (type === "custom") {
      // Checked block by block: on the last attempt a block the build would
      // refuse is left out, so one bad block never costs the section.
      const refused = [];
      const kept = list.filter((block) => {
        const reason = buildRefuses(() => validateCustomResource({ ...shell, resourceType: "custom", blocks: [withoutDiagrams(block)] }, { answerMode: job.answerMode }));
        if (reason) refused.push(reason);
        return !reason;
      });
      if (!refused.length) return;
      if (!finalAttempt || !kept.some(isObject)) bad(refused[0]);
      parsed.blocks = kept;
      // Saved with the section, so the tutor is still told when a later
      // worker replays it.
      parsed.blocksLeftOut = refused.length;
      resourceEvent(job, "sections.blocks_left_out", { outcome: "dropped", droppedCount: refused.length }, "warn");
      return;
    }
    const reason = type === "topic-booklet"
      ? list.map((subTopic, i) => buildRefuses(() => validateSubTopic(withoutDiagrams(subTopic), `topicBooklet.subTopics[${i}]`, { isEnglish: english }))).find(Boolean)
      : buildRefuses(() => validateStudyGuideResource({ ...shell, topics: ["Section"], sections: list, stimulus: parsed.stimulus }));
    if (reason) bad(reason);
  };

  const parts = [];
  const prior = [];
  async function writeSection(index, items, path, continues) {
    const section = outline.sections[index];
    let result;
    try {
      result = await callAi({ ...request, stageId: `sections.${path}`,
        checkpointContract: { version: 1, inputs: [request.userMessage, type, job.subject, job.year, job.answerMode, hasStimulus, outline, index, items, continues, prior, fixedStimulus] },
        splitAllowed: SPLITTABLE.has(type) && items.length > 1,
        stageLabel: `Writing section ${index + 1} of ${total}`,
        maxTokens: Math.min(request.maxTokens || SECTION_MAX_TOKENS, SECTION_MAX_TOKENS),
        ...(english ? { effort: SECTION_EFFORT } : {}),
        systemPrompt, responseSchema, validateStageResult: validateSection,
        userMessage: [request.userMessage,
          `SECTION PLAN (overrides the whole-resource size and structure for this response). This ${LABELS[type]} is too long to write in one response, so it is written one section at a time and the sections are joined in order into one document. The whole plan:\n${planList}`,
          `Write ONLY section ${index + 1}, "${section.title}"${continues ? ": its remaining items. The start of this section is already written" : ""}. Cover exactly these items, in this order, and nothing that belongs to another section:\n${JSON.stringify(items)}`,
          typeRule(section, continues),
          prior.length ? `Already written, in order (do not repeat these explanations, examples, texts or tasks; build on them):\n${JSON.stringify(prior)}` : "",
          stimulusNote(),
          "Write this section in full, to the depth the tutor asked for: it is one part of a long resource, not a summary of it. Return the normal JSON shape holding this section only.",
        ].filter(Boolean).join("\n\n") });
    } catch (err) {
      if (err?.code !== "RESOURCE_STAGE_SPLIT") throw err;
      const mid = Math.ceil(items.length / 2);
      await writeSection(index, items.slice(0, mid), `${path}.a`, continues);
      await writeSection(index, items.slice(mid), `${path}.b`, true);
      return;
    }
    validateSection(result);
    const { blocksLeftOut = 0, ...written } = result.parsed;
    if (blocksLeftOut > 0 && !shortened.includes(section.title)) shortened.push(section.title);
    result.parsed = written;
    parts.push({ index, continues, parsed: result.parsed });
    prior.push({ section: index + 1, title: section.title, holds: covered(result.parsed[listKey || "blocks"]) });
    keepStimulus(result.parsed, `sections.${path}`);
  }

  // The sections are what this run counts: "Writing · 3 of 20 sections".
  noteProgress(job, { questionCount: total, countUnit: "sections" });
  for (let i = 0; i < total; i += 1) {
    await writeSection(i, outline.sections[i].items, String(i + 1), false);
    noteProgress(job, { questionsWritten: 1 });
  }

  const first = parts[0].parsed;
  if (type === "custom") {
    const joined = joinCustom(outline, parts, first);
    if (joined.dropped) resourceEvent(job, "sections.tutor_rows_dropped", { outcome: "dropped", droppedCount: joined.dropped }, "warn");
    return finish({ ...joined.parsed, ...baseFields(first, job) });
  }

  // A response that held more than its one object keeps them all; one that
  // renamed its object takes the planned title back, which the tutor copy and
  // the contents page go by.
  const entries = parts.flatMap((part) => {
    const list = part.parsed[listKey].filter(isObject);
    return list.length === 1 ? [{ ...list[0], title: outline.sections[part.index].title }] : list;
  });
  const quickReference = await writeQuickReference(entries);
  if (type === "study-guide") {
    return finish({ ...first, ...baseFields(first, job), title: outline.title, topics: topicsFrom(first), sections: entries, quickReference,
      ...(fixedStimulus ? { stimulus: fixedStimulus } : {}) });
  }
  // Each sub-topic numbers its practice questions from 1.
  const subTopics = entries.map((subTopic) => ({ ...subTopic,
    practiceQuestions: (Array.isArray(subTopic.practiceQuestions) ? subTopic.practiceQuestions : []).filter(isObject).map((question, i) => ({ ...question, number: i + 1 })) }));
  const content = { ...first, ...baseFields(first, job), title: outline.title, topic: text(outline.topic) || text(first.topic) || outline.title,
    learningObjectives: outline.learningObjectives.map(text).filter(Boolean), nesaOutcomes: Array.isArray(outline.nesaOutcomes) && outline.nesaOutcomes.length ? outline.nesaOutcomes : null,
    ...(hasTopicSources ? { frontStimulusSourceNumbers: outline.frontStimulusSourceNumbers || [] } : {}),
    subTopics, quickReference };
  return finish({ ...content, ...(await writeBookletAssessment({ job, request, callAi, content, hasStimulus, stimulusImages })) });

  // The planned topics, else the first response's, else the section titles.
  function topicsFrom(firstPart) {
    const planned = (Array.isArray(outline.topics) ? outline.topics : []).map(text).filter(Boolean);
    const written = (Array.isArray(firstPart?.topics) ? firstPart.topics : []).map(text).filter(Boolean);
    return planned.length ? planned : written.length ? written : outline.sections.map((section) => section.title);
  }

  function finish(parsed) {
    const warnings = shortened.map((title) => ({ code: "RESOURCE_SECTION_CONTENT_LEFT_OUT",
      message: `Part of the section "${title}" couldn't be set out and was left out. Read that section before you print, or use Revise to add what is missing.` }));
    return { parsed, raw: JSON.stringify(parsed, null, 2), warnings, sectioned: { sections: total, reason } };
  }

  // One entry per key concept, from what the sections actually teach.
  async function writeQuickReference(written) {
    const taught = written.map((entry) => ({ title: entry.title, definitions: entry.definitions || null, keyPoints: entry.keyPoints || null,
      teaches: text(entry.explanation || entry.summary).slice(0, 600) }));
    const { parsed } = await callAi({ ...request, stageId: "closing.reference",
      checkpointContract: { version: 1, inputs: [request.userMessage, type, taught] },
      stageLabel: "Writing the quick reference", maxTokens: TUTOR_COPY_MAX_TOKENS,
      responseSchema: obj({ quickReference: nullable(arrayOf(obj({ concept: str, summary: str }))) }),
      systemPrompt: `You are finishing a ${LABELS[type]} for a Year ${job.year} ${job.subject} student at Tenacity Tutoring. Its sections are already written and are summarised in the user message. Write only its quick reference: one entry for each key concept the sections teach, in the order they teach it, each with the concept's name and a summary of one or two sentences in the sections' own terms. Do not add a concept the sections do not teach. Return JSON of the form { "quickReference": [{ "concept": string, "summary": string }] }.`,
      userMessage: `${request.userMessage}\n\nTHE SECTIONS, already written:\n${JSON.stringify(taught)}` });
    return Array.isArray(parsed?.quickReference) && parsed.quickReference.length ? parsed.quickReference : null;
  }

  // A diagnostic test is a list of questions, so it is written in batches of
  // them: one planned item is one question, numbered through the whole test.
  async function diagnostic() {
    const answerKey = english ? "markingGuide" : "answers";
    const specs = outline.sections.flatMap((section) => section.items.map((skill) => ({ subTopic: section.title, skill })))
      .map((spec, i) => ({ number: i + 1, ...spec }));
    const batchSize = job.answerMode === "worked" ? 5 : 10;
    const chunks = [];
    const validateBatch = (result, wanted) => {
      const part = result?.parsed;
      const questions = part?.questions;
      const bad = (reason) => invalid("RESOURCE_BATCH_INVALID", "A question batch did not match its plan. Retry this stage.", reason);
      if (!Array.isArray(questions) || questions.length !== wanted.length || questions.some((q, i) => !isObject(q) || q.number !== wanted[i].number || !text(q.stem))) {
        bad(`batch_questions_mismatch: write exactly questions ${wanted[0].number} to ${wanted.at(-1).number}, one for each planned item, with those numbers`);
      }
      if (job.answerMode !== "none") {
        const rows = part[answerKey];
        const numbers = new Set(wanted.map((spec) => spec.number));
        if (!Array.isArray(rows) || questions.some((q) => !rows.some((row) => row?.questionNumber === q.number)) || rows.some((row) => !numbers.has(row?.questionNumber))) {
          bad(`batch_${answerKey}_mismatch: give "${answerKey}" a row for each of these questions and no others, using the same numbers`);
        }
      }
      // The sub-topic is the planned one, whatever the response wrote.
      const reason = buildRefuses(() => validateDiagnosticTestResource({ title: "Batch", subject: job.subject, year: 1, totalMarks: 0,
        questions: withoutDiagrams(questions).map((q, i) => ({ ...q, subTopic: wanted[i].subTopic })), [answerKey]: part[answerKey], stimulus: part.stimulus }, { answerMode: job.answerMode }));
      if (reason) bad(reason);
    };
    async function batch(wanted, path) {
      const stems = chunks.flatMap((chunk) => chunk.questions.map((q) => text(q.stem)));
      let result;
      try {
        result = await callAi({ ...request, stageId: `questions.${path}`,
          checkpointContract: { version: 1, inputs: [request.userMessage, type, job.subject, job.year, job.answerMode, hasStimulus, wanted, stems, fixedStimulus] },
          splitAllowed: wanted.length > 1,
          stageLabel: `Writing questions ${wanted[0].number}–${wanted.at(-1).number} of ${specs.length}`,
          maxTokens: TUTOR_COPY_MAX_TOKENS, validateStageResult: (r) => validateBatch(r, wanted),
          userMessage: [request.userMessage,
            `SAVED PLAN (overrides whole-resource counts for this response): ${JSON.stringify(wanted)}`,
            `This diagnostic test is long, so it is written in batches that are joined in order. Generate ONLY these questions: exactly ${wanted.length}, with these global numbers, each testing its planned skill, with "subTopic" set exactly as planned.${job.answerMode === "none" ? "" : ` Include the "${answerKey}" rows for these questions only, using the same numbers.`} Return the normal resource shape for this batch.`,
            stems.length ? `These questions are already written. Do not repeat their wording or the skill they test: ${JSON.stringify(stems)}` : "",
            stimulusNote(),
          ].filter(Boolean).join("\n\n") });
      } catch (err) {
        if (err?.code !== "RESOURCE_STAGE_SPLIT") throw err;
        const mid = Math.ceil(wanted.length / 2);
        await batch(wanted.slice(0, mid), `${path}.a`);
        await batch(wanted.slice(mid), `${path}.b`);
        return;
      }
      validateBatch(result, wanted);
      const part = result.parsed;
      part.questions = part.questions.map((q, i) => ({ ...q, subTopic: wanted[i].subTopic }));
      chunks.push(part);
      keepStimulus(part, `questions.${path}`);
      noteProgress(job, { questionsWritten: wanted.length });
    }
    noteProgress(job, { questionCount: specs.length });
    for (let i = 0; i < specs.length; i += batchSize) await batch(specs.slice(i, i + batchSize), String(i / batchSize + 1));
    const questions = chunks.flatMap((chunk) => chunk.questions);
    return finish({ ...chunks[0], ...baseFields(chunks[0], job), title: outline.title, topics: topicsFrom(chunks[0]), questions,
      totalMarks: questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
      [answerKey]: chunks.flatMap((chunk) => (Array.isArray(chunk[answerKey]) ? chunk[answerKey] : [])),
      ...(fixedStimulus ? { stimulus: fixedStimulus } : {}) });
  }
}

module.exports = { LABELS, MAX_SECTIONS, LONG_QUESTION_COUNT, canWriteInSections, longRequestReason, usesSectionedGeneration, writtenInSections,
  outlineSchema, validateOutline, joinCustom, covered, writeBookletAssessment, generateSectionedResource };

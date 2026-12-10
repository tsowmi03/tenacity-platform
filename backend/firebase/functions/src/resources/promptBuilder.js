"use strict";

const {
  buildDiagramPromptExamples,
  disabledDiagramTypes,
} = require("./diagramRegistry");
const {
  includesWorking,
  normaliseAnswerMode,
} = require("./answerMode");
const { canonicalTopicList } = require("./topicTaxonomy");
const { HUMAN_WRITING_RULES, AUTHORSHIP_RULES } = require("./humanStyle");
const { ENGLISH_CRITERIA_RULE, englishGuidanceFor } = require("./englishGuidance");
const { numberedStimulusBody } = require("./stimulusUnits");

const GLOBAL_RULES = `You are generating educational resources for Tenacity Tutoring, a Sydney-based tutoring centre.
All content must follow the NSW curriculum for the specified year level.
Write in Australian English (programme, practise (verb), colour, organise, maths).
Return ONLY valid JSON. No preamble, no explanation, no markdown code fences.
All question stems and explanations must be clear and unambiguous.

${HUMAN_WRITING_RULES}

${AUTHORSHIP_RULES}`;

const DISABLED_SHAPE_TYPE_LIST = disabledDiagramTypes().join(", ");
const DISABLED_DIAGRAM_SENTENCE = DISABLED_SHAPE_TYPE_LIST
  ? `Some diagram types are temporarily disabled. Do not use these diagram types: ${DISABLED_SHAPE_TYPE_LIST}. `
  : "";

// Phase A of maths generation: the model names the diagram each question needs
// but does not build it. The object is produced by a later, separate call — see
// diagramSchema.js. Keeping the worked examples here is deliberate even though
// no object is being written now: they are what tells the model what each type
// actually depicts, and so what to choose between.
const DIAGRAM_TYPE_ENUM = 'string (a diagram type name from the list below, or "none")';

const DIAGRAM_INSTRUCTIONS = `For graphing, statistics, probability, and applied questions that need a visual, set "diagramType" on the question to the name of the diagram type it needs. If only one sub-part needs a visual, set "diagramType" on that part instead. Use "none" when no diagram is needed.

Always leave "diagram" as null. You are choosing the KIND of diagram here, not drawing it — the diagram itself is built in a separate step from the type you name.

Whenever "diagramType" is not "none", also set "diagramRequired" on the same question or part:
- true when the question cannot be answered correctly without seeing the diagram.
- false when the diagram is helpful but the written question remains complete without it.
When "diagramType" is "none", set "diagramRequired" to false.

Set "difficulty" on every question and part: "easy", "medium" or "hard" for a student in this year. Follow the tutor's instructions: a hard, extension or selective paper is mostly hard, a revision or catch-up sheet mostly easy and medium, and where difficulty builds (through the resource, within each topic, or from one topic to the next) the labels show that build. Label the difficulty each question actually has, not its position.

Whenever "diagramType" is not "none", set "skill" on the same question or part to the broad skill it tests, the way a textbook exercise is headed: the quantity and the kind of shape, such as "area of composite shapes", "perimeter of rectangles", "surface area of prisms" or "volume of cylinders". No numbers, names, scenario or method. When "diagramType" is "none", set "skill" to "". Vary the skills of the diagram questions within a topic rather than repeating one shape.

Choose the type whose shape matches what the question needs. The examples below show what each type depicts:
${buildDiagramPromptExamples()}

${DISABLED_DIAGRAM_SENTENCE}Do not use diagrams for pure algebra or linear equations questions. Whenever "diagramType" is not "none", set "diagramBrief" on the same question or part: every value, label, marking and position the diagram must show, in plain words (e.g. "Parallel lines l (above) and m cut by transversal t. Angle below l, left of t: 52°. Angle above m, right of t: x."). The brief is never printed; the diagram is drawn from it, after the question is written. The student sees the diagram, so the stem does not repeat what it shows: no values, labels or positions that are on the diagram. Keep in the stem only the task and what a diagram cannot show: the context or story, the units to answer in, rounding, and any condition such as "not to scale". For example "Find x. Give a reason." rather than restating the lines and angles. A part's brief can rely on its question's. When "diagramType" is "none", set "diagramBrief" to "" and write the question so it is complete in words. A question asking the student to sketch, draw or plot a graph keeps every given (the equation, points or table) in its stem, because its diagram is empty axes.

Maths formatting rules — STRICT: the document renderer only supports the constructs listed below. Using anything else will produce broken output in the final document.
ALLOWED constructs:
- Fractions: \\frac{a}{b} — e.g. \\frac{3x+1}{2}. NEVER use \\dfrac, \\tfrac, \\cfrac, or (a)/(b) slash notation.
- Square roots: \\sqrt{expr} — e.g. \\sqrt{50}. Nth roots: \\sqrt[n]{expr} — e.g. \\sqrt[3]{8}.
- Exponents: ALWAYS use braces — e.g. x^{2}, 2^{32}, x^{n+1}, x^{-3}. An exponent applies only to the single letter, number or bracket directly before it, so write m^{3}n^{4} (not m^3n^4) and (2x)^{2} when the whole term is squared.
- Subscripts: ALWAYS use braces — e.g. x_{1}, a_{n}, H_{2}O, v_{0}.
- Degrees: write the ° symbol — e.g. 90°, 45°. Do NOT write ^{\\circ} or \\degree.
- Greek / special symbols (write exactly as shown): \\pi \\Delta \\delta \\theta \\alpha \\beta \\gamma \\lambda \\mu \\sigma \\pm \\times \\div \\leq \\geq \\neq \\approx \\infty
- Trig and log functions: write as plain text — sin, cos, tan, log, ln (no backslash, no \\operatorname{}). Log bases are subscripts: log_{2} 8.
- Money: write the amount after a plain $ — e.g. $15, $4.50. A $ always means money.
- Units: after the number, separated by a space — e.g. 60 km/h, 25 cm^{2}, 9.8 m/s^{2}, $4.50/kg.
- Ratios: with a colon and no spaces — e.g. 2:3, x:y = 2:5, a:b:c.
- Sets: \\{1, 2, 3\\}, A \\cup B, A \\cap B, x \\in A, \\emptyset, universal set \\xi, complement A'.
- Recurring decimals: a dot over each repeating digit — e.g. 0.\\dot{3}, 0.\\dot{1}\\dot{2}.
- Mean: \\bar{x}. Combinations: ^{n}C_{r}. Absolute value: |x - 3|.
- Simultaneous equations may be stacked with \\begin{cases} 2x + y = 7 \\\\ x - y = 2 \\end{cases}; a column vector with \\begin{pmatrix} 3 \\\\ -2 \\end{pmatrix}.
NOT ALLOWED (will break the renderer):
- Do NOT wrap any math in $ or $$ delimiters. Write all math inline without any delimiters.
- Do NOT use \\dfrac, \\tfrac, \\cfrac — only \\frac is supported.
- Do NOT use \\left or \\right size qualifiers.
- Do NOT use \\displaystyle, \\text{}, \\mathrm{}, \\mathbf{}, \\mathit{}, \\operatorname{} or any other font or environment command.
- Do NOT use any other \\begin{...}...\\end{...} LaTeX environment (only cases and pmatrix).
- For "complete the table of values" questions, always include BOTH the x row and the y row as a markdown pipe table in the question stem. The x row contains the given values; the y row has a single space in each blank cell for students to complete. Never omit the x row. Example:
| x | -2 | -1 | 0 | 1 | 2 |
|---|----|----|---|---|---|
| y |    |    |   |   |   |`;

function diagramPrompt(subject) {
  return subject === "maths" ? `\n\n${DIAGRAM_INSTRUCTIONS}` : "";
}

/**
 * Guidance for the "topics" array used by the resource suggestion system.
 * Constrains the AI to a canonical vocabulary so the same concept produces the
 * same string every time (see topicTaxonomy.js). `textTitle` allows specific
 * text titles (e.g. "Macbeth") in addition to the canonical skills.
 */
function topicsInstruction(subject, { textTitle = false } = {}) {
  const titleSentence = textTitle
    ? ' If the resource is based on a specific text, include the text title (e.g. "Macbeth") as the first topic, then the relevant skills.'
    : "";
  return `Populate the "topics" array with the syllabus topics this resource covers, for search and reuse. Use ONLY these canonical names where they apply: ${canonicalTopicList(subject)}.${titleSentence} Use between 1 and 6 topics. Do not invent names outside this list except for specific text titles.`;
}

function isEnglishSubject(subject) {
  return String(subject || "").toLowerCase() === "english";
}

// Maths questions declare the diagram they need by name and leave the object
// itself null; a later pass fills it in (see diagramSchema.js for why the object
// cannot be described in the same schema as the resource). English questions
// never carry a diagram at all, so they get neither field's machinery.
function diagramFields(subject) {
  return subject === "maths"
    ? `
      "diagram": null,
      "diagramType": ${DIAGRAM_TYPE_ENUM},
      "diagramRequired": boolean,
      "diagramBrief": string (never printed: what the diagram must show; "" when "diagramType" is "none"),
      "difficulty": "easy" | "medium" | "hard",
      "skill": string,
      "answerSpace": "lines" | "blank" ("lines" when the student writes working: calculations, algebra, equations, explanations; "blank" when they draw or write on the page itself: plotting or sketching a graph, a construction or geometric drawing, completing a table or diagram. Multiple choice gets no space either way),`
    : `
      "diagram": null,
      "diagramRequired": false (always false; stimulus images are printed in the stimulus booklet, not attached to questions),`;
}

function questionSchemaText(subject) {
  const diagram = diagramFields(subject);
  const type = diagnosticTypeEnum(subject);
  return `{
      "number": number,
      "stem": string,
      "type": ${type},
      "options": null | string[] (at least 2 real answer choices, required when "type" is "multiple-choice", otherwise null; when the question has parts, put the choices on each part and set the question's own "options" to null and "type" to "short-answer"),
      "marks": positive integer,${diagram}
      "parts": null | [{ "label": string (single letter only, no parentheses — use "a" not "(a)"), "stem": string, "type": ${type}, "options": null | string[] (required when "type" is "multiple-choice", otherwise null), "marks": positive integer,${diagram.replace(/\n      /g, "\n        ")} }]
    }`;
}

const MATH_ANSWER_RULE = `Do not include answers inline with questions. Put them only in the designated "answers" array. The "answer" field must contain ONLY the final answer (e.g. "x = 3", "y = 2x + 1"). Never include working steps, derivations, or explanations in the "answer" field. Set "workingOut" to null.`;

function answerRule(subject, answerMode) {
  if (answerMode === "none") {
    return isEnglishSubject(subject)
      ? `Do not include answers, suggested responses, marking criteria, or a marking guide. Return an empty "markingGuide" array.`
      : `Do not include answers or worked solutions. Return an empty "answers" array.`;
  }
  if (isEnglishSubject(subject)) {
    if (includesWorking(answerMode)) {
      return `Do not include answers inline with questions. Include a tutor marking guide with a model answer and marking criteria for every question and part.

MODEL ANSWER RULES (strictly enforced):
1. "suggestedResponse" is the answer itself, written as a top-band student would write it. It is never a description of an answer. BANNED: "The response should…", "Students should…", "A paragraph that…", "An introduction with…", "A direct judgement about…", "Evidence should show…", or any other wording that says what an answer would contain instead of giving it.
2. Analytical questions or parts worth 6 marks or fewer: write the complete answer in full prose, built exactly as the SHORT-ANSWER QUESTIONS table in HOW TENACITY TEACHES ENGLISH sets out for its marks: the thesis first (from 3 marks), then the ETAs those marks call for, quoting the text as evidence. A thesis question gets the thesis sentence; an introduction question gets the whole introduction; a paragraph question gets the whole TETAL paragraph. For multiple choice, give the correct option and one sentence on why.
3. Analytical questions or parts worth more than 6 marks (extended responses): do NOT write full prose. Give a TETAL plan as dot points, each on its own line beginning "- ": first "- Thesis: …", then for each body paragraph "- Paragraph 1 thesis: …", one "- ETA: "quotation" · technique · analysis" line per ETA, and "- Link: …". When the question asks for a whole essay, end with "- Conclusion: …", the introduction condensed.
4. A student's own narrative, creative or discursive writing is never planned with a thesis, paragraph theses, ETAs, TETAL or links. Worth 6 marks or fewer: write the piece itself. Worth more than 6 marks: give a plan as dot points, each on its own line beginning "- ": first "- Central idea: …", then "- Scene 1: …", "- Scene 2: …" and so on in order ("- Section 1: …" for discursive writing), each naming what happens and the specific details used, then "- Ending: …".
5. Match the length of an analytical answer to the marks, as the table sets out. A 1–2 mark answer is a technique and its analysis in one or two sentences; a 6 mark answer is a thesis and three ETAs.
6. Be concise and focused. No filler, no restating the question, no hedging, no preamble.

${ENGLISH_CRITERIA_RULE}`;
    }
    return `Do not include answers inline with questions. Include a tutor marking guide that gives the marking criteria for each question and nothing else. Do not write a suggested, sample or model response, or a summary of what a response should contain — the tutor asked for marking criteria only.

${ENGLISH_CRITERIA_RULE}`;
  }
  if (includesWorking(answerMode)) {
    return `Do not include answers inline with questions. Put them only in the designated "answers" array. The "answer" field must contain ONLY the final answer (e.g. "x = 3", "169.65 m²") — no steps, explanations, or caveats. The "workingOut" field must contain clean, professional, step-by-step working for every question — do not leave it null.

WORKING OUT RULES (strictly enforced):
1. Write exactly the logical steps a teacher would write on a whiteboard, one step per line. Show every step. Never skip, merge or leave a step for the student to fill in. Each step follows directly from the previous one.
2. Explain where a student would otherwise be lost. When a step is a logical leap (applying a rule, property or theorem, choosing a method, rejecting a solution), add a short plain-English reason on that line, e.g. "Co-interior angles add to 180°, so x + 110° = 180°". When an answer takes little or no working, give one sentence saying why it is the answer instead of leaving the working bare. Keep each explanation to one short sentence.
3. NEVER write out loud. The following are BANNED from workingOut: "Wait", "Actually", "Let me re-check", "Hmm", "Note:", "Re-checking", "I made an error", or ANY self-correction or meta-commentary. If your reasoning produces an error, silently discard it and write only the correct solution.
4. The final numerical value or expression in "workingOut" MUST match "answer" exactly. Compute the answer via the working first, then copy that exact final value into "answer".`;
  }
  return MATH_ANSWER_RULE;
}

// An English marking guide carries a model response only when the tutor asked
// for model answers. In "Marking guide" mode the field is left out of the shape
// entirely — responseSchema.js omits it too — so the model cannot slip one in.
function suggestedResponseField(answerMode) {
  return includesWorking(answerMode) ? `"suggestedResponse": string, ` : "";
}

function practiceAnswerSchema(subject, answerMode) {
  if (isEnglishSubject(subject)) {
    if (answerMode === "none") return `"markingGuide": []`;
    return `"markingGuide": [
    { "questionNumber": number, "partLabel": null | string (single letter only, no parentheses), ${suggestedResponseField(answerMode)}"markingCriteria": string[], "marks": number }
  ]`;
  }
  if (answerMode === "none") return `"answers": []`;
  const workingField = includesWorking(answerMode)
    ? `"workingOut": string (step-by-step working)`
    : `"workingOut": null`;
  return `"answers": [
    { "questionNumber": number, "partLabel": null | string (single letter only, no parentheses — use "a" not "(a)"), "answer": string (final answer only, no working steps), "marks": number, ${workingField} }
  ]`;
}

function topicAnswerSchema(subject, answerMode) {
  if (isEnglishSubject(subject)) {
    if (answerMode === "none") return `"markingGuide": []`;
    return `"markingGuide": [
    { "section": string, "questionNumber": number, "partLabel": null | string, ${suggestedResponseField(answerMode)}"markingCriteria": string[] }
  ]`;
  }
  if (answerMode === "none") return `"answers": []`;
  const workingField = includesWorking(answerMode)
    ? `"workingOut": string (step-by-step working)`
    : `"workingOut": null`;
  return `"answers": [
    { "questionNumber": number, "partLabel": null | string, "answer": string, ${workingField} }
  ]`;
}

// The tutor copy for a split booklet's assessment call. Unlike the single-call
// form it must address the sub-topics' practice questions as well as the quiz,
// and every sub-topic restarts numbering at 1 — so entries are keyed by
// sub-topic title or quiz section, matching what topicBooklet.js renders.
function topicAssessmentAnswerSchema(subject, answerMode) {
  if (isEnglishSubject(subject)) {
    if (answerMode === "none") return `"markingGuide": []`;
    return `"markingGuide": [
    { "section": string (the sub-topic title, or the quiz section title), "questionNumber": number, "partLabel": null | string, ${suggestedResponseField(answerMode)}"markingCriteria": string[] }
  ]`;
  }
  if (answerMode === "none") {
    return `"answers": { "subTopicAnswers": [], "endQuizAnswers": [] }`;
  }
  const workingField = includesWorking(answerMode)
    ? `"workingOut": string (step-by-step working)`
    : `"workingOut": null`;
  return `"answers": {
    "subTopicAnswers": [
      { "subTopicTitle": string (the sub-topic's exact title), "questionNumber": number, "partLabel": null | string, "answer": string, ${workingField} }
    ],
    "endQuizAnswers": [
      { "section": string (the quiz section's title), "questionNumber": number, "partLabel": null | string, "answer": string, ${workingField} }
    ]
  }`;
}

function diagnosticAnswerSchema(subject, answerMode) {
  if (isEnglishSubject(subject)) {
    if (answerMode === "none") return `"markingGuide": []`;
    return `"markingGuide": [
    { "questionNumber": number, "subTopic": string, ${suggestedResponseField(answerMode)}"markingCriteria": string[] }
  ]`;
  }
  if (answerMode === "none") return `"answers": []`;
  const workingField = includesWorking(answerMode)
    ? `"workingOut": string (step-by-step working)`
    : `"workingOut": null`;
  return `"answers": [
    { "questionNumber": number, "subTopic": string, "answer": string, "note": string, ${workingField} }
  ]`;
}

function standardAnswerSchema(subject, answerMode) {
  if (isEnglishSubject(subject)) {
    if (answerMode === "none") return `"markingGuide": []`;
    return `"markingGuide": [
    { "questionNumber": number, "partLabel": null | string, "topic": null | string, ${suggestedResponseField(answerMode)}"markingCriteria": string[] }
  ]`;
  }
  if (answerMode === "none") return `"answers": []`;
  const workingField = includesWorking(answerMode)
    ? `"workingOut": string (step-by-step working)`
    : `"workingOut": null`;
  return `"answers": [
    { "questionNumber": number, "partLabel": null | string, "answer": string, ${workingField} }
  ]`;
}

// The topic booklet's per-sub-topic content model differs by subject. Maths
// teaches through worked examples (a "working / explanation" step table); English
// teaches through model analysis (quote -> technique -> effect) and a short
// exemplar paragraph. A maths-style "worked example" makes no sense for prose, so
// the schema and the on-page rendering branch rather than forcing one shape.
function bookletContentLine(subject) {
  const sectionFormatting = `Within each sub-topic's "explanation", choose the structure that teaches the content most clearly. You may use multiple paragraphs separated by \\n\\n, dot points on separate lines beginning "- ", numbered lists, **bold** for key terms, and *italics* for emphasis. Do not force every explanation into the same format.`;
  if (isEnglishSubject(subject)) {
    return `Include explanations, key terms and techniques, model analysis written as ETAs (in each "modelAnalysis" entry, "quote" is the evidence, "technique" the device it uses, and "effect" the analysis drawn from that technique), an optional short exemplar paragraph written in TETAL for an analytical topic (for a creative writing topic, a short passage of the writing itself), tips, common mistakes, practice questions, and an end-of-topic quiz. ${sectionFormatting} Do NOT include maths-style worked examples or step-by-step "working".`;
  }
  return `Include explanations, definitions, worked examples, tips, common mistakes, practice questions, and an end-of-topic quiz. ${sectionFormatting}`;
}

function topicSourceUsesSchema(hasStimulus) {
  if (!hasStimulus) return "";
  return `
      "sourceUses": [{
        "sourceNumber": number,
        "display": "full" | "excerpt" | "reference",
        "startUnit": null | number,
        "endUnit": null | number
      }],`;
}

function bookletSubTopicSchema(subject, { hasStimulus = false } = {}) {
  if (isEnglishSubject(subject)) {
    return `{
      "title": string,
      "explanation": string,
      ${topicSourceUsesSchema(hasStimulus)}
      "definitions": null | [{ "term": string, "definition": string }],
      "modelAnalysis": null | [{ "quote": string, "technique": string, "effect": string }],
      "exemplarParagraph": null | string,
      "tip": null | string,
      "commonMistake": null | string,
      "practiceQuestions": [${questionSchemaText(subject)}]
    }`;
  }
  return `{
      "title": string,
      "explanation": string,
      "definitions": null | [{ "term": string, "definition": string }],
      "workedExamples": null | [{ "title": string, "steps": [{ "working": string, "explanation": string }] }],
      "tip": null | string,
      "commonMistake": null | string,
      "practiceQuestions": [${questionSchemaText(subject)}]
    }`;
}

// Study guides diverge the same way: maths sections key off formulas, English
// sections off key quotations and context. Definitions/key-points are shared.
function studyGuideContentLine(subject) {
  if (isEnglishSubject(subject)) {
    return `Use concise summaries, key points, key terms and techniques, key quotations paired with their technique and its analysis (in "significance"), brief context notes where relevant, and a quick reference section.`;
  }
  return `Use concise summaries, key points, formulas when relevant, definitions, and a quick reference section.`;
}

function studyGuideSectionSchema(subject) {
  if (isEnglishSubject(subject)) {
    return `{
      "title": string,
      "summary": string,
      "keyPoints": string[],
      "definitions": null | [{ "term": string, "definition": string }],
      "quotations": null | [{ "quote": string, "significance": string }],
      "contextNotes": null | string[]
    }`;
  }
  return `{
      "title": string,
      "summary": string,
      "keyPoints": string[],
      "formulas": null | [{ "name": string, "formula": string, "note": string }],
      "definitions": null | [{ "term": string, "definition": string }]
    }`;
}

// "calculation" is a maths-only response type; English diagnostics use written
// responses and multiple choice.
function diagnosticTypeEnum(subject) {
  return isEnglishSubject(subject)
    ? `"short-answer" | "multiple-choice"`
    : `"short-answer" | "multiple-choice" | "calculation"`;
}

// The top-level "stimulus" array holds an English paper's reading texts as
// first-class entries. Keeping them out of question stems is what lets the
// builder render each text block-aware instead of as one run-on paragraph.
function stimulusSchema() {
  return `"stimulus": null | [
    { "label": string, "textType": "poem" | "prose", "title": string, "author": null | string, "source": null | string, "body": string }
  ]`;
}

function stimulusInstruction() {
  return `Reading stimulus: if this resource presents one or more reading texts for the student to read and respond to, put each text in the top-level "stimulus" array as a separate entry — never inside a question stem, sub-topic, or section body — and refer to them as "Text 1", "Text 2", etc. Every question that uses a text names it ("In Text 1, ..."). When a question has parts that all use the same text or passage, name it once in the question's own stem ("Read the opening paragraph of Text 1.") and not again in each part. Never write a lead-in that covers a range of questions ("answer Questions 1 to 5"). Format each "body" with real line breaks, not one run-on block: separate prose paragraphs with a blank line (\\n\\n); for poetry put each line on its own line (\\n) with a blank line between stanzas. Only the verified public-domain texts supplied in the request carry an author and source. Any other text must be your own original writing, never a published work reproduced or adapted from memory: set its "author" and "source" to null, and it is labelled as an original text. Include only texts the questions use. If the resource is purely skills-based and presents no reading text, omit "stimulus".
`;
}

// The stimulus schema fragment, indented for insertion inside a resource's JSON
// schema. Emitted only for English resource types, and only when the pipeline
// actually sourced public-domain text(s) for this job.
//
// `hasStimulus` is what stops the model inventing reading texts. The stimulus
// planner decides whether a resource needs texts at all and sources real ones
// when it does; before this, its verdict never reached the generator, so a
// resource the planner had judged not to need a stimulus was still handed the
// field and would write its own — shipping model-authored extracts where
// verified public-domain text was the whole point.
function stimulusSchemaField(subject, hasStimulus) {
  return isEnglishSubject(subject) && hasStimulus ? `\n  ${stimulusSchema()},` : "";
}

function stimulusInstructionFor(subject, hasStimulus) {
  return isEnglishSubject(subject) && hasStimulus ? stimulusInstruction() : "";
}

function topicBookletStimulusInstruction(subject, hasStimulus) {
  if (!isEnglishSubject(subject) || !hasStimulus) return "";
  return `
SOURCE PLACEMENT FOR THIS TOPIC BOOKLET:
- The verified texts in the user message are numbered and divided into exact Line or Paragraph units. Never copy their bodies into your JSON.
- Put a source number in "frontStimulusSourceNumbers" when the complete verified text should appear once in the opening Stimulus booklet. This suits one shared set text used across several topics. Use [] when every source belongs beside its own topic.
- Every sub-topic must include "sourceUses". Use "excerpt" with inclusive startUnit/endUnit when only particular lines or paragraphs should appear beside that topic. Use "full" when a distinct short work should appear in that topic and is not also at the front. Use "reference" when the topic only needs to direct the student back to a complete text at the front.
- A front text may also have short topic excerpts, but never repeat the complete text in a topic. For poetry, choose only the lines actually needed; for prose, choose only the needed paragraphs.
- Use only valid source numbers and numbered unit ranges from the supplied verified texts. Do not invent, rewrite or splice words.
`;
}

/**
 * Tell the model which images the stimulus booklet will carry.
 *
 * The images are sourced from an openly-licensed archive and inserted after
 * generation, so the model never writes them — it cannot produce bytes, and a
 * described-but-absent image is worse than none. What it does need is to know
 * they exist, and what each is for, so its questions can refer to "Image 1"
 * and match how the image is meant to be used.
 */
function stimulusImageInstruction(subject, stimulusImages) {
  if (!isEnglishSubject(subject) || !Array.isArray(stimulusImages) || !stimulusImages.length) {
    return "";
  }
  const lines = stimulusImages.map((image, index) => {
    const purpose = image?.purpose === "creative-prompt"
      ? "a writing prompt — the student writes from it, and is not asked to analyse the image itself"
      : "a visual text to analyse — composition, salience, colour, symbolism, and any words in the image";
    const task = image?.task ? ` Intended task: ${image.task}` : "";
    // RES-96. The archive's title and description, so questions and model
    // answers can be about this image rather than any image of its kind.
    const title = image?.title ? ` Archive title: "${image.title}".` : "";
    const description = image?.description ? ` Archive description: "${image.description}".` : "";
    return `- "Image ${index + 1}": ${purpose}.${task}${title}${description}`;
  });
  return `Images in the stimulus booklet: this resource's stimulus booklet will also contain ${lines.length} sourced image(s), inserted after you write. Do NOT write them into "stimulus" — you have not seen them. Write questions that refer to them by label:
${lines.join("\n")}
Base anything you say about an image on its archive title and description; never invent a subject, colour, caption or detail they do not give. Where they give little, ask what the student can see and interpret.
`;
}

const SYSTEM_PROMPT_BUILDERS = {
  "practice-paper": ({ year, subject, answerMode, hasStimulus, stimulusImages }) => `${GLOBAL_RULES}

You are generating a practice paper for a Year ${year} ${subject} student.
If a reference document is supplied, mirror its structure, section style, timing, mark distribution, and topic emphasis as closely as possible without copying exact questions. If no reference is supplied, generate a generic Tenacity practice paper.
Include sectioned questions. ${answerRule(subject, answerMode)}
${stimulusInstructionFor(subject, hasStimulus)}${stimulusImageInstruction(subject, stimulusImages)}${topicsInstruction(subject, { textTitle: isEnglishSubject(subject) })}${diagramPrompt(subject)}

Return JSON matching this schema exactly:
{
  "title": string,
  "subject": string,
  "year": number,
  "topics": string[],
  "focus": null | string,
  "totalMarks": number,
  "timeAllowed": string,${stimulusSchemaField(subject, hasStimulus)}
  "sections": [
    {
      "title": string,
      "questions": [${questionSchemaText(subject)}]
    }
  ],
  ${practiceAnswerSchema(subject, answerMode)}
}`,

  // `section` splits the booklet across two generation calls. A booklet's full
  // schema is too large for the API to compile as a structured-output grammar,
  // so English booklets are generated as "content" then "assessment" and merged;
  // maths booklets are unconstrained and still use "all". See responseSchema.js.
  "topic-booklet": ({
    year,
    subject,
    answerMode,
    section = "all",
    hasStimulus,
    stimulusImages,
  }) => {
    const preamble = `${GLOBAL_RULES}

You are generating a topic booklet for a Year ${year} ${subject} student.`;

    // RES-145. "quiz" is the assessment of a booklet written in sections: the
    // tutor copy for each sub-topic's practice questions is written beside it,
    // so this call covers the quiz alone.
    if (section === "assessment" || section === "quiz") {
      const quizOnly = section === "quiz";
      const tutorCopyRule = quizOnly
        ? isEnglishSubject(subject)
          ? `The marking guide must cover the quiz questions only: the tutor copy for the sub-topics' own practice questions is written separately. Identify each entry by "section": the quiz section's title.`
          : `The answers must cover the quiz questions only: the answers to the sub-topics' own practice questions are written separately. Put the quiz answers in "endQuizAnswers", identified by the quiz section's title, and leave "subTopicAnswers" empty.`
        : isEnglishSubject(subject)
        ? `The marking guide must cover BOTH the practice questions inside each sub-topic AND the quiz questions. Identify each entry by "section": the sub-topic's exact title for a practice question, or the quiz section's title for a quiz question. Every sub-topic restarts its question numbering at 1, so the question number alone does not say which question is being answered.`
        : `The answers must cover BOTH the practice questions inside each sub-topic AND the quiz questions. Put practice-question answers in "subTopicAnswers", identified by the sub-topic's exact title, and quiz answers in "endQuizAnswers", identified by the quiz section's title. Every sub-topic restarts its question numbering at 1, so the question number alone does not say which question is being answered.`;

      return `${preamble}
The booklet's teaching content has already been written and is supplied below. Write the end-of-topic quiz, and the tutor copy for ${quizOnly ? "the quiz" : "the whole booklet"}.
The quiz must assess what the supplied sub-topics actually teach — cover each sub-topic, reuse its terminology, and do not introduce material the booklet never covered. Do not repeat the sub-topics' own practice questions as quiz questions.
${tutorCopyRule}
${answerRule(subject, answerMode)}${diagramPrompt(subject)}

Return JSON matching this schema exactly:
{
  "endQuiz": {
    "sections": [{ "title": string, "questions": [${questionSchemaText(subject)}] }]
  },
  ${topicAssessmentAnswerSchema(subject, answerMode)}
}`;
    }

    const quizFields =
      section === "content"
        ? ""
        : `
  "endQuiz": {
    "sections": [{ "title": string, "questions": [${questionSchemaText(subject)}] }]
  },
  ${topicAnswerSchema(subject, answerMode)},`;
    const quizSentence =
      section === "content"
        ? ` Do not write the end-of-topic quiz or the marking guide; they are written separately and added after this. Every sub-topic must teach something new — do not add a sub-topic that is a quiz, review, revision set, or mixed practice, because the quiz that follows would then duplicate it.`
        : "";

    return `${preamble}
Include learning objectives. Include formal NESA outcomes only if supplied in tutor instructions/reference material or clearly inferable from the supplied material.
${bookletContentLine(subject)} ${answerRule(subject, answerMode)}${quizSentence}
${topicBookletStimulusInstruction(subject, hasStimulus)}${stimulusImageInstruction(subject, stimulusImages)}${diagramPrompt(subject)}

Return JSON matching this schema exactly:
{
  "title": string,
  "subject": string,
  "year": number,
  "topic": string,
  "learningObjectives": string[],
  "nesaOutcomes": null | string[],
  ${isEnglishSubject(subject) && hasStimulus ? '"frontStimulusSourceNumbers": number[],' : ""}
  "subTopics": [
    ${bookletSubTopicSchema(subject, { hasStimulus })}
  ],${quizFields}
  "quickReference": null | [{ "concept": string, "summary": string }]
}`;
  },

  "study-guide": ({ year, subject, hasStimulus, stimulusImages }) => `${GLOBAL_RULES}

You are generating a dense study guide for a Year ${year} ${subject} student.
This is a revision reference, not a worksheet. ${studyGuideContentLine(subject)}
${stimulusInstructionFor(subject, hasStimulus)}${stimulusImageInstruction(subject, stimulusImages)}
Return JSON matching this schema exactly:
{
  "title": string,
  "subject": string,
  "year": number,
  "topics": string[],${stimulusSchemaField(subject, hasStimulus)}
  "sections": [
    ${studyGuideSectionSchema(subject)}
  ],
  "quickReference": null | [{ "concept": string, "summary": string }]
}`,

  worksheet: ({ year, subject, answerMode, hasStimulus, stimulusImages }) => `${GLOBAL_RULES}

You are generating a worksheet for a Year ${year} ${subject} student.
Focus on a single topic or skill. Generate 8-12 questions increasing in difficulty.
Do not include lengthy explanations - this is practice, not instruction.
${answerRule(subject, answerMode)}
${stimulusInstructionFor(subject, hasStimulus)}${stimulusImageInstruction(subject, stimulusImages)}
${diagramPrompt(subject)}

Return JSON matching this schema exactly:
{
  "title": string,
  "subject": string,
  "year": number,
  "topic": string,${stimulusSchemaField(subject, hasStimulus)}
  "totalMarks": number,
  "questions": [
    ${questionSchemaText(subject)}
  ],
  ${standardAnswerSchema(subject, answerMode)}
}`,

  "diagnostic-test": ({ year, subject, answerMode, hasStimulus, stimulusImages }) => `${GLOBAL_RULES}

You are generating a diagnostic test for a Year ${year} ${subject} student.
The purpose is to identify knowledge gaps across a range of sub-topics, not to simulate an exam.
Generate 12-18 questions, one or two per sub-topic, covering breadth not depth. ${answerRule(subject, answerMode)}${diagramPrompt(subject)}
${stimulusInstructionFor(subject, hasStimulus)}${stimulusImageInstruction(subject, stimulusImages)}
Return JSON matching this schema exactly:
{
  "title": string,
  "subject": string,
  "year": number,
  "topics": string[],${stimulusSchemaField(subject, hasStimulus)}
  "totalMarks": number,
  "questions": [
    {
      "number": number,
      "subTopic": string,
      "stem": string,
      "type": ${diagnosticTypeEnum(subject)},
      "options": null | string[],
      "marks": positive integer,
      "diagram": null | object,
      "diagramRequired": boolean
    }
  ],
  ${diagnosticAnswerSchema(subject, answerMode)}
}`,

  "mixed-review": ({ year, subject, answerMode, hasStimulus, stimulusImages }) => `${GLOBAL_RULES}

You are generating a mixed review sheet for a Year ${year} ${subject} student.
Generate 3-5 topic groups with 4-6 questions each. Questions within each group should increase in difficulty. ${answerRule(subject, answerMode)}${diagramPrompt(subject)}
${stimulusInstructionFor(subject, hasStimulus)}${stimulusImageInstruction(subject, stimulusImages)}
Return JSON matching this schema exactly:
{
  "title": string,
  "subject": string,
  "year": number,
  "topics": string[],${stimulusSchemaField(subject, hasStimulus)}
  "totalMarks": number,
  "sections": [
    { "topic": string, "questions": [${questionSchemaText(subject)}] }
  ],
  ${standardAnswerSchema(subject, answerMode)}
}`,

  "annotation-task": ({ year, answerMode }) => `${GLOBAL_RULES}

You are generating an annotation and close reading task for a Year ${year} English student.
If the tutor has provided a passage, use it. Otherwise either write an original passage suitable for the year level, or use a genuine public-domain text. Follow the SOURCES AND AUTHORSHIP rules above: set "passageAuthor" to null for any passage you write yourself, or to the real author (with "passageSource" naming the work) for a public-domain text. Do not put a byline or credit line inside "passageText". Do not use copyright text unless the tutor supplies it.
Format "passageText" with real line breaks, not as one run-on block: separate prose paragraphs with a blank line (\\n\\n). For poetry, put each line on its own line (\\n) and separate stanzas with a blank line.
The tutor-facing section should be a marking guide, not a maths-style answer table.
${answerRule("english", answerMode)}
${topicsInstruction("english", { textTitle: true })}

Return JSON matching this schema exactly:
{
  "title": string,
  "subject": "english",
  "year": number,
  "topics": string[],
  "passageTitle": string,
  "passageAuthor": null | string,
  "passageSource": null | string,
  "passageText": string,
  "contextNote": null | string,
  "tasks": [
    { "number": number, "instruction": string, "type": "identify" | "explain" | "analyse" | "compare" | "evaluate", "marks": positive integer, "focusQuote": null | string }
  ],
  ${answerMode === "none"
    ? `"markingGuide": []`
    : `"markingGuide": [
    { "taskNumber": number, ${suggestedResponseField(answerMode)}"markingCriteria": string[] }
  ]`}
}`,

  "essay-scaffold": ({ year, hasStimulus }) => `${GLOBAL_RULES}

You are generating an essay planning scaffold for a Year ${year} English student.
This is a structured planning template for one specific essay question or text type. It is not the essay itself.
For an analytical essay, follow TETAL: an introduction section (thesis first, then each paragraph thesis), one section per body paragraph (3 by default) prompting for the paragraph thesis, each ETA and the link, and a conclusion section. For other text types, structure it by the matching guidance in HOW TENACITY TEACHES ENGLISH.
Include sentence starters and vocabulary suggestions appropriate for the year level.
${stimulusInstructionFor("english", hasStimulus)}${topicsInstruction("english", { textTitle: true })}

Return JSON matching this schema exactly:
{
  "title": string,
  "subject": "english",
  "year": number,
  "topics": string[],${stimulusSchemaField("english", hasStimulus)}
  "essayType": string,
  "essayQuestion": string,
  "targetWordCount": number,
  "sections": [
    { "name": string, "purpose": string, "suggestedWordCount": number, "prompts": string[], "sentenceStarters": string[], "planningLines": number }
  ],
  "vocabularyBank": null | string[],
  "generalGuidance": string[]
}`,

  // English tutor copy is a marking guide and nothing else: there is no
  // answerSection for English, so a "Marking guide" job cannot slip full
  // answers in through the other block type.
  custom: ({ year, subject, answerMode }) => `${GLOBAL_RULES}

You are generating a polished custom educational resource for a Year ${year} ${subject} student at Tenacity Tutoring.
Infer the best structure from the tutor's instructions, but return content in branded block shapes that can render cleanly to DOCX.
Use Tenacity-friendly block types: heading, paragraph, bulletList, table, noteBox, questionSet, ${isEnglishSubject(subject) ? "" : "answerSection, "}and markingGuideSection.
${isEnglishSubject(subject)
    ? answerMode === "none"
      ? "Do not include markingGuideSection blocks unless the tutor explicitly requests them."
      : `Put the tutor copy in markingGuideSection blocks.\n${answerRule(subject, answerMode)}`
    : answerMode === "none"
      ? "Do not include answerSection or markingGuideSection blocks unless the tutor explicitly requests them."
      // Maths answerSection rows carry no workingOut field, so the maths answer
      // rule (which talks about one) would contradict the shape.
      : "Use answerSection blocks for answers."}

Return JSON matching this schema exactly:
{
  "title": string,
  "subject": string,
  "year": number,
  "resourceType": "custom",
  "topic": null | string,
  "blocks": [
    { "type": "heading", "text": string } |
    { "type": "paragraph", "text": string } |
    { "type": "bulletList", "items": string[] } |
    { "type": "table", "headers": string[], "rows": string[][] } |
    { "type": "noteBox", "title": string, "text": string } |
    { "type": "questionSet", "questions": [${questionSchemaText(subject)}] } |${isEnglishSubject(subject) ? "" : `
    { "type": "answerSection", "title": string, "answers": [{ "questionNumber": number, "partLabel": null | string, "answer": string }] } |`}
    { "type": "markingGuideSection", "title": string, "guidance": [{ "questionNumber": number, "partLabel": null | string, ${suggestedResponseField(answerMode)}"markingCriteria": string[] }] }
  ]
}`,
};

// Applies to every resource type. Stronger models infer what a resource of this
// kind "should" look like and will quietly scale it to match — asked for an
// 8-question practice paper, Opus 5 produced 25, because a real Year 10 paper
// is that long. The tutor's stated quantity has to win over exam realism.
const SCOPE_DISCIPLINE = `Follow the tutor's instructions exactly as written. When they specify a quantity — a number of questions, sections, marks, or pages — produce exactly that number, even where a real resource of this kind would normally be longer or shorter. Do not add questions, sections, or extra material the tutor did not ask for. If an instruction looks mistaken, follow it anyway rather than correcting it.`;

/**
 * Phase B of maths generation: the system prompt for building the diagram
 * objects a generated resource asked for, one call per diagram type.
 *
 * `constrained` says whether a JSON schema is enforcing the shape. When it is
 * not — the handful of types no schema can express — the prompt has to carry the
 * whole contract itself, including the "no fences, no prose" rules that
 * structured outputs otherwise makes unnecessary.
 */
function buildDiagramFillPrompt({ job, type, definition, constrained }) {
  const shapeRules = constrained
    ? ""
    : `\nReturn ONLY valid JSON of the form { "diagrams": [{ "index": number, "diagram": { ... } }] }. No preamble, no explanation, no markdown code fences.\n`;

  return `You are producing "${type}" diagram specifications for a Year ${job.year} ${job.subject} teaching resource at Tenacity Tutoring.

Each item below is a question that needs one diagram. Return one diagram per item, using the item's index.

Each item may carry a "Diagram brief": the values, labels and positions the diagram must show, which the question itself does not repeat. Show everything in the brief. The diagram must depict exactly what its question refers to, using values consistent with the question — a student reading the question and the diagram together must find them in agreement.

Use only the semantic fields shown in this example of a valid ${type}:
${definition.promptExample}
${definition.promptNote ? `\n${definition.promptNote}\n` : ""}
Do not add layout or rendering fields — no coordinates, canvas size, paths, SVG, scale, or positioning. The renderer decides all of that.

Label a measurement only when it is an unknown the student must find — "x", "h", "2x + 1". A labelled edge is drawn with the label INSTEAD of its measurement, so repeating a value you have already given ("80 cm" on a side that is 80) both hides the number and overflows the drawing. Leave a measurement unlabelled to have it shown.

Every label is a value, unknown or name only ("48 degrees", "x", "2x + 1", "12 cm", "A"), at most a few characters. Never write where something is or what it is ("above l", "to the right of t", "the hypotenuse"): the drawing shows that.
${shapeRules}`;
}

/**
 * The system prompt for repairing ONE diagram that failed validation, layout, or
 * rendering (RES-34).
 *
 * Deliberately narrower than the fill prompt: the question is shown as fixed
 * context rather than as something to satisfy from scratch, and the model is
 * given the spec that failed plus why. The question, its answer, and its marks
 * are never in scope — this call returns a diagram and nothing else, so there is
 * no way for a repair to quietly rewrite the maths around a diagram it found
 * inconvenient.
 */
function buildDiagramRepairPrompt({ job, type, definition, constrained }) {
  const shapeRules = constrained
    ? ""
    : `\nReturn ONLY valid JSON of the form { "diagram": { ... } }. No preamble, no explanation, no markdown code fences.\n`;

  return `You are repairing a "${type}" diagram specification for a Year ${job.year} ${job.subject} teaching resource at Tenacity Tutoring.

A previous specification for this question could not be used. You will be shown the question, the specification that failed, and the reason it failed. Return a corrected "${type}" specification for the same question.

The question is fixed. It is not yours to change, improve, or reinterpret, and you are not being asked for its answer. Produce the diagram the question already refers to, using values consistent with it — a student reading the question and the diagram together must find them in agreement. If the question names a measurement, the diagram carries that measurement, not a rounder or tidier one. When the question comes with a "Diagram brief", the diagram shows everything in it: the question does not repeat what the diagram shows.

Keep the diagram type "${type}". Do not substitute a different kind of visual.

Use only the semantic fields shown in this example of a valid ${type}:
${definition.promptExample}
${definition.promptNote ? `\n${definition.promptNote}\n` : ""}
Do not add layout or rendering fields — no coordinates, canvas size, paths, SVG, scale, or positioning. The renderer decides all of that.

Label a measurement only when it is an unknown the student must find — "x", "h", "2x + 1". A labelled edge is drawn with the label INSTEAD of its measurement, so repeating a value you have already given ("80 cm" on a side that is 80) both hides the number and overflows the drawing. Leave a measurement unlabelled to have it shown.

Every label is a value, unknown or name only ("48 degrees", "x", "2x + 1", "12 cm", "A"), at most a few characters. Never write where something is or what it is ("above l", "to the right of t", "the hypotenuse"): the drawing shows that.

Fix the stated failure. A specification that fails the same way again is worse than useless.
${shapeRules}`;
}

/**
 * The system prompt for the faithfulness check that gates every repaired
 * diagram (RES-34).
 *
 * The whole point of the retry policy is that it must not buy a rendering
 * success at the cost of a diagram that contradicts its question — a
 * well-drawn triangle with the wrong side lengths is worse for a student than
 * no triangle at all, because it looks authoritative. This call is the only
 * thing standing between a repaired specification and the tutor's document, so
 * it judges agreement and nothing else: not style, not beauty, not whether a
 * different diagram would have taught better.
 */
function buildDiagramJudgePrompt({ job, type }) {
  return `You are checking whether a diagram matches the question it belongs to, for a Year ${job.year} ${job.subject} teaching resource at Tenacity Tutoring.

You will be shown a question and the "${type}" diagram specification that is about to be printed beside it. Decide one thing: would a student reading them together find them in agreement? The question may come with a "Diagram brief" (never printed): the values, labels and positions the diagram must show, because the question does not repeat them. Reject a diagram that leaves out or contradicts anything in the brief.

Reject the diagram when:
- a value, length, angle, count, or coordinate in the diagram contradicts the question;
- the diagram gives away a value the question asks the student to find;
- the diagram depicts a different object, scenario, or quantity than the question describes;
- the question refers to a feature (a marked angle, a labelled point, a shaded region) that the diagram does not have.

Accept the diagram when it depicts what the question refers to with consistent values, even if it is plainer than you would have drawn, omits decoration, or leaves presentational choices to the renderer. Visual style, colour, size, and layout are not yours to judge — the renderer decides those, and the specification does not describe them.

Judge only the agreement between this question and this diagram. Do not re-mark the question, correct its mathematics, or comment on its difficulty.

Give a short, specific reason either way: name the value or feature that disagrees, or the ones you checked and found consistent.`;
}

function buildSystemPrompt(resourceType, {
  year,
  subject,
  answerMode,
  includeWorking = false,
  // Which half of a split generation this prompt is for: "content", "assessment",
  // or "all" for the single-call types. Ignored by every type except the topic
  // booklet.
  section = "all",
  // Whether the pipeline sourced public-domain reading text(s) for this job.
  // False means the resource is not offered a stimulus at all, so the model
  // cannot substitute its own writing for verified source text.
  hasStimulus = false,
  // Images the pipeline sourced for this job's stimulus booklet, as
  // { purpose, task }. The model is told they exist so it can set questions
  // against them, but never writes them — see stimulusImageInstruction.
  stimulusImages = [],
} = {}) {
  const builder = SYSTEM_PROMPT_BUILDERS[resourceType];
  if (!builder) {
    throw new Error(`Unsupported system prompt resource type: ${resourceType}`);
  }
  if (!year) throw new TypeError("buildSystemPrompt requires year");
  if (!subject) throw new TypeError("buildSystemPrompt requires subject");
  const prompt = builder({
    year,
    subject,
    answerMode: normaliseAnswerMode({ answerMode, includeWorking }),
    section,
    hasStimulus,
    stimulusImages,
  });
  const guidance = usesEnglishGuidance(resourceType, subject) ? `\n\n${englishGuidanceFor(year)}` : "";
  return `${prompt}${guidance}\n\n${SCOPE_DISCIPLINE}`;
}

// The annotation task and essay scaffold are English-only and ignore `subject`,
// so they carry the guidance whatever the job's subject field says.
const ENGLISH_ONLY_TYPES = new Set(["annotation-task", "essay-scaffold"]);

function usesEnglishGuidance(resourceType, subject) {
  return isEnglishSubject(subject) || ENGLISH_ONLY_TYPES.has(resourceType);
}

// Title/Author/Source header lines for a sourced text, shared by the single-
// passage and multi-text stimulus injection paths.
function sourcedTextHeader(sourced) {
  const baseTitle = sourced.title || sourced.selection?.title || "";
  // Excerpted works are presented as extracts, matching how the pipeline
  // labels them in the rendered booklet (see stimulusDisplayTitle).
  const title = sourced.excerpted && baseTitle ? `Extract from ${baseTitle}` : baseTitle;
  const author = sourced.author || sourced.selection?.author || "";
  const source = sourced.sourceUrl
    ? `${sourced.sourceName || sourced.source} (${sourced.sourceUrl})`
    : sourced.sourceName || sourced.source || "";
  return `Title: ${title}\nAuthor: ${author}\nSource: ${source}`;
}

// RES-78. A bank text arrives with the questions and marking guide from the
// paper it came from, as examples to restate or adapt (RES-76).
function bankExamplesBlock(sourced) {
  const examples = Array.isArray(sourced?.bankExamples) ? sourced.bankExamples : [];
  if (!examples.length) return "";
  const lines = examples.map((example) => {
    const marks = example.marks ? ` (${example.marks} mark${example.marks === 1 ? "" : "s"})` : "";
    return `- ${example.text}${marks}${example.guide ? `\n  Marking: ${example.guide}` : ""}`;
  });
  return `\n\nEXAMPLES: questions set on this text in the paper it came from, written for that paper's students. Restate or adapt any that suit this student's year and the task, and write your own for the rest. Pitch every question at this student. Never mention these examples or where they came from. Answers and marking still follow the format this resource requires.\n${lines.join("\n")}`;
}

// RES-101. The tutor named a text that couldn't be found and chose another
// real text or an original instead. Nothing may name the missing text.
function replacedTextNote(titles, replacement) {
  const list = titles.map((t) => `"${t}"`).join(" and ");
  const instead = replacement === "original"
    ? "write an original text instead (in the stimulus or passage, with no author)"
    : "use the verified text supplied here instead";
  return `TEXT NAMED IN THE REQUEST IS NOT AVAILABLE — ${list} couldn't be found, and the tutor chose to ${instead}. Do not name ${list} anywhere: not in the resource title, a text title, a question or the marking guide, and do not borrow its characters or setting. Title the resource and frame every question around the text actually printed.`;
}

function buildUserMessage(job, uploadedContent, sourcedText = null, { replacedNamedTexts = [], replacement = null } = {}) {
  const parts = [];

  if (Array.isArray(uploadedContent) && uploadedContent.length) {
    parts.push(uploadedContent.map((reference, index) =>
      `REFERENCE DOCUMENT ${index + 1} (${reference.fileName || "uploaded file"}):\n\n${reference.content || ""}`
    ).join("\n\n---\n\n"));
  } else if (uploadedContent) {
    parts.push(`REFERENCE DOCUMENT (${job.uploadedFileName || "uploaded file"}):\n\n${uploadedContent}`);
  }

  if (job.customPrompt) {
    parts.push(`TUTOR INSTRUCTIONS:\n\n${job.customPrompt}`);
  }

  // Verified public-domain text(s) sourced before generation. The model must
  // build the resource around this exact material; the pipeline also overwrites
  // the passage/stimulus fields afterwards so the output is provably the source
  // text. A single-passage resource (annotation task) receives `{ passage }`; a
  // multi-text stimulus booklet (practice paper) receives `{ texts: [...] }`.
  if (sourcedText && Array.isArray(sourcedText.texts) && sourcedText.texts.length) {
    const blocks = sourcedText.texts
      .map((text, index) => {
        const body = job.resourceType === "topic-booklet"
          ? numberedStimulusBody(text)
          : text.passage;
        return `Text ${index + 1}:\n${sourcedTextHeader(text)}\n\n${body}${bankExamplesBlock(text)}`;
      })
      .join("\n\n---\n\n");
    const instruction = job.resourceType === "topic-booklet"
      ? `VERIFIED SOURCE LIBRARY — build the topic booklet around these EXACT texts. The numbered Line/Paragraph markers are selectors, not part of the works. Choose front and per-topic placement using "frontStimulusSourceNumbers" and each sub-topic's "sourceUses". Never copy a source body into the JSON; the application inserts the verified text after generation.`
      : `VERIFIED STIMULUS TEXTS — build the stimulus booklet around these EXACT texts. Do not rewrite, summarise, modernise or replace them. In the "stimulus" array include one entry per text below, FIRST and in this order, using the given title/author/source and the body copied verbatim. Refer to them in questions as "Text 1", "Text 2", etc. Only if the tutor's request clearly needs a further text of a kind not provided here (for example a contemporary prose extract alongside a provided poem) may you write that text yourself: leave its "author" null and add it to the "stimulus" array AFTER the provided texts, continuing the numbering.`;
    parts.push(`${instruction}\n\n${blocks}`);
  } else if (sourcedText && sourcedText.passage) {
    parts.push(
      `VERIFIED SOURCE TEXT — use this EXACT passage as the resource's passage. Do not rewrite, summarise, modernise, or substitute a different text. Build every task, question and quote around it. Set "passageTitle", "passageAuthor" and "passageSource" to the values given here.\n\n` +
        `${sourcedTextHeader(sourcedText)}\n\nPASSAGE:\n${sourcedText.passage}${bankExamplesBlock(sourcedText)}`
    );
  }

  if (replacedNamedTexts.length) parts.push(replacedTextNote(replacedNamedTexts, replacement));

  parts.push(
    `Generate a ${String(job.resourceType || "resource").replace(/-/g, " ")} for a Year ${job.year} ${job.subject} student.`
  );

  return parts.join("\n\n---\n\n");
}

module.exports = {
  GLOBAL_RULES,
  buildDiagramFillPrompt,
  buildDiagramJudgePrompt,
  buildDiagramRepairPrompt,
  SYSTEM_PROMPT_BUILDERS,
  buildSystemPrompt,
  buildUserMessage,
  isEnglishSubject,
};

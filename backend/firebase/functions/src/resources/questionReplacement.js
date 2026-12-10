"use strict";

/**
 * RES-131, RES-134. A question that cannot be printed as written is replaced,
 * not handed to the tutor to fix.
 *
 * Two cases reach here. A question needs a diagram that could not be made and
 * cannot be reworded to stand without it (RES-131); or the document build
 * refuses one question (RES-134). Either way the tutor asked for a question on
 * that skill, at that difficulty, for those marks, and gets one:
 *
 *   1. from the question bank, with its textbook diagram, when the bank has
 *      not already had a full look at this question (a revision never asks the
 *      bank; a first pass can run out of time);
 *   2. otherwise a new question written to need no diagram, kept only when an
 *      independent solve reaches the same answer.
 *
 * The question keeps its number, marks, skill and difficulty, and its answer
 * rows are rewritten with it, so numbering, the marks total and the timing do
 * not move. Nothing here can fail a resource: a question that cannot be
 * replaced keeps the warning it would have had.
 */

const { applySwap, bankSlots, slotMarks, slotQuestionText, slotSkill, slotWhere } = require("./questionBankFill");
const { isCancellationError } = require("./cancellation");
const { resourceEvent } = require("./resourceLog");

/** A second request is told why the first was not used. */
const WRITE_ATTEMPTS = 2;
const WRITE_MAX_TOKENS = 8000;
/** Other questions shown to the writer, so the new one is not a repeat. */
const OTHER_QUESTIONS = 60;
const OTHER_QUESTION_CHARS = 160;
const BRIEF_LIMIT = 1500;
/** The bank's second look is a handful of questions, not a whole resource. */
const BANK_BUDGET_MS = 90000;

/**
 * The bank reached a verdict on this question the first time. Asking again
 * would show it the same textbook diagrams and get the same answer; and when
 * the tutor named the exact diagram, another figure is not what they asked for.
 */
const BANK_DECIDED = new Set([
  "none_suitable", "check_disagreed", "crop_unfit", "working_unclear", "answer_unconfirmed",
  "no_candidates", "tutor_specified", "ambiguous_number", "answer_row_unclear",
]);

const SYSTEM_PROMPT = "You write and solve questions for a tutor's maths worksheet in New South Wales. Put expressions and equations in LaTeX between $...$ (for example $V = \\pi r^2 h$). Write single numbers and units as plain text, with square and cubic units as cm², m³ and so on, never cm^2 or $^2$. Separate lines of working with line breaks. Answers give units when the quantity has them, never a remark that there are none, and follow the rounding the question asks for.";

const WRITE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["stem", "options", "answer", "workingOut"],
  properties: {
    stem: { type: "string" },
    // Multiple choice only; empty otherwise.
    options: { type: "array", items: { type: "string" } },
    answer: { type: "string" },
    workingOut: { type: "string" },
  },
};

const CHECK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "agrees", "note"],
  properties: { answer: { type: "string" }, agrees: { type: "boolean" }, note: { type: "string" } },
};

// A reference to a picture that will not be printed. "A tree diagram" the
// student draws, "the graph of y = x²" and "3 significant figures" are fine.
const REFERS_TO_FIGURE = new RegExp([
  String.raw`\b(?:in|on|from|using|use|see) the (?:diagram|figure|picture|image)\b`,
  String.raw`\bthe (?:diagram|figure|graph|picture|image|shape|sketch|number line|grid) (?:above|below|shown|opposite|alongside|shows)\b`,
  String.raw`\b(?:shown|pictured|drawn|given) (?:above|below|here|opposite|alongside)\b`,
  String.raw`\bas shown\b`,
  String.raw`\bthe diagram\b`,
].join("|"), "i");

// Two or more lettered parts set out on lines of their own.
const LETTERED_PARTS = /(?:^|\n)\s*\(?a\)\s[\s\S]*\n\s*\(?b\)\s/i;
const MARKS_IN_TEXT = /[([]\s*\d+\s*marks?\s*[)\]]/i;

function refersToFigure(text) {
  return REFERS_TO_FIGURE.test(String(text || ""));
}

// Escaped line breaks ("\\n" as text) become real ones; LaTeX such as \neq stays.
function tidy(text) {
  return typeof text === "string" ? text.replace(/\\n(?![a-z])/g, "\n").trim() : "";
}

/** "(a) Find x." and "a) Find x." as part (a)'s text become "Find x." */
function withoutPartLetter(stem, partLabel) {
  const letter = String(partLabel || "").replace(/[()\s]/g, "");
  if (!letter) return stem;
  const escaped = letter.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return stem.replace(new RegExp(`^\\(?${escaped}\\)[\\s.:]*`, "i"), "").trim() || stem;
}

/**
 * Whether a failed call has to stop the job. A cancellation does, and so does
 * the stage runner handing the job on. A call that ran out of time or retries
 * does not: that costs this replacement, not the resource.
 */
function stopsJob(err) {
  if (isCancellationError(err) || err?.name === "AbortError") return true;
  return Boolean(err?.resourceControl) && err.code !== "RESOURCE_RECOVERY_EXHAUSTED" && err.code !== "RESOURCE_STAGE_TIMEOUT";
}

function labelOf(slot) {
  const where = slotWhere(slot);
  return `Question ${where.questionNumber}${where.partLabel ? ` part ${String(where.partLabel).replace(/[()]/g, "")}` : ""}`;
}

function sameWhere(a, b) {
  const part = (value) => String(value || "").replace(/[()]/g, "");
  return a?.questionNumber === b?.questionNumber && part(a?.partLabel) === part(b?.partLabel) && String(a?.section || "") === String(b?.section || "");
}

function topicOf(parsed) {
  return parsed?.topic || (Array.isArray(parsed?.topics) ? parsed.topics.join(", ") : "") || parsed?.title || "maths";
}

function difficultyOf(slot) {
  const known = ["easy", "medium", "hard"];
  return [slot.owner?.difficulty, slot.parent?.difficulty].find((value) => known.includes(value)) || null;
}

/** The other questions' opening lines, so the writer does not repeat one. */
function otherQuestions(parsed, slot) {
  const question = slot.parent || slot.owner;
  return bankSlots(parsed, { wants: () => true }).slots
    .filter((other) => other.kind !== "part" && other.owner !== question)
    .slice(0, OTHER_QUESTIONS)
    .map((other) => `${other.number}. ${String(slotQuestionText(other) || "").replace(/\s+/g, " ").slice(0, OTHER_QUESTION_CHARS)}`);
}

const WHY = Object.freeze({
  diagram: "it needs a diagram, and the diagram could not be made",
  build: "it could not be set out on the page as written",
});

function writePrompt({ job, parsed, slot, why, brief, rejected }) {
  const marks = slotMarks(slot) || 1;
  const skill = slotSkill(slot);
  const difficulty = difficultyOf(slot);
  const multipleChoice = slot.owner.type === "multiple-choice";
  const level = difficulty ? `${difficulty} for a Year ${job.year} student` : `suitable for a Year ${job.year} student`;
  const request = typeof job.customPrompt === "string" && job.customPrompt.trim()
    ? `\n\nThe tutor asked for: "${job.customPrompt.trim().slice(0, BRIEF_LIMIT)}"`
    : "";
  const part = slot.kind === "part"
    ? ` It is part (${String(slot.partLabel).replace(/[()]/g, "")}) of a longer question; write only that part, without its letter, so that it follows on from the question's opening lines and its other parts, which stay as they are.`
    : "";
  const others = otherQuestions(parsed, slot);
  return `A Year ${job.year} maths resource on "${topicOf(parsed)}" has a question that cannot be printed: ${WHY[why] || WHY.diagram}.${request}

The question being replaced (${labelOf(slot)}, ${marks} mark(s)${skill ? `, testing ${skill}` : ""}):
${slotQuestionText(slot)}${brief ? `\n\nWhat its diagram was going to show: ${String(brief).slice(0, 600)}` : ""}

Write one new question to take its place.${part} It must:
- test ${skill ? `"${skill}"` : "the same skill as the question it replaces"}, ${level}, worth ${marks} mark(s);
- be answerable from its words alone. It has no diagram, graph, picture or figure and must not refer to one; give every value the student needs in the question itself. Asking the student to draw or sketch something themselves is fine;
- stay on the resource's topic and within what a Year ${job.year} student has been taught;
- be a different question from the others in the resource, not the same one with new numbers;
- be written as one question: no lettered parts such as (a) and (b), and no marks written in the question. It may ask for more than one thing.
${multipleChoice ? "It is multiple choice: give exactly four options as plain text without letters, one of them correct and the others plausible mistakes, and give the correct option's text as the answer." : "Leave options empty."}
Solve it with clear working, and give the final answer with units.${rejected ? `\n\nAn earlier attempt was not used: ${rejected}. Write a different question that avoids this.` : ""}${others.length ? `\n\nThe other questions in the resource:\n${others.join("\n")}` : ""}`;
}

function checkPrompt({ stem, options, answer }) {
  return `Solve this question independently, then say whether the proposed answer is correct: the same value and units, within the rounding the question asks for. If the question does not give enough information to answer it, or cannot be answered without a diagram, it is not correct.

Question: ${stem}${options?.length ? `\nOptions: ${options.join(" | ")}` : ""}

Proposed answer: ${answer}`;
}

/** Whether the answers this question's rows sit in carry worked solutions. */
function printsWorking(slot) {
  return (slot.answerRows || []).some((row) => typeof row?.workingOut === "string");
}

/** Why a written question cannot be used, or null. */
function unusable({ stem, answer, workingOut, options, slot }) {
  if (!stem || !answer) return "it came back without a question or an answer";
  // A resource that prints working needs this question's own: with none, the
  // old question's working would be left under the new question and answer.
  if (printsWorking(slot) && !workingOut) return "it gave no working, and this resource prints the working";
  if (refersToFigure(stem) || options.some(refersToFigure)) return "it referred to a diagram, and none is printed";
  // The live model wrote "(a) ... (4 marks) (b) ... (2 marks)" into one stem
  // (1 December 2026): the page sets out parts and marks itself.
  if (LETTERED_PARTS.test(stem)) return "it was split into lettered parts; it must be one question";
  if (MARKS_IN_TEXT.test(stem)) return "it wrote marks into the question; the page shows the marks";
  const squash = (text) => String(text || "").replace(/\s+/g, " ").trim().toLowerCase();
  if (squash(stem) === squash(slot.owner.stem)) return "it repeated the question it was replacing";
  if (slot.owner.type === "multiple-choice" && options.length && options.length < 2) return "it gave fewer than two options";
  return null;
}

/**
 * A new question that needs no diagram, with an answer a second solve agrees
 * with. Returns null when none could be written and confirmed.
 */
async function writeTextQuestion({ job, parsed, slot, why, brief, callAi, model, effort, signal }) {
  const label = labelOf(slot);
  const ask = async (userMessage, responseSchema, stageLabel) => {
    try {
      const { parsed: out } = await callAi({
        purpose: responseSchema === CHECK_SCHEMA ? "question.replace_check" : "question.replace_write",
        progressPhase: "diagrams",
        apiKey: null,
        model,
        maxTokens: WRITE_MAX_TOKENS,
        effort,
        systemPrompt: SYSTEM_PROMPT,
        userMessage,
        signal,
        responseSchema,
        mathBearing: true,
        // A failed call is recorded and not sent again by later workers.
        bestEffort: true,
        stageLabel,
      });
      return out || null;
    } catch (err) {
      if (stopsJob(err)) throw err;
      return null;
    }
  };

  let rejected = "";
  for (let attempt = 1; attempt <= WRITE_ATTEMPTS; attempt += 1) {
    const written = await ask(writePrompt({ job, parsed, slot, why, brief, rejected }), WRITE_SCHEMA, `Writing a new ${label}`);
    if (!written) { rejected = "it could not be written"; continue; }
    // A part's letter is printed by the page; the live model repeated it.
    const stem = slot.kind === "part" ? withoutPartLetter(tidy(written.stem), slot.partLabel) : tidy(written.stem);
    const answer = tidy(written.answer);
    const options = Array.isArray(written.options) ? written.options.map(tidy).filter(Boolean) : [];
    const workingOut = tidy(written.workingOut);
    const problem = unusable({ stem, answer, workingOut, options, slot });
    if (problem) { rejected = problem; continue; }
    const check = await ask(checkPrompt({ stem, options, answer }), CHECK_SCHEMA, `Checking the new ${label}`);
    if (check?.agrees === true) return { stem, options, answer, workingOut };
    rejected = "an independent solve did not reach its answer";
  }
  return null;
}

/** The textbook questions the resource already prints, so none is used twice. */
function bankIdsIn(parsed) {
  const ids = new Set();
  const walk = (node) => {
    if (!node || typeof node !== "object" || Buffer.isBuffer(node)) return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node.questionBankId === "string") ids.add(node.questionBankId);
    Object.values(node).forEach(walk);
  };
  walk(parsed);
  return [...ids];
}

/**
 * Replace each target question in `parsed`, in place.
 *
 * `targets` are `{ owner, label, diagramType, detail, brief, why }`: the
 * question or part, why it cannot be printed, and what its diagram was. `bank`
 * is `{ apply, previous }` (the bank step, and its first result when there was
 * one) or null to skip the bank.
 *
 * Returns `replaced` (what the job records and its details show), `failed` (the
 * targets that keep their warning), and the answer rows and bank entries a
 * textbook replacement wrote.
 */
async function replaceQuestions({ job, parsed, targets, bank = null, callAi, model, effort, signal, logger = console }) {
  const result = { replaced: [], failed: [], answerRows: [], bankUsed: [], families: [] };
  const wanted = (targets || []).filter((target) => target?.owner && typeof target.owner === "object");
  if (!wanted.length) return result;
  if (job?.subject !== "maths" || !callAi) {
    result.failed.push(...wanted);
    return result;
  }

  const owners = new Set(wanted.map((target) => target.owner));
  const slotFor = () => new Map(bankSlots(parsed, { wants: (node) => owners.has(node) }).slots.map((slot) => [slot.owner, slot]));
  const record = (target, slot, how, extra = {}) => {
    const where = slotWhere(slot);
    const skill = slotSkill(slot);
    const entry = { label: target.label || labelOf(slot), ...where, with: how, reason: String(target.detail || "").slice(0, 300), ...(target.why === "build" ? { cause: "build" } : { cause: "diagram" }) };
    if (target.diagramType && target.diagramType !== "unknown") entry.diagramType = String(target.diagramType);
    if (skill) entry.skill = skill.slice(0, 120);
    // What the job's details show the tutor: which question, with what, and why.
    const note = how === "textbook"
      ? "Its diagram couldn't be made, so it was replaced with a textbook question on the same skill, with the textbook's diagram."
      : target.why === "build"
        ? "It couldn't be set out as written, so it was replaced with a new question on the same skill."
        : "Its diagram couldn't be made, so it was replaced with a new question on the same skill that doesn't need one.";
    result.replaced.push({ ...entry, note, ...extra });
  };

  let slots = slotFor();
  const done = new Set();
  // A question replaced whole takes its parts with it: a part that was also a
  // target is settled, and needs no replacement or warning of its own.
  const parentOf = new Map([...slots.values()].filter((slot) => slot.parent).map((slot) => [slot.owner, slot.parent]));
  const goneWithQuestion = (target) => {
    const parent = parentOf.get(target.owner);
    return Boolean(parent) && !(Array.isArray(parent.parts) && parent.parts.includes(target.owner));
  };

  // 1. The question bank, for questions it has not already had a full look at.
  const bankable = bank?.apply ? wanted.filter((target) => {
    const slot = slots.get(target.owner);
    if (!slot || target.why === "build") return false;
    if (typeof target.diagramType !== "string" || ["unknown", "none", ""].includes(target.diagramType)) return false;
    const earlier = (bank.previous?.skipped || []).find((entry) => sameWhere(entry, slotWhere(slot)));
    return !(earlier && BANK_DECIDED.has(String(earlier.reason || "")));
  }) : [];
  if (bankable.length) {
    // The diagram pass removed the type once the diagram was settled; the bank
    // needs it to know what kind of diagram to look for.
    for (const target of bankable) target.owner.diagramType = target.diagramType;
    try {
      const filled = await bank.apply({
        parsed,
        only: new Set(bankable.map((target) => target.owner)),
        taken: { ids: bankIdsIn(parsed), families: bank.previous?.families || [] },
        budgetMs: BANK_BUDGET_MS,
      });
      for (const used of filled?.used || []) {
        const target = bankable.find((candidate) => !done.has(candidate) && slots.get(candidate.owner) && sameWhere(used, slotWhere(slots.get(candidate.owner))));
        if (!target) continue;
        done.add(target);
        record(target, slots.get(target.owner), "textbook", { questionId: used.questionId });
        result.bankUsed.push({ ...used, replacement: true });
      }
      result.answerRows.push(...(filled?.answerRows || []));
      result.families.push(...(filled?.families || []));
    } catch (err) {
      if (stopsJob(err)) throw err;
      logger.warn?.("[resource] question bank replacement skipped", { jobId: job?.jobId, error: String(err?.code || err?.name || "error").slice(0, 80) });
    } finally {
      for (const target of bankable) if (!done.has(target)) delete target.owner.diagramType;
    }
  }

  // 2. A question written to stand without a diagram, for the rest.
  for (const target of wanted) {
    if (done.has(target)) continue;
    if (goneWithQuestion(target)) { done.add(target); continue; }
    slots = slotFor();
    const slot = slots.get(target.owner);
    if (!slot) { result.failed.push(target); continue; }
    // What the diagram was going to show, so the new question can give the
    // same facts in words. Read before the swap removes it.
    const brief = target.brief || [slot.owner?.diagramBrief, slot.parent?.diagramBrief].find((value) => typeof value === "string" && value.trim());
    const written = await writeTextQuestion({ job, parsed, slot, why: target.why, brief, callAi, model, effort, signal });
    if (!written) { result.failed.push(target); continue; }
    const label = target.label || labelOf(slot);
    applySwap(slot, written);
    done.add(target);
    record({ ...target, label }, slot, "written");
  }

  const fromBank = result.replaced.filter((entry) => entry.with === "textbook").length;
  resourceEvent(job, "questions.replaced", {
    questionCount: wanted.length,
    replacedCount: result.replaced.length,
    fromBankCount: fromBank,
    outcome: result.failed.length ? (result.replaced.length ? "partial" : "none") : "complete",
    reason: wanted.some((target) => target.why === "build") ? "build_refused_question" : "diagram_could_not_be_made",
  }, result.failed.length ? "warn" : "info");
  return result;
}

module.exports = { BANK_DECIDED, WRITE_ATTEMPTS, refersToFigure, replaceQuestions, writeTextQuestion };

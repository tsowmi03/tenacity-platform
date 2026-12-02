"use strict";

/**
 * RES-134. One question the document build refuses does not cost the tutor
 * the resource.
 *
 * In November 2026 five booklets failed at the build, each on one question
 * (a placeholder option, a diagram flag with no diagram), after every other
 * question had been written. The build now finds the question the failure
 * names, has it replaced where it can, and otherwise leaves that one question
 * out with a warning. A failure that is not about one question (a missing
 * title, a file that cannot be written) still fails, with its own code.
 */

const { bankSlots, slotMarks } = require("./questionBankFill");
const { isCancellationError } = require("./cancellation");
const { failureFields } = require("./failureName");

/** Past this many, the fault is in the resource, not in a question. */
const MAX_ISOLATED_QUESTIONS = 3;
const QUESTION_LISTS = new Set(["questions", "practiceQuestions"]);
const QUESTION_LEFT_OUT = "QUESTION_LEFT_OUT";

/** Every question in the resource, with the list it sits in. */
function questionEntries(resource) {
  const entries = [];
  const walk = (node, key) => {
    if (!node || typeof node !== "object" || Buffer.isBuffer(node)) return;
    if (Array.isArray(node)) {
      if (QUESTION_LISTS.has(key)) {
        for (const item of node) if (item && typeof item === "object" && Number.isInteger(item.number)) entries.push({ node: item, list: node, number: item.number });
      }
      node.forEach((child) => walk(child, null));
      return;
    }
    for (const [childKey, value] of Object.entries(node)) {
      if (childKey === "answers" || childKey === "markingGuide" || childKey === "diagram") continue;
      walk(value, childKey);
    }
  };
  walk(resource, null);
  return entries;
}

/**
 * Whether a build error is one question's fault. Signals that stop or hand on
 * the job are not; nor is a diagram (left out by its own path). Maths the
 * repair could not settle is, when it is in a numbered question: production
 * job PpDPTbQkPRrJ4fuKUHov lost a 14-question booklet to one answer.
 */
function namesOneQuestion(err) {
  if (!err || typeof err !== "object") return false;
  if (isCancellationError(err) || err.name === "AbortError" || err.diagramSpec) return false;
  if (err.code === "RESOURCE_MATH_UNRESOLVED") return Boolean(err.question);
  if (err.resourceControl) return false;
  return Boolean(err.question || err.answerRow);
}

/** The question an error blames, as it sits in this resource; null if it cannot be told. */
function locateQuestion(resource, err) {
  const entries = questionEntries(resource);
  const byNode = (node) => entries.find((entry) => entry.node === node) || null;
  const byNumber = (number) => {
    const matches = entries.filter((entry) => entry.number === number);
    return matches.length === 1 ? matches[0] : null;
  };
  if (err.question) {
    // The builder may have set out a copy; the number finds the original
    // when only one question carries it.
    return byNode(err.question) || (Number.isInteger(err.question.number) ? byNumber(err.question.number) : null);
  }
  const row = err.answerRow;
  const slot = bankSlots(resource, { wants: () => true }).slots.find((candidate) => candidate.answerRows.includes(row));
  if (slot) return byNode(slot.parent || slot.owner);
  const number = row?.questionNumber ?? row?.taskNumber;
  return Number.isInteger(number) ? byNumber(number) : null;
}

function marksOf(question) {
  const parts = (Array.isArray(question.parts) ? question.parts : []).reduce((sum, part) => sum + (Number(part?.marks) || 0), 0);
  return Number(question.marks) || parts || 0;
}

/**
 * Take one question out of the resource, with its answers, and bring the
 * marks total down to match. Returns false when it is the only question in
 * its list: a section with no questions is not a resource.
 */
function leaveOutQuestion(resource, entry) {
  if (!entry?.list || entry.list.length <= 1) return false;
  const index = entry.list.indexOf(entry.node);
  if (index < 0) return false;
  const slots = bankSlots(resource, { wants: (node) => node === entry.node }).slots;
  const slot = slots.find((candidate) => candidate.owner === entry.node);
  const marks = slot ? slotMarks(slot) : marksOf(entry.node);
  const uniqueNumber = questionEntries(resource).filter((other) => other.number === entry.number).length === 1;

  entry.list.splice(index, 1);
  if (slot?.answers) {
    // Every row for this question, parts included, in the list it belongs to.
    const mine = slot.answers.filter((row) => row?.questionNumber === entry.number &&
      (!slot.group || row[slot.group.field] === slot.group.value));
    for (const row of mine) slot.answers.splice(slot.answers.indexOf(row), 1);
  } else if (uniqueNumber && Array.isArray(resource.answers)) {
    resource.answers = resource.answers.filter((row) => row?.questionNumber !== entry.number);
  }
  if (uniqueNumber && Array.isArray(resource.markingGuide)) {
    resource.markingGuide = resource.markingGuide.filter((row) => (row?.questionNumber ?? row?.taskNumber) !== entry.number);
  }
  if (typeof resource.totalMarks === "number" && Number.isFinite(resource.totalMarks) && marks > 0) {
    resource.totalMarks = Math.max(0, resource.totalMarks - marks);
  }
  return true;
}

function leftOutWarning(label, fields) {
  return {
    code: QUESTION_LEFT_OUT,
    questionLabel: label,
    // Kept for support: the rule the build refused, never the question's text.
    detail: [fields.errorCode, fields.reason, fields.fieldPath].filter(Boolean).join(" · ").slice(0, 300),
    message: `${label} couldn't be set out and was left out. Check the numbering and the marks total, or use Revise to add a question in its place.`,
  };
}

/**
 * Deal with a build error that one question caused. `replace` is offered the
 * question once; a question that fails again after being replaced, or cannot
 * be replaced, is left out when `allowDrop` says nothing better is to come.
 * Returns what was done, or null when the error must go on as it is.
 *
 * `state` is kept by the caller across the attempts of one build.
 */
async function isolateFailedQuestion({ resource, err, replace = null, allowDrop = true, state }) {
  if (!namesOneQuestion(err)) return null;
  const entry = locateQuestion(resource, err);
  if (!entry) return null;
  const label = `Question ${entry.number}`;
  const fields = failureFields(err);
  if (!state.questions.has(entry.node)) {
    if (state.questions.size >= MAX_ISOLATED_QUESTIONS) return null;
    state.questions.add(entry.node);
  }
  if (replace && !state.replaced.has(entry.node)) {
    state.replaced.add(entry.node);
    const replaced = await replace({ resource, question: entry.node, label, fields });
    if (replaced) return { action: "replace_question", label, fields, replaced };
  }
  // Leaving a question out is the last resort. While a repair of the whole
  // document is still to come, the error goes on to it: that can put the
  // question right, where this can only remove it.
  if (!allowDrop || !leaveOutQuestion(resource, entry)) return null;
  return { action: "drop_question", label, fields, warning: leftOutWarning(label, fields) };
}

function isolationState() {
  return { questions: new Set(), replaced: new Set() };
}

module.exports = {
  MAX_ISOLATED_QUESTIONS,
  QUESTION_LEFT_OUT,
  isolateFailedQuestion,
  isolationState,
  leaveOutQuestion,
  leftOutWarning,
  locateQuestion,
  namesOneQuestion,
  questionEntries,
};

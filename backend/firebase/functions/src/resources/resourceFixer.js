"use strict";

/**
 * RES-144. One general repair behind the booklet's last two gates.
 *
 * Each kind of failure has had its own handler: maths the builder cannot
 * typeset (mathRepair.js), code printed on the page (RES-128), a diagram that
 * will not draw (diagramRepair.js), a question the build refuses (RES-134). A
 * failure nobody wrote a handler for still cost the tutor the booklet. On
 * 2 December 2026 a Year 10 booklet was held back over one answer, because the
 * maths repair could not find the text it had been told about (RES-143).
 *
 * When the document build, or the check of the printed pages, refuses a
 * booklet and no handler settles it, the model is shown the failure, the
 * fields it concerns and what has already been tried. It chooses from a fixed
 * set of actions: set a field, have a question written afresh, leave a
 * diagram out, or leave a question out. The caller builds again, so every
 * result goes back through the same build and print checks. Nothing here can
 * deliver a booklet those checks would refuse.
 *
 * Verified source text is never shown or changed, a diagram's own data is not
 * editable, and each change is reported to the tutor as a warning that names
 * what changed.
 */

const { cleanText } = require("./builder/shared");
const { optionalDiagramOmittedWarning } = require("./builder/diagrams");
const { arrayOf, enumOf, int, obj, str } = require("./responseSchema");
const { isCancellationError } = require("./cancellation");
const { failureCode, failureFields, thrownAt } = require("./failureName");
const { QUESTION_LOCATION, sourceTextPaths } = require("./mathRepair");
const { leaveOutQuestion, leftOutWarning, locateQuestion, questionEntries } = require("./questionIsolation");

/** Repair rounds for one build, and for one print check. */
const FIXER_ROUNDS = 3;
const FIXER_MAX_TOKENS = 16000;
const FIXER_EFFORT = "medium";
/** The fields shown to the model, in characters. A long booklet is shown in part. */
const MAX_VIEW_CHARS = 60000;
const MAX_EDITS = 12;
const MAX_VALUE_CHARS = 8000;
const MAX_QUESTIONS_REPLACED = 2;
const MAX_QUESTIONS_LEFT_OUT = 1;
const MAX_MESSAGE_CHARS = 800;
const AUTO_REPAIRED = "AUTO_REPAIRED";

/** Never listed: a diagram has its own repair, and may carry image bytes. */
const UNLISTED_KEYS = new Set(["diagram"]);
/** The tutor's own selections, which a repair must not move. */
const FIXED_TOP_LEVEL = new Set(["subject", "resourceType", "year"]);
const EDIT_KINDS = ["text", "number", "list", "null", "true", "false"];

const FIX_SCHEMA = obj({
  diagnosis: str,
  edits: arrayOf(obj({ path: str, kind: enumOf(EDIT_KINDS), text: str, list: arrayOf(str) })),
  replaceQuestions: arrayOf(int),
  removeDiagrams: arrayOf(int),
  leaveOutQuestions: arrayOf(int),
});

const HOW_TEXT_IS_WRITTEN = `How the resource's text is written:
- Maths is LaTeX, either inline with no delimiters or between $...$. Keep whichever the field already uses.
- The builder typesets a LaTeX subset: ^ and _ with braces for anything longer than one character (x^{12}, a_{n+1}), \\frac{a}{b}, \\sqrt{x}, \\sqrt[3]{x}, |x| for absolute value, \\begin{cases}...\\end{cases}, \\begin{pmatrix}...\\end{pmatrix}, \\text{words}, Greek letters and common symbols (\\times, \\div, \\leq, \\pi, \\theta, \\mid). Put a space between a command and the letters that follow it. Notation outside the subset may not typeset: rewrite it inside the subset, or in plain words.
- A $ on its own is money, written before the amount ($15).
- Bold is **two asterisks tight around the words**. There is no other Markdown, and no HTML tags or entities.`;

const SYSTEM_PROMPT = `You repair a teaching resource for a tutoring company. The resource is held as JSON and turned into a printed booklet by a document builder. The builder, or the check of the printed pages, has refused it. You are given the failure, the fields of the resource it concerns, and what earlier repair attempts changed. Work out what is wrong and return the smallest change that lets the booklet be built and printed correctly.

${HOW_TEXT_IS_WRITTEN}

What you may do:
- edits: set a listed field to a new value. "path" is exactly as listed. "kind" says what the value is: "text" (the new text goes in "text"), "number" (the number goes in "text"), "list" (a list of texts, such as answer options, goes in "list"), or "null", "true", "false". Leave "text" empty and "list" empty when they are not used. You may also set a field that is missing from a listed object, by giving the path it would have.
- replaceQuestions: the numbers of questions to have written afresh on the same skill and marks. Use it when a question is broken beyond a small edit.
- removeDiagrams: the numbers of questions whose diagram should be left out, when the diagram is the fault and the question still makes sense without it.
- leaveOutQuestions: the numbers of questions to remove, with their answers. This is the last resort. Use it only when nothing else can work.
An action marked "not available" in the request must be left empty.

Rules:
- Change as little as possible. Keep the meaning, every number and every answer exactly as they are. Do not solve, reword or improve anything that is not part of the fault.
- Do not change a field that has nothing to do with the failure.
- A text is never cleared or replaced by another kind of value, and a list keeps most of its items. To take a whole question out, use leaveOutQuestions.
- An earlier attempt that is listed did not work. Do something different.
- If you cannot tell what to change, return no actions.

Return only JSON: {"diagnosis": string, "edits": [{"path": string, "kind": string, "text": string, "list": [string]}], "replaceQuestions": [number], "removeDiagrams": [number], "leaveOutQuestions": [number]}. "diagnosis" is one sentence saying what was wrong. No markdown fences.`;

// RES-158. The same actions, asked for by the booklet editor instead of a
// failure. A failure wants the smallest change that lets the booklet print;
// a note wants the fault put right, which can mean a new answer, a reworded
// question or a guide entry written again.
const NOTES_SYSTEM_PROMPT = `You revise a teaching resource for a tutoring company. The resource is held as JSON and turned into a printed booklet by a document builder. An editor has read the printed booklet and listed what is wrong with it. You are given the editor's notes and the fields of the resource they concern. Make the changes that put each note right.

${HOW_TEXT_IS_WRITTEN}

What you may do:
- edits: set a listed field to a new value. "path" is exactly as listed. "kind" says what the value is: "text" (the new text goes in "text"), "number" (the number goes in "text"), "list" (a list of texts, such as answer options, goes in "list"), or "null", "true", "false". Leave "text" empty and "list" empty when they are not used. You may also set a field that is missing from a listed object, by giving the path it would have.
- replaceQuestions: the numbers of questions to have written afresh on the same skill and marks. Use it when a question cannot be put right by editing its fields: it is unanswerable, it repeats another question, or its diagram is wrong and it needs one.
- removeDiagrams: the numbers of questions whose diagram should be left out. Use it when the diagram is the fault and the question, reworded by an edit if need be, is complete without it.
- leaveOutQuestions is not available: leave it empty.
An action marked "not available" in the request must be left empty.

Rules:
- Put right what each note names, and nothing else. Do not improve anything no note mentions.
- A question, its answer, its working and its marking guide entry must agree when you have finished. When you change one, change the others that depend on it. Work out any number you write; do not copy the editor's value without checking it.
- You cannot see or change a diagram. When a note says a diagram contradicts its question, do not edit the question to describe a diagram you cannot see: leave the diagram out if the question stands without it, or have the question written afresh.
- A text quoted from a source is not listed and cannot be changed.
- Keep the resource's year level, style and length. Do not add questions or sections, and do not clear a text.
- A note you cannot put right with these actions is left alone. If nothing can be put right, return no actions.
- An earlier attempt that is listed did not work. Do something different.

Return only JSON: {"diagnosis": string, "edits": [{"path": string, "kind": string, "text": string, "list": [string]}], "replaceQuestions": [number], "removeDiagrams": [number], "leaveOutQuestions": [number]}. "diagnosis" is one sentence saying what you changed. No markdown fences.`;

const NOTES_MAX_EDITS = 24;
const NOTES_MAX_QUESTIONS_REPLACED = 4;
const NOTES_CODE = "RESOURCE_EDITOR_NOTE";

// --- which failures --------------------------------------------------------

/**
 * Whether a build failure is one a change to the content could settle. A
 * signal that stops or hands on the job is not; nor is a provider, storage or
 * database fault; nor a diagram, which has its own path. An error from our
 * own code counts only when the builder threw it while setting out content.
 */
function canFix(err) {
  if (!err || typeof err !== "object") return false;
  if (isCancellationError(err) || err.name === "AbortError" || err.diagramSpec) return false;
  if (err.resourceInfrastructure || err.modelFailure) return false;
  const code = failureCode(err);
  if (err.resourceControl) return code === "RESOURCE_MATH_UNRESOLVED";
  if (code === "SCHEMA_INVALID") return true;
  if (["INTERNAL_ERROR", "UNEXPECTED_ERROR"].includes(code)) return /(^|\/)builder\//.test(thrownAt(err) || "");
  return false;
}

// --- the fields ------------------------------------------------------------

function pathString(segments) {
  return segments.map((segment, index) => (Number.isInteger(segment) ? `[${segment}]` : index ? `.${segment}` : segment)).join("");
}

/** "questions[3].parts[1].stem" as its keys and indexes; [] when it is not a path. */
function parsePath(text) {
  const source = String(text || "").trim();
  const segments = [];
  const token = /\.?([A-Za-z_$][\w$-]*)|\[(\d+)\]/y;
  let at = 0;
  while (at < source.length) {
    token.lastIndex = at;
    const match = token.exec(source);
    if (!match || match[0].length === 0) return [];
    segments.push(match[1] !== undefined ? match[1] : Number(match[2]));
    at = token.lastIndex;
  }
  return segments;
}

function valueAt(root, segments) {
  return segments.reduce((value, key) => (value === null || value === undefined ? undefined : value[key]), root);
}

const isPrimitive = (value) => value === null || ["string", "number", "boolean"].includes(typeof value);
const isPrimitiveList = (value) => Array.isArray(value) && value.every(isPrimitive);

/**
 * Every field a repair may read and set: the strings, numbers, flags and
 * nulls of the resource, each with the question it belongs to. Diagrams and
 * verified source text are left out.
 */
function listFields(resource) {
  const sources = sourceTextPaths(resource);
  const questions = new Map(questionEntries(resource).map((entry) => [entry.node, entry.number]));
  const out = [];
  const walk = (value, segments, parent, key, owner) => {
    if (value === undefined || typeof value === "function" || Buffer.isBuffer(value) || ArrayBuffer.isView(value)) return;
    if (Array.isArray(value)) {
      value.forEach((child, index) => walk(child, [...segments, index], value, index, owner));
      return;
    }
    if (value && typeof value === "object") {
      let mine = owner;
      if (questions.has(value)) mine = questions.get(value);
      else if (Number.isInteger(value.questionNumber ?? value.taskNumber)) mine = value.questionNumber ?? value.taskNumber;
      for (const [childKey, child] of Object.entries(value)) {
        if (!UNLISTED_KEYS.has(childKey)) walk(child, [...segments, childKey], value, childKey, mine);
      }
      return;
    }
    if (segments.length === 1 && FIXED_TOP_LEVEL.has(segments[0])) return;
    if (sources.has(segments.join("."))) return;
    out.push({ segments, path: pathString(segments), value, parent, key, question: owner ?? null });
  };
  walk(resource, [], null, null, null);
  return out;
}

const comparable = (value) => cleanText(value).replace(/\s+/g, " ").trim();
const squash = (value) => comparable(value).replace(/\s+/g, "");
const fieldLine = (field) => `${field.path} = ${JSON.stringify(field.value)}`;

/** The question numbers a failure names. */
function questionsNamed({ resource, err, faults, parseQuestionRef }) {
  const numbers = new Set();
  const add = (number) => { if (Number.isInteger(number) && number > 0) numbers.add(number); };
  if (err) {
    if (err.question || err.answerRow) add(locateQuestion(resource, err)?.number);
    const labelled = /(\d+)/.exec(String(err.questionLabel || ""));
    if (labelled) add(Number(labelled[1]));
    for (const issue of Array.isArray(err.mathIssues) ? err.mathIssues : []) {
      const match = QUESTION_LOCATION.exec(String(issue?.location || ""));
      if (match) add(Number(match[1]));
    }
  }
  for (const fault of faults || []) add(parseQuestionRef?.(fault?.question)?.number);
  return numbers;
}

/** The text a failure quotes: an expression the builder refused, or code seen on the page. */
function quotedBy({ err, faults }) {
  const quoted = [];
  for (const issue of Array.isArray(err?.mathIssues) ? err.mathIssues : []) if (issue?.source) quoted.push(String(issue.source));
  for (const fault of faults || []) if (fault?.excerpt) quoted.push(String(fault.excerpt).replace(/…$/, ""));
  return quoted.map(squash).filter((text) => text.length >= 3);
}

/** The path a document check refused, as it sits in this resource; [] when it names none. */
function refusedPath(resource, err) {
  const segments = parsePath(err?.fieldPath);
  if (!segments.length) return [];
  // A check names its field from the resource type down ("worksheet.title").
  if (typeof segments[0] === "string" && !(segments[0] in resource) && segments.length > 1) segments.shift();
  return segments;
}

/**
 * The fields to show for a failure: those of the questions it names, the
 * field a check refused with its neighbours, and any field holding the text
 * it quotes. A failure that places nothing is shown the whole resource, cut
 * to size with the likeliest fields first.
 */
function fixScope({ resource, err = null, faults = [], parseQuestionRef = null, preferWhole = false }) {
  const all = listFields(resource);
  // RES-158. A reader's note often names one question for a fault that runs
  // through the booklet ("every row of the guide prints its marks", filed
  // under Question 1). A resource small enough to show whole is shown whole,
  // so the repair can put the fault right everywhere it occurs.
  if (preferWhole && all.reduce((size, field) => size + fieldLine(field).length + 1, 0) <= MAX_VIEW_CHARS) {
    return { fields: all, placed: true, whole: true, partial: false, refused: null };
  }
  const numbers = questionsNamed({ resource, err, faults, parseQuestionRef });
  const quoted = quotedBy({ err, faults });
  const refused = err ? refusedPath(resource, err) : [];
  const refusedParent = refused.length ? pathString(refused.slice(0, -1)) : null;
  const holdsQuote = (field) => typeof field.value === "string" && quoted.some((text) => squash(field.value).includes(text));
  const besideRefused = (field) => refusedParent !== null && pathString(field.segments.slice(0, -1)) === refusedParent;

  let chosen = all.filter((field) => (field.question !== null && numbers.has(field.question)) || besideRefused(field) || holdsQuote(field));
  const placed = chosen.length > 0;
  if (!placed) {
    // Code-like text first: the faults that reach here are mostly notation.
    const likely = (field) => (typeof field.value === "string" && /[\\^_$*{}<>&]/.test(field.value) ? 0 : 1);
    chosen = [...all].sort((a, b) => likely(a) - likely(b));
  }
  const fields = [];
  let size = 0;
  for (const field of chosen) {
    const length = fieldLine(field).length + 1;
    if (size + length > MAX_VIEW_CHARS) continue;
    size += length;
    fields.push(field);
  }
  // Listed in document order, however they were chosen.
  const order = new Map(all.map((field, index) => [field, index]));
  fields.sort((a, b) => order.get(a) - order.get(b));
  return { fields, placed, partial: fields.length < all.length, refused: refused.length ? pathString(refused) : null };
}

// --- the request -----------------------------------------------------------

const RESOURCE_TYPE_NAMES = {
  "worksheet": "worksheet", "topic-booklet": "topic booklet", "study-guide": "study guide", "practice-paper": "practice paper",
  "mixed-review": "mixed review", "diagnostic-test": "diagnostic test", "essay-scaffold": "essay scaffold", "annotation-task": "annotation task",
};

function describeFailure({ err, faults, scope }) {
  const lines = [];
  if (err) {
    const fields = failureFields(err);
    lines.push("Where: building the document.");
    lines.push(`Code: ${fields.errorCode}`);
    const message = String(err.message || "").trim().slice(0, MAX_MESSAGE_CHARS);
    if (message) lines.push(`What the builder said: ${message}`);
    if (scope.refused) lines.push(`Field refused: ${scope.refused}`);
    if (fields.questionLabel) lines.push(`Question: ${fields.questionLabel}`);
    const issues = (Array.isArray(err.mathIssues) ? err.mathIssues : []).slice(0, 10);
    if (issues.length) {
      lines.push("Could not typeset (as the builder read it, which may differ from the text as written):");
      for (const issue of issues) lines.push(`- ${issue.location ? `${issue.location}: ` : ""}${JSON.stringify(String(issue.source || ""))}`);
    }
  } else {
    lines.push("Where: the check of the printed pages.");
    lines.push("Code: RESOURCE_PRINT_CHECK_FAILED");
    lines.push("Printed on the page as raw code instead of formatted maths or text:");
    for (const fault of (faults || []).slice(0, 10)) {
      const place = `${fault.page ? `page ${fault.page}` : "the document"}${fault.question ? `, Question ${fault.question}` : ""}`;
      const excerpt = String(fault.excerpt || "").trim();
      lines.push(`- ${place}${excerpt ? `: ${JSON.stringify(excerpt)}` : ""}${fault.description ? ` (${String(fault.description).slice(0, 200)})` : ""}`);
    }
  }
  return lines;
}

function describeNotes(notes) {
  const lines = ["Where: the editor's read of the printed booklet."];
  notes.forEach((note, index) => {
    const place = [note.question ? `Question ${note.question}` : null, note.page ? `page ${note.page}` : null].filter(Boolean).join(", ") || "the booklet";
    lines.push(`${index + 1}. ${place} (${note.severity === "major" ? "major" : "minor"}, ${note.kind}): ${note.problem}`);
    if (note.quote) lines.push(`   Printed: ${JSON.stringify(note.quote)}`);
    if (note.fix) lines.push(`   The editor suggests: ${note.fix}`);
  });
  return lines;
}

function buildRequest({ job, err, faults, notes = null, scope, round, attempt, history, canReplace, canLeaveOut }) {
  const what = [job?.year ? `Year ${job.year}` : null, job?.subject || null, RESOURCE_TYPE_NAMES[job?.resourceType] || "resource"].filter(Boolean).join(" ");
  const lines = [
    notes ? `Revision round ${round}, attempt ${attempt}.` : `Repair round ${round} of ${FIXER_ROUNDS}, attempt ${attempt}.`,
    `Resource: ${what}.`,
    "",
    notes ? "The editor's notes:" : "The failure:",
    ...(notes ? describeNotes(notes) : describeFailure({ err, faults, scope })),
    "",
    `replaceQuestions: ${canReplace ? "available" : "not available"}. leaveOutQuestions: ${canLeaveOut ? "available" : "not available"}.`,
  ];
  if (history?.length) {
    lines.push("", "Earlier attempts, none of which worked:");
    history.forEach((entry, index) => {
      lines.push(`${index + 1}. ${entry.diagnosis || "No diagnosis given."} Did: ${entry.did.length ? entry.did.join("; ") : "nothing"}.`);
    });
  }
  lines.push(
    "",
    scope.whole
      ? "Every field of the resource follows (path = value). Change only the fields a note concerns; when a note describes a fault that recurs, put it right in every field that has it:"
      : scope.placed
      ? `The fields the ${notes ? "notes concern" : "failure concerns"} (path = value):`
      : scope.partial
        ? `The ${notes ? "notes do" : "failure does"} not say where ${notes ? "they are" : "it is"}. Part of the resource follows, with the likeliest fields first (path = value):`
        : `The ${notes ? "notes do" : "failure does"} not say where ${notes ? "they are" : "it is"}. Every field of the resource follows (path = value):`,
    ...scope.fields.map(fieldLine)
  );
  return lines.join("\n");
}

// --- applying the answer ---------------------------------------------------

function proseWords(value) {
  return String(value).replace(/\\[A-Za-z]+/g, " ").match(/[A-Za-z]{3,}/g) || [];
}

/**
 * A repair changes part of a text, not all of it. A text is never emptied or
 * swollen, and one with real wording keeps at least half of its words.
 */
function keepsTheText(before, after) {
  if (!after.trim()) return !before.trim();
  if (after.length > before.length * 2.5 + 300) return false;
  const words = [...new Set(proseWords(before))];
  if (words.length < 8) return true;
  const kept = new Set(proseWords(after));
  return words.filter((word) => kept.has(word)).length >= words.length * 0.5;
}

/**
 * Whether a new value keeps the content of the one it replaces. A check that
 * accepts a missing field would let the rebuilt booklet pass with a passage
 * or a set of options simply gone, so text is never cleared or turned into
 * another kind of value, and a list keeps at least half of its items.
 */
function keepsWhatWasThere(current, next, { rewrite = false } = {}) {
  if (typeof current === "string" && current.trim()) {
    // RES-158. An editor's note can ask for a text to be written again (a
    // generic guide entry, a wrong worked solution). It is still never
    // emptied or swollen.
    if (typeof next === "string") return rewrite ? Boolean(next.trim()) && next.length <= current.length * 4 + 600 : keepsTheText(current, next);
    // "two" written where a number belongs; a sentence is not a number.
    return typeof next === "number" && proseWords(current).length < 8 && current.trim().length <= 40;
  }
  if (Array.isArray(current) && current.length) {
    if (!Array.isArray(next) || !next.length) return false;
    const kept = new Set(next.map((item) => String(item).trim()));
    return current.filter((item) => kept.has(String(item).trim())).length >= current.length / 2;
  }
  // Nothing was there, or a number or flag: the build's own checks judge the new value.
  return !(Array.isArray(next) && typeof current === "number");
}

const INVALID = Symbol("invalid");

function editValue(edit) {
  switch (edit?.kind) {
    case "text": return typeof edit.text === "string" ? edit.text : INVALID;
    case "number": {
      const number = Number(String(edit.text ?? "").trim());
      return String(edit.text ?? "").trim() && Number.isFinite(number) ? number : INVALID;
    }
    case "list": return Array.isArray(edit.list) && edit.list.every((item) => typeof item === "string") ? [...edit.list] : INVALID;
    case "null": return null;
    case "true": return true;
    case "false": return false;
    default: return INVALID;
  }
}

/**
 * Set one field, if the edit is one the repair was offered: a listed field, a
 * list of listed values, or a field missing beside listed ones. Returns the
 * field's path and question, or null when the edit is refused.
 */
function applyEdit(resource, edit, { listed, listedParents, sources, rewrite = false }) {
  const segments = parsePath(edit?.path);
  if (!segments.length || segments.some((segment) => UNLISTED_KEYS.has(segment))) return null;
  if (segments.length === 1 && FIXED_TOP_LEVEL.has(segments[0])) return null;
  if (sources.has(segments.join("."))) return null;
  const parent = valueAt(resource, segments.slice(0, -1));
  const key = segments[segments.length - 1];
  if (!parent || typeof parent !== "object") return null;
  if (Array.isArray(parent) ? !(Number.isInteger(key) && key < parent.length) : typeof key !== "string") return null;
  const path = pathString(segments);
  const parentPath = pathString(segments.slice(0, -1));
  const current = parent[key];
  const offered = listed.has(path) ||
    // A list of listed values; an empty list has none to show, so its neighbours stand for it.
    (isPrimitiveList(current) && (current.length ? current.every((_, index) => listed.has(`${path}[${index}]`)) : listedParents.has(parentPath))) ||
    (current === undefined && !Array.isArray(parent) && listedParents.has(parentPath));
  if (!offered) return null;
  if (current !== undefined && !isPrimitive(current) && !isPrimitiveList(current)) return null;
  const next = editValue(edit);
  if (next === INVALID || JSON.stringify(next) === JSON.stringify(current ?? null)) return null;
  if (JSON.stringify(next).length > MAX_VALUE_CHARS) return null;
  if (!keepsWhatWasThere(current, next, { rewrite })) return null;
  parent[key] = next;
  return { path, question: listed.get(path)?.question ?? listedParents.get(parentPath) ?? null };
}

function changedWarning({ label, questionLabel, paths, errorCode }) {
  return {
    code: AUTO_REPAIRED,
    ...(questionLabel ? { questionLabel } : {}),
    // Kept for support: the failure and the fields set, never their text.
    detail: [errorCode, ...paths].filter(Boolean).join(" · ").slice(0, 300),
    message: `${label} was changed by the automatic repair so the booklet could be made. Check it before printing.`,
  };
}

/** Take the diagrams off one question and its parts. Returns the kinds removed. */
function removeDiagrams(question) {
  const removed = [];
  for (const node of [question, ...(Array.isArray(question?.parts) ? question.parts : [])]) {
    if (node && typeof node === "object" && node.diagram && typeof node.diagram === "object") {
      removed.push(String(node.diagram.type || "unknown"));
      node.diagram = null;
      node.diagramRequired = false;
    }
  }
  return removed;
}

/**
 * One repair round. Asks the model what to change for a build error (`err`)
 * or for code found on the printed pages (`faults`), and applies what it is
 * allowed to. Mutates `resource`.
 *
 * Returns { changed, warnings, replaced, diagnosis, did, counts }: `changed`
 * is how many actions took effect, and the caller builds again when it is
 * more than none. `history` is the caller's, kept across the rounds of one
 * build, and is added to here.
 */
async function fixResource({
  resource, err = null, faults = [], notes = null, job, callAi, model, signal, round = 1, attempt = 1, history = [],
  replaceQuestion = null, allowLeaveOut = false, parseQuestionRef = null,
}) {
  const result = { changed: 0, warnings: [], replaced: [], revised: [], diagnosis: "", did: [], counts: { fixes: 0, replacedCount: 0, droppedCount: 0, diagramCount: 0 } };
  // RES-158. The booklet editor's notes take the place of a failure. Each
  // note places itself as a print fault does: by its question and its quote.
  const fromEditor = Array.isArray(notes) && notes.length > 0;
  if (fromEditor) { err = null; faults = notes.map((note) => ({ question: note.question, excerpt: note.quote })); allowLeaveOut = false; }
  const scope = fixScope({ resource, err, faults, parseQuestionRef, preferWhole: fromEditor });
  if (!scope.fields.length) return result;
  const errorCode = fromEditor ? NOTES_CODE : err ? failureFields(err).errorCode : "RESOURCE_PRINT_CHECK_FAILED";
  const canReplace = typeof replaceQuestion === "function";

  const { parsed } = await callAi({
    purpose: fromEditor ? "editor.fix" : "document.fix",
    model,
    maxTokens: FIXER_MAX_TOKENS,
    effort: FIXER_EFFORT,
    systemPrompt: fromEditor ? NOTES_SYSTEM_PROMPT : SYSTEM_PROMPT,
    userMessage: buildRequest({ job, err, faults, notes: fromEditor ? notes : null, scope, round, attempt, history, canReplace, canLeaveOut: allowLeaveOut }),
    signal,
    responseSchema: FIX_SCHEMA,
    stageLabel: fromEditor ? "Putting right what the final read found" : "Repairing a fault in the booklet",
    progressPhase: "finish",
    // The editor is an improvement, never a condition of delivery: a call
    // that fails is given up, and the booklet goes out as it was read.
    ...(fromEditor ? { bestEffort: true } : {}),
  });
  result.diagnosis = String(parsed?.diagnosis || "").trim().slice(0, 300);

  const numbersOf = (list, limit) => [...new Set((Array.isArray(list) ? list : []).filter((n) => Number.isInteger(n) && n > 0))].slice(0, limit);
  const entryFor = (number) => {
    const matches = questionEntries(resource).filter((entry) => entry.number === number);
    return matches.length === 1 ? matches[0] : null;
  };
  const toReplace = canReplace ? numbersOf(parsed?.replaceQuestions, fromEditor ? NOTES_MAX_QUESTIONS_REPLACED : MAX_QUESTIONS_REPLACED) : [];
  const toLeaveOut = allowLeaveOut ? numbersOf(parsed?.leaveOutQuestions, MAX_QUESTIONS_LEFT_OUT).filter((n) => !toReplace.includes(n)) : [];
  const going = new Set([...toReplace, ...toLeaveOut]);

  // 1. Field edits, except in a question about to be replaced or left out.
  const listed = new Map(scope.fields.map((field) => [field.path, field]));
  const listedParents = new Map(scope.fields.map((field) => [pathString(field.segments.slice(0, -1)), field.question]));
  const sources = sourceTextPaths(resource);
  const byOwner = new Map();
  for (const edit of (Array.isArray(parsed?.edits) ? parsed.edits : []).slice(0, fromEditor ? NOTES_MAX_EDITS : MAX_EDITS)) {
    const owner = listed.get(String(edit?.path || ""))?.question ?? null;
    if (owner !== null && going.has(owner)) continue;
    const applied = applyEdit(resource, edit, { listed, listedParents, sources, rewrite: fromEditor });
    if (!applied) continue;
    const key = applied.question === null ? `top:${parsePath(applied.path)[0]}` : `q:${applied.question}`;
    if (!byOwner.has(key)) byOwner.set(key, { question: applied.question, top: parsePath(applied.path)[0], paths: [] });
    byOwner.get(key).paths.push(applied.path);
    result.did.push(`set ${applied.path}`);
    result.counts.fixes += 1;
  }
  for (const group of byOwner.values()) {
    const questionLabel = group.question === null ? null : `Question ${group.question}`;
    result.revised.push(questionLabel || "text outside the questions");
    // The editor's changes are told to the tutor in one line, by its caller.
    if (!fromEditor) result.warnings.push(changedWarning({
      label: questionLabel || `Text outside the questions (${group.top})`,
      questionLabel, paths: group.paths, errorCode,
    }));
  }

  // 2. Diagrams left out.
  for (const number of numbersOf(parsed?.removeDiagrams, MAX_EDITS)) {
    const entry = going.has(number) ? null : entryFor(number);
    const kinds = entry ? removeDiagrams(entry.node) : [];
    if (!kinds.length) continue;
    result.warnings.push(optionalDiagramOmittedWarning({ label: `Question ${number}`, diagramType: kinds[0], detail: `${errorCode}: left out by the automatic repair` }));
    result.revised.push(`Question ${number}`);
    result.did.push(`left the diagram out of Question ${number}`);
    result.counts.diagramCount += kinds.length;
  }

  // 3. Questions written afresh.
  for (const number of toReplace) {
    const entry = entryFor(number);
    if (!entry) continue;
    const label = `Question ${number}`;
    const replaced = await replaceQuestion({ resource, question: entry.node, label, fields: { errorCode, reason: "automatic_repair" } });
    if (!replaced) { result.did.push(`could not replace ${label}`); continue; }
    result.replaced.push(replaced);
    result.revised.push(label);
    result.did.push(`replaced ${label}`);
    result.counts.replacedCount += 1;
  }

  // 4. The last resort.
  for (const number of toLeaveOut) {
    const entry = entryFor(number);
    const label = `Question ${number}`;
    if (!entry || !leaveOutQuestion(resource, entry)) { result.did.push(`could not leave out ${label}`); continue; }
    result.warnings.push(leftOutWarning(label, { errorCode, reason: "automatic_repair" }));
    result.did.push(`left out ${label}`);
    result.counts.droppedCount += 1;
  }

  result.changed = result.counts.fixes + result.counts.diagramCount + result.counts.replacedCount + result.counts.droppedCount;
  history.push({ diagnosis: result.diagnosis, did: result.did });
  return result;
}

module.exports = {
  AUTO_REPAIRED,
  FIXER_ROUNDS,
  FIX_SCHEMA,
  NOTES_CODE,
  NOTES_SYSTEM_PROMPT,
  SYSTEM_PROMPT,
  applyEdit,
  buildRequest,
  canFix,
  fixResource,
  fixScope,
  keepsTheText,
  keepsWhatWasThere,
  listFields,
  parsePath,
  pathString,
};

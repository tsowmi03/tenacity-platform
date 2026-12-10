"use strict";

// Maths the renderer can't typeset used to ship as plain text with a warning
// (RES-19). A resource is now held back until it renders cleanly: after a
// build that reports fallbacks, only the fields holding the broken notation
// go back to the model for a notation-only rewrite, and the document is
// rebuilt from the same content. If that doesn't clear them, the job fails
// with the expressions named instead of becoming Ready (RES-45).

const { cleanText } = require("./builder/shared");
const { arrayOf, int, obj, str } = require("./responseSchema");
const { controlError } = require("./durableStages");
const { mathFallbackWarning } = require("./mathNotation");

const MATH_REPAIR_ROUNDS = 2;
const MAX_REPAIR_FIELDS = 20;
const MATH_REPAIR_MAX_TOKENS = 16000;
const MATH_REPAIR_EFFORT = "low";

// Keys whose strings are never rendered as maths, so never repair targets.
const SKIPPED_KEYS = new Set(["diagram", "subject", "resourceType", "year", "type"]);

function comparable(value) {
  return cleanText(value).replace(/\s+/g, " ").trim();
}

// Every rendered string leaf, with a setter that writes a fix back in place.
function stringFields(root) {
  const out = [];
  const walk = (value, path) => {
    if (Array.isArray(value)) {
      value.forEach((child, index) => {
        if (typeof child === "string") out.push({ path: [...path, index], text: child, set: (next) => { value[index] = next; } });
        else walk(child, [...path, index]);
      });
    } else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (SKIPPED_KEYS.has(key)) continue;
        if (typeof child === "string") out.push({ path: [...path, key], text: child, set: (next) => { value[key] = next; } });
        else walk(child, [...path, key]);
      }
    }
  };
  walk(root, []);
  return out;
}

/**
 * The fields holding each reported expression. An issue's source is the
 * span or token the renderer failed on, after the builder's own cleaning, so
 * fields are compared in that cleaned form.
 */
function affectedFields(resource, issues) {
  const fields = stringFields(resource).map((field) => ({ ...field, clean: comparable(field.text) }));
  const affected = new Map();
  for (const issue of issues) {
    const source = comparable(issue.source);
    if (!source) continue;
    for (const field of fields) {
      if (!field.clean.includes(source)) continue;
      const key = field.path.join(".");
      if (!affected.has(key)) affected.set(key, { ...field, issues: [] });
      affected.get(key).issues.push(issue);
    }
  }
  return [...affected.values()].slice(0, MAX_REPAIR_FIELDS);
}

// "Q12", "Q3(b)", "Answer Q12": a location that names a question. A section
// heading ("3D shapes section") does not.
const QUESTION_LOCATION = /^(?:Q|Answer\s+Q?)(\d+)/i;

/** The number of the first question the unsettled maths is in; null when none names one. */
function questionNumberOf(issues) {
  for (const issue of issues) {
    const match = QUESTION_LOCATION.exec(String(issue?.location || ""));
    if (match) return Number(match[1]);
  }
  return null;
}

const SYSTEM_PROMPT = `You fix maths notation in a teaching resource. A document renderer could not typeset some expressions.

Supported notation: a LaTeX subset — ^ and _ with braces for anything longer than one character (x^{12}, a_{n+1}), \\frac{a}{b}, \\sqrt{x}, \\sqrt[3]{x}, |x| for absolute value, \\begin{cases}...\\end{cases}, \\begin{pmatrix}...\\end{pmatrix}, Greek letters and common symbols (\\times, \\div, \\leq, \\pi, \\theta).

Maths is written inline with no delimiters: never $...$, \\( \\) or \\[ \\]. A $ is only ever money, written before the amount ($15), never after it.

For each numbered text, return it rewritten so every expression uses only that notation, with balanced braces and every ^ or _ attached to a base and an argument. Keep the mathematical meaning exactly. Keep every word, number and answer that is not part of the broken notation exactly as written. Do not solve, reword or add anything.

Return only JSON: { "fixes": [{ "index": number, "text": string }] }. No markdown fences.`;

function buildRepairSchema() {
  return obj({ fixes: arrayOf(obj({ index: int, text: str })) });
}

function proseWords(value) {
  return String(value).replace(/\\[A-Za-z]+/g, " ").match(/[A-Za-z]{3,}/g) || [];
}

// A notation fix keeps the length roughly and the words entirely; a rewrite
// that drops either is no longer the same text.
function plausibleRewrite(before, after) {
  if (typeof after !== "string" || !after.trim()) return false;
  if (after.length > before.length * 1.6 + 20 || after.length < before.length * 0.6) return false;
  const kept = new Set(proseWords(after));
  const words = proseWords(before);
  return words.filter((word) => kept.has(word)).length >= words.length * 0.8;
}

/**
 * One bounded repair round. Mutates `resource` and returns how many fields
 * changed. `attempt` is part of the prompt so a tutor's Retry asks afresh
 * while saved stages (RES-44) still replay the rest of the job unchanged.
 */
async function repairMathFallbacks({ resource, issues, callAi, model, round, attempt, signal, resolveQuestion, parseQuestionRef }) {
  let fields = affectedFields(resource, issues);
  // The reported expression is the builder's reading of the text, which is not
  // always in the source as written. When no field holds it, the question the
  // fault names is rewritten instead of giving up without asking.
  if (!fields.length && resolveQuestion && parseQuestionRef) {
    const named = issues.filter((issue) => QUESTION_LOCATION.test(String(issue.location || "")));
    fields = fieldsForPrintFaults(resource, named.map((issue) => ({ ...issue, excerpt: issue.source, question: issue.location })), { resolveQuestion, parseQuestionRef })
      .map((field) => ({ ...field, issues: field.faults }));
    // A fault in the answer key is in the answer, not the question's own text.
    const inAnswers = fields.filter((field) => /answer|solution|working/i.test(field.path.join(".")) &&
      field.issues.every((issue) => /^Answer\b/i.test(issue.location)));
    const answerOnly = fields.every((field) => field.issues.every((issue) => /^Answer\b/i.test(issue.location)));
    if (answerOnly && inAnswers.length) fields = inAnswers;
  }
  if (!fields.length) return 0;
  const listed = fields.map((field, index) => {
    const failing = [...new Set(field.issues.map((issue) => issue.source))].join(" | ");
    const where = field.issues.find((issue) => issue.location)?.location;
    return `${index + 1}.${where ? ` (${where})` : ""} could not typeset: ${failing}\n${JSON.stringify(field.text)}`;
  }).join("\n\n");
  const { parsed } = await callAi({
    purpose: "math.repair",
    model,
    maxTokens: MATH_REPAIR_MAX_TOKENS,
    effort: MATH_REPAIR_EFFORT,
    systemPrompt: SYSTEM_PROMPT,
    userMessage: `Repair round ${round}, attempt ${attempt}.\n\n${listed}`,
    signal,
    responseSchema: buildRepairSchema(),
    stageLabel: `Fixing maths formatting in ${fields.length} ${fields.length === 1 ? "place" : "places"}`,
  });
  let changed = 0;
  for (const fix of Array.isArray(parsed?.fixes) ? parsed.fixes : []) {
    const field = fields[Number(fix?.index) - 1];
    if (!field || fix.text === field.text || !plausibleRewrite(field.text, fix.text)) continue;
    field.set(fix.text);
    changed += 1;
  }
  return changed;
}

// ---------------------------------------------------------------------------
// RES-128. Text that reached the printed page as code.
//
// The build's own repair (above) starts from an expression the renderer could
// not typeset. This one starts from the page: the plain scan or the visual
// check found code printed in the PDF. The field is found from the printed
// characters when they are in the source (leaked code is printed exactly as it
// was written), otherwise from the question the fault names.
// ---------------------------------------------------------------------------

const MAX_FIELDS_PER_FAULT = 6;
// Settings and labels on a question that are never printed as its text.
const UNPRINTED_KEYS = new Set(["diagramBrief", "difficulty", "skill", "answerSpace", "diagramType", "partLabel", "label"]);
const squash = (value) => comparable(value).replace(/\s+/g, "");

const PRINT_SYSTEM_PROMPT = `You fix text in a teaching resource. When it was printed, part of it came out on the page as raw code instead of formatted maths or text.

How this document's text is written:
- Maths is written inline with NO delimiters around it: never $...$, $$...$$, \\( \\) or \\[ \\]. A $ is only ever money, written before the amount ($15, $4.50), never after it.
- Supported maths notation: ^ and _ with braces for anything longer than one character (x^{12}, a_{n+1}), \\frac{a}{b}, \\sqrt{x}, \\sqrt[3]{x}, |x| for absolute value, \\begin{cases}...\\end{cases}, \\begin{pmatrix}...\\end{pmatrix}, Greek letters and common symbols (\\times, \\div, \\leq, \\pi, \\theta).
- Bold is **two asterisks tight around the words**. No other Markdown, and no HTML tags or entities.

For each numbered text you are told what was printed as code. Return the text rewritten so that nothing in it prints as code. Keep the mathematical meaning exactly. Keep every word, number and answer that is not part of the fault exactly as written. Do not solve, reword or add anything. If a text has nothing wrong with it, return it unchanged.

Return only JSON: { "fixes": [{ "index": number, "text": string }] }. No markdown fences.`;

/**
 * Fields holding verified source text: a passage fetched from its source and
 * printed word for word (`stimulus[].verbatim`, `passageVerbatim`, set only by
 * the pipeline). Whatever characters such a text holds are the author's, so
 * it is never rewritten, and code "found" in it is not a leak.
 */
function sourceTextPaths(resource) {
  const paths = new Set();
  if (!resource || typeof resource !== "object") return paths;
  if (resource.passageVerbatim === true) for (const key of ["passageText", "passageTitle", "passageAuthor", "passageSource"]) paths.add(key);
  (Array.isArray(resource.stimulus) ? resource.stimulus : []).forEach((entry, index) => {
    if (entry?.verbatim === true) for (const key of ["body", "title", "author", "source"]) paths.add(`stimulus.${index}.${key}`);
  });
  return paths;
}

/**
 * True when what a fault quotes is printed from verified source text and
 * from nowhere else in the resource: a quotation, not a formatting leak.
 */
function printedFromSourceText(resource, fault) {
  const excerpt = squash(String(fault?.excerpt || "").replace(/…$/, ""));
  if (excerpt.length < 3) return false;
  const sources = sourceTextPaths(resource);
  if (!sources.size) return false;
  let inSource = false;
  for (const field of stringFields(resource)) {
    if (!squash(field.text).includes(excerpt)) continue;
    if (!sources.has(field.path.join("."))) return false;
    inSource = true;
  }
  return inSource;
}

function answerEntries(resource, number, part) {
  const found = [];
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== "object") return;
    if (Number(node.questionNumber) === number && !Array.isArray(node.parts) &&
        (!part || !node.partLabel || String(node.partLabel).toLowerCase().replace(/[^a-z0-9]/g, "") === part)) found.push(node);
    for (const [key, value] of Object.entries(node)) if (key !== "diagram") walk(value);
  };
  walk(resource);
  return found;
}

/**
 * The fields to rewrite for each printed fault. `resolveQuestion` is the
 * visual check's (visualCheck.js), passed in to keep this module free of it.
 */
function fieldsForPrintFaults(resource, faults, { resolveQuestion, parseQuestionRef }) {
  const sources = sourceTextPaths(resource);
  const all = stringFields(resource)
    .filter((field) => field.text.trim() && !UNPRINTED_KEYS.has(String(field.path[field.path.length - 1])) && !sources.has(field.path.join(".")))
    .map((field) => ({ ...field, squashed: squash(field.text) }));
  const chosen = new Map();
  const add = (field, fault) => {
    const key = field.path.join(".");
    if (!chosen.has(key)) chosen.set(key, { ...field, faults: [] });
    chosen.get(key).faults.push(fault);
  };
  for (const fault of faults) {
    const excerpt = squash(String(fault.excerpt || "").replace(/…$/, ""));
    let matched = excerpt.length >= 3 ? all.filter((field) => field.squashed.includes(excerpt)) : [];
    // The page's text has gaps where maths was drawn, so a long excerpt may
    // not be in the source as one piece: try its longest run of code.
    if (!matched.length && excerpt.length >= 3) {
      const pieces = String(fault.excerpt || "").split(/\s+/).map(squash)
        .filter((piece) => piece.length >= 3 && /[\\^_$*{}<>&¿]/.test(piece)).sort((a, b) => b.length - a.length);
      for (const piece of pieces) {
        matched = all.filter((field) => field.squashed.includes(piece));
        if (matched.length && matched.length <= MAX_FIELDS_PER_FAULT) break;
        matched = [];
      }
    }
    if (!matched.length || matched.length > MAX_FIELDS_PER_FAULT) {
      // By question: its own text, and its answer and working.
      const ref = parseQuestionRef(fault.question);
      const target = ref ? resolveQuestion(resource, fault.question) : null;
      const nodes = [];
      if (target && !target.partMissing) nodes.push(target.part || target.question);
      if (ref) nodes.push(...answerEntries(resource, ref.number, ref.part));
      const within = (path, node) => path.reduce((value, key) => (value == null ? value : value[key]), resource) === node;
      const narrowed = [];
      for (const node of nodes) {
        for (const field of all) {
          // The field's parent chain passes through this node.
          for (let depth = field.path.length - 1; depth >= 1; depth -= 1) {
            if (within(field.path.slice(0, depth), node)) { narrowed.push(field); break; }
          }
        }
      }
      // When the excerpt matched too many fields, keep the ones in this question.
      const pool = matched.length ? narrowed.filter((field) => matched.includes(field)) : narrowed;
      matched = (pool.length ? pool : narrowed).slice(0, MAX_FIELDS_PER_FAULT);
    }
    matched.forEach((field) => add(field, fault));
  }
  return [...chosen.values()].slice(0, MAX_REPAIR_FIELDS);
}

/**
 * One rewrite round for text printed as code. Mutates `resource` and returns
 * how many fields changed. Whether the fault is gone is for the caller to
 * check on the rebuilt pages.
 */
async function repairPrintFaults({ resource, faults, callAi, model, round, attempt, signal, resolveQuestion, parseQuestionRef }) {
  const fields = fieldsForPrintFaults(resource, faults, { resolveQuestion, parseQuestionRef });
  if (!fields.length) return 0;
  const listed = fields.map((field, index) => {
    const printed = [...new Set(field.faults.map((fault) => {
      const place = `${fault.page ? `page ${fault.page}` : "the document"}${fault.question ? `, Question ${fault.question}` : ""}`;
      const excerpt = String(fault.excerpt || "").trim();
      return `${place}${excerpt ? ` printed “${excerpt}”` : ""}${fault.description ? ` (${fault.description})` : ""}`;
    }))].join("; ");
    return `${index + 1}. ${printed}\n${JSON.stringify(field.text)}`;
  }).join("\n\n");
  const { parsed } = await callAi({
    purpose: "print.code_repair",
    model,
    maxTokens: MATH_REPAIR_MAX_TOKENS,
    effort: MATH_REPAIR_EFFORT,
    systemPrompt: PRINT_SYSTEM_PROMPT,
    userMessage: `Print repair round ${round}, attempt ${attempt}.\n\n${listed}`,
    signal,
    responseSchema: buildRepairSchema(),
    stageLabel: `Fixing text printed as code in ${fields.length} ${fields.length === 1 ? "place" : "places"}`,
    progressPhase: "finish",
  });
  let changed = 0;
  for (const fix of Array.isArray(parsed?.fixes) ? parsed.fixes : []) {
    const field = fields[Number(fix?.index) - 1];
    if (!field || fix.text === field.text || !plausibleRewrite(field.text, fix.text)) continue;
    field.set(fix.text);
    changed += 1;
  }
  return changed;
}

/** The error that holds a booklet back when code is still printed after every repair round. */
function printCheckError(faults) {
  const listed = faults.slice(0, 5).map((fault) => {
    const place = `${fault.page ? `page ${fault.page}` : "the document"}${fault.question ? `, Question ${fault.question}` : ""}`;
    return `${place}${fault.excerpt ? ` “${String(fault.excerpt).trim().slice(0, 60)}”` : ""}`;
  }).join("; ");
  const more = faults.length > 5 ? ` and ${faults.length - 5} more` : "";
  const err = controlError(
    "RESOURCE_PRINT_CHECK_FAILED",
    `The printed pages still showed raw code after the automatic repair, so the booklet was held back: ${listed}${more}. ` +
      "Press Retry to try the repair again, or reword those questions in your prompt."
  );
  err.printFaults = faults.slice(0, 20);
  return err;
}

/** Whether a field sits inside question `number`: in the question itself, or in a row of its answers. */
function inQuestion(resource, path, number) {
  let node = resource;
  for (const key of path) {
    if (node && typeof node === "object" && !Array.isArray(node)) {
      if (node.questionNumber === number || node.taskNumber === number) return true;
      if (node.number === number && (typeof node.stem === "string" || typeof node.question === "string" || typeof node.text === "string" || Array.isArray(node.parts))) return true;
    }
    node = node?.[key];
  }
  return false;
}

/**
 * The question to blame for maths that would not typeset, or null. A
 * location names the question being set out when the fault was met, which is
 * not always where the text is: a title repeated above the answers is
 * reported as the last answer. So a question is blamed only when the reported
 * text is found nowhere outside it.
 */
function questionToBlame(issues, resource) {
  const number = questionNumberOf(issues);
  if (number === null || !resource) return number;
  const mine = issues.filter((issue) => Number(QUESTION_LOCATION.exec(String(issue?.location || ""))?.[1]) === number);
  return affectedFields(resource, mine).every((field) => inQuestion(resource, field.path, number)) ? number : null;
}

function unresolvedMathError(issues, resource = null) {
  const { items } = mathFallbackWarning(issues);
  const listed = items.slice(0, 5)
    .map((item) => (item.location ? `${item.location} "${item.source}"` : `"${item.source}"`))
    .join(", ");
  const more = issues.length > 5 ? ` and ${issues.length - 5} more` : "";
  const err = controlError(
    "RESOURCE_MATH_UNRESOLVED",
    `Some maths couldn't be formatted, so the document was held back: ${listed}${more}. ` +
      "Press Retry to try the repair again, or reword those questions in your prompt."
  );
  err.mathIssues = items;
  // The question the maths is in, so the build can have that one question
  // replaced instead of holding the whole booklet back (questionIsolation.js).
  const number = questionToBlame(issues, resource);
  if (number !== null) err.question = { number };
  return err;
}

module.exports = {
  MATH_REPAIR_ROUNDS,
  QUESTION_LOCATION,
  affectedFields,
  fieldsForPrintFaults,
  printCheckError,
  printedFromSourceText,
  repairMathFallbacks,
  repairPrintFaults,
  sourceTextPaths,
  unresolvedMathError,
};

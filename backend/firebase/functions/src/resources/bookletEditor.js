"use strict";

// RES-158. The booklet editor: the last read before a tutor's.
//
// Every earlier check looks for one kind of fault someone had already seen
// (a wrong answer, a crop that does not fit, a near-blank page). Each was a
// patch, and the next booklet found a fault no patch covered: a 90-line
// eighteenth-century poem for a Year 5 worksheet, parallel lines drawn at
// right angles for a 70° angle. The quality benchmark's grader found those in
// one read of the printed PDF, but only after the fact.
//
// So the same read now happens before delivery. The editor is shown the PDF
// the tutor would download and the tutor's request, and lists what is wrong.
// What it finds goes back to the general repair (resourceFixer.js) as notes.
// The booklet is rebuilt, printed and read again, and the repaired booklet is
// kept only if that second read is better than the first. A repair that made
// things worse is thrown away, so the editor can never deliver a worse booklet
// than the one it was given.

const { createHash } = require("node:crypto");
const { answerModeText, houseRules } = require("./houseRules");
const { modelForChoice } = require("./modelRegistry");

const EDITOR_VERSION = 1;
const EDITOR_STAGE_ID = "editor.read.v1";
const EDITOR_MAX_TOKENS = 12000;
const EDITOR_EFFORT = "medium";
// A long booklet is 80,000 tokens of pages. The read gets more than an
// optional stage's two minutes, and is still given up rather than retried.
const EDITOR_READ_TIMEOUT_MS = 240_000;
const EDITOR_ROUNDS = 2;
const MAX_FINDINGS = 24;
// A job is carried across workers, one model call to each, and every worker
// replays the editor from its saved steps. Two rounds with four questions
// written afresh is about twenty workers. Past this many the editor has
// stopped making progress, and the booklet is delivered as it stood.
const MAX_EDITOR_STARTS = 40;
const EDITOR_MODES = Object.freeze(["off", "read", "repair"]);

/** The model that reads the booklet: the strongest Claude model in use, or null. */
function bookletEditorModel() {
  try {
    return modelForChoice("anthropic") || null;
  } catch {
    return null;
  }
}

const KINDS = Object.freeze([
  "answer_wrong",
  "question_flawed",
  "diagram_mismatch",
  "diagram_missing",
  "stimulus_unfit",
  "duplicate",
  "off_level",
  "off_request",
  "guide_weak",
  "house_rule",
  "wording",
]);

// What a change to the booklet's content can put right. A text chosen before
// the questions were written, and a request the booklet as a whole missed,
// cannot be mended one field at a time: the tutor is told instead.
const REPAIRABLE = new Set(["answer_wrong", "question_flawed", "diagram_mismatch", "diagram_missing", "duplicate", "off_level", "guide_weak", "house_rule", "wording"]);

const EDITOR_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["findings", "verdict"],
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["page", "severity", "kind", "question", "quote", "problem", "fix"],
        properties: {
          page: { type: "integer" },
          severity: { type: "string", enum: ["major", "minor"] },
          kind: { type: "string", enum: [...KINDS] },
          question: { type: "string" },
          quote: { type: "string" },
          problem: { type: "string" },
          fix: { type: "string" },
        },
      },
    },
    verdict: { type: "string" },
  },
});

const RESOURCE_TYPE_NAMES = Object.freeze({
  "worksheet": "worksheet", "topic-booklet": "topic booklet", "study-guide": "study guide", "practice-paper": "practice paper",
  "mixed-review": "mixed review", "diagnostic-test": "diagnostic test", "essay-scaffold": "essay scaffold", "annotation-task": "annotation task",
  "custom": "custom resource",
});

function editorSystemPrompt() {
  return `You are the final editor of a printable teaching resource made by an AI generator for Tenacity Tutoring, a tutoring business in NSW, Australia. A tutor will print it and use it with a student in class. You are shown the finished booklet exactly as it will print, with the tutor's request. Read every page as a careful tutor would before handing it over, including the answers or marking guide, and list what is wrong.

What to check:
- Every answer and worked solution. Solve each question yourself from what is printed, including its diagram, and compare. Check each answer is filed under the right question number.
- Every diagram against its question and its answer: the angles, lengths, labels, scales, shading and points the question relies on must be what the picture shows, and what the student must find must not be given away. A diagram drawn visibly out of proportion to its stated values counts when it would mislead.
- Every reading text and image: it suits the year level, it is the kind and length the tutor asked for, and it says where it is from.
- Every question: clear, answerable from what is printed, at the year's level, plausible in its real-world numbers, and not a repeat of another question or of a worked example.
- The request: the resource is what the tutor asked for, with the topics, counts and anything they named.
- The answers or marking guide against the answer mode requested: complete, specific to each question, and neither more nor less than that mode gives.
- The wording: typing errors, garbled sentences, code or symbols printed as typed, a note meant for the generator left in.

Do not report page layout (blank space, page breaks, spacing, how many lines a student gets): another check has dealt with it. Report layout only where content is unreadable or missing because of it.
Do not report matters of taste, or something a tutor would not need to change. If you are not sure a thing is wrong, leave it out.

For each finding give:
- page: the PDF page it is on, counting the cover as page 1 (0 when it is about the whole booklet).
- severity: "major" when a tutor could not use that part as it is (a wrong answer, a question that cannot be answered, a diagram that contradicts its question, a text unfit for the year); otherwise "minor".
- kind: answer_wrong (an answer, working or model answer is wrong or does not match its question), question_flawed (the question is unclear, unanswerable, self-contradictory or implausible), diagram_mismatch (a diagram contradicts or gives away its question or answer, or lacks a label the question needs), diagram_missing (a question needs a diagram that is not there), stimulus_unfit (a reading text or image does not suit the year or the request, or has no source), duplicate (repeats another question or a worked example), off_level (too easy or too hard for the year), off_request (the booklet misses something the tutor asked for), guide_weak (the answers or marking guide are generic, incomplete or not what the answer mode gives), house_rule (breaks one of the rules below), wording (a typing error, garbled sentence or printed code).
- question: the question it belongs to exactly as printed, such as "7" or "7(b)"; "" when it belongs to no question. Where a booklet numbers its sections separately, say which, such as "Quiz 3".
- quote: up to twelve words copied exactly from the booklet that show where the fault is; "" when there is nothing to quote.
- problem: one sentence saying what is wrong.
- fix: one sentence saying what it should be instead, with the right value where there is one.

List each fault once, the most serious first. Return {"findings": [], "verdict": "..."} when nothing needs changing. "verdict" is one sentence for the tutor on whether the booklet is ready to print.`;
}

function requestLines(job) {
  const revision = String(job?.revisionInstruction || "").trim();
  const lines = [
    `Resource: Year ${job?.year || "unspecified"} ${job?.subject || ""} ${RESOURCE_TYPE_NAMES[job?.resourceType] || "resource"}.`,
    `Answers requested: ${answerModeText({ subject: job?.subject, answerMode: job?.answerMode })}.`,
    `Marks shown: ${job?.showMarks ? "yes" : "no"}.`,
  ];
  const prompt = String(job?.customPrompt || "").trim();
  lines.push(prompt ? `The tutor's instructions: ${prompt.slice(0, 4000)}` : "The tutor gave no further instructions.");
  if (revision) lines.push(`The tutor then asked for this change to the finished booklet, which it should now show: ${revision.slice(0, 2000)}`);
  return lines;
}

function editorUserText(job) {
  return [
    ...requestLines(job),
    "",
    "Done on purpose in this resource, and never a fault:",
    ...houseRules({ subject: job?.subject, year: job?.year, resourceType: job?.resourceType }).map((rule) => `- ${rule}`),
    "",
    "Read every page and list what a tutor would have to fix.",
  ].join("\n");
}

function cleanFinding(raw) {
  if (!raw || typeof raw !== "object" || !KINDS.includes(raw.kind)) return null;
  const problem = String(raw.problem || "").trim().slice(0, 400);
  if (!problem) return null;
  const page = Number(raw.page);
  return {
    page: Number.isInteger(page) && page > 0 ? page : null,
    severity: raw.severity === "major" ? "major" : "minor",
    kind: raw.kind,
    question: String(raw.question || "").trim().slice(0, 40),
    quote: String(raw.quote || "").trim().slice(0, 200),
    problem,
    fix: String(raw.fix || "").trim().slice(0, 400),
  };
}

/**
 * One read of the printed booklet. Returns the cleaned findings, most serious
 * first. Throws when the call fails; the caller delivers the booklet as it is.
 */
async function readBooklet({ pdfBuffer, job, callAi, model, signal, sameAs = null }) {
  if (!model) throw Object.assign(new Error("No model available for the booklet editor"), { code: "EDITOR_UNAVAILABLE" });
  if (typeof callAi !== "function") throw new TypeError("readBooklet requires callAi");
  if (!Buffer.isBuffer(pdfBuffer) || !pdfBuffer.length) throw new TypeError("readBooklet requires a PDF");
  const result = await callAi({
    model,
    maxTokens: EDITOR_MAX_TOKENS,
    effort: EDITOR_EFFORT,
    systemPrompt: editorSystemPrompt(),
    messages: [{
      role: "user",
      content: [
        { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdfBuffer.toString("base64") } },
        { type: "text", text: editorUserText(job) },
      ],
    }],
    responseSchema: EDITOR_SCHEMA,
    signal,
    stageId: EDITOR_STAGE_ID,
    stageLabel: "Reading the finished booklet",
    progressPhase: "finish",
    bestEffort: true,
    stageTimeoutMs: EDITOR_READ_TIMEOUT_MS,
    // Saved under the booklet read, not the file it was printed to.
    ...(sameAs ? { checkpointKey: sameAs } : {}),
  });
  const raw = Array.isArray(result?.parsed?.findings) ? result.parsed.findings : [];
  const seen = new Set();
  const findings = raw.map(cleanFinding).filter((finding) => {
    if (!finding) return false;
    const key = `${finding.kind}|${finding.question}|${finding.problem.slice(0, 60)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  findings.sort((a, b) => Number(b.severity === "major") - Number(a.severity === "major"));
  return findings.slice(0, MAX_FINDINGS);
}

const majors = (findings) => findings.filter((finding) => finding.severity === "major").length;
const weight = (findings) => findings.reduce((total, finding) => total + (finding.severity === "major" ? 3 : 1), 0);
const repairable = (findings) => findings.filter((finding) => REPAIRABLE.has(finding.kind));

/**
 * Whether the booklet read as `after` is one to keep over the one read as
 * `before`: no more major faults than it had, and fewer faults overall.
 */
function better(after, before) {
  return majors(after) <= majors(before) && weight(after) < weight(before);
}

/**
 * What identifies a booklet's content, so a read survives the hand-over to a
 * fresh worker: the same resource printed again is not read again. Picture
 * bytes are left out; a diagram is known by its data.
 */
function contentKey(resource, job) {
  const body = JSON.stringify(resource, (key, value) => (Buffer.isBuffer(value) || ArrayBuffer.isView(value) || value?.type === "Buffer" ? undefined : value));
  return createHash("sha256")
    .update(JSON.stringify([EDITOR_VERSION, job?.subject, job?.year, job?.resourceType, job?.answerMode, Boolean(job?.showMarks), String(job?.customPrompt || ""), String(job?.revisionInstruction || "")]))
    .update(body)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Where the editor keeps what it has read, beside the job's other saved
 * steps. A read is filed under the booklet's content, not the PDF's bytes,
 * so a later worker that prints the same booklet finds it. Nothing here is
 * needed for a correct booklet: a note that cannot be read or written costs
 * one more read.
 */
function editorStore({ bucket, jobId }) {
  const file = (name) => bucket.file(`resources/checkpoints/${jobId}/editor-${name}.json`);
  return {
    async load(name) {
      try {
        const [bytes] = await file(name).download();
        return JSON.parse(bytes.toString("utf8"));
      } catch {
        return null;
      }
    },
    async save(name, value) {
      try {
        await file(name).save(JSON.stringify(value), { resumable: false, metadata: { contentType: "application/json" } });
      } catch {
        // Not saved: the next worker reads the booklet again.
      }
    },
  };
}

const where = (finding) => `${finding.question ? `Question ${finding.question}` : finding.page ? `Page ${finding.page}` : "The booklet"}`;

/**
 * What the tutor is told about a booklet the editor has finished with: each
 * major fault still in it, and a line on what was put right.
 */
function editorWarnings({ findings = [], revised = [] }) {
  const warnings = [];
  if (revised.length) {
    const list = [...new Set(revised)];
    warnings.push({
      code: "EDITOR_REVISED",
      message: `A final read-through corrected ${list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`} before printing.`,
    });
  }
  for (const finding of findings.filter((item) => item.severity === "major").slice(0, 6)) {
    warnings.push({
      code: "EDITOR_FINDING",
      ...(finding.question ? { questionLabel: `Question ${finding.question}` } : {}),
      detail: finding.kind,
      message: `${where(finding)}: ${finding.problem}${finding.fix ? ` ${finding.fix}` : ""} Check it before printing.`.slice(0, 500),
    });
  }
  return warnings;
}

/** What is kept on the job: counts and kinds, never the booklet's text. */
function editorSummary({ outcome, first = [], last = [], rounds = 0, kept = 0, discarded = 0, reason = null, durationMs = 0 }) {
  const count = (list) => ({ major: majors(list), minor: list.length - majors(list) });
  return {
    outcome,
    version: EDITOR_VERSION,
    found: count(first),
    left: count(last),
    ...(first.length ? { kinds: [...new Set(first.map((finding) => finding.kind))] } : {}),
    // The editor's own words on each fault, for the record of what was caught.
    ...(first.length ? { notes: first.slice(0, 12).map((finding) => ({
      page: finding.page, severity: finding.severity, kind: finding.kind, question: finding.question, problem: finding.problem.slice(0, 200),
    })) } : {}),
    rounds,
    kept,
    discarded,
    ...(reason ? { reason } : {}),
    durationMs,
  };
}

/**
 * Read, repair, print and read again, for up to `maxRounds`. Everything that
 * touches the pipeline is passed in:
 *
 *   read(pdf, resource)            → findings
 *   fix({ resource, notes, round, history }) → { changed, revised: [labels] }
 *   rebuild(resource)              → built ({ buffer, resource, warnings })
 *   print(buffer)                  → pdf, or null
 *   checkPages(pdf, resource)      → { faults, blocking } the page check's
 *   clone(resource)                → a copy the repair may change
 *   carry(before, after)           → the rebuilt booklet with what must be kept from the last
 *   mark()                         → undo(): forgets what a discarded round told the tutor
 *
 * `start` is { built, pdf, faults }, the booklet that passed the page check.
 * Returns the booklet to deliver in the same shape, with the editor's
 * findings on it and what was done. A failure inside a round keeps the last
 * booklet that was read; only a signal that stops or hands on the job leaves
 * this function as an error, and so does a failure of the first read.
 */
async function editBooklet({
  start, read, fix, rebuild, print, checkPages, clone,
  carry = (_before, after) => after, mark = () => () => {}, mustPropagate = () => false,
  maxRounds = EDITOR_ROUNDS, repair = true, onEvent = () => {},
}) {
  let current = start;
  let findings = await read(current.pdf, current.built.resource);
  const first = findings;
  const history = [];
  const revised = [];
  const fixes = [];
  let rounds = 0;
  let kept = 0;
  let discarded = 0;
  let reason = null;
  while (repair && rounds < maxRounds) {
    const notes = repairable(findings);
    if (!notes.length) break;
    const round = rounds + 1;
    const undo = mark();
    const drop = (why, fields = {}) => {
      undo();
      discarded += 1;
      reason = why;
      onEvent("editor.round", { repairRound: round, outcome: "discarded", reason: why, ...fields });
    };
    let candidate = null;
    let fixed = null;
    try {
      const working = clone(current.built.resource);
      fixed = await fix({ resource: working, notes, round, history });
      if (!fixed?.changed) { undo(); reason = "nothing_changed"; break; }
      const built = carry(current.built, await rebuild(working));
      const pdf = await print(built.buffer);
      if (!pdf) { drop("print_failed"); break; }
      const pages = await checkPages(pdf, built.resource);
      // A repair that leaves code on the page is no repair.
      if (pages.blocking) { drop("page_check"); break; }
      candidate = { built, pdf, faults: pages.faults };
    } catch (err) {
      if (mustPropagate(err)) throw err;
      drop("repair_failed", { errorCode: err?.code || "EDITOR_REPAIR_FAILED" });
      break;
    }
    let reread;
    try {
      reread = await read(candidate.pdf, candidate.built.resource);
    } catch (err) {
      if (mustPropagate(err)) throw err;
      // Unread, the repair is unproven: the booklet that was read stands.
      drop("reread_failed", { errorCode: err?.code || "EDITOR_READ_FAILED" });
      break;
    }
    rounds = round;
    if (!better(reread, findings)) { drop("not_better", { issueCount: findings.length, warningCount: reread.length }); break; }
    onEvent("editor.round", { repairRound: round, outcome: "kept", issueCount: findings.length, warningCount: reread.length, fixedCount: weight(findings) - weight(reread) });
    kept += 1;
    reason = null;
    revised.push(...(fixed.revised || []));
    fixes.push(fixed);
    current = candidate;
    findings = reread;
  }
  return { ...current, findings, first, rounds, kept, discarded, revised, fixes, reason };
}

// What the editor calls a diagram at odds with its question.
const DIAGRAM_KINDS = new Set(["diagram_mismatch", "diagram_missing"]);

/**
 * One repair of the editor's notes. A drawn diagram the editor faults is
 * drawn again first: the general repair cannot see a diagram, and can only
 * leave one out or have its question written afresh. What the redraw cannot
 * better goes to that repair with the other notes.
 *
 *   redraw({ resource, notes, round }) → { changed, redrawn: [labels], left: [notes] }
 *   fix({ resource, notes, round, history }) → the general repair's outcome
 */
async function repairNotes({ args, redraw = null, fix }) {
  const notes = args.notes || [];
  const about = redraw ? notes.filter((note) => DIAGRAM_KINDS.has(note.kind)) : [];
  const drawn = about.length ? await redraw({ ...args, notes: about }) : { changed: false, redrawn: [], left: [] };
  const rest = notes.filter((note) => !about.includes(note) || (drawn.left || []).includes(note));
  const fixed = rest.length ? await fix({ ...args, notes: rest }) : null;
  if (!drawn.changed) return fixed;
  return {
    replaced: [], warnings: [], ...(fixed || {}),
    changed: true,
    revised: [...new Set([...(drawn.redrawn || []), ...(fixed?.revised || [])])],
  };
}

module.exports = {
  DIAGRAM_KINDS,
  EDITOR_ROUNDS,
  EDITOR_SCHEMA,
  EDITOR_STAGE_ID,
  EDITOR_VERSION,
  KINDS,
  EDITOR_MODES,
  MAX_EDITOR_STARTS,
  REPAIRABLE,
  bookletEditorModel,
  editorStore,
  better,
  contentKey,
  editBooklet,
  editorSummary,
  editorSystemPrompt,
  editorUserText,
  editorWarnings,
  readBooklet,
  repairNotes,
  repairable,
};

"use strict";

/**
 * Bounded, per-diagram repair before omission or hard failure (RES-34).
 *
 * Before this pass existed, a diagram that failed validation, layout, or
 * rendering got one of two outcomes and neither involved trying again: an
 * optional diagram was dropped the moment the document build tripped over it,
 * and a required one took the whole resource down, with only a whole-document
 * "repair" call — which rewrites every question — standing behind it.
 *
 * So this runs between generation and the document build. Each diagram is
 * validated and rendered on its own; a failure buys up to three attempts at a
 * replacement for THAT diagram, and the final fallbacks are unchanged. The
 * repair call is handed the question as fixed context and returns a diagram
 * object — the question, answer, marks, skill, and difficulty are not in the
 * request and not in the response, so "only the diagram may change" is a
 * property of the call's shape rather than a promise in a prompt.
 *
 * A replacement is accepted only when it revalidates, re-renders, AND passes a
 * faithfulness check against the unchanged question. That last gate is the
 * point of the whole exercise: retrying until something renders is easy, and a
 * confidently-drawn diagram that disagrees with its question is worse for a
 * student than a missing one, because it looks authoritative.
 */

const logger = require("firebase-functions/logger");
const { resourceEvent } = require("./resourceLog");

const { DIAGRAM_REGISTRY } = require("./diagramRegistry");
const {
  buildDiagramJudgeSchema,
  buildDiagramRepairSchema,
  stripDiagramNulls,
} = require("./diagramSchema");
const {
  buildDiagramJudgePrompt,
  buildDiagramRepairPrompt,
} = require("./promptBuilder");
const {
  attachDiagramContext,
  optionalDiagramOmittedWarning,
  renderDiagramBlock,
  renderDiagramImage,
} = require("./builder/diagrams");
const { MAX_LOOKS } = require("./diagramLook");
const {
  ResourceValidationError,
  validateDiagram,
} = require("./builder/validation");
const { isCancellationError, throwIfCancelled } = require("./cancellation");
const { classifyResourceFailure } = require("./failure");
const { normaliseDiagramSpec } = require("./diagramNormalise");

/**
 * Repair attempts allowed for any one diagram before its fallback applies.
 * RES-129: four, so that with a backup model the main model and the backup
 * each get two.
 */
const MAX_DIAGRAM_REPAIR_ATTEMPTS = 4;

// RES-159. A drawn diagram the look found at odds with its question.
const DIAGRAM_DISAGREES = "DIAGRAM_DISAGREES";
// Not drawn by the renderer: a textbook crop has its own check (RES-115), and
// a two-way table is set as a Word table, with no picture to look at.
const UNLOOKED_TYPES = new Set(["source-image", "two-way-table"]);

/** Earlier attempts shown to a repair call, most recent last. */
const MAX_REPAIR_HISTORY = 3;

/**
 * Repair calls allowed across one resource, whatever the per-diagram budget
 * would otherwise permit. A paper can carry a dozen diagrams, and a generation
 * that went wrong tends to go wrong everywhere at once: without a ceiling, one
 * bad response would spend three calls per diagram and eat the job's fixed
 * 540-second budget before the document was ever built. Diagrams past the
 * ceiling are not repaired — they take the same fallback as a diagram that
 * exhausted its attempts.
 */
const MAX_RESOURCE_REPAIR_CALLS = 12;

/** Attempt records kept on the job document; the logs keep every one. */
const MAX_RECORDED_ATTEMPTS = 20;

/** Repairing one diagram is a narrow job; it runs at the verification tier. */
const DIAGRAM_REPAIR_MAX_TOKENS = 8000;
const DIAGRAM_REPAIR_EFFORT = "medium";

const OUTCOME = Object.freeze({
  REPAIRED: "repaired",
  OMITTED: "omitted",
  FAILED: "failed",
});

function errorMessage(err) {
  return String(err?.message || err || "Unknown error");
}

/**
 * Whether a failed repair or check call has to stop the job (RES-129).
 *
 * A cancellation does, and so does the stage runner handing the job on or
 * taking it away. A call that has used up its retries, or run out of time, does
 * not: that is one diagram's repair failing, which costs the diagram and not
 * the resource. Before this, a backup provider that could not be reached would
 * have failed a booklet whose own model was working.
 */
function stopsJob(err) {
  if (isCancellationError(err)) return true;
  return Boolean(err?.resourceControl) && err.code !== "RESOURCE_RECOVERY_EXHAUSTED" && err.code !== "RESOURCE_STAGE_TIMEOUT";
}

function reasonCodeFor(err) {
  try {
    return classifyResourceFailure(err).reasonCode;
  } catch {
    return "unknown";
  }
}

/**
 * Every question or part carrying a diagram, with the text that diagram has to
 * agree with.
 *
 * Walks for the `diagram` field rather than knowing each resource type's
 * layout, for the same reason collectDiagramTargets does: questions live under
 * `questions`, `sections[].questions`, `subTopics[].practiceQuestions`,
 * `endQuiz.sections[].questions` and inside `custom` blocks, and a hand-written
 * traversal falls out of step with that the first time a type is added.
 */
function collectDiagramOwners(parsed) {
  const owners = [];

  const walk = (node, context) => {
    if (Array.isArray(node)) {
      for (const child of node) walk(child, context);
      return;
    }
    if (!node || typeof node !== "object") return;

    // A question number seen on the way down names the parts below it, so a
    // part's label reads as "Question 3 part (a)" rather than a bare "(a)",
    // and its stem is carried too — a part frequently reads only "Find x",
    // with the object and its measurements given once by the parent question,
    // so a part's diagram cannot be repaired or judged from its own text alone.
    const nested = Number.isFinite(node.number)
      ? { questionNumber: node.number, questionStem: questionTextFor(node), questionBrief: briefOf(node) }
      : context;

    if (node.diagram && typeof node.diagram === "object" && !Array.isArray(node.diagram)) {
      owners.push({
        owner: node,
        label: diagramOwnerLabel(node, nested),
        question: withDiagramBrief(questionTextFor(node, nested), node, nested),
        marks: Number.isFinite(node.marks) ? node.marks : null,
        required: node.diagramRequired !== false,
      });
    }

    for (const value of Object.values(node)) walk(value, nested);
  };

  walk(parsed, {});
  return owners;
}

function diagramOwnerLabel(node, context) {
  if (Number.isFinite(node.number)) return `Question ${node.number}`;
  if (node.label && context.questionNumber) {
    return `Question ${context.questionNumber} part ${node.label}`;
  }
  if (node.label) return `Part ${node.label}`;
  if (context.questionNumber) return `Question ${context.questionNumber}`;
  return "a question";
}

// RES-117. What a diagram must show, written beside the question and never
// printed. The stem doesn't repeat it, so every step that draws, repairs or
// checks a diagram reads it too.
function briefOf(node) {
  return typeof node?.diagramBrief === "string" ? node.diagramBrief.replace(/\s+/g, " ").trim() : "";
}

/**
 * The question text with its diagram brief, and for a part its question's
 * brief as well ("Diagram brief: …"). Unchanged when there is none.
 */
function withDiagramBrief(text, node, context = {}) {
  const own = briefOf(node);
  const parent = context.questionBrief && context.questionBrief !== own ? context.questionBrief : "";
  const brief = [parent, own].filter(Boolean).join(" ");
  return brief ? `${text}\nDiagram brief: ${brief}` : text;
}

function questionTextFor(node, context = {}) {
  const text = node.stem || node.instruction || node.text || "";
  const own = String(text).replace(/\s+/g, " ").trim();
  // A part with its own question number is not nested under anything — it IS
  // the question — so only a bare part (has a label, no number) inherits its
  // parent's stem, and only when that stem is not simply repeated verbatim.
  const isPart = !Number.isFinite(node.number) && typeof node.label === "string";
  if (isPart && context.questionStem && context.questionStem !== own) {
    return own ? `${context.questionStem} ${own}` : context.questionStem;
  }
  return own;
}

/**
 * Validate and render one diagram exactly as the document build would.
 *
 * Reuses renderDiagramBlock rather than reaching for the renderer directly, so
 * a diagram that passes here is a diagram the build has already drawn — the
 * two-way table's native-docx path, the layout guards, and the error tagging
 * are all the production ones. Throws the same tagged error the build throws.
 */
async function verifyDiagram(spec, { label, required }) {
  try {
    validateDiagram(spec, "diagram");
  } catch (err) {
    if (err instanceof ResourceValidationError && spec && typeof spec === "object") {
      throw attachDiagramContext(err, spec, { label, required });
    }
    throw err;
  }
  await renderDiagramBlock(spec, { label, required });
}

/** The PNG a diagram prints as, or null when it is not drawn as a picture. */
async function pictureOf(spec, context = {}, render = renderDiagramImage) {
  const copy = JSON.parse(JSON.stringify(spec));
  normaliseDiagramSpec(copy);
  const rendered = await render(copy, context);
  return Buffer.isBuffer(rendered?.image?.data) ? rendered.image.data : null;
}

/**
 * RES-159. The written check, followed by a look at the picture: a
 * replacement must pass the same look as the diagram it replaces. A look
 * that fails gives no verdict, and the written check's stands.
 */
function judgeWithLook({ judge, look, render = renderDiagramImage }) {
  if (!look) return judge;
  return async (args) => {
    const verdict = await judge(args);
    if (!verdict.faithful) return verdict;
    try {
      const png = await pictureOf(args.spec, {}, render);
      const seen = png ? await look({ png, question: args.question, marks: args.marks }) : null;
      return seen && seen.agrees === false ? { faithful: false, reason: `As drawn, ${seen.note || "it does not agree with the question"}` } : verdict;
    } catch (err) {
      if (stopsJob(err)) throw err;
      return verdict;
    }
  };
}

/** A shared allowance of repair calls for one resource. */
function createCallBudget(limit) {
  let spent = 0;
  return {
    get spent() {
      return spent;
    },
    take() {
      if (spent >= limit) return false;
      spent += 1;
      return true;
    },
  };
}

/**
 * What a repair call is told (RES-129).
 *
 * It used to get the original specification and only the most recent reason.
 * After one attempt those no longer belonged together: the reason described the
 * attempt, not the specification beside it, so the next attempt undid the first
 * fix and made the original mistake again. On 30 November 2026 a required graph
 * went round that loop until its attempts ran out. Every attempt is now shown
 * with the reason it was turned down.
 */
function repairUserMessage({ type, failedSpec, initialReason, history, question, marks }) {
  const earlier = history.slice(-MAX_REPAIR_HISTORY);
  const first = history.length - earlier.length;
  return [
    `Question${marks ? ` (${marks} marks)` : ""}:\n${question || "(no question text)"}`,
    `The specification that failed:\n${JSON.stringify(failedSpec, null, 2)}`,
    `Why it failed:\n${initialReason}`,
    ...earlier.map((entry, i) => [
      `Repair attempt ${first + i + 1}, which was also rejected:`,
      entry.spec ? JSON.stringify(entry.spec, null, 2) : "(no usable diagram was returned)",
      `Why it was rejected:\n${entry.reason}`,
    ].join("\n")),
    history.length
      ? `Return a corrected "${type}" diagram for this question. It must avoid EVERY failure listed above, not only the last one: do not go back to an earlier mistake.`
      : `Return a corrected "${type}" diagram for this question.`,
  ].join("\n\n---\n\n");
}

async function requestRepairedDiagram({
  job,
  type,
  definition,
  failedSpec,
  question,
  marks,
  failureReason,
  history = [],
  callAi,
  model,
  signal,
}) {
  const schema = buildDiagramRepairSchema(type);
  const { parsed } = await callAi({
    purpose: "diagram.repair",
    model,
    maxTokens: DIAGRAM_REPAIR_MAX_TOKENS,
    effort: DIAGRAM_REPAIR_EFFORT,
    systemPrompt: buildDiagramRepairPrompt({
      job,
      type,
      definition,
      constrained: Boolean(schema),
    }),
    userMessage: repairUserMessage({ type, failedSpec, initialReason: failureReason, history, question, marks }),
    signal,
    responseSchema: schema,
    mathBearing: true,
  });

  const diagram = stripDiagramNulls(parsed?.diagram);
  if (!diagram || typeof diagram !== "object") return null;
  // The same known near-misses as a first draft: a repair that returns
  // "expression" for "expr" has not failed, it has misspelt a field.
  normaliseDiagramSpec(diagram);
  // Enforced here as well as by the prompt: the unconstrained fallback types
  // (tree-diagram, angles, function-plot) have no schema to pin `type`, so
  // nothing stops the model substituting a different diagram kind that also
  // happens to render — which is a visual the question never asked for, not a
  // repair of the one that failed.
  if (diagram.type !== type) {
    const err = new Error(
      `The repair returned a "${diagram.type}" diagram, not the requested "${type}"`
    );
    err.code = "DIAGRAM_RENDER_ERROR";
    throw err;
  }
  return diagram;
}

async function judgeDiagram({ job, type, spec, question, marks, callAi, model, signal }) {
  const { parsed } = await callAi({
    purpose: "diagram.judge",
    model,
    maxTokens: DIAGRAM_REPAIR_MAX_TOKENS,
    effort: DIAGRAM_REPAIR_EFFORT,
    systemPrompt: buildDiagramJudgePrompt({ job, type }),
    userMessage: [
      `Question${marks ? ` (${marks} marks)` : ""}:\n${question || "(no question text)"}`,
      `The diagram about to be printed beside it:\n${JSON.stringify(spec, null, 2)}`,
    ].join("\n\n---\n\n"),
    signal,
    responseSchema: buildDiagramJudgeSchema(),
    mathBearing: true,
  });

  if (typeof parsed?.faithful !== "boolean") {
    const err = new Error("The diagram faithfulness check returned an invalid response shape");
    err.modelFailure = true;
    throw err;
  }
  return {
    faithful: parsed.faithful,
    reason: String(parsed.reason || "").slice(0, 500),
  };
}

/**
 * Up to `maxAttempts` replacements for one failing diagram.
 *
 * Returns the accepted spec, or null when the attempts (or the resource's call
 * budget) ran out. Cancellation propagates: a tutor who stopped the job is not
 * waiting for a better triangle.
 */
async function repairOneDiagram({
  job,
  entry,
  initialError,
  callAi,
  model,
  backupModel = null,
  signal,
  isCancelled,
  maxAttempts,
  budget,
  verify,
  judge,
  record,
}) {
  const { owner, label, question, marks, required } = entry;
  const failedSpec = owner.diagram;
  const type = String(failedSpec?.type || "unknown");
  const definition = DIAGRAM_REGISTRY[type];

  if (!definition) {
    // Nothing to repair towards: the type is not one this renderer knows, so a
    // corrected spec of the same type cannot exist. Straight to the fallback.
    record({
      attempt: 0,
      outcome: "unsupported_type",
      reason: `Diagram type ${type} is not supported`,
      reasonCode: "diagram_unsupported_type",
    });
    return { spec: null, attempts: 0, reason: `Diagram type ${type} is not supported` };
  }

  let attempts = 0;
  let outages = 0;
  const initialReason = errorMessage(initialError);
  let reason = initialReason;
  // Every attempt so far with why it was turned down, for the next call.
  const history = [];
  // RES-129. The second half of the attempts goes to the backup model: a
  // different model rarely makes the same mistake twice. If it cannot be
  // reached, the main model takes the attempts back.
  let backupAvailable = Boolean(backupModel) && backupModel !== model;
  const backupFrom = Math.floor(maxAttempts / 2) + 1;

  while (attempts < maxAttempts && outages < maxAttempts) {
    throwIfCancelled({ signal, isCancelled });

    if (!budget.take()) {
      return {
        spec: null,
        attempts,
        reason: `${reason} (the resource's diagram repair budget was already spent)`,
        budgetExhausted: true,
      };
    }

    attempts += 1;
    const attempt = attempts;
    const onBackup = backupAvailable && attempt >= backupFrom;
    const attemptModel = onBackup ? backupModel : model;
    const via = onBackup ? { model: attemptModel } : {};

    let candidate;
    try {
      candidate = await requestRepairedDiagram({
        job,
        type,
        definition,
        failedSpec,
        question,
        marks,
        failureReason: initialReason,
        history,
        callAi,
        model: attemptModel,
        signal,
      });
    } catch (err) {
      if (stopsJob(err)) throw err;
      reason = errorMessage(err);
      record({ attempt, outcome: "call_failed", reason, reasonCode: reasonCodeFor(err), ...via });
      if (onBackup) {
        // The backup could not be reached, which says nothing about the
        // diagram: the attempt is given back and the main model carries on.
        backupAvailable = false;
        attempts -= 1;
        outages += 1;
      }
      continue;
    }

    if (!candidate) {
      reason = "The repair returned no diagram";
      history.push({ spec: null, reason });
      record({ attempt, outcome: "empty", reason, reasonCode: "diagram_repair_empty", ...via });
      continue;
    }

    try {
      await verify(candidate, { label, required });
    } catch (err) {
      if (isCancellationError(err) || err?.resourceControl) throw err;
      reason = errorMessage(err);
      history.push({ spec: candidate, reason });
      record({ attempt, outcome: "invalid", reason, reasonCode: reasonCodeFor(err), ...via });
      continue;
    }

    // The judge is a second AI call, chargeable the same as the repair call
    // itself — otherwise the advertised ceiling on repair calls silently allows
    // twice as many provider requests, one of the ways this budget exists to
    // guard the job's fixed time limit.
    if (!budget.take()) {
      return {
        spec: null,
        attempts,
        reason: `${reason} (the resource's diagram repair budget was already spent)`,
        budgetExhausted: true,
      };
    }

    let verdict;
    try {
      verdict = await judge({ job, type, spec: candidate, question, marks, callAi, model, signal });
    } catch (err) {
      if (stopsJob(err)) throw err;
      // The check was unavailable, which says nothing about this candidate. An
      // unverified diagram is not acceptable, so the candidate is dropped — but
      // the attempt is given back, because the model did its part. `outages` is
      // what stops that being an unbounded loop when the checker stays down.
      attempts -= 1;
      outages += 1;
      reason = errorMessage(err);
      record({
        attempt,
        outcome: "check_unavailable",
        reason,
        reasonCode: reasonCodeFor(err),
      });
      continue;
    }

    if (!verdict.faithful) {
      reason = `The diagram did not match the question: ${verdict.reason}`;
      history.push({ spec: candidate, reason });
      record({ attempt, outcome: "rejected", reason, reasonCode: "diagram_semantic_mismatch", ...via });
      continue;
    }

    record({ attempt, outcome: "accepted", reason: verdict.reason, reasonCode: null, ...via });
    return { spec: candidate, attempts: attempt, reason: verdict.reason };
  }

  return { spec: null, attempts, reason };
}

/**
 * Validate, render, and where necessary repair every diagram in a generated
 * resource, before the document is built.
 *
 * Mutates `parsed` in place: a repaired diagram replaces the one that failed,
 * and a diagram that could not be repaired is left out, with an entry in
 * `omissions` so the caller can reword the question or warn the tutor.
 *
 * RES-129: that now holds for a required diagram too. It used to throw and take
 * the whole resource down, so one graph that could not be drawn cost a tutor
 * every other question in the booklet. Nothing here fails a resource.
 */
async function repairDiagrams({
  job,
  parsed,
  callAi,
  model,
  signal,
  isCancelled,
  maxAttempts = MAX_DIAGRAM_REPAIR_ATTEMPTS,
  maxRepairCalls = MAX_RESOURCE_REPAIR_CALLS,
  provider = null,
  // RES-129. A second model for the later attempts at each diagram.
  backupModel = null,
  // Injectable for tests; production always uses the real render and check.
  verify = verifyDiagram,
  judge = judgeDiagram,
  // RES-159. ({ png, question, marks }) → { agrees, note }: a look at the
  // rendered picture beside its question. Null leaves diagrams unlooked at.
  look = null,
  render = renderDiagramImage,
} = {}) {
  const owners = collectDiagramOwners(parsed);
  const summary = {
    checked: owners.length,
    attempted: 0,
    repaired: 0,
    omitted: 0,
    failed: 0,
    calls: 0,
    model: model || null,
    provider,
    attempts: [],
  };
  const warnings = [];
  const omissions = [];
  let changed = false;

  // RES-129. A question marked as needing a diagram that carries none (a
  // revision that dropped it, a fill that returned nothing) failed the document
  // build outright. It is an omission like any other.
  for (const missing of releaseMissingRequiredDiagrams(parsed)) {
    warnings.push(optionalDiagramOmittedWarning(missing));
    omissions.push(missing);
    summary.omitted += 1;
    summary.requiredOmitted = (summary.requiredOmitted || 0) + 1;
    summary.attempts.push({
      diagramLabel: missing.label,
      diagramType: missing.diagramType,
      diagramRequired: true,
      attempts: 0,
      outcome: OUTCOME.OMITTED,
      reason: missing.detail,
      model: model || null,
      provider,
      trail: [],
    });
    changed = true;
    resourceEvent(job, "diagrams.required_missing", { stageId: "diagrams.validate_repair", diagramLabel: missing.label, diagramType: missing.diagramType, recoveryDecision: "omit_required" }, "warn");
  }

  if (!owners.length) return { changed, warnings, omissions, summary };

  const budget = createCallBudget(maxRepairCalls);

  // RES-159. Each drawn diagram is looked at beside its question, all at
  // once. One that can be drawn but disagrees with its question is repaired
  // as one that cannot be drawn is, with what the look saw as the reason.
  // A look that fails gives no verdict, and the diagram stands.
  const picture = (spec, context) => pictureOf(spec, context, render);
  const disagreed = new Map();
  if (look) {
    const drawn = owners.filter((entry) => !UNLOOKED_TYPES.has(String(entry.owner.diagram?.type))).slice(0, MAX_LOOKS);
    summary.looked = 0;
    await Promise.all(drawn.map(async (entry) => {
      try {
        const png = await picture(entry.owner.diagram, { label: entry.label, required: entry.required });
        if (!png) return;
        const seen = await look({ png, question: entry.question, marks: entry.marks });
        summary.looked += 1;
        if (seen && seen.agrees === false) {
          disagreed.set(entry, seen);
          resourceEvent(job, "diagrams.look_disagreed", { stageId: "diagrams.validate_repair", diagramLabel: entry.label, diagramType: String(entry.owner.diagram?.type || "unknown"), reason: (seen.problems || []).slice(0, 6).map(String), recoveryDecision: "repair" }, "warn");
        }
      } catch (err) {
        if (stopsJob(err)) throw err;
        // A look that could not be had keeps the diagram: say so, once each.
        resourceEvent(job, "diagrams.look_unavailable", { stageId: "diagrams.validate_repair", diagramLabel: entry.label, errorCode: String(err?.code || err?.name || "LOOK_FAILED").slice(0, 60), recoveryDecision: "keep_diagram" }, "warn");
      }
    }));
    summary.disagreed = disagreed.size;
  }
  // A replacement must pass the same look as the diagram it replaces.
  const judged = judgeWithLook({ judge, look, render });

  for (const entry of owners) {
    throwIfCancelled({ signal, isCancelled });

    const spec = entry.owner.diagram;
    const diagramType = String(spec?.type || "unknown");
    // A bank diagram (RES-60) is the original printed figure: there is no spec
    // to check or repair, and its question was checked against it.
    if (diagramType === "source-image") continue;

    // RES-129. Known near-misses (a formula graph's field names, a formula in
    // everyday notation) are put right without a repair call.
    const fixes = normaliseDiagramSpec(spec);
    if (fixes.length) {
      changed = true;
      summary.normalised = (summary.normalised || 0) + 1;
      resourceEvent(job, "diagrams.normalised", { stageId: "diagrams.validate_repair", diagramLabel: entry.label, diagramType, fixedCount: fixes.length, fixes: fixes.slice(0, 8).map(String) });
    }

    try {
      await verify(spec, { label: entry.label, required: entry.required });
      const seen = disagreed.get(entry);
      if (seen) {
        throw Object.assign(new Error(`The diagram as drawn does not agree with its question: ${seen.note || (seen.problems || []).join(", ")}`), { code: DIAGRAM_DISAGREES });
      }
      continue;
    } catch (err) {
      if (isCancellationError(err) || err?.resourceControl) throw err;
      summary.attempted += 1;

      const attemptLog = [];
      const record = (row) => {
        attemptLog.push(row);
        // The event carries the code; the line under it keeps the validator's
        // or the judge's own sentence, which can quote the question.
        resourceEvent(job, "diagrams.repair_attempt", { stageId: "diagrams.validate_repair", diagramLabel: entry.label, diagramType, required: entry.required === true, attempt: row.attempt, outcome: row.outcome, reason: row.reasonCode || undefined, model: row.model || model || undefined }, ["accepted", "detected"].includes(row.outcome) ? "info" : "warn");
        logger.info("[resource] diagram repair attempt", {
          jobId: job?.jobId,
          diagramLabel: entry.label,
          diagramType,
          diagramRequired: entry.required,
          model: model || null,
          provider,
          ...row,
        });
      };
      record({
        attempt: 0,
        outcome: "detected",
        reason: errorMessage(err),
        reasonCode: reasonCodeFor(err),
      });

      const result = await repairOneDiagram({
        job,
        entry,
        initialError: err,
        callAi,
        model,
        backupModel,
        signal,
        isCancelled,
        maxAttempts,
        budget,
        verify,
        judge: judged,
        record,
      });

      const describe = (outcome) => ({
        diagramLabel: entry.label,
        diagramType,
        diagramRequired: entry.required,
        attempts: result.attempts,
        outcome,
        reason: String(result.reason || "").slice(0, 500),
        model: model || null,
        provider,
        ...(result.budgetExhausted ? { budgetExhausted: true } : {}),
        // The logs carry every attempt; the job document carries the trail,
        // because it is read by a tutor asking why one diagram is missing.
        trail: attemptLog.slice(-maxAttempts - 1).map((row) => ({
          attempt: row.attempt,
          outcome: row.outcome,
          reasonCode: row.reasonCode || null,
        })),
      });

      const outcome = applyRepairOutcome({ entry, diagramType, result, warnings, omissions, summary });
      resourceEvent(job, "diagrams.repair_resolved", { stageId: "diagrams.validate_repair", diagramLabel: entry.label, diagramType, required: entry.required === true, outcome: outcome.outcome, attempt: result.attempts }, outcome.outcome === OUTCOME.OMITTED ? "warn" : "info");
      if (outcome.outcome === OUTCOME.OMITTED && entry.required) {
        logger.warn("[resource] required diagram left out", {
          jobId: job?.jobId,
          diagramLabel: entry.label,
          diagramType,
          attempts: result.attempts,
          reason: String(result.reason || "").slice(0, 300),
        });
      }

      changed = changed || outcome.changed;
      summary.attempts.push(describe(outcome.outcome));
    }
  }

  summary.calls = budget.spent;
  if (summary.attempts.length > MAX_RECORDED_ATTEMPTS) {
    summary.attempts = summary.attempts.slice(0, MAX_RECORDED_ATTEMPTS);
    summary.attemptsTruncated = true;
  }

  if (summary.attempted) {
    resourceEvent(job, "diagrams.repair_pass", { stageId: "diagrams.validate_repair", diagramCount: summary.checked, issueCount: summary.attempted, fixedCount: summary.repaired, droppedCount: summary.omitted, providerCallCount: summary.calls, model: model || undefined, provider: provider || undefined });
  }

  return { changed, warnings, omissions, summary };
}

/**
 * Final fallback handling for one diagram, reached only once the repair
 * attempts are spent: the diagram is left out and the tutor is told which
 * question lost it. RES-129: a required diagram takes the same path instead of
 * taking the resource down, and is marked so the caller can say so.
 */
// Attempts at redrawing one diagram the booklet editor faulted.
const REDRAW_ATTEMPTS = 2;
// Diagrams redrawn for one read of a booklet.
const MAX_REDRAWS = 6;

/** "9", "Q9", "Question 9(b)" → { number: 9, part: "b" }; null when no number. */
function questionRefOf(value) {
  const match = String(value ?? "").match(/(\d+)\s*\(?([a-z](?![a-z]))?/i);
  return match ? { number: Number(match[1]), part: match[2] ? match[2].toLowerCase() : null } : null;
}

/**
 * RES-158. Draws again the diagrams a reader of the finished booklet found at
 * odds with their questions.
 *
 * `notes` are that reader's findings, each with the question it concerns and
 * what is wrong. A note is taken up when its question has exactly one drawn
 * diagram (a textbook crop cannot be redrawn). The replacement goes through
 * the same gates as any repaired diagram: it validates, renders, passes the
 * written check and, when a look is given, the look. A diagram that cannot be
 * bettered is left as it was, and its note is handed back in `left` for the
 * caller to deal with another way. Nothing is ever left out here.
 *
 * Returns { changed, redrawn: [labels], left: [notes] }.
 */
async function redrawDiagrams({
  job, parsed, notes, callAi, model, backupModel = null, signal, isCancelled,
  look = null, maxAttempts = REDRAW_ATTEMPTS, maxRedraws = MAX_REDRAWS,
  verify = verifyDiagram, judge = judgeDiagram, render = renderDiagramImage,
} = {}) {
  const owners = collectDiagramOwners(parsed).filter((entry) => !UNLOOKED_TYPES.has(String(entry.owner.diagram?.type)));
  const labelOf = (ref) => (ref.part ? `Question ${ref.number} part ${ref.part}` : `Question ${ref.number}`);
  const ownerFor = (note) => {
    const ref = questionRefOf(note?.question);
    if (!ref) return null;
    const exact = owners.filter((entry) => entry.label === labelOf(ref));
    if (exact.length === 1) return exact[0];
    const within = owners.filter((entry) => entry.label === `Question ${ref.number}` || entry.label.startsWith(`Question ${ref.number} part `));
    return within.length === 1 ? within[0] : null;
  };
  // Several notes on one diagram are one redraw, given all of them.
  const wanted = new Map();
  const left = [];
  for (const note of notes || []) {
    const entry = ownerFor(note);
    if (!entry || (!wanted.has(entry) && wanted.size >= maxRedraws)) { left.push(note); continue; }
    wanted.set(entry, [...(wanted.get(entry) || []), note]);
  }
  const judged = judgeWithLook({ judge, look, render });
  const budget = createCallBudget(wanted.size * maxAttempts * 2);
  const redrawn = [];
  await Promise.all([...wanted].map(async ([entry, about]) => {
    const said = about.map((note) => [note.problem, note.fix].filter(Boolean).join(" ")).join(" ");
    const result = await repairOneDiagram({
      job,
      entry,
      initialError: Object.assign(new Error(`The printed diagram does not agree with its question. ${said}`.slice(0, 900)), { code: DIAGRAM_DISAGREES }),
      callAi,
      model,
      backupModel,
      signal,
      isCancelled,
      maxAttempts,
      budget,
      verify,
      judge: judged,
      record: (row) => {
        resourceEvent(job, "diagrams.redraw_attempt", { stageId: "editor.redraw", diagramLabel: entry.label, diagramType: String(entry.owner.diagram?.type || "unknown"), attempt: row.attempt, outcome: row.outcome, reason: row.reasonCode || undefined }, row.outcome === "accepted" ? "info" : "warn");
        logger.info("[resource] diagram redraw attempt", { jobId: job?.jobId, diagramLabel: entry.label, diagramType: String(entry.owner.diagram?.type || "unknown"), ...row });
      },
    });
    if (result.spec) {
      entry.owner.diagram = result.spec;
      redrawn.push(entry.label);
    } else {
      left.push(...about);
    }
  }));
  return { changed: redrawn.length > 0, redrawn, left };
}

function applyRepairOutcome({ entry, diagramType, result, warnings, omissions, summary }) {
  const { owner, label, required } = entry;

  if (result.spec) {
    owner.diagram = result.spec;
    summary.repaired += 1;
    return { outcome: OUTCOME.REPAIRED, changed: true };
  }

  owner.diagram = null;
  owner.diagramRequired = false;
  warnings.push(
    optionalDiagramOmittedWarning({ label, diagramType, detail: result.reason })
  );
  omissions.push({ label, diagramType, detail: result.reason, owner, ...(required ? { required: true } : {}) });
  summary.omitted += 1;
  if (required) summary.requiredOmitted = (summary.requiredOmitted || 0) + 1;
  return { outcome: OUTCOME.OMITTED, changed: true };
}

/**
 * Questions and parts marked `diagramRequired` that carry no diagram, released
 * from the requirement in place (RES-129). The document build refuses that
 * combination, so before this a single such question failed the whole resource
 * with "diagramRequired cannot be true when diagram is null". Returns one
 * omission per question, shaped like every other omitted diagram.
 */
function releaseMissingRequiredDiagrams(parsed) {
  const released = [];
  const walk = (node, context) => {
    if (Array.isArray(node)) {
      for (const child of node) walk(child, context);
      return;
    }
    if (!node || typeof node !== "object") return;
    const nested = Number.isFinite(node.number) ? { questionNumber: node.number } : context;
    const isQuestion = typeof node.stem === "string" || typeof node.instruction === "string";
    if (isQuestion && node.diagramRequired === true && !node.diagram) {
      node.diagramRequired = false;
      released.push({
        label: diagramOwnerLabel(node, nested),
        diagramType: typeof node.diagramType === "string" && node.diagramType !== "none" ? node.diagramType : "unknown",
        detail: "the question was marked as needing a diagram, but none was produced",
        owner: node,
        required: true,
      });
    }
    for (const value of Object.values(node)) walk(value, nested);
  };
  walk(parsed, {});
  return released;
}

module.exports = {
  DIAGRAM_DISAGREES,
  DIAGRAM_REPAIR_EFFORT,
  DIAGRAM_REPAIR_MAX_TOKENS,
  MAX_DIAGRAM_REPAIR_ATTEMPTS,
  MAX_RECORDED_ATTEMPTS,
  MAX_RESOURCE_REPAIR_CALLS,
  OUTCOME,
  collectDiagramOwners,
  diagramOwnerLabel,
  questionTextFor,
  withDiagramBrief,
  judgeDiagram,
  questionRefOf,
  redrawDiagrams,
  releaseMissingRequiredDiagrams,
  repairDiagrams,
  verifyDiagram,
};

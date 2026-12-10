"use strict";

const { createHash, randomUUID } = require("crypto");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret, defineBoolean, defineString } = require("firebase-functions/params");
const { analyticsEnvironment, posthogRequestFields, shutdownPostHogClient } = require("../shared/posthogClient");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");

const { createDurableCaller, assertRequestSize, generateWorksheetBatches, WORKSHEET_BATCH_SIZE, MAX_RECOVERIES, controlError } = require("./durableStages");
const { resourceEvent, resourceNote, resourceStage, terminalFields, timestampMs } = require("./resourceLog");
const { canKeepDraftAfterReview, longWorkRequested, requestedMinutes, unavailableReviewWarning, ONE_CALL_MAX_WORK_MINUTES } = require("./contentVerification");
const { canWriteInSections, generateSectionedResource, longRequestReason, usesSectionedGeneration, writeBookletAssessment, writtenInSections } = require("./sectionedGeneration");
const { generatePlannedResource, usesPlannedGeneration } = require("./plannedGeneration");
const { prepareDelivery, validateDeliveryRequest } = require("./delivery");
const { PUBLIC_DOMAIN, hoistPartReferences, normaliseStimulusAttribution, removeUnusedStimulusTexts } = require("./stimulusIntegrity");
const { stripStructureGuidance } = require("./englishGuidance");
const { judgeStimulusImages } = require("./imageJudge");
const { readingBudget, textWordLimit } = require("./readingLoad");
const { countResourceQuestions, noteProgress, phaseDurations, recordTimingSample } = require("./progressModel");
const { callAiForResource } = require("./aiClient");
const {
  ANSWER_MODES,
  answerModeForJob,
  includesWorking,
} = require("./answerMode");
const { buildResourceDocx, buildOutputFileName } = require("./builder");
const { stripMarkAnnotations, stripPipelineNotes } = require("./pipelineNotes");
const { blankSketchDiagrams } = require("./sketchQuestions");
const { normaliseQuestionShape } = require("./builder/questionShape");
const { isDiagramRenderError, optionalDiagramOmittedWarning } = require("./builder/diagrams");
const { classifyResourceFailure, describeResourceFailure } = require("./failure");
const { readReferenceFile } = require("./referenceReader");
const { mathFallbackWarning } = require("./mathNotation");
const { MATH_REPAIR_ROUNDS, printCheckError, printedFromSourceText, repairMathFallbacks, repairPrintFaults, unresolvedMathError } = require("./mathRepair");
const {
  buildResponseSchema,
  buildSplitResponseSchemas,
  buildVerifiedAnswersSchema,
} = require("./responseSchema");
const { buildDiagramFillSchema, stripDiagramNulls } = require("./diagramSchema");
const { DIAGRAM_REGISTRY } = require("./diagramRegistry");
const { settleOmittedDiagrams } = require("./omittedDiagrams");
const { replaceQuestions } = require("./questionReplacement");
const { isolateFailedQuestion, isolationState } = require("./questionIsolation");
const { FIXER_ROUNDS, NOTES_CODE, canFix, fixResource } = require("./resourceFixer");
const { failureCode, failureFields } = require("./failureName");
const {
  ResourceCancelledError,
  isCancellationError,
  throwIfCancelled,
} = require("./cancellation");
const { diagramOwnerLabel, questionTextFor, redrawDiagrams, releaseMissingRequiredDiagrams, repairDiagrams, withDiagramBrief } = require("./diagramRepair");
const { normaliseDiagramSpec } = require("./diagramNormalise");
const { createProviderBudget, queuePolicy } = require("./providerBudget");
const { QUESTION_BANK_MODES, applyQuestionBank, questionBankModeFor } = require("./questionBankFill");
const { cloneWithSourceImages, loadSourceImages, withoutSourceImageBytes } = require("./sourceImages");
const { sourcePassageFromBank, sourceSetFromBank } = require("./englishBankSourcing");
const {
  buildDiagramFillPrompt,
  buildSystemPrompt,
  buildUserMessage,
  isEnglishSubject,
} = require("./promptBuilder");
const {
  isPoem,
  planStimulusSelections,
  selectAlternativePublicDomainText,
  sourceVerifiedText,
  sourceVisualStimulus,
} = require("./sourcedText");
const { createPdfPreviewConverter } = require("./pdfPreview");
const { EDITOR_MODES, MAX_EDITOR_STARTS, bookletEditorModel, contentKey, editBooklet, editorStore, editorSummary, editorWarnings, readBooklet, repairNotes } = require("./bookletEditor");
const { lookAtDiagram } = require("./diagramLook");
const { readStimulusFit } = require("./stimulusFit");
const { blockingFaults, faultKey, findLayoutFaults, layoutWarnings, mergeFaults, parseQuestionRef, planLayoutFixes, resolveQuestion, visualCheckModel } = require("./visualCheck");
const { ENGINES: PRINT_ENGINES, printResourcePdf } = require("./print/printPdf");
const { scanRawMarkup } = require("./print/rawScan");
const { runPrintHealthCheck } = require("./print/printHealth");
const { joinShortSections, pdfPageTexts } = require("./layoutPass");
const { responseLineCount } = require("./builder/shared");
const { writeAuditLog } = require("../shared/auditLog");
const { toHttpsError } = require("../shared/errors");
const {
  assertArray,
  assertBoolean,
  assertEnum,
  assertNumber,
  assertString,
  validateShape,
} = require("../shared/validation");
const { fromDate, now } = require("../shared/timestamps");
const {
  ENGLISH_ONLY_RESOURCE_TYPES,
  MODEL_MAP,
  RESOURCE_TYPES,
} = require("./modelMap");
const {
  DEFAULT_MODELS,
  LEGACY_CHOICE,
  assertAllowedMainModel,
  assertModelChoice,
  backupModelFor,
  chatModel,
  currentModelFor,
  defaultSubmissionChoice,
  inferModelChoice,
  modelForChoice,
  providerForModel,
  refreshModelConfig,
  sourcePlannerModel,
} = require("./modelRegistry");
const { normaliseTopics } = require("./topicTaxonomy");
const {
  CHAT_LIMITS,
  FILE_SUMMARY_SCHEMA,
  FILE_SUMMARY_SYSTEM_PROMPT,
  buildFileSummaryMessage,
  normaliseFileSummaries,
} = require("./chatPrompt");
const {
  buildAssistantMessages,
  buildAssistantSystemPrompt,
  normaliseProposal,
  runAssistantTurn,
} = require("./resourceAssistant");
const { loadBankCoverage } = require("./bankCoverage");
const { createDefaultAnthropicClient } = require("./apiClient");
const { excerptStimulusBody, stimulusUnits } = require("./stimulusUnits");

const SUBJECTS = ["maths", "english"];
const STAFF_ROLES = ["admin", "tutor"];
const DOCX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PDF_CONTENT_TYPE = "application/pdf";
const anthropicApiKey = defineSecret("ANTHROPIC_API_KEY");
const openaiApiKey = defineSecret("OPENAI_API_KEY");
// Base URL of the Gotenberg-compatible DOCX→PDF converter used to store a
// preview PDF alongside each generated DOCX (empty = previews disabled, jobs
// complete without one). The default lives in code so it survives every
// deploy; set RESOURCE_PDF_PREVIEW_URL in the function env to point at the
// converter service (private Cloud Run in prod, local Docker in dev).
const pdfPreviewUrl = defineString("RESOURCE_PDF_PREVIEW_URL", { default: "" });
// RES-128. How the printed PDF is typeset: "chromium" (the booklet laid out as
// a web page, maths by MathJax) or "libreoffice" (the old path, kept as a
// switch to fall back on without a code change).
const printEngineParam = defineString("RESOURCE_PRINT_ENGINE", { default: "chromium" });
// Forces every generation job onto one model when set (empty = use each job's
// choice). Changing it means a redeploy; to switch models without one, edit
// the config/resourceModels Firestore doc instead (see modelRegistry.js).
const llmModelOverride = defineString("RESOURCE_LLM_MODEL", { default: "" });
const plannedGenerationEnabled = defineBoolean("RESOURCE_PLANNED_GENERATION_ENABLED", { default: false });
const llmFailoverEnabled = defineBoolean("RESOURCE_LLM_FAILOVER_ENABLED", { default: true });
// RES-144. The general repair behind the document build and the print check.
const aiFixerEnabled = defineBoolean("RESOURCE_AI_FIXER_ENABLED", { default: true });
// RES-158. The booklet editor's read of the printed PDF before delivery:
// "repair" (read, put right what it finds, read again), "read" (findings
// become tutor warnings and nothing is changed) or "off".
const bookletEditorMode = defineString("RESOURCE_BOOKLET_EDITOR", { default: "repair" });
// RES-159. A look at each drawn diagram beside its question before the build.
const diagramLookEnabled = defineBoolean("RESOURCE_DIAGRAM_LOOK", { default: true });
// RES-159. A second read of a reading text the bank's pick chose.
const stimulusCheckEnabled = defineBoolean("RESOURCE_STIMULUS_CHECK", { default: true });
// Feature flag (default ON): source a verified public-domain passage for English
// passage-based resources instead of letting the model invent the text. See
// sourcedText.js. The default lives in code so it survives every deploy; set
// RESOURCE_PD_TEXT_SOURCING=false in the function env only to disable it.
const pdTextSourcing = defineBoolean("RESOURCE_PD_TEXT_SOURCING", { default: true });
// English resource types that are built around a single source passage and so can
// use verified public-domain text in place of a model-invented passage.
const PASSAGE_SOURCING_RESOURCE_TYPES = new Set(["annotation-task"]);
// English resource types that can present a reading stimulus and so pre-source
// verified public-domain text(s) the model builds around. Poems (Wikisource)
// and prose extracts (Gutenberg) are the reliably-sourceable kinds; any that
// fail to verify simply fall back to a model-written text.
const STIMULUS_SOURCING_RESOURCE_TYPES = new Set([
  "practice-paper",
  "worksheet",
  "diagnostic-test",
  "mixed-review",
  "study-guide",
  "essay-scaffold",
  "topic-booklet",
]);
// Types whose sourced stimulus is intrinsic. A practice paper always presents
// reading texts; a topic booklet reaches this point only when the curator has
// decided the tutor's request needs them. Apply the verified set even if the
// model's draft omitted it. Every other type remains model-gated.
const STIMULUS_REQUIRED_RESOURCE_TYPES = new Set(["practice-paper", "topic-booklet"]);
// Must stay comfortably above RESOURCE_WORKER_OPTIONS.timeoutSeconds: the lease
// is what stops a second worker picking up a job while the first is still
// running, so a lease shorter than the function timeout would let a slow job be
// generated twice.
const RESOURCE_JOB_LEASE_MS = 10 * 60 * 1000;
const RESOURCE_MAX_REFERENCE_FILES = 5;
// Output ceiling per generation. max_tokens is a cap, not a reservation — we are
// billed for tokens actually produced, so a high ceiling costs nothing on a
// typical resource but removes the truncation failure mode on a large one.
// Opus 5 tops out at 128k; 96k keeps clear headroom under that. Note thinking
// tokens share this budget, which is the other reason the old 24k was tight.
const RESOURCE_DEFAULT_MAX_TOKENS = 96000;
const RESOURCE_WORKING_MAX_TOKENS = 96000;
// Thinking depth for the main generation pass. "high" rather than "xhigh":
// event-driven Cloud Functions cap at 540s and that budget also has to cover
// answer verification, DOCX build, PDF conversion and upload.
const RESOURCE_GENERATION_EFFORT = "high";
// The mark-scheme verification pass proof-reads an answers array that already
// exists, so it needs neither the depth nor the output room of a full
// generation — but it does need more than the old 8000 now that thinking shares
// the budget.
const RESOURCE_VERIFY_MAX_TOKENS = 32000;
// A diagram fill returns well under 100 tokens per diagram, with little
// reasoning. When a question describes something the type cannot draw (two
// boats on a single-angle "depression"), GPT can stall and pad the JSON with
// whitespace until the ceiling: the 32k verify ceiling let that run for over
// three minutes (RES-70). The ceiling scales with the diagrams requested so a
// stall fails in seconds and a large legitimate group still fits.
const diagramFillMaxTokens = (count) => Math.min(16000, 2000 + 300 * count);
const RESOURCE_VERIFY_EFFORT = "medium";
const RESOURCE_WORKER_OPTIONS = {
  region: "us-central1",
  // 2GiB rather than 1GiB: Cloud Functions scales CPU with memory, so this
  // shortens the DOCX/PDF stage and leaves more of the fixed 540s for the model.
  memory: "2GiB",
  // 540s is the platform maximum for event-driven (onDocumentCreated)
  // functions — it cannot be raised without changing the trigger type.
  timeoutSeconds: 540,
  secrets: [anthropicApiKey, openaiApiKey],
};
// Preview generation is a download, an HTTP conversion and an upload — no model
// call, so it needs neither the Anthropic secret nor the generation worker's
// memory. Its timeout only has to cover the converter's own 60s ceiling.
const RESOURCE_PREVIEW_WORKER_OPTIONS = {
  region: "us-central1",
  memory: "512MiB",
  timeoutSeconds: 120,
};
// The lightweight callables (submit/delete/cancel) do almost no work, but they
// live in this module and so pay its full load cost: the Anthropic SDK, the
// DOCX builders and the diagram renderers are all pulled in before the handler
// runs. That startup footprint measured 261-286 MiB against the 256 MiB default,
// which left them failing their readiness check on a new instance — submissions
// failed intermittently, depending on whether an already-warm instance took the
// call. Marginal overruns are worse than outright ones because they present as
// flakiness rather than a fault, so this leaves real headroom rather than
// trimming to fit.
const RESOURCE_CALLABLE_OPTIONS = {
  region: "us-central1",
  memory: "512MiB",
};
// The RES-24 chat makes up to two model calls per turn (summarising newly
// attached files, then the reply) and may extract PDF text, so it needs the
// model secrets, more time than the bare callables, and room for extraction.
const RESOURCE_CHAT_OPTIONS = {
  region: "us-central1",
  memory: "1GiB",
  // RES-122: a new photo, scan or slide deck is read by Claude on the turn it
  // is attached (then cached for the generation), which can take minutes.
  timeoutSeconds: 540,
  secrets: [anthropicApiKey, openaiApiKey],
};

function requireResourceStaffCallable(request) {
  const auth = request?.auth;
  if (!auth?.uid) {
    throw new HttpsError("unauthenticated", "Sign-in required");
  }
  const role = auth.token?.role || null;
  if (!STAFF_ROLES.includes(role)) {
    throw new HttpsError("permission-denied", "Admin or tutor role required");
  }
  return {
    uid: auth.uid,
    email: auth.token?.email || null,
    role,
    claims: auth.token || {},
  };
}

function nullableString(value, field, opts = {}) {
  if (value === undefined || value === null || value === "") return null;
  return assertString(value, field, opts);
}

function validateUploadedFilesField(value) {
  if (value === undefined || value === null) return [];
  return assertArray(value, "uploadedFiles", {
    max: RESOURCE_MAX_REFERENCE_FILES,
  }).map((file, index) => {
    if (!file || typeof file !== "object" || Array.isArray(file)) {
      throw new HttpsError(
        "invalid-argument",
        `uploadedFiles[${index}] must be an object`
      );
    }
    return {
      path: assertString(file.path, `uploadedFiles[${index}].path`, { max: 500 }),
      name: assertString(file.name, `uploadedFiles[${index}].name`, { max: 240 }),
    };
  });
}

function validateSubmitResourceJobPayload(input) {
  const hasAnswerMode =
    input?.answerMode !== undefined &&
    input?.answerMode !== null &&
    input?.answerMode !== "";
  const hasIncludeWorking =
    input?.includeWorking !== undefined &&
    input?.includeWorking !== null;
  const payload = validateShape(input, {
    studentId: (value) => assertString(value, "studentId", { max: 160 }),
    subject: (value) => assertEnum(value, "subject", SUBJECTS),
    year: (value) => assertNumber(value, "year", { min: 5, max: 10, integer: true }),
    resourceType: (value) => assertEnum(value, "resourceType", RESOURCE_TYPES),
    modelChoice: (value) => {
      // A submission that omits modelChoice gets the current default (RES-27)
      // - distinct from LEGACY_CHOICE, which is what an older job with no
      // recorded choice at all is inferred to have run on.
      if (value === undefined || value === null || value === "") {
        return defaultSubmissionChoice();
      }
      return assertModelChoice(value);
    },
    answerMode: (value) => {
      if (value === undefined || value === null || value === "") return null;
      return assertEnum(value, "answerMode", ANSWER_MODES);
    },
    showMarks: (value) => {
      if (value === undefined || value === null) return null;
      return assertBoolean(value, "showMarks");
    },
    // RES-60. Older portals still send a mode. Every maths resource is now
    // bank-first (RES-71), so the value is checked and then ignored.
    questionBank: (value) => {
      if (value === undefined || value === null || value === "") return "none";
      return assertEnum(value, "questionBank", QUESTION_BANK_MODES);
    },
    includeWorking: (value) => {
      if (value === undefined || value === null) return false;
      if (typeof value !== "boolean") {
        throw new HttpsError("invalid-argument", "includeWorking must be a boolean");
      }
      return value;
    },
    customPrompt: (value) => {
      if (value === undefined || value === null) return "";
      return assertString(value, "customPrompt", { min: 0, max: 5000 });
    },
    // RES-23. Set when this generation replays an existing one (Edit-inputs or
    // Regenerate). It records lineage, and it lets the server resolve reference
    // files off the source job rather than trusting the paths in this payload.
    sourceJobId: (value) => nullableString(value, "sourceJobId", { max: 160 }),
    uploadedFilePath: (value) =>
      nullableString(value, "uploadedFilePath", { max: 500 }),
    uploadedFileName: (value) =>
      nullableString(value, "uploadedFileName", { max: 240 }),
    uploadedFiles: validateUploadedFilesField,
    // RES-141. Who the finished resource is emailed to, and whether the tutor
    // is told when it is ready. Absent from older portals: undefined, so the
    // payload and the job are exactly as before.
    delivery: (value) => validateDeliveryRequest(value) || undefined,
  });

  try {
    assertRequestSize(payload);
  } catch (err) {
    throw new HttpsError("invalid-argument", err.message);
  }

  if (hasAnswerMode) {
    payload.includeWorking = payload.answerMode === "worked";
  } else if (hasIncludeWorking) {
    payload.answerMode = payload.includeWorking ? "worked" : "answers";
  } else {
    payload.answerMode = "none";
    payload.includeWorking = false;
  }

  if (payload.showMarks === null) {
    payload.showMarks = payload.resourceType === "practice-paper";
  }

  if (
    ENGLISH_ONLY_RESOURCE_TYPES.has(payload.resourceType) &&
    payload.subject !== "english"
  ) {
    throw new HttpsError(
      "invalid-argument",
      `${payload.resourceType} is only available for English resources`
    );
  }

  if (payload.uploadedFilePath && !payload.uploadedFileName) {
    throw new HttpsError(
      "invalid-argument",
      "uploadedFileName is required when uploadedFilePath is provided"
    );
  }

  if (!payload.uploadedFilePath && payload.uploadedFileName) {
    throw new HttpsError(
      "invalid-argument",
      "uploadedFilePath is required when uploadedFileName is provided"
    );
  }

  if (!payload.uploadedFiles.length && payload.uploadedFilePath) {
    payload.uploadedFiles = [{
      path: payload.uploadedFilePath,
      name: payload.uploadedFileName,
    }];
  }

  for (const file of payload.uploadedFiles) {
    if (!file.path.startsWith("resources/uploads/")) {
      throw new HttpsError(
        "invalid-argument",
        "Reference file paths must point inside resources/uploads"
      );
    }
  }

  const firstUploadedFile = payload.uploadedFiles[0] || null;
  payload.uploadedFilePath = firstUploadedFile?.path || null;
  payload.uploadedFileName = firstUploadedFile?.name || null;

  return payload;
}

function validateSubmitResourceRevisionPayload(input) {
  return validateShape(input || {}, {
    sourceJobId: (value) => assertString(value, "sourceJobId", { max: 160 }),
    instruction: (value) =>
      assertString(value, "instruction", { min: 1, max: 2000 }),
  });
}

function validateRetryResourceJobPayload(input) {
  return validateShape(input || {}, {
    jobId: (value) => assertString(value, "jobId", { max: 160 }),
  });
}

function validateDeleteResourceJobPayload(input) {
  return validateShape(input || {}, {
    jobId: (value) => assertString(value, "jobId", { max: 160 }),
  });
}

function validateCancelResourceJobPayload(input) {
  return validateShape(input || {}, {
    jobId: (value) => assertString(value, "jobId", { max: 160 }),
  });
}

/**
 * RES-24 chat turn. Carries the job builder's current form (so the chat stays
 * in step if the tutor changes it mid-conversation), the file summaries the
 * portal already holds, and the transcript so far. The transcript alternates
 * assistant/user starting with the assistant's opening reply, and is either
 * empty (the opening turn) or ends on the tutor's latest message.
 */
function validateChatAboutResourcePayload(input) {
  const payload = validateShape(input || {}, {
    studentId: (value) => assertString(value, "studentId", { max: 160 }),
    subject: (value) => assertEnum(value, "subject", SUBJECTS),
    // RES-102. The assistant can be opened before the form is filled in, so
    // the year and resource type may still be empty.
    year: (value) => {
      if (value === undefined || value === null || value === "" || Number.isNaN(value)) return null;
      return assertNumber(value, "year", { min: 5, max: 10, integer: true });
    },
    resourceType: (value) => {
      if (value === undefined || value === null || value === "") return null;
      return assertEnum(value, "resourceType", RESOURCE_TYPES);
    },
    answerMode: (value) => {
      if (value === undefined || value === null || value === "") return "none";
      return assertEnum(value, "answerMode", ANSWER_MODES);
    },
    showMarks: (value) => {
      if (value === undefined || value === null) return false;
      return assertBoolean(value, "showMarks");
    },
    customPrompt: (value) => {
      if (value === undefined || value === null) return "";
      return assertString(value, "customPrompt", { min: 0, max: CHAT_LIMITS.maxPromptChars });
    },
    sourceJobId: (value) => nullableString(value, "sourceJobId", { max: 160 }),
    uploadedFiles: validateUploadedFilesField,
    fileSummaries: (value) => {
      if (value === undefined || value === null) return [];
      return assertArray(value, "fileSummaries", {
        max: RESOURCE_MAX_REFERENCE_FILES,
      }).map((entry, index) => ({
        path: assertString(entry?.path, `fileSummaries[${index}].path`, { max: 500 }),
        summary: assertString(entry?.summary, `fileSummaries[${index}].summary`, {
          max: CHAT_LIMITS.maxSummaryChars,
        }),
      }));
    },
    messages: (value) => {
      if (value === undefined || value === null) return [];
      return assertArray(value, "messages", {
        max: CHAT_LIMITS.maxMessages,
      }).map((message, index) => ({
        role: assertEnum(message?.role, `messages[${index}].role`, ["user", "assistant"]),
        content: assertString(message?.content, `messages[${index}].content`, {
          min: 1,
          max: CHAT_LIMITS.maxMessageChars,
        }),
        proposedPrompt: nullableString(message?.proposedPrompt, `messages[${index}].proposedPrompt`, {
          max: CHAT_LIMITS.maxPromptChars,
        }),
        // RES-102. The assistant's earlier proposal, replayed so it sees what
        // it suggested. Re-checked rather than trusted.
        proposal: message?.role === "assistant"
          ? normaliseProposal(message?.proposal, { fallbackSubject: SUBJECTS.includes(input?.subject) ? input.subject : "maths" })
          : null,
      }));
    },
  });

  if (
    ENGLISH_ONLY_RESOURCE_TYPES.has(payload.resourceType) &&
    payload.subject !== "english"
  ) {
    throw new HttpsError(
      "invalid-argument",
      `${payload.resourceType} is only available for English resources`
    );
  }

  for (const file of payload.uploadedFiles) {
    if (!file.path.startsWith("resources/uploads/")) {
      throw new HttpsError(
        "invalid-argument",
        "Reference file paths must point inside resources/uploads"
      );
    }
  }

  // RES-102. The assistant pane opens without a model call, so a transcript
  // may start with the tutor; a RES-24 drawer starts with the opening reply.
  payload.messages.forEach((message, index) => {
    if (index > 0 && message.role === payload.messages[index - 1].role) {
      throw new HttpsError("invalid-argument", "messages must alternate between the tutor and the assistant");
    }
  });
  if (payload.messages.length && payload.messages.at(-1).role !== "user") {
    throw new HttpsError("invalid-argument", "messages must end with the tutor's message");
  }

  return payload;
}

function fullName(firstName, lastName) {
  return `${String(firstName || "").trim()} ${String(lastName || "").trim()}`.trim();
}

function studentDisplayName(student, fallbackId) {
  return (
    student?.displayName ||
    fullName(student?.firstName, student?.lastName) ||
    fallbackId
  );
}

function actorDisplayName({ actor, userData }) {
  return (
    userData?.displayName ||
    fullName(userData?.firstName, userData?.lastName) ||
    actor.claims?.name ||
    actor.email ||
    actor.uid
  );
}

function buildResourceJobDoc({
  jobId,
  payload,
  actor,
  actorUserData,
  studentData,
  clock,
  lineage = null,
  delivery = null,
}) {
  const requestedModel = configuredModelForResourceType(
    payload.resourceType,
    payload.modelChoice
  );
  return {
    jobId,
    runId: randomUUID(),
    generationVersion: plannedGenerationEnabled.value() ? 1 : 0,
    createdBy: actor.uid,
    createdByName: actorDisplayName({ actor, userData: actorUserData }),
    createdAt: now(clock),
    runStartedAt: now(clock),
    // RES-23 lineage. Every job belongs to a stack: the resource it descends
    // from, or itself when it is an original. `derivation` says how this
    // version was produced, so history can label it without inferring.
    lineageRootId: lineage?.rootId || jobId,
    derivedFromJobId: lineage?.sourceJobId || null,
    derivation: lineage?.derivation || null,
    revisionInstruction: lineage?.instruction || null,
    revisionChanges: null,
    studentId: payload.studentId,
    studentName: studentDisplayName(studentData, payload.studentId),
    subject: payload.subject,
    year: payload.year,
    resourceType: payload.resourceType,
    answerMode: payload.answerMode,
    showMarks: payload.showMarks,
    includeWorking: payload.answerMode === "worked",
    questionBank: questionBankModeFor({ subject: payload.subject }),
    questionBankUsage: null,
    stimulusBankUsage: null,
    customPrompt: payload.customPrompt,
    uploadedFiles: payload.uploadedFiles,
    uploadedFilePath: payload.uploadedFilePath,
    uploadedFileName: payload.uploadedFileName,
    modelChoice: payload.modelChoice,
    requestedModel,
    activeModel: requestedModel,
    effectiveModel: null,
    effectiveProvider: null,
    model: requestedModel,
    attemptedModels: [],
    fallbackUsed: false,
    failover: null,
    failureAttempts: [],
    sourcePlanner: {
      requestedModel: sourcePlannerModel(),
      effectiveModel: null,
      effectiveProvider: null,
      fallbackUsed: false,
      reasonCode: null,
    },
    sourceSelections: [],
    sourceCanonicalUrls: [],
    usageByProvider: {},
    status: "pending",
    generatedJson: null,
    outputPath: null,
    outputFileName: null,
    previewPath: null,
    extractedTopics: [],
    warnings: [],
    diagramRepairs: null,
    omittedDiagrams: [],
    diagramRepairExhausted: false,
    error: null,
    errorCode: null,
    errorDetail: null,
    lastError: null,
    lastErrorCode: null,
    lastErrorDetail: null,
    cancelRequested: false,
    attemptId: null,
    attemptCount: 0,
    lastAttemptId: null,
    leaseExpiresAt: null,
    startedAt: null,
    completedAt: null,
    // RES-141. Only on a job that asked for an email or a notice.
    ...(delivery ? { delivery, deliverySends: [] } : {}),
  };
}

/**
 * The model this deployment should use for a resource type.
 *
 * RESOURCE_LLM_MODEL overrides everything when set. Otherwise the job's choice,
 * then the resource type's default choice, resolved to the model that choice
 * currently runs on (see modelRegistry.js).
 */
function configuredModelForResourceType(resourceType, modelChoice = null) {
  const override = String(llmModelOverride.value() || "").trim();
  if (override) return assertAllowedMainModel(override, "RESOURCE_LLM_MODEL");
  if (modelChoice) return modelForChoice(assertModelChoice(modelChoice));
  return modelForChoice(MODEL_MAP[resourceType] || LEGACY_CHOICE);
}

/**
 * The model to generate a job with.
 *
 * `activeModel` identifies the current attempt and therefore wins during a
 * fallback. Older jobs without the new audit fields infer an allowlisted model
 * from their persisted choice/model, still respecting the emergency override.
 */
function modelForResourceJob(job) {
  // A claimed attempt keeps the model it was claimed with, even when
  // config/resourceModels changes mid-run, so every stage and the failure
  // record name the model actually called. Upgrading a replaced model happens
  // when a job is claimed (claimNextPendingJobForTutor) or retried (RES-39).
  const activeModel = String(job?.activeModel || "").trim();
  if (providerForModel(activeModel)) return activeModel;
  return configuredModelForResourceType(job?.resourceType, inferModelChoice(job));
}

function safetyIdentifierForUid(uid) {
  const value = String(uid || "").trim();
  if (!value) return null;
  return createHash("sha256").update(value).digest("hex");
}

function aiSessionId(scope, value) {
  const safeValue = String(value || "").replace(/[^A-Za-z0-9\-_~.@()!' :|]/g, "_");
  return `${scope}:${safeValue || randomUUID()}`;
}

function addUsage(target, provider, usage) {
  if (!provider || !usage) return;
  const current = target[provider] || {};
  target[provider] = {
    inputTokens: (Number(current.inputTokens) || 0) + (Number(usage.inputTokens) || 0),
    cachedInputTokens:
      (Number(current.cachedInputTokens) || 0) + (Number(usage.cachedInputTokens) || 0),
    cacheWriteTokens:
      (Number(current.cacheWriteTokens) || 0) + (Number(usage.cacheWriteTokens) || 0),
    outputTokens: (Number(current.outputTokens) || 0) + (Number(usage.outputTokens) || 0),
    reasoningTokens:
      (Number(current.reasoningTokens) || 0) + (Number(usage.reasoningTokens) || 0),
  };
}

/**
 * The English bank's own model calls: its pick of the texts (RES-78) and the
 * second read of each text it chose (RES-159). Neither goes through the
 * caller that counts a job's tokens, so both are kept on the bank's record
 * and added here.
 */
function addBankUsage(target, bankUsage) {
  addUsage(target, bankUsage?.aiUsage?.provider, bankUsage?.aiUsage?.usage);
  addUsage(target, bankUsage?.readerUsage?.provider, bankUsage?.readerUsage?.usage);
}

// Who and what a job's AI calls belong to in PostHog LLM analytics (RES-42):
// the tutor, the generation attempt (one trace) and the job (one session).
function posthogFieldsForJob(job) {
  return {
    posthogProperties: {
      $ai_session_id: aiSessionId("resource-job", job.jobId),
      environment: analyticsEnvironment(),
    },
    posthogTraceId: job.attemptId || randomUUID(),
    posthogDistinctId: job.createdBy,
  };
}

// For calls whose usage is already counted elsewhere (passage and stimulus
// sourcing report theirs through the planner): adds only the PostHog fields,
// so the job's usage totals don't count those calls twice.
function createAnalyticsAiCaller({ job, callAi }) {
  const fields = posthogFieldsForJob(job);
  return (request) => callAi({ ...request, ...fields });
}

function createTrackedAiCaller({ job, deps, callAi, usageByProvider }) {
  const { posthogProperties, posthogTraceId, posthogDistinctId } = posthogFieldsForJob(job);
  const tracked = async (request) => {
    try {
      const result = await callAi({
        ...request,
        anthropicApiKey: deps.anthropicApiKey,
        openaiApiKey: deps.openaiApiKey,
        safetyIdentifier: safetyIdentifierForUid(job.createdBy),
        posthogProperties,
        posthogTraceId,
        posthogDistinctId,
      });
      addUsage(usageByProvider, result?.provider, result?.usage);
      return result;
    } catch (err) {
      addUsage(
        usageByProvider,
        err?.provider || providerForModel(request.model),
        err?.usage
      );
      err.usageByProvider = { ...usageByProvider };
      throw err;
    }
  };
  return tracked;
}

// RES-114. A text the tutor named in their instructions is the text they
// want: when it can't be sourced, another work is never swapped in for it
// (an Ozymandias scaffold was given "The Tyger"). Titles of four letters or
// fewer aren't matched, so a short common word can't count as a name.
function namedInRequest(selection, job) {
  const norm = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const prompt = ` ${norm(job?.customPrompt)} `;
  return [selection?.title, selection?.pieceTitle]
    .map(norm)
    .filter((title) => title.length > 4)
    .some((title) => prompt.includes(` ${title} `));
}

function namedTextMissingWarning(titles) {
  const list = titles.map((t) => `"${t}"`).join(" and ");
  return `A verified copy of ${list} couldn't be found, so it isn't printed. Students will need their own copy.`;
}

// RES-101. When a text the tutor named can't be found in the English bank or
// the archives, the job stops before anything is written and asks how to go
// on. The tutor's pick comes back inside the request as one of these labels.
const MISSING_TEXT_OPTIONS = Object.freeze({
  another: "Choose another real text",
  original: "Write an original text",
  leaveOut: "Leave it out (students have their own copy)",
});

// The tutor's latest answer wins: after "Choose another real text" found
// nothing, the request carries that answer and the next one.
function missingTextChoice(prompt) {
  const text = String(prompt || "").toLowerCase();
  let latest = null;
  let at = -1;
  for (const [key, label] of Object.entries(MISSING_TEXT_OPTIONS)) {
    const index = text.lastIndexOf(label.toLowerCase());
    if (index > at) {
      latest = key;
      at = index;
    }
  }
  return latest;
}

// `noAlternative`: the tutor chose another real text and none could be
// verified either, so that choice isn't offered again (Codex review on #380).
function missingTextClarification(titles, { leaveOut = true, noAlternative = false } = {}) {
  const list = titles.map((t) => `"${t}"`).join(" and ");
  const options = noAlternative ? [MISSING_TEXT_OPTIONS.original] : [MISSING_TEXT_OPTIONS.another, MISSING_TEXT_OPTIONS.original];
  if (leaveOut) options.push(MISSING_TEXT_OPTIONS.leaveOut);
  const message = noAlternative
    ? `We couldn't find another real text to use instead of ${list} either. How should we go on?`
    : `We couldn't find a copy of ${list} that we can print. How should we go on?`;
  return Object.assign(
    controlError("RESOURCE_SCOPE_CLARIFICATION", message),
    { clarificationOptions: options, clarificationKind: "missing-text" }
  );
}

function sanitizedSourceSelection(selection) {
  if (!selection || typeof selection !== "object") return null;
  return {
    title: String(selection.title || ""),
    author: String(selection.author || ""),
    type: String(selection.type || ""),
    standaloneOnGutenberg: Boolean(selection.standaloneOnGutenberg),
    collectionHint: selection.collectionHint ? String(selection.collectionHint) : null,
    pieceTitle: String(selection.pieceTitle || selection.title || ""),
    approxWordCount: Number(selection.approxWordCount) || 0,
    themes: Array.isArray(selection.themes)
      ? selection.themes.map(String).slice(0, 8)
      : [],
    ...(selection.bankStimulusId ? { bankStimulusId: String(selection.bankStimulusId) } : {}),
  };
}

function sanitizedVisualSelection(selection) {
  if (!selection || typeof selection !== "object") return null;
  const searchTerms = String(selection.searchTerms || "").trim();
  if (!searchTerms) return null;
  return {
    purpose: String(selection.purpose || "visual-literacy"),
    searchTerms,
    region: selection.region ? String(selection.region) : null,
    task: String(selection.task || ""),
    ...(selection.bankStimulusId ? { bankStimulusId: String(selection.bankStimulusId) } : {}),
  };
}

function sourceStateFromSourcing({ passageSourcing, stimulusSourcing }) {
  const sourced = passageSourcing?.used
    ? [passageSourcing.sourced]
    : stimulusSourcing?.used
      ? stimulusSourcing.texts
      : [];
  const visuals = stimulusSourcing?.used && Array.isArray(stimulusSourcing.visuals)
    ? stimulusSourcing.visuals
    : [];
  const sourcePlanner = passageSourcing?.planner || stimulusSourcing?.planner || null;
  const stimulusBankUsage = passageSourcing?.bankUsage || stimulusSourcing?.bankUsage || null;
  return {
    ...(sourcePlanner ? { sourcePlanner } : {}),
    ...(stimulusBankUsage ? { stimulusBankUsage } : {}),
    sourceSelections: sourced
      .map((item) => sanitizedSourceSelection(item?.selection))
      .filter(Boolean),
    // The planned visual, not the image that was found: replaying a retry
    // re-runs the same lookup, which is what keeps a retried job consistent
    // with the original without storing image bytes on the job document.
    sourceVisuals: visuals
      .map((item) => sanitizedVisualSelection(item?.selection))
      .filter(Boolean),
    sourceCanonicalUrls: [...sourced, ...visuals]
      .map((item) => item?.sourceUrl)
      .filter(Boolean),
  };
}

async function persistAttemptSourceState({ db, job, sourceState }) {
  if (!db || !job?.jobId || !job?.attemptId) return false;
  const ref = db.collection("resourceJobs").doc(job.jobId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const current = snap.data() || {};
    if (current.status !== "processing" || current.attemptId !== job.attemptId) {
      return false;
    }
    tx.update(ref, sourceState);
    return true;
  });
}

function maxTokensForResourceJob(job) {
  return includesWorking(answerModeForJob(job))
    ? RESOURCE_WORKING_MAX_TOKENS
    : RESOURCE_DEFAULT_MAX_TOKENS;
}

/**
 * Watch a processing job for a cancel request and abort the in-flight AI call
 * the moment `cancelRequested` is set. Backed by a Firestore document listener
 * so cancellation is near-instant rather than polled. Injectable via
 * `deps.startCancelWatcher` for tests.
 */
function startCancelWatcher({ jobRef, attemptId }) {
  const controller = new AbortController();
  let cancelled = false;
  let unsubscribe = () => {};

  if (typeof jobRef?.onSnapshot === "function") {
    unsubscribe = jobRef.onSnapshot(
      (snap) => {
        const data = (snap && snap.data && snap.data()) || {};
        if (data.cancelRequested && (!attemptId || data.attemptId === attemptId)) {
          cancelled = true;
          controller.abort();
        }
      },
      () => {}
    );
  }

  return {
    signal: controller.signal,
    isCancelled: () => cancelled || controller.signal.aborted,
    stop: () => {
      try {
        unsubscribe();
      } catch (_) {
        /* listener already detached */
      }
    },
  };
}

/**
 * Load the job a new generation is being built from — Edit-inputs, Regenerate,
 * or Revise — and check the caller is allowed to act on it.
 *
 * Same rule the portal applies to those actions: the tutor who created the
 * resource, or an admin.
 */
async function loadSourceResourceJob({ db, sourceJobId, actor }) {
  const snap = await db.collection("resourceJobs").doc(sourceJobId).get();
  if (!snap.exists) {
    throw new HttpsError("not-found", `Resource job not found: ${sourceJobId}`);
  }
  const job = snap.data() || {};
  if (actor.role !== "admin" && job.createdBy !== actor.uid) {
    throw new HttpsError(
      "permission-denied",
      "You can only build on your own resource jobs"
    );
  }
  return job;
}

function lineageRootFor(sourceJob, sourceJobId) {
  return sourceJob?.lineageRootId || sourceJob?.jobId || sourceJobId;
}

/**
 * Reference paths a caller is allowed to attach.
 *
 * A tutor may only attach their own uploads — otherwise anyone could read
 * another user's source material by guessing a path. A generation replayed from
 * an existing job is the exception: it carries that job's files by path so
 * nothing is re-uploaded, and those paths belong to whoever created the
 * original. An admin regenerating a tutor's resource is the everyday case, and
 * it used to fail outright with permission-denied whenever the resource had a
 * file attached.
 *
 * So the check stays strict for anything the caller supplies fresh, and widens
 * by exactly the files the source job already had — which loadSourceResourceJob
 * has just confirmed this caller may read.
 */
function assertUploadedFilesAllowed({ uploadedFiles, actor, sourceJob }) {
  const carriedOver = new Set(
    sourceJob ? uploadedFilesForJob(sourceJob).map((file) => file.path) : []
  );
  const disallowed = uploadedFiles.filter(
    (file) =>
      !file.path.startsWith(`resources/uploads/${actor.uid}/`) &&
      !carriedOver.has(file.path)
  );
  if (disallowed.length) {
    throw new HttpsError(
      "permission-denied",
      "Uploaded reference paths must belong to the signed-in user"
    );
  }
}

async function createResourceJobImpl({ payload, actor, deps }) {
  const { db, clock } = deps;
  if (!db) throw new TypeError("createResourceJobImpl requires db");
  if (!actor?.uid) throw new TypeError("createResourceJobImpl requires actor.uid");

  const sourceJob = payload.sourceJobId
    ? await loadSourceResourceJob({ db, sourceJobId: payload.sourceJobId, actor })
    : null;
  assertUploadedFilesAllowed({
    uploadedFiles: payload.uploadedFiles,
    actor,
    sourceJob,
  });

  const studentRef = db.collection("students").doc(payload.studentId);
  const userRef = db.collection("users").doc(actor.uid);
  const [studentSnap, userSnap] = await Promise.all([
    studentRef.get(),
    userRef.get().catch((err) => {
      logger.warn("[submitResourceJob] actor user document could not be loaded", {
        actorUid: actor.uid,
        errorMessage: err?.message,
      });
      return null;
    }),
  ]);

  if (!studentSnap.exists) {
    throw new HttpsError("not-found", `Student not found: ${payload.studentId}`);
  }

  const actorUserData = userSnap?.exists ? userSnap.data() : null;
  // RES-141. Resolved before the job exists, so a recipient that cannot be
  // used refuses the submission rather than failing 40 minutes later.
  const delivery = await prepareDelivery({
    db, request: payload.delivery, actor, actorUserData,
    studentId: payload.studentId, studentData: studentSnap.data() || {}, ...(clock ? { clock } : {}),
  });

  const jobRef = db.collection("resourceJobs").doc();
  const doc = buildResourceJobDoc({
    jobId: jobRef.id,
    payload,
    actor,
    actorUserData,
    studentData: studentSnap.data() || {},
    clock,
    delivery,
    lineage: sourceJob
      ? {
          rootId: lineageRootFor(sourceJob, payload.sourceJobId),
          sourceJobId: payload.sourceJobId,
          derivation: "edited-inputs",
          instruction: null,
        }
      : null,
  });

  await jobRef.set(doc);
  resourceEvent(doc, "job.queued", { generationVersion: doc.generationVersion, ...jobShape(doc) });
  return { jobId: jobRef.id };
}

// The student's latest completed resources, for the chat's context. Reuses the
// studentId + createdAt index and filters status here rather than needing a
// new composite index. Best-effort: the chat still works without history.
async function loadChatHistory({ db, studentId }) {
  try {
    const snap = await db
      .collection("resourceJobs")
      .where("studentId", "==", studentId)
      .orderBy("createdAt", "desc")
      .limit(30)
      .get();
    return snap.docs
      .map((docSnap) => docSnap.data() || {})
      .filter((job) => job.status === "complete")
      .slice(0, CHAT_LIMITS.maxHistoryJobs);
  } catch (err) {
    logger.warn("[chatAboutResource] history could not be loaded", {
      studentId,
      errorMessage: err?.message,
    });
    return [];
  }
}

function chatHistoryEntry(job) {
  const createdAt = typeof job.createdAt?.toDate === "function" ? job.createdAt.toDate() : job.createdAt;
  return {
    resourceType: job.resourceType || null,
    topics: Array.isArray(job.extractedTopics) ? job.extractedTopics.slice(0, 4) : [],
    createdAt: createdAt instanceof Date && !Number.isNaN(createdAt.getTime())
      ? createdAt.toISOString()
      : null,
  };
}

/**
 * One turn of the RES-24 pre-generation chat.
 *
 * Reference files are summarised once: any attached file the portal has no
 * summary for is downloaded, extracted and summarised on this turn, and the new
 * summaries are returned for the portal to send back on later turns. Nothing is
 * written to Firestore.
 */
async function chatAboutResourceImpl({ payload, actor, deps }) {
  const { db, storage, callAi = callAiForResource, extractText = null } = deps;
  if (!db) throw new TypeError("chatAboutResourceImpl requires db");
  if (!actor?.uid) throw new TypeError("chatAboutResourceImpl requires actor.uid");

  const sourceJob = payload.sourceJobId
    ? await loadSourceResourceJob({ db, sourceJobId: payload.sourceJobId, actor })
    : null;
  assertUploadedFilesAllowed({ uploadedFiles: payload.uploadedFiles, actor, sourceJob });

  const studentSnap = await db.collection("students").doc(payload.studentId).get();
  if (!studentSnap.exists) {
    throw new HttpsError("not-found", `Student not found: ${payload.studentId}`);
  }
  const studentName = studentDisplayName(studentSnap.data() || {}, payload.studentId);
  const history = await loadChatHistory({ db, studentId: payload.studentId });

  // Always the chat model (Sonnet by default; see modelRegistry.js), whatever
  // the tutor picked for generation. RESOURCE_LLM_MODEL deliberately doesn't
  // apply: it exists to roll back generation models.
  const model = chatModel();
  // The callable has no persistent chat identifier, so one invocation is one
  // AI session and its file-summary and reply generations share one trace.
  const posthogProperties = {
    $ai_session_id: aiSessionId("resource-chat", randomUUID()),
    environment: analyticsEnvironment(),
  };
  const posthogTraceId = randomUUID();
  // Normalising inside the try means an unusable response (an empty reply)
  // reads as a failed model call, the same as a provider error.
  const callModel = async (request, normalise) => {
    try {
      const result = await callAi({
        ...request,
        model,
        effort: "low",
        mathBearing: false,
        anthropicApiKey: deps.anthropicApiKey,
        openaiApiKey: deps.openaiApiKey,
        safetyIdentifier: safetyIdentifierForUid(actor.uid),
        posthogProperties,
        posthogTraceId,
        posthogDistinctId: actor.uid,
      });
      return normalise(result.parsed);
    } catch (err) {
      logger.error("[chatAboutResource] model call failed", {
        actorUid: actor.uid,
        model,
        errorMessage: err?.message,
      });
      throw new HttpsError("unavailable", "The AI couldn't reply just now. Try again.");
    }
  };

  // Only summaries for files that are still attached are trusted; anything
  // else in the payload is ignored.
  const known = new Map(payload.fileSummaries.map((entry) => [entry.path, entry.summary]));
  const toSummarise = payload.uploadedFiles.filter((file) => !known.has(file.path));
  let newSummaries = [];
  if (toSummarise.length) {
    if (!storage) throw new TypeError("chatAboutResourceImpl requires storage");
    let contents;
    try {
      contents = await downloadUploadedContent({
        job: { uploadedFiles: toSummarise },
        storage,
        extractText,
        // RES-122. Images and scans are read here too; the reading is cached,
        // so the generation that follows doesn't pay for it again.
        callAi: (request) => callAi({
          ...request,
          anthropicApiKey: deps.anthropicApiKey,
          openaiApiKey: deps.openaiApiKey,
          safetyIdentifier: safetyIdentifierForUid(actor.uid),
          posthogProperties,
          posthogTraceId,
          posthogDistinctId: actor.uid,
        }),
        visionModel: referenceVisionModel(model),
        pdfConverter: deps.pdfConverter || null,
      });
    } catch (err) {
      logger.warn("[chatAboutResource] reference file could not be read", {
        actorUid: actor.uid,
        errorMessage: err?.message,
      });
      throw new HttpsError(
        "failed-precondition",
        err?.name === "ReferenceFileError"
          ? `${err.tutorMessage} Or remove it and try again.`
          : "A reference file couldn't be read. Remove it and try again."
      );
    }
    newSummaries = await callModel(
      {
        systemPrompt: FILE_SUMMARY_SYSTEM_PROMPT,
        userMessage: buildFileSummaryMessage(contents),
        responseSchema: FILE_SUMMARY_SCHEMA,
        maxTokens: 4000,
      },
      (parsed) => normaliseFileSummaries(parsed, toSummarise)
    );
    for (const entry of newSummaries) known.set(entry.path, entry.summary);
  }

  // RES-102. The reply comes from the resource assistant's tool loop, which
  // needs Anthropic tool use, so a chat model configured on another provider
  // falls back to the default chat model.
  const assistantModel = providerForModel(model) === "anthropic" ? model : DEFAULT_MODELS.chat;
  const createClient = deps.createAnthropicClient || createDefaultAnthropicClient;
  const created = createClient(deps.anthropicApiKey);
  const client = created.client || created;
  let reply;
  try {
    reply = await runAssistantTurn({
      client,
      model: assistantModel,
      form: payload,
      systemPrompt: buildAssistantSystemPrompt({
        form: payload,
        studentName,
        customPrompt: payload.customPrompt.trim(),
        files: payload.uploadedFiles.map((file) => ({
          name: file.name,
          summary: known.get(file.path),
        })),
        history,
      }),
      messages: buildAssistantMessages({
        customPrompt: payload.customPrompt.trim(),
        transcript: payload.messages,
      }),
      loadCoverage: deps.loadCoverage || (() => loadBankCoverage(db).catch((err) => {
        logger.warn("[chatAboutResource] bank coverage could not be loaded", { errorMessage: err?.message });
        return null;
      })),
      requestFields: posthogRequestFields(created.posthog, {
        posthogProperties,
        posthogTraceId,
        posthogDistinctId: actor.uid,
      }),
    });
  } catch (err) {
    logger.error("[chatAboutResource] assistant turn failed", {
      actorUid: actor.uid,
      model: assistantModel,
      errorMessage: err?.message,
    });
    throw new HttpsError("unavailable", "The AI couldn't reply just now. Try again.");
  } finally {
    await shutdownPostHogClient(created.posthog);
  }

  return {
    ...reply,
    fileSummaries: newSummaries.map(({ path, summary }) => ({ path, summary })),
    // What the chat could see, for the portal's "What the AI can see" panel.
    pastResources: history.map(chatHistoryEntry),
  };
}

/**
 * The generation settings a revision inherits from the resource it revises.
 *
 * RES-23 is content-only: a revision changes what the document says, never how
 * it was configured. Everything here is copied from the source job rather than
 * accepted from the client, so answer mode, marks, model and reference files
 * cannot drift as a side effect of asking for a different question.
 */
function revisionPayloadFromSourceJob(sourceJob) {
  const answerMode = answerModeForJob(sourceJob);
  const uploadedFiles = uploadedFilesForJob(sourceJob);
  const firstFile = uploadedFiles[0] || null;
  return {
    studentId: sourceJob.studentId,
    subject: sourceJob.subject,
    year: sourceJob.year,
    resourceType: sourceJob.resourceType,
    modelChoice: inferModelChoice(sourceJob),
    answerMode,
    showMarks:
      typeof sourceJob.showMarks === "boolean"
        ? sourceJob.showMarks
        : sourceJob.resourceType === "practice-paper",
    includeWorking: includesWorking(answerMode),
    customPrompt: sourceJob.customPrompt || "",
    uploadedFiles,
    uploadedFilePath: firstFile?.path || null,
    uploadedFileName: firstFile?.name || null,
  };
}

function assertJobIsRevisable(job) {
  if (job.status !== "complete") {
    throw new HttpsError(
      "failed-precondition",
      "Only a finished resource can be revised"
    );
  }
  if (typeof job.generatedJson !== "string" || !job.generatedJson.trim()) {
    throw new HttpsError(
      "failed-precondition",
      "This resource has no stored generation to revise. Regenerate it first."
    );
  }
}

/**
 * Queue a revision of an existing resource: same inputs, same reference files,
 * plus a tutor's instruction describing the one change to make.
 *
 * This creates a new job rather than mutating the original, so the resource it
 * came from stays downloadable and the pair reads as two versions of one thing.
 */
async function createResourceRevisionImpl({ payload, actor, deps }) {
  const { db, clock } = deps;
  if (!db) throw new TypeError("createResourceRevisionImpl requires db");
  if (!actor?.uid) {
    throw new TypeError("createResourceRevisionImpl requires actor.uid");
  }

  const sourceJob = await loadSourceResourceJob({
    db,
    sourceJobId: payload.sourceJobId,
    actor,
  });
  assertJobIsRevisable(sourceJob);

  const revisionPayload = revisionPayloadFromSourceJob(sourceJob);
  const [studentSnap, userSnap] = await Promise.all([
    db.collection("students").doc(revisionPayload.studentId).get(),
    db.collection("users").doc(actor.uid).get().catch((err) => {
      logger.warn("[submitResourceRevision] actor user document could not be loaded", {
        actorUid: actor.uid,
        errorMessage: err?.message,
      });
      return null;
    }),
  ]);

  if (!studentSnap.exists) {
    throw new HttpsError(
      "not-found",
      `Student not found: ${revisionPayload.studentId}`
    );
  }

  const jobRef = db.collection("resourceJobs").doc();
  const doc = buildResourceJobDoc({
    jobId: jobRef.id,
    payload: revisionPayload,
    actor,
    actorUserData: userSnap?.exists ? userSnap.data() : null,
    studentData: studentSnap.data() || {},
    clock,
    lineage: {
      rootId: lineageRootFor(sourceJob, payload.sourceJobId),
      sourceJobId: payload.sourceJobId,
      derivation: "revision",
      instruction: payload.instruction.trim(),
    },
  });

  await jobRef.set(doc);
  resourceEvent(doc, "job.queued", { generationVersion: doc.generationVersion, ...jobShape(doc) });
  return { jobId: jobRef.id };
}

const submitResourceJob = onCall(RESOURCE_CALLABLE_OPTIONS, async (request) => {
  const actor = requireResourceStaffCallable(request);
  // Every model-using entry point re-reads config/resourceModels (at most once
  // a minute per instance) so a model switch needs no deploy. Before
  // validation here, because an omitted modelChoice takes the live default.
  await refreshModelConfig(admin.firestore());
  let payload;
  try {
    payload = validateSubmitResourceJobPayload(request.data);
  } catch (err) {
    throw toHttpsError(err);
  }

  try {
    return await createResourceJobImpl({
      payload,
      actor,
      deps: { db: admin.firestore() },
    });
  } catch (err) {
    logger.error("[submitResourceJob] failed", {
      actorUid: actor.uid,
      errorMessage: err?.message,
    });
    throw toHttpsError(err);
  }
});

async function claimNextPendingJobForTutor({
  db,
  createdBy,
  clock,
  attemptIdFactory = randomUUID,
}) {
  if (!db) throw new TypeError("claimNextPendingJobForTutor requires db");
  if (!createdBy) throw new TypeError("claimNextPendingJobForTutor requires createdBy");

  return db.runTransaction(async (tx) => {
    const config = await tx.get(db.collection("config").doc("resourceQueue"));
    const policy = queuePolicy(config.data(), createdBy);
    const processingQuery = db
      .collection("resourceJobs")
      .where("createdBy", "==", createdBy)
      .where("status", "==", "processing")
      .limit(policy.maxTurns);
    const processingSnap = await tx.get(processingQuery);
    const activeTurns = processingSnap.docs.length;
    if (activeTurns >= policy.maxTurns) return null;

    const pendingQuery = db
      .collection("resourceJobs")
      .where("createdBy", "==", createdBy)
      .where("status", "==", "pending")
      .orderBy("createdAt", "asc");
    const pendingSnap = await tx.get(pendingQuery);
    if (pendingSnap.empty) return null;

    const queueTime = (doc) => {
      const data = doc.data();
      const value = data.queueTurnAt || data.createdAt;
      return value?.toMillis?.() ?? (Number(value) || 0);
    };
    const startedDate = clock ? clock() : new Date();
    const ready = pendingSnap.docs
      .filter((doc) => timestampMs(doc.data().queueNotBefore) <= startedDate.getTime())
      .sort((a, b) => queueTime(a) - queueTime(b));
    const [pendingDoc, nextDoc] = ready;
    if (!pendingDoc) return null;
    const pendingJob = pendingDoc.data() || {};
    const modelChoice = inferModelChoice(pendingJob);
    // currentModelFor carries a retired model ID (a job queued before a model
    // upgrade) over to its choice's current model.
    const requestedModel = currentModelFor(pendingJob.requestedModel) ||
      configuredModelForResourceType(pendingJob.resourceType, modelChoice);
    const activeModel = currentModelFor(pendingJob.activeModel) || requestedModel;
    const attemptedModels = Array.from(new Set([
      ...attemptedModelsForJob(pendingJob),
      activeModel,
    ]));
    const attemptId = attemptIdFactory();
    const startedAt = fromDate(startedDate);
    const leaseExpiresAt = fromDate(
      new Date(startedDate.getTime() + RESOURCE_JOB_LEASE_MS)
    );
    const patch = {
      status: "processing",
      modelChoice,
      requestedModel,
      activeModel,
      attemptedModels,
      attemptId,
      attemptCount: (Number(pendingJob.attemptCount) || 0) + (pendingJob.stageContinuation ? 0 : 1),
      stageCount: (Number(pendingJob.stageCount) || 0) + 1,
      stageContinuation: false,
      queueNotBefore: null,
      queueElapsedMs: (pendingJob.queueElapsedMs || 0) + Math.max(0, startedDate.getTime() - (timestampMs(pendingJob.queueTurnAt || pendingJob.createdAt) || startedDate.getTime())),
      leaseExpiresAt,
      startedAt,
      warnings: [],
      error: null,
      errorCode: null,
      errorDetail: null,
      cancelRequested: false,
    };
    tx.update(pendingDoc.ref, patch);
    // A single wake can see multiple jobs after a restart or flag change.
    // Schedule a separate invocation for the spare slot.
    if (nextDoc && activeTurns + 1 < policy.maxTurns) {
      tx.update(nextDoc.ref, { queueWakeId: randomUUID() });
    }

    return {
      ...pendingJob,
      ...patch,
      jobId: pendingDoc.id,
      ref: pendingDoc.ref,
      providerLimits: policy.providerLimits,
      queueCap: policy.maxTurns,
      extraTurn: activeTurns > 0,
    };
  });
}

function uploadedFilesForJob(job = {}) {
  if (Array.isArray(job.uploadedFiles) && job.uploadedFiles.length) {
    const filesByPath = new Map();
    for (const file of job.uploadedFiles) {
      if (file?.path && file?.name && !filesByPath.has(file.path)) {
        filesByPath.set(file.path, { path: file.path, name: file.name });
      }
    }
    if (filesByPath.size) return [...filesByPath.values()];
  }
  if (job.uploadedFilePath && job.uploadedFileName) {
    return [{
      path: job.uploadedFilePath,
      name: job.uploadedFileName,
    }];
  }
  return [];
}

async function downloadUploadedContent(args) {
  return resourceStage(args.job, "references", () => downloadUploadedContentLogged(args));
}

async function downloadUploadedContentLogged({ job, storage, extractText = null, callAi = null, visionModel = null, signal = null, pdfConverter = null }) {
  const uploadedFiles = uploadedFilesForJob(job);
  if (!uploadedFiles.length) { resourceEvent(job, "stage.skipped", { stageId: "references", reason: "no_uploads" }); return []; }
  if (!storage) throw new TypeError("downloadUploadedContent requires storage");
  const bucket = storage.bucket();
  // RES-122. Images and scanned pages are read by Claude; `extractText` is the
  // text-only stand-in tests and tooling inject.
  const read = extractText
    ? async (buffer, metadata) => ({ content: await extractText(buffer, metadata), warnings: [] })
    : (buffer, metadata) => readReferenceFile(buffer, metadata, {
      callAi, model: visionModel, signal, bucket,
      convertToPdf: pdfConverter ? (request) => pdfConverter.convert(request) : null,
    });

  return Promise.all(uploadedFiles.map(async (file) => {
    let buffer;
    try {
      [buffer] = await bucket.file(file.path).download();
    } catch (err) {
      err.resourceInfrastructure = "upload";
      throw err;
    }
    let result;
    try {
      result = await read(buffer, { fileName: file.name });
    } catch (err) {
      // A provider error while reading a scan stays retryable like any model
      // call; anything else is a problem with the file.
      if (!err?.provider && !err?.status && err?.name !== "ReferenceFileError") err.resourceInfrastructure = "upload";
      throw err;
    }
    if (result.kind) {
      resourceEvent(job, "references.read", { referenceKind: result.kind, referenceBytes: buffer.length, visionPages: result.visionPages || 0, warningCount: result.warnings?.length || 0 });
    }
    return {
      fileName: file.name,
      content: result.content,
      warnings: result.warnings || [],
    };
  }));
}

// RES-122. Claude reads images and scanned pages: the job's own model when it
// is a Claude model, else the vision model the layout check uses.
function referenceVisionModel(model) {
  if (model && providerForModel(model) === "anthropic") return model;
  return visualCheckModel();
}

// What couldn't be read in the reference files, for the finished job.
function referenceWarnings(uploadedContent) {
  return (Array.isArray(uploadedContent) ? uploadedContent : [])
    .flatMap((file) => file.warnings || [])
    .map(({ code, message }) => ({ code, message }));
}

function outputPathForJob(jobId, outputFileName, attemptId = null) {
  const attemptPrefix = attemptId ? `${attemptId}_` : "";
  return `resources/output/${jobId}/${attemptPrefix}${outputFileName}`;
}

// RES-94. Firestore refuses a whole write when one field is over 1 MiB. A
// failure write carrying an oversized raw response was refused, so the job was
// never marked failed and sat "processing" at 99% until its lease expired.
const MAX_STORED_JSON_BYTES = 900_000;
function storableGeneratedJson(raw) {
  if (typeof raw !== "string") return raw ?? null;
  return Buffer.byteLength(raw, "utf8") <= MAX_STORED_JSON_BYTES ? raw : null;
}

function cloneGeneratedResource(resource) {
  // Bank diagrams (RES-60) carry PNG bytes, which a plain JSON copy would turn
  // into an array of numbers.
  return cloneWithSourceImages(resource);
}

function omitDiagramReference(value, target) {
  if (!value || typeof value !== "object") return false;
  if (!Array.isArray(value) && value.diagram === target) {
    value.diagram = null;
    value.diagramRequired = false;
    return true;
  }
  const children = Array.isArray(value) ? value : Object.values(value);
  return children.some((child) => omitDiagramReference(child, target));
}

function diagramWarning(err) {
  return optionalDiagramOmittedWarning({
    label: err?.diagramLabel || "A question",
    diagramType: err?.diagramType,
    detail: errorMessage(err),
  });
}

/**
 * Builds the DOCX, omitting optional diagrams that fail and repairing maths
 * the renderer falls back on. Returns the buffer together with the exact
 * resource it was built from, which becomes the job's generatedJson.
 *
 * With `repairMath`, a build that reports maths fallbacks sends only the
 * affected fields for a bounded repair and rebuilds; fallbacks that survive
 * MATH_REPAIR_ROUNDS fail the job instead of shipping (RES-45). Without it
 * (fixtures, tooling) fallbacks are only reported as a warning.
 */
async function buildDocxWithDiagramReliability({
  resourceType,
  parsed,
  options,
  buildDocx,
  repairMath = null,
  // RES-134. Offered a question the build refuses, once, to replace it; a
  // question that cannot be replaced is left out with a warning.
  replaceQuestion = null,
  // False while a whole-document repair is still to come, which can put the
  // question right instead of removing it.
  leaveOutQuestions = true,
  onQuestionIsolated = null,
  // RES-144. Offered a failure no handler settled, before a question is left
  // out or the build fails. `onFixed` is told what it changed once the build
  // has succeeded with it.
  fixFailure = null,
  onFixed = null,
}) {
  const resource = cloneGeneratedResource(parsed);
  const shapeFixes = normaliseQuestionShape(resource, { subject: options?.subject });
  if (shapeFixes.placeholderOptions || shapeFixes.englishDiagramFlags) {
    resourceNote("document.shape_normalised", { fixedCount: (shapeFixes.placeholderOptions || 0) + (shapeFixes.englishDiagramFlags || 0), fixes: Object.entries(shapeFixes).filter(([, count]) => count).map(([name, count]) => `${name} ${count}`) });
  }
  // RES-114: notes about how the resource was made never reach the student.
  const notesRemoved = stripPipelineNotes(resource);
  if (notesRemoved.length) {
    resourceNote("document.notes_removed", { removed: notesRemoved.length });
  }
  // RES-151: a resource without marks doesn't print them in its wording either.
  if (options?.showMarks === false) {
    const marksRemoved = stripMarkAnnotations(resource);
    if (marksRemoved.length) resourceNote("document.marks_removed", { removed: marksRemoved.length });
  }
  // RES-115: a sketch question gets an empty number plane, never the answer.
  const sketchBlanked = blankSketchDiagrams(resource);
  if (sketchBlanked.length) resourceNote("diagrams.sketch_blanked", { diagramCount: sketchBlanked.length, questions: sketchBlanked.slice(0, 20).map(String) });
  const warnings = [];
  // RES-129. The last line of defence: the diagram pass has already settled
  // these, so anything still marked as needing a diagram it does not have is
  // released here with a warning rather than refused by validation.
  for (const missing of releaseMissingRequiredDiagrams(resource)) {
    warnings.push(optionalDiagramOmittedWarning(missing));
    resourceNote("diagrams.required_released", { diagramLabel: missing.label, reason: "required_without_diagram_at_build" }, "warn");
  }
  let mathRepairRounds = 0;
  let mathFieldsRepaired = 0;
  const isolation = isolationState();
  const replaced = [];
  let fixRounds = 0;
  const fixHistory = [];
  const fixedBy = [];

  while (true) {
    // Fresh per attempt: a retry after omitting a diagram rebuilds everything.
    const mathIssues = [];
    try {
      const buffer = await buildDocx(resourceType, resource, { ...options, mathIssues });
      if (mathIssues.length && repairMath) {
        if (mathRepairRounds < MATH_REPAIR_ROUNDS) {
          mathRepairRounds += 1;
          const changed = await repairMath({ resource, issues: mathIssues, round: mathRepairRounds });
          if (changed) {
            mathFieldsRepaired += changed;
            continue;
          }
        }
        throw unresolvedMathError(mathIssues, resource);
      }
      if (mathIssues.length) warnings.push(mathFallbackWarning(mathIssues));
      if (mathFieldsRepaired) {
        resourceNote("math.repaired", { repairRound: mathRepairRounds, fixedCount: mathFieldsRepaired });
      }
      for (const outcome of fixedBy) onFixed?.(outcome);
      return { buffer, warnings, resource, replaced };
    } catch (err) {
      if (!isDiagramRenderError(err)) {
        // RES-134. One question the build refuses is replaced or left out,
        // and the build goes again; anything else fails with its own code.
        // RES-144. With the general repair behind it, leaving the question
        // out waits until that repair has had its rounds.
        let isolated = await isolateFailedQuestion({ resource, err, replace: replaceQuestion, allowDrop: leaveOutQuestions && !fixFailure, state: isolation });
        if (!isolated && fixFailure && fixRounds < FIXER_ROUNDS && canFix(err)) {
          fixRounds += 1;
          let fixed = null;
          try {
            fixed = await fixFailure({ resource, err, round: fixRounds, history: fixHistory, allowLeaveOut: leaveOutQuestions });
          } catch (fixError) {
            // The repair is a second chance, not a new way to fail: a stop
            // signal goes on, anything else leaves the first failure standing.
            if (isCancellationError(fixError) || fixError?.resourceControl || fixError?.name === "AbortError") throw fixError;
            resourceNote("document.fix_unavailable", { repairRound: fixRounds, ...failureFields(fixError), errorCode: fixError?.code || fixError?.name || "FIX_FAILED" }, "warn");
          }
          if (fixed?.changed) {
            fixedBy.push(fixed);
            replaced.push(...fixed.replaced);
            warnings.push(...fixed.warnings);
            // Changed text gets the maths repair afresh.
            if (err.code === "RESOURCE_MATH_UNRESOLVED") mathRepairRounds = 0;
            continue;
          }
        }
        if (!isolated && fixFailure) {
          isolated = await isolateFailedQuestion({ resource, err, replace: replaceQuestion, allowDrop: leaveOutQuestions, state: isolation });
        }
        if (!isolated) throw err;
        if (isolated.replaced) replaced.push(isolated.replaced);
        if (isolated.warning) warnings.push(isolated.warning);
        onQuestionIsolated?.(isolated);
        // A question written afresh gets the maths repair afresh.
        if (err.code === "RESOURCE_MATH_UNRESOLVED") mathRepairRounds = 0;
        continue;
      }
      // RES-129. A required diagram that will not draw is left out with a
      // warning, as an optional one always was. Every diagram was drawn once
      // by the repair pass, so this is rare; it must still never cost the
      // tutor the whole resource.
      if (!omitDiagramReference(resource, err.diagramSpec)) {
        throw new Error(
          `The diagram for ${err.diagramLabel || "a question"} failed, but could not be omitted safely`
        );
      }
      resourceNote("diagrams.omitted_at_build", { diagramLabel: err.diagramLabel || undefined, diagramType: err.diagramType || undefined, required: err.diagramRequired !== false, ...failureFields(err) }, err.diagramRequired !== false ? "warn" : "info");
      warnings.push(diagramWarning(err));
      if (warnings.length >= 50) {
        throw new Error("Too many diagram failures to build this resource safely");
      }
    }
  }
}

// RES-140. A resource written in one model call holds about three hours of
// work. Asked for more, the call ran to the six-minute stage limit on both
// models and the job failed 18 minutes later with nothing saved. The tutor is
// told straight away instead. Worksheets, practice papers and mixed reviews
// are written in batches and have no such limit.
// RES-145. Nor do the types written in sections (Custom, topic booklet, study
// guide, diagnostic test). An essay scaffold is one essay and an annotation
// task one passage, so there is nothing to write in sections: they keep the
// limit, which now also reads an amount given in weeks, days or sessions.
function assertOneCallWorkload(job) {
  if (usesPlannedGeneration(job) || job.resourceType === "worksheet" || canWriteInSections(job)) return;
  const amount = longWorkRequested(job.customPrompt || "");
  if (!amount) return;
  const limit = ONE_CALL_MAX_WORK_MINUTES / 60;
  const longer = job.generationVersion === 1 ? "a Custom resource, Topic booklet, Mixed review, Worksheet or Practice paper" : "a Mixed review, Worksheet or Practice paper";
  throw controlError("RESOURCE_SIZE_LIMIT", `This asks for about ${amount} of work, more than this resource type can hold in one resource (about ${limit} hours). Ask for up to ${limit} hours here, or use ${longer} for a longer booklet.`);
}

/**
 * Pull search topics out of a generated resource for the suggestion system.
 * Handles both schema shapes: `topics: string[]` (practice-paper, study-guide,
 * diagnostic-test, mixed-review, annotation-task, essay-scaffold) and
 * `topic: string` (worksheet, topic-booklet, custom). All values are normalised
 * through the canonical taxonomy so the same concept stores the same string.
 */
function extractJobTopics(parsed) {
  if (Array.isArray(parsed?.topics)) {
    const topics = normaliseTopics(parsed.topics);
    if (topics.length) return topics;
  }
  if (typeof parsed?.topic === "string") {
    return normaliseTopics([parsed.topic]);
  }
  return [];
}

async function saveGeneratedResource(args) {
  return resourceStage(args.job, "document.build_upload", () => saveGeneratedResourceLogged(args));
}

async function saveGeneratedResourceLogged({ job, parsed, storage, buildDocx, clock, model, callAi, signal, pdfConverter = null, reviewWarnings = [], reviewStatus = "passed", contentReview = null, leaveOutQuestions = usesPlannedGeneration(job), enableFixer = true, editorMode = "off" }) {
  const answerMode = answerModeForJob(job);
  // The tutor's selection is the subject. A model's "English Advanced" read as
  // not-English here and failed the finished paper at the last step.
  if (job.subject && parsed && typeof parsed === "object") parsed.subject = job.subject;
  let outputFileName = buildOutputFileName({
    resourceType: job.resourceType,
    title: parsed.title,
    studentName: job.studentName,
    year: job.year,
    subject: job.subject,
    date: clock ? clock() : new Date(),
  });
  // Warnings are for the tutor, in the portal (job.warnings and reviewStatus).
  // The document itself stays clean, ready to hand to a student.
  let built;
  let mathRepairUsed = false;
  // RES-73. Unplanned resources learn their question count only here; history
  // needs it either way. Then the display moves on to the last step.
  if (!job.progressTracker?.questionCount) noteProgress(job, { questionCount: countResourceQuestions(parsed) });
  await job.progressTracker?.markPhase?.("finish", "Building the PDF");
  try {
    // A revision or repair reads generatedJson back without the bank diagrams'
    // bytes (RES-60); fetch them before the build needs them.
    await loadSourceImages(parsed, storage.bucket());
  } catch (err) {
    err.resourceInfrastructure = "storage";
    throw err;
  }
  const repairMath = callAi
    ? ({ resource, issues, round }) => { mathRepairUsed = true; return resourceStage(job, "math.repair", () => repairMathFallbacks({
      resource,
      issues,
      round,
      callAi,
      model,
      signal,
      resolveQuestion,
      parseQuestionRef,
      attempt: Number(job.attemptCount) || 1,
    })); }
    : null;
  // RES-134. One question the build refuses is replaced by a new one on the
  // same skill (maths, when a model is available), or left out with a warning.
  // Kept across the rebuilds below, which start from the settled resource and
  // so would not report it again.
  const isolated = { replaced: [], warnings: [] };
  const onQuestionIsolated = (outcome) => {
    if (outcome.replaced) isolated.replaced.push(outcome.replaced);
    if (outcome.warning) isolated.warnings.push(outcome.warning);
    resourceEvent(job, "document.question_isolated", { stageId: "document.build", questionLabel: outcome.label, ...outcome.fields, recoveryDecision: outcome.action }, "warn");
  };
  const replaceQuestion = callAi && job.subject === "maths"
    ? async ({ resource, question, label, fields }) => {
      const outcome = await replaceQuestions({
        job, parsed: resource, callAi, model, effort: RESOURCE_VERIFY_EFFORT, signal, logger,
        targets: [{ owner: question, label, why: "build", detail: [fields.errorCode, fields.reason].filter(Boolean).join(": ") }],
      });
      return outcome.replaced[0] || null;
    }
    : null;
  // RES-144. A failure no handler settles goes to the general repair, at the
  // build and at the print check. What it changed is kept with the isolated
  // questions, for the same reason: a rebuild would not report it again.
  const fixWith = (stageId, args) => resourceStage(job, stageId, async () => {
    const outcome = await fixResource({ ...args, job, callAi, model, signal, attempt: Number(job.attemptCount) || 1, replaceQuestion, parseQuestionRef });
    resourceEvent(job, "document.auto_fix", {
      repairRound: args.round, errorCode: args.notes ? NOTES_CODE : args.err ? failureFields(args.err).errorCode : "RESOURCE_PRINT_CHECK_FAILED",
      fixes: outcome.counts.fixes, replacedCount: outcome.counts.replacedCount, droppedCount: outcome.counts.droppedCount, diagramCount: outcome.counts.diagramCount,
      outcome: outcome.changed ? "changed" : "unchanged", recoveryDecision: args.notes ? "editor_fix" : "auto_fix",
    }, args.notes ? "info" : "warn");
    return outcome;
  });
  const fixerOn = Boolean(callAi) && enableFixer !== false;
  const fixFailure = fixerOn ? (args) => fixWith("document.fix", args) : null;
  const fixPrint = fixerOn ? (args) => fixWith("print.fix", { ...args, allowLeaveOut: leaveOutQuestions }) : null;
  const onFixed = (outcome) => {
    isolated.replaced.push(...outcome.replaced);
    isolated.warnings.push(...outcome.warnings);
  };
  // The same build again, for the visual check's fixes (RES-49).
  let rebuild = (resource) => buildDocxWithDiagramReliability({
    resourceType: job.resourceType,
    parsed: resource,
    buildDocx,
    repairMath,
    replaceQuestion,
    fixFailure,
    onFixed,
    // A planned resource has no whole-document repair behind it (it would
    // bypass the plan's scope), so its build is the last chance; so is the
    // build of that repair itself. Otherwise the repair gets the question first.
    leaveOutQuestions,
    onQuestionIsolated,
    options: {
      studentName: job.studentName,
      subject: job.subject,
      year: job.year,
      answerMode,
      showMarks: typeof job.showMarks === "boolean"
        ? job.showMarks
        : job.resourceType === "practice-paper",
    },
  });
  try {
    built = await resourceStage(job, "document.build", () => rebuild(parsed));
  } catch (err) {
    if (usesPlannedGeneration(job) && canKeepDraftAfterReview(err)) {
      reviewStatus = "draft";
      reviewWarnings.push(unavailableReviewWarning());
      resourceEvent(job, "document.draft_retained", { outcome: "draft", errorCode: err?.code || "REVIEW_FAILED", recoveryDecision: "keep_draft" }, "warn");
      // No further model call. The normal builder still validates question and
      // answer structure; unresolved notation is shown with its fallback warning.
      rebuild = (resource) => buildDocxWithDiagramReliability({
        resourceType: job.resourceType, parsed: resource, buildDocx, repairMath: null, leaveOutQuestions, onQuestionIsolated,
        options: { studentName: job.studentName, subject: job.subject, year: job.year,
          answerMode, showMarks: job.showMarks },
      });
      built = await resourceStage(job, "document.build_draft", () => rebuild(parsed));
    } else {
      if (!isDiagramRenderError(err) && err?.name !== "ResourceValidationError" && !err?.resourceControl &&
          !err?.modelFailure && !isCancellationError(err)) err.resourceInfrastructure = "docx";
      throw err;
    }
  }
  if (!mathRepairUsed) resourceEvent(job, "stage.skipped", { stageId: "math.repair", reason: callAi ? "no_notation_fallbacks" : "repair_disabled" });
  if (reviewStatus === "draft") outputFileName = `Draft_${outputFileName}`;
  // RES-49, RES-128. Print the pages and check them before the tutor does.
  // The PDF that passed is the booklet the tutor downloads and prints.
  // RES-128. Text that printed as code goes back for a rewrite, found from
  // the printed characters or the question the fault names.
  const repairPrint = callAi
    ? ({ resource, faults, round }) => resourceStage(job, "print.repair", () => repairPrintFaults({
      resource,
      faults,
      round,
      callAi,
      model,
      signal,
      attempt: Number(job.attemptCount) || 1,
      resolveQuestion,
      parseQuestionRef,
    }))
    : null;
  // RES-158. The booklet editor reads the PDF that passed the page check and
  // has what it finds put right. A tutor's own revision is read but not
  // repaired: they asked for one change, and nothing else may move.
  const editorModel = bookletEditorModel();
  const editor = callAi && storage && editorModel && EDITOR_MODES.includes(editorMode) && editorMode !== "off"
    ? {
      repair: editorMode === "repair" && !String(job.revisionInstruction || "").trim(),
      store: editorStore({ bucket: storage.bucket(), jobId: job.jobId }),
      read: (pdf, resource) => readBooklet({ pdfBuffer: pdf, job, callAi, model: editorModel, signal, sameAs: resource ? contentKey(resource, job) : null }),
      // A drawn diagram the editor faults is drawn again, and looked at
      // beside its question, before anything else is tried: the general
      // repair cannot see a diagram and can only leave one out. What the
      // redraw cannot better goes to that repair with the other notes.
      fix: (args) => repairNotes({
        args,
        fix: (rest) => fixWith("editor.fix", rest),
        redraw: ({ resource, notes, round }) => resourceStage(job, "editor.redraw", async () => {
          // Side by side and optional: one worker sees a redraw through.
          const beside = (request) => callAi({ ...request, bestEffort: true, concurrent: true, progressPhase: "finish" });
          const result = await redrawDiagrams({
            job, parsed: resource, notes, callAi: beside, model, signal,
            look: ({ png, question, marks }) => lookAtDiagram({ job, png, question, marks, callAi, model: editorModel, signal }),
          });
          resourceEvent(job, "editor.redraw", { repairRound: round, diagramCount: notes.length, fixedCount: result.redrawn.length, outcome: result.changed ? "changed" : "unchanged" });
          return result;
        }),
      }),
      // What a rebuild told the tutor is forgotten when its booklet is discarded.
      mark: () => {
        const replaced = isolated.replaced.length;
        const warned = isolated.warnings.length;
        return () => { isolated.replaced.length = replaced; isolated.warnings.length = warned; };
      },
    }
    : null;
  const visual = await runVisualCheck({
    job,
    built,
    fileName: outputFileName,
    pdfConverter,
    callAi,
    signal,
    rebuild,
    repairPrint,
    fixPrint,
    onFixed,
    editor,
    printEngine: pdfConverter?.printEngine || PRINT_ENGINES.CHROMIUM,
    // A retained draft makes no further model call and is delivered marked
    // as a draft, with its faults listed.
    draft: reviewStatus === "draft",
  });
  const { buffer: docxBuffer, warnings, resource: builtResource } = visual.built;
  warnings.push(...visual.warnings);
  const outputPath = outputPathForJob(job.jobId, outputFileName, job.attemptId);

  try {
    await resourceStage(job, "document.upload", () => storage.bucket().file(outputPath).save(docxBuffer, {
      metadata: { contentType: DOCX_CONTENT_TYPE },
      resumable: false,
    }));
  } catch (err) {
    err.resourceInfrastructure = "storage";
    throw err;
  }

  // The visual check (RES-49) already converted the final DOCX, so that PDF is
  // stored as the preview. Without one (no converter, a failed conversion) the
  // preview is produced afterwards by generateResourcePreview() once the job is
  // complete, as before. The path is attempt-specific, and previewPath is null
  // when there is no PDF, so a regenerated job never keeps a stale preview.
  let previewPath = null;
  if (visual.pdf) {
    const pdfPath = outputPath.replace(/\.docx$/i, ".pdf");
    try {
      await resourceStage(job, "preview.upload", () => storage.bucket().file(pdfPath).save(visual.pdf, {
        metadata: { contentType: PDF_CONTENT_TYPE },
        resumable: false,
      }));
      previewPath = pdfPath;
    } catch (err) {
      resourceEvent(job, "preview.upload_failed", { ...failureFields(err), recoveryDecision: "convert_later" }, "warn");
      logger.warn("[saveGeneratedResource] preview upload failed; the trigger will convert later", { jobId: job.jobId, errorMessage: err?.message });
    }
  }

  // model is echoed back and persisted onto the job doc alongside these
  // fields (see the completion patch in runQueueForTutor). The job's stored
  // `model` reflects what was requested at creation time, which drifts from
  // reality the moment RESOURCE_LLM_MODEL changes or a job is retried after an
  // upgrade — modelForResourceJob() deliberately prefers the current
  // configuration over that stale value. Persisting the model actually used
  // here keeps the audit trail (and ResourceJobDetailsModal, which reads this
  // field) honest about which model produced a given output.
  return {
    outputPath,
    outputFileName,
    previewPath,
    ...(visual.summary ? { visualCheck: visual.summary } : {}),
    // The exact JSON the DOCX was built from: after answer verification,
    // omitted diagrams and maths repairs. Revisions and repairs re-read it,
    // so it must match what the tutor downloaded.
    generatedJson: storableGeneratedJson(JSON.stringify(builtResource, withoutSourceImageBytes)),
    extractedTopics: extractJobTopics(parsed),
    warnings: mergeWarnings([...reviewWarnings, ...warnings], isolated.warnings),
    ...(isolated.replaced.length ? { replacedQuestions: isolated.replaced } : {}),
    ...(usesPlannedGeneration(job) || reviewWarnings.length || reviewStatus !== "passed" ? { reviewStatus: reviewStatus === "draft" ? "draft" : reviewWarnings.length ? "warnings" : "passed", contentReview } : {}),
    model,
  };
}

/**
 * RES-49, RES-128. Print the built document to PDF, check the pages (a plain
 * scan for code, and Claude's look at the layout), apply the fixes that can
 * be placed, rebuild, print and check again, for up to three rounds.
 *
 * Returns { built, pdf, warnings, summary }: `built` is the build to deliver,
 * `pdf` the print of exactly that build (null only when no converter is
 * configured), `warnings` the faults left for the tutor.
 *
 * Two things stop the resource instead of delivering it: no PDF could be
 * made (RESOURCE_PRINT_UNAVAILABLE), or the final pages still print code the
 * plain scan can see (RESOURCE_PRINT_CHECK_FAILED). Both keep the content, so
 * Retry starts from the build. A model that is unavailable never stops it.
 */
/** Earlier warnings followed by later ones, without repeating one already given. */
function mergeWarnings(earlier = [], later = []) {
  const key = (warning) => `${warning?.code || ""}|${warning?.message || ""}`;
  const seen = new Set();
  return [...(earlier || []), ...(later || [])].filter((warning) => {
    if (!warning || seen.has(key(warning))) return false;
    seen.add(key(warning));
    return true;
  });
}

/**
 * RES-158. The booklet editor's turn, on the booklet that passed the page
 * check. Returns that booklet or a repaired one that read better, with the
 * tutor's warnings and the record for the job. Nothing here can fail a
 * booklet: a read that does not come back delivers it as it was.
 */
async function runBookletEditor({ job, editor, start, rebuild, convert, check, mustPropagate, onFixed }) {
  const started = Date.now();
  const unchanged = (outcome, reason) => {
    resourceEvent(job, "editor.completed", { outcome, reason, durationMs: Date.now() - started }, outcome === "unavailable" ? "warn" : "info");
    return { ...start, warnings: [], summary: editorSummary({ outcome, reason, durationMs: Date.now() - started }) };
  };
  // A job is carried across workers and each one comes through here again.
  const starts = (Number((await editor.store.load("starts"))?.count) || 0) + 1;
  if (starts > MAX_EDITOR_STARTS) return unchanged("skipped", "too_many_starts");
  await editor.store.save("starts", { count: starts });
  // Filed under the booklet's content, so a step is done once however many
  // workers reach it.
  const remembered = async (kind, resource, make) => {
    const name = `${kind}-${contentKey(resource, job)}`;
    const saved = await editor.store.load(name);
    if (Array.isArray(saved?.value)) return saved.value;
    const value = await make();
    await editor.store.save(name, { value });
    return value;
  };
  // An optional stage that ran out its time is a failed read, not a failed job.
  const stops = (err) => mustPropagate(err) && err?.code !== "RESOURCE_STAGE_TIMEOUT";
  let edited;
  try {
    edited = await editBooklet({
      start,
      repair: editor.repair,
      read: (document, resource) => remembered("read", resource, () => resourceStage(job, "editor.read", () => editor.read(document, resource))),
      fix: editor.fix,
      rebuild: (resource) => resourceStage(job, "editor.rebuild", () => rebuild(resource)),
      print: convert,
      checkPages: async (document, resource) => {
        const faults = await remembered("pages", resource, () => check(document, resource));
        return { faults, blocking: blockingFaults(faults).length > 0 };
      },
      clone: cloneGeneratedResource,
      // As the page check's repairs do: only a warning the rebuild cannot
      // raise again is carried over.
      carry: (before, after) => ({ ...after, warnings: mergeWarnings((before.warnings || []).filter((warning) => warning?.code === "OPTIONAL_DIAGRAM_OMITTED"), after.warnings) }),
      mark: editor.mark,
      mustPropagate: stops,
      onEvent: (name, fields) => resourceEvent(job, name, fields),
    });
  } catch (err) {
    if (stops(err)) throw err;
    return unchanged("unavailable", String(err?.code || "EDITOR_READ_FAILED").slice(0, 60));
  }
  // The repaired booklet is the one delivered, so what the repairs replaced
  // or left out is now the tutor's to know.
  for (const fixed of edited.fixes) onFixed?.(fixed);
  const majorsLeft = edited.findings.filter((finding) => finding.severity === "major").length;
  const outcome = edited.kept ? (edited.findings.length ? "revised_with_notes" : "revised") : !edited.first.length ? "clean" : majorsLeft ? "notes" : "minor_notes";
  const summary = editorSummary({
    outcome, first: edited.first, last: edited.findings, rounds: edited.rounds, kept: edited.kept, discarded: edited.discarded,
    reason: edited.reason, durationMs: Date.now() - started,
  });
  resourceEvent(job, "editor.completed", {
    outcome, issueCount: edited.first.length, warningCount: edited.findings.length, fixedCount: edited.kept, repairRound: edited.rounds,
    reason: edited.reason || undefined, durationMs: summary.durationMs,
  });
  return { built: edited.built, pdf: edited.pdf, faults: edited.faults, warnings: editorWarnings({ findings: edited.findings, revised: edited.revised }), summary };
}

async function runVisualCheck(args) {
  return resourceStage(args.job, "visual.check", () => runVisualCheckLogged(args), {}, (result) => result.summary?.outcome || "skipped");
}

// How many times the pages are repaired, rebuilt and checked again.
const PRINT_REPAIR_ROUNDS = 3;

async function runVisualCheckLogged({ job, built: firstBuilt, fileName, pdfConverter, callAi, signal, rebuild, repairPrint = null, fixPrint = null, onFixed = null, readPages = pdfPageTexts, printEngine = PRINT_ENGINES.CHROMIUM, draft = false, editor = null }) {
  // Replaced by the layout pass's rebuild when that saves a page (RES-40).
  let built = firstBuilt;
  const unchanged = (pdf = null, summary = null) => ({ built, pdf, warnings: [], summary });
  const mustPropagate = (err) => isCancellationError(err) || err?.resourceControl;
  if (!pdfConverter) {
    resourceEvent(job, "stage.skipped", { stageId: "visual.check", reason: "converter_unconfigured" });
    return unchanged();
  }

  const started = Date.now();
  const print = { engine: null, fallbackReason: null };
  // RES-128. The page is typeset by Chromium with MathJax maths, or, when
  // that path cannot handle the document, by LibreOffice.
  const convert = async (buffer) => {
    try {
      const printed = await printResourcePdf({
        docxBuffer: buffer,
        fileName,
        converter: pdfConverter,
        engine: printEngine,
        readPages,
        // The reason is a code. The detail may quote the document, so it is
        // not logged.
        onFallback: ({ reason }) => resourceEvent(job, "print.fallback", { reason }, "warn"),
      });
      print.engine = printed.engine;
      print.fallbackReason = printed.fallbackReason;
      return printed.pdf;
    } catch (err) {
      if (mustPropagate(err)) throw err;
      resourceEvent(job, "visual.convert_failed", { errorCode: err?.code || "PREVIEW_CONVERSION" }, "warn");
      return null;
    }
  };

  let pdf = await convert(built.buffer);
  // The PDF is the booklet. Without one there is nothing to check or print,
  // so the job stops here with its content kept, and Retry makes the PDF again.
  if (!pdf) {
    throw controlError(
      "RESOURCE_PRINT_UNAVAILABLE",
      "The booklet was written, but its PDF could not be made just now. Press Retry: the content is kept and only the PDF is made again."
    );
  }

  // RES-40. A page left with a few lines before a new section: let the section
  // follow on. Measured on the converted pages, no model call. Any failure
  // keeps the first build.
  try {
    const joined = await joinShortSections({
      built,
      pdf,
      clone: cloneGeneratedResource,
      convert,
      rebuild: (resource) => resourceStage(job, "layout.rebuild", () => rebuild(resource)),
      readPages,
    });
    if (joined.joined.length) {
      // Same content, laid out again: everything the first build warned about
      // still holds, and the rebuild won't say it twice. A diagram the first
      // build left out is already gone from the resource the rebuild starts
      // from, so its warning would otherwise be lost.
      built = { ...joined.built, warnings: mergeWarnings(built.warnings, joined.built.warnings) };
      pdf = joined.pdf;
      resourceEvent(job, "layout.sections_joined", { fixedCount: joined.joined.length, pagesSaved: joined.pagesSaved });
    }
  } catch (err) {
    if (mustPropagate(err)) throw err;
    resourceEvent(job, "layout.join_failed", { errorCode: err?.code || "LAYOUT_PASS_FAILED" }, "warn");
  }

  const lookAvailable = typeof callAi === "function" && Boolean(visualCheckModel());
  let looked = false;
  // Both checks of one PDF: the plain scan, which needs nothing but the
  // pages, and the model's look. Either may be unavailable; the other stands.
  const check = async (document, resource) => {
    let scanned = [];
    try {
      // A verified source text is printed word for word. Characters in it
      // that look like code are the author's, not a leak.
      scanned = scanRawMarkup(await readPages(document), { maths: !isEnglishSubject(job.subject) })
        .filter((fault) => !printedFromSourceText(resource, fault));
    } catch (err) {
      if (mustPropagate(err)) throw err;
      resourceEvent(job, "print.scan_failed", { errorCode: err?.code || "PRINT_SCAN_FAILED" }, "warn");
    }
    let seen = [];
    if (lookAvailable) {
      try {
        // RES-161. Saved under what was printed, not the file: a later
        // worker prints the booklet again, and the same pages come back as
        // different bytes.
        seen = await findLayoutFaults({ pdfBuffer: document, job, callAi, signal, sameAs: resource ? `${contentKey(resource, job)}:${print.engine || ""}` : null });
        looked = true;
      } catch (err) {
        if (mustPropagate(err)) throw err;
        resourceEvent(job, "visual.check_failed", { errorCode: err?.code || "VISUAL_CHECK_FAILED" }, "warn");
      }
    }
    return mergeFaults(scanned, seen);
  };

  let faults = await check(pdf, built.resource);
  // What the first check found, kept on the job: the record of every fault
  // caught, and what the daily print check replays (print/printHealth.js).
  const found = faults.slice(0, 12).map((fault) => ({
    page: fault.page || null,
    kind: fault.kind,
    question: fault.question || "",
    ...(fault.excerpt ? { excerpt: String(fault.excerpt).slice(0, 90) } : {}),
    ...(fault.confirmed ? { scan: true } : {}),
  }));
  const kinds = new Set(faults.map((fault) => fault.kind));
  const seenKeys = new Set(faults.map(faultKey));
  let delivered = built;
  let rounds = 0;
  // Repair, rebuild, print and check again. A round that changes nothing ends
  // the loop: asking the same question of the same pages gains nothing.
  // RES-144. Code still on the page that the placed repairs could not move
  // goes to the general repair, which may take rounds of its own.
  let fixRounds = 0;
  const fixHistory = [];
  const canFixMore = () => Boolean(fixPrint) && fixRounds < FIXER_ROUNDS && blockingFaults(faults).length > 0;
  while (faults.length && !draft && (rounds < PRINT_REPAIR_ROUNDS || canFixMore())) {
    const working = cloneGeneratedResource(delivered.resource);
    let changed = 0;
    if (rounds < PRINT_REPAIR_ROUNDS) {
      const plan = planLayoutFixes({ resource: working, faults, subject: job.subject, responseLineCount });
      changed = plan.applied.length;
      if (plan.markupFaults.length && repairPrint) {
        try {
          changed += await repairPrint({ resource: working, faults: plan.markupFaults, round: rounds + 1 });
        } catch (err) {
          if (mustPropagate(err)) throw err;
          resourceEvent(job, "print.repair_failed", { errorCode: err?.code || "PRINT_REPAIR_FAILED" }, "warn");
        }
      }
    }
    let fixed = null;
    if (!changed && canFixMore()) {
      fixRounds += 1;
      try {
        fixed = await fixPrint({ resource: working, faults: blockingFaults(faults), round: fixRounds, history: fixHistory });
        changed += fixed.changed;
      } catch (err) {
        if (mustPropagate(err)) throw err;
        resourceEvent(job, "print.repair_failed", { errorCode: err?.code || "PRINT_FIX_FAILED" }, "warn");
      }
    }
    if (!changed) break;
    let rebuilt;
    let rebuiltPdf;
    try {
      rebuilt = await resourceStage(job, "visual.rebuild", () => rebuild(working));
      rebuiltPdf = await convert(rebuilt.buffer);
    } catch (err) {
      if (mustPropagate(err)) throw err;
      resourceEvent(job, "visual.rebuild_failed", { errorCode: err?.code || "VISUAL_REBUILD_FAILED" }, "warn");
      break;
    }
    if (!rebuiltPdf) break;
    // The repaired booklet printed, so what the repair changed is now the tutor's to know.
    if (fixed?.changed) onFixed?.(fixed);
    rounds += 1;
    // The fixes change the content, so only warnings the rebuild cannot
    // raise again are carried over: a diagram left out of an earlier build.
    delivered = { ...rebuilt, warnings: mergeWarnings((delivered.warnings || []).filter((warning) => warning?.code === "OPTIONAL_DIAGRAM_OMITTED"), rebuilt.warnings) };
    pdf = rebuiltPdf;
    faults = await check(pdf, delivered.resource);
    faults.forEach((fault) => { kinds.add(fault.kind); seenKeys.add(faultKey(fault)); });
    resourceEvent(job, "print.repair_round", { repairRound: rounds, issueCount: faults.length, printEngine: print.engine });
  }

  const blocking = draft ? [] : blockingFaults(faults);
  const summary = {
    outcome: blocking.length ? "held_back" : faults.length ? "warnings" : rounds ? "fixed" : "passed",
    faults: seenKeys.size,
    fixed: Math.max(0, seenKeys.size - faults.length),
    warned: faults.length,
    ...(kinds.size ? { kinds: [...kinds] } : {}),
    rounds,
    engine: print.engine,
    ...(print.fallbackReason ? { fallbackReason: print.fallbackReason } : {}),
    looked,
    ...(found.length ? { found } : {}),
    durationMs: Date.now() - started,
  };
  resourceEvent(job, "visual.check_completed", {
    outcome: summary.outcome, issueCount: summary.faults, fixedCount: summary.fixed, warningCount: summary.warned,
    repairRound: rounds, printEngine: print.engine, reason: print.fallbackReason || undefined, pagesLooked: looked, durationMs: summary.durationMs,
  }, blocking.length ? "warn" : "info");
  if (blocking.length) {
    const err = printCheckError(blocking);
    err.printSummary = summary;
    throw err;
  }
  if (editor && !draft) {
    const edited = await runBookletEditor({ job, editor, start: { built: delivered, pdf, faults }, rebuild, convert, check, mustPropagate, onFixed });
    summary.editor = edited.summary;
    summary.durationMs = Date.now() - started;
    return { built: edited.built, pdf: edited.pdf, warnings: [...layoutWarnings(edited.faults), ...edited.warnings], summary };
  }
  return { built: delivered, pdf, warnings: layoutWarnings(faults), summary };
}

/**
 * Build the preview PDF for an already-complete job and attach it.
 *
 * Runs outside the generation budget, so a slow or unavailable converter costs
 * the tutor nothing — the DOCX is already downloadable by the time this starts.
 * Best-effort throughout: every failure path leaves the job complete and simply
 * without a preview, which is the same outcome as before this was split out.
 *
 * Returns the preview path, or null when no preview was attached.
 */
async function generateResourcePreview(args) {
  return resourceStage(args.job, "preview", () => generateResourcePreviewLogged(args), {}, (result) => result ? "complete" : "unavailable");
}

async function generateResourcePreviewLogged({ job, db, storage, pdfConverter }) {
  if (!db) throw new TypeError("generateResourcePreview requires db");
  if (!storage) throw new TypeError("generateResourcePreview requires storage");
  // No converter configured (RESOURCE_PDF_PREVIEW_URL unset) — previews are off.
  if (!pdfConverter) { resourceEvent(job, "stage.skipped", { stageId: "preview", reason: "converter_unconfigured" }); return null; }
  if (!job?.jobId || !job.outputPath) { resourceEvent(job, "stage.skipped", { stageId: "preview", reason: "no_ready_output" }); return null; }

  const outputPath = job.outputPath;
  const pdfPath = outputPath.replace(/\.docx$/i, ".pdf");

  let pdfBuffer;
  try {
    const [docxBuffer] = await storage.bucket().file(outputPath).download();
    // The same print path as a new booklet (RES-128), for a job finished
    // before it had one or on a deployment with no converter at the time.
    ({ pdf: pdfBuffer } = await printResourcePdf({
      docxBuffer,
      fileName: job.outputFileName,
      converter: pdfConverter,
      engine: pdfConverter.printEngine || PRINT_ENGINES.CHROMIUM,
      readPages: pdfPageTexts,
      onFallback: ({ reason }) => resourceEvent(job, "print.fallback", { reason }, "warn"),
    }));
    await storage.bucket().file(pdfPath).save(pdfBuffer, {
      metadata: { contentType: PDF_CONTENT_TYPE },
      resumable: false,
    });
  } catch (err) {
    resourceEvent(job, "preview.failed", { errorCode: err?.code || "PREVIEW_CONVERSION" }, "warn");
    logger.warn("[generateResourcePreview] PDF preview conversion failed", {
      jobId: job.jobId,
      errorMessage: err?.message,
    });
    return null;
  }

  // The job may have been retried or deleted while we were converting. Only
  // attach the preview if it still belongs to the output we just converted,
  // otherwise we would point a fresh job at a superseded attempt's PDF.
  //
  // A transaction failure here (not "the job moved on", an actual throw — a
  // transient Firestore error) is caught rather than left to propagate: the
  // trigger fires only on the transition into complete, so once that has
  // already happened there is no later update that would ever retry this, and
  // an uncaught throw here would leave the just-uploaded PDF orphaned in
  // storage forever. Treat it the same as a conversion failure — clean up and
  // report no preview.
  const jobRef = db.collection("resourceJobs").doc(job.jobId);
  let attached = false;
  try {
    attached = await db.runTransaction(async (tx) => {
      const snap = await tx.get(jobRef);
      if (!snap.exists) return false;
      const current = snap.data() || {};
      if (current.status !== "complete" || current.outputPath !== outputPath) {
        return false;
      }
      tx.update(jobRef, { previewPath: pdfPath });
      return true;
    });
  } catch (err) {
    resourceEvent(job, "preview.attach_failed", failureFields(err), "warn");
    logger.warn("[generateResourcePreview] failed to attach preview", {
      jobId: job.jobId,
      errorMessage: err?.message,
    });
  }

  resourceEvent(job, attached ? "preview.completed" : "preview.discarded", { outcome: attached ? "complete" : "superseded" });
  if (!attached) {
    // Either the job was superseded (retried/deleted) or attaching it threw
    // above — either way the PDF was uploaded but is not referenced by any
    // job, so it must not be left behind in storage.
    await deleteStorageObject({ storage, path: pdfPath });
    logger.warn("[generateResourcePreview] uploaded preview discarded", {
      jobId: job.jobId,
      outputPath,
    });
    return null;
  }

  return pdfPath;
}

function shouldSourcePassage({ job, enablePdTextSourcing, hasUploadedContent }) {
  return (
    Boolean(enablePdTextSourcing) &&
    isEnglishSubject(job.subject) &&
    PASSAGE_SOURCING_RESOURCE_TYPES.has(job.resourceType) &&
    // A tutor-supplied passage always wins — never override their material.
    !hasUploadedContent
  );
}

/**
 * Attempt to source a verified public-domain passage for the job. Returns
 * { used, sourced, warning }. Never throws: any failure degrades to used:false
 * so generation falls back to the model writing its own passage.
 */
async function maybeSourcePassage(args) {
  return resourceStage(args.job, "sourcing.passage", async () => {
    // RES-78. The bank first; a passage it can't supply is sourced as before.
    const fromBank = await sourcePassageFromBank(args);
    if (fromBank.sourced) return { used: true, sourced: fromBank.sourced, planner: null, bankUsage: fromBank.usage };
    return { ...(await maybeSourcePassageLogged(args)), bankUsage: fromBank.usage };
  });
}

async function maybeSourcePassageLogged({
  job,
  anthropicApiKey,
  openaiApiKey,
  signal,
  sourceText,
  callAi,
  selectAlternative = selectAlternativePublicDomainText,
}) {
  const brief = {
    year: job.year,
    textType: "poem or short story (choose whichever best suits the year level)",
    lengthWords: 400,
    skillFocus: job.customPrompt
      ? `tutor instructions: ${job.customPrompt}`
      : "close reading, inference, tone and language analysis",
    theme: null,
  };
  // Set once a named passage is missing and the tutor chose another real text.
  let lookingForAnother = null;
  try {
    const presetSelection = Array.isArray(job.sourceSelections)
      ? job.sourceSelections[0]
      : null;
    let sourced = await sourceText({
      anthropicApiKey,
      openaiApiKey,
      brief,
      selection: presetSelection || undefined,
      signal,
      safetyIdentifier: safetyIdentifierForUid(job.createdBy),
      callAi,
    });
    let planner = sourced?.selection?._planner || job.sourcePlanner || null;
    if (sourced?.ok && sourced.passage) return { used: true, sourced, planner };

    // RES-114: no other work is swapped in for a text the tutor named without
    // asking. RES-101: the job stops and asks; the tutor's answer decides.
    const named = Boolean(sourced?.selection?.title && namedInRequest(sourced.selection, job));
    const choice = named ? missingTextChoice(job.customPrompt) : null;
    if (named && !choice) throw missingTextClarification([sourced.selection.title], { leaveOut: false });
    const replacedNamedTexts = named ? [sourced.selection.title] : [];
    if (named && choice === "another") lookingForAnother = sourced.selection.title;
    if (sourced?.selection?.title && (!named || choice === "another")) {
      const alternative = await selectAlternative({
        anthropicApiKey,
        openaiApiKey,
        brief,
        excludedTitles: [sourced.selection.title],
        signal,
        safetyIdentifier: safetyIdentifierForUid(job.createdBy),
        callAi,
      });
      sourced = await sourceText({
        anthropicApiKey,
        openaiApiKey,
        brief,
        selection: alternative,
        signal,
        safetyIdentifier: safetyIdentifierForUid(job.createdBy),
        callAi,
      });
      planner = {
        ...(alternative._planner || planner || {}),
        requestedModel: sourcePlannerModel(),
        fallbackUsed: true,
        reasonCode: "CANONICAL_SOURCE_MISS",
        alternateWorkRequired: true,
      };
      if (sourced?.ok && sourced.passage) return { used: true, sourced, planner, replacedNamedTexts };
      // The tutor asked for a real text: never an original in its place.
      if (lookingForAnother) throw missingTextClarification([lookingForAnother], { leaveOut: false, noAlternative: true });
    }
    return {
      used: false,
      sourced: sourced || null,
      planner,
      replacedNamedTexts,
      // The tutor asked for an original: nothing to warn about.
      ...(choice === "original" ? {} : { warning: "No verified public-domain text found; used model-written passage." }),
    };
  } catch (err) {
    if (isCancellationError(err) || err?.resourceControl) throw err;
    if (lookingForAnother) throw missingTextClarification([lookingForAnother], { leaveOut: false, noAlternative: true });
    return { used: false, sourced: null, warning: `Public-domain sourcing failed: ${err.message}` };
  }
}

/**
 * Settle what the model cannot be trusted with in an English resource, after
 * the verified sources are in place. Returns whether anything changed.
 *  - RES-100: a text the pipeline did not verify prints as "Tenacity Original"
 *    and cannot carry an author or source the model typed.
 *  - RES-98: questions state the task only; structure coaching the model
 *    added anyway is removed.
 *  - RES-88: texts no question uses are removed and the rest renumbered.
 *    Topic booklets place their sources per sub-topic and are left alone.
 */
function applyEnglishIntegrity(job, parsed) {
  if (!parsed || typeof parsed !== "object") return false;
  let changed = false;
  if (Array.isArray(parsed.stimulus)) {
    const { originals } = normaliseStimulusAttribution(parsed.stimulus);
    if (originals) changed = true;
  }
  // A reference every part repeats is said once, in the question (RES-99).
  const hoisted = hoistPartReferences(parsed);
  if (hoisted.questions) {
    changed = true;
    resourceEvent(job, "questions.part_reference_hoisted", { questions: hoisted.questions });
  }
  const guidance = stripStructureGuidance(parsed, job);
  if (guidance.removed) {
    changed = true;
    resourceEvent(job, "questions.guidance_removed", { sentences: guidance.removed, questions: guidance.questions });
  }
  if (job.resourceType !== "topic-booklet" && Array.isArray(parsed.stimulus)) {
    const unused = removeUnusedStimulusTexts(parsed);
    if (unused.removed.length) {
      changed = true;
      resourceEvent(job, "stimulus.unused_removed", { removed: unused.removed.length, renumbered: Boolean(unused.renumbered) });
    }
  }
  return changed;
}

/**
 * RES-101. A backstop for the prompt: a resource title that still names a text
 * the tutor chose to replace is renamed after the text actually printed
 * ("Practice Paper: The Garden Party" → "Practice Paper: The Welcome Desk").
 * Questions can't be rewritten here; how many still name it is reported.
 */
function renameReplacedTexts(parsed, titles) {
  if (!parsed || typeof parsed !== "object" || !titles.length) return { retitled: false, stillNamed: 0 };
  const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const sources = titles.filter(Boolean).map((t) => `["“'‘]?${escape(t)}["”'’]?`);
  const names = (text) => sources.some((source) => new RegExp(source, "i").test(text));
  const firstText = Array.isArray(parsed.stimulus) ? parsed.stimulus.find((entry) => entry?.title) : null;
  const printed = String(firstText?.title || parsed.passageTitle || "").replace(/^Extract from\s+/i, "").trim();
  let retitled = false;
  if (typeof parsed.title === "string" && names(parsed.title)) {
    let title = parsed.title;
    for (const source of sources) title = title.replace(new RegExp(source, "gi"), printed);
    title = title.replace(/\s*[:—–-]\s*$/, "").replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").trim();
    if (title && title !== parsed.title) {
      parsed.title = title;
      retitled = true;
    }
  }
  const questions = Array.isArray(parsed.questions) ? parsed.questions : [];
  const stillNamed = questions.filter((q) => names(JSON.stringify(q))).length;
  return { retitled, stillNamed };
}

/**
 * Overwrite the generated passage fields with the verified source bytes, so the
 * rendered passage is provably the fetched text rather than the model's retype.
 */
function stripVerbatimFlags(parsed) {
  if (!parsed || typeof parsed !== "object") return;
  delete parsed.passageVerbatim;
  if (Array.isArray(parsed.stimulus)) {
    for (const entry of parsed.stimulus) {
      if (entry && typeof entry === "object") delete entry.verbatim;
    }
  }
}

function applySourcedPassage(parsed, sourced) {
  if (!parsed || typeof parsed !== "object") return;
  parsed.passageText = sourced.passage;
  // Only the pipeline may mark a passage verbatim: it exempts the body from
  // the de-AI punctuation backstop, which is safe only for verified sources.
  parsed.passageVerbatim = true;
  parsed.passageTitle = stimulusDisplayTitle(sourced) || parsed.passageTitle;
  parsed.passageAuthor = sourced.author || sourced.selection?.author || parsed.passageAuthor;
  // Where it came from, not the raw link. The canonical URL is still persisted
  // on the job (sourceCanonicalUrls) for auditing, but a printed hyperlink is
  // noise on a page a student writes on.
  parsed.passageSource = sourced.sourceName || sourced.source || parsed.passageSource;
}

// RES-89. Practice papers have a sitting to fit; other resources are worked
// through at the tutor's pace.
function paperReadingBudget(job) {
  return job?.resourceType === "practice-paper" && isEnglishSubject(job.subject)
    ? readingBudget({ year: job.year, minutes: requestedMinutes(job.customPrompt || "") })
    : null;
}

function shouldSourceStimulusSet({ job, enablePdTextSourcing }) {
  // Uploaded files do NOT disable sourcing here: uploads are usually context
  // (an assessment notification, a past paper, a copyrighted stimulus booklet
  // the paper should mirror but cannot reprint), so the planner sees excerpts
  // of them and decides — it only stands down when the tutor clearly wants the
  // uploaded text itself to be the material studied.
  return (
    Boolean(enablePdTextSourcing) &&
    isEnglishSubject(job.subject) &&
    STIMULUS_SOURCING_RESOURCE_TYPES.has(job.resourceType)
  );
}

// Build a fetch brief for an already-chosen selection, so the deterministic
// sourcing (Gutenberg/Wikisource) has the length/theme hints it wants without a
// second model-selection call.
function briefForSelection(job, selection, maxWords = null) {
  return {
    year: job.year,
    textType: selection.type,
    lengthWords: Number(selection.approxWordCount) || 0,
    maxWords,
    skillFocus: job.customPrompt
      ? `tutor instructions: ${job.customPrompt}`
      : "close reading, inference, tone and language analysis",
    theme: Array.isArray(selection.themes) ? selection.themes[0] : null,
  };
}

/**
 * Demand-driven stimulus sourcing. A single cheap planning call decides whether
 * this resource needs reading text(s) and, if so, curates the specific works
 * (kind + count matched to the tutor's request). Only then are those texts
 * fetched — so a skills-based resource fetches nothing, and a poetry paper gets
 * poems while an informational-texts unit gets non-fiction. Uploaded reference
 * documents are shown to the planner as excerpts so it can mirror their kinds
 * and themes with public-domain works (a copyrighted booklet is never
 * reprinted), or stand down when the uploaded text itself is the set text.
 * Best-effort per text: any that cannot be verified is skipped. Never throws
 * (except cancellation, which must abort the whole job).
 */
async function maybeSourceStimulusSet(args) {
  return resourceStage(args.job, "sourcing.stimulus", () => maybeSourceStimulusSetLogged(args));
}

async function maybeSourceStimulusSetLogged({
  job,
  anthropicApiKey,
  openaiApiKey,
  signal,
  sourceText,
  uploadedContent = null,
  planStimulus = planStimulusSelections,
  callAi,
  selectAlternative = selectAlternativePublicDomainText,
  sourceVisual = sourceVisualStimulus,
  judgeImages = judgeStimulusImages,
  bank = null,
}) {
  let plan;
  const persistedSelections = Array.isArray(job.sourceSelections)
    ? job.sourceSelections.filter((selection) => selection?.title)
    : [];
  const persistedVisuals = Array.isArray(job.sourceVisuals)
    ? job.sourceVisuals.filter((selection) => selection?.searchTerms)
    : [];
  const persisted = Boolean(persistedSelections.length || persistedVisuals.length);
  if (persisted) {
    plan = {
      needed: true,
      texts: persistedSelections,
      visuals: persistedVisuals,
      planner: job.sourcePlanner || null,
    };
  } else {
    try {
      plan = await planStimulus({
        anthropicApiKey,
        openaiApiKey,
        job,
        uploadedContent,
        signal,
        safetyIdentifier: safetyIdentifierForUid(job.createdBy),
        callAi,
        readingBudget: paperReadingBudget(job),
      });
    } catch (err) {
      if (isCancellationError(err) || err?.resourceControl) throw err;
      return {
        used: false,
        texts: [],
        visuals: [],
        planner: null,
        // RES-96. Without a plan nothing says the resource needs no texts, so
        // the generator may write its own (labelled "Tenacity Original") in
        // the stimulus booklet rather than inside a question stem.
        originalTextsAllowed: true,
        warning: "Stimulus planning failed; used model-written text.",
      };
    }
  }

  const plannedTexts = Array.isArray(plan?.texts) ? plan.texts : [];
  const plannedVisualCount = Array.isArray(plan?.visuals) ? plan.visuals.length : 0;
  if (!plan?.needed || (!plannedTexts.length && !plannedVisualCount)) {
    return { used: false, texts: [], visuals: [], skipped: true, planner: plan?.planner || null };
  }

  const texts = [];
  const attemptedTitles = plannedTexts.map((selection) => selection.title).filter(Boolean);
  // RES-89. A paper's prose is cut to what the sitting can hold.
  const maxWords = textWordLimit(paperReadingBudget(job), plannedTexts.length);
  let planner = plan.planner || null;
  // RES-97. Candidate images are judged for this student and task before one
  // is printed (imageJudge.js).
  const judge = anthropicApiKey && judgeImages
    ? ({ images, purpose, task }) => judgeImages({ images, purpose, task, year: job.year, anthropicApiKey, callAi, signal })
    : null;
  const plannedVisuals = Array.isArray(plan.visuals) ? plan.visuals : [];
  // RES-78. The bank is tried first for every planned text and image.
  const fromBank = await sourceSetFromBank({
    job, plannedTexts, plannedVisuals, persisted, maxWords, bank, callAi, anthropicApiKey, openaiApiKey, signal, judge,
  });
  const namedMissing = [];
  // RES-101. Named texts the tutor has already told us to replace, and how
  // many of them become originals.
  const choice = missingTextChoice(job.customPrompt);
  const replacedNamedTexts = [];
  // Named texts whose "another real text" couldn't be verified either.
  const noAlternative = [];
  let originalsForNamed = 0;
  // A named text that can't be found: left out after the tutor said so,
  // replaced as they chose, or (with no answer yet) queued for the question.
  const settleNamed = (title) => {
    if (namedMissing.includes(title) || replacedNamedTexts.includes(title)) return false;
    if (!choice || choice === "leaveOut") {
      namedMissing.push(title);
      return false;
    }
    replacedNamedTexts.push(title);
    if (choice === "original") originalsForNamed += 1;
    return choice === "another";
  };
  for (const [index, selection] of plannedTexts.entries()) {
    if (fromBank.texts.has(index)) {
      texts.push(fromBank.texts.get(index));
      continue;
    }
    // Chosen from the bank on an earlier run and now gone: the text it replaced
    // isn't known any more, so the slot is left to the shortfall below.
    if (selection?.bankStimulusId) continue;
    try {
      let sourced = await sourceText({
        anthropicApiKey,
        openaiApiKey,
        selection,
        brief: briefForSelection(job, selection, maxWords),
        signal,
        safetyIdentifier: safetyIdentifierForUid(job.createdBy),
        callAi,
      });
      if (sourced?.ok && sourced.passage) {
        texts.push(sourced);
        continue;
      }
      // Only "Choose another real text" goes on to look for one.
      if (namedInRequest(selection, job) && !settleNamed(selection.title)) continue;

      const alternative = await selectAlternative({
        anthropicApiKey,
        openaiApiKey,
        brief: briefForSelection(job, selection, maxWords),
        excludedTitles: attemptedTitles,
        signal,
        safetyIdentifier: safetyIdentifierForUid(job.createdBy),
        callAi,
      });
      attemptedTitles.push(alternative.title);
      sourced = await sourceText({
        anthropicApiKey,
        openaiApiKey,
        selection: alternative,
        brief: briefForSelection(job, alternative, maxWords),
        signal,
        safetyIdentifier: safetyIdentifierForUid(job.createdBy),
        callAi,
      });
      planner = {
        ...(alternative._planner || planner || {}),
        requestedModel: sourcePlannerModel(),
        fallbackUsed: true,
        reasonCode: "CANONICAL_SOURCE_MISS",
        alternateWorkRequired: true,
      };
      if (sourced?.ok && sourced.passage) texts.push(sourced);
      else if (namedInRequest(selection, job)) noAlternative.push(selection.title);
    } catch (err) {
      if (isCancellationError(err) || err?.resourceControl) throw err;
      // best-effort: a single failed text must not sink the whole booklet.
      // A named text that errored is settled like one that wasn't found.
      if (namedInRequest(selection, job)) {
        settleNamed(selection.title);
        if (choice === "another" && !noAlternative.includes(selection.title)) noAlternative.push(selection.title);
      }
    }
  }

  // RES-101. Stop before anything else is fetched or written, and ask.
  if (namedMissing.length && !choice) throw missingTextClarification(namedMissing);
  // The tutor asked for real texts: never an original in their place.
  if (noAlternative.length) throw missingTextClarification(noAlternative, { noAlternative: true });

  // Visuals are sourced after the texts so a resource that is meant to be
  // mostly reading is not held up by an image lookup. Each sourced image adds
  // its near-duplicate key to `usedClusters`, so a second visual cannot come
  // from the same scanned series as the first.
  const visuals = [];
  const usedClusters = new Set();
  for (const [index, selection] of plannedVisuals.entries()) {
    if (fromBank.visuals.has(index)) {
      visuals.push(fromBank.visuals.get(index));
      continue;
    }
    try {
      // An image lost from the bank on a later run is planned afresh.
      const { bankStimulusId: _lostFromBank, ...plannedVisual } = selection || {};
      const sourced = await sourceVisual({ selection: plannedVisual, excludeClusters: usedClusters, judge });
      if (sourced?.ok && sourced.image) {
        usedClusters.add(sourced.cluster);
        visuals.push(sourced);
      }
    } catch (err) {
      if (isCancellationError(err) || err?.resourceControl) throw err;
      // best-effort, exactly as for texts: a failed image must not sink the job
    }
  }

  if (texts.length || visuals.length) {
    // Two different shortfalls, and they need different words. When at least one
    // text was verified the generator is offered the stimulus field and writes
    // its own text for the missing ones. When none was, the field is withheld
    // entirely — so nothing is model-written, and the resource simply ships with
    // the images alone.
    // Named texts that couldn't be found are left out, never written as
    // originals (RES-114), so they don't count as texts to write.
    // RES-101. Originals the tutor chose for a missing named text are written
    // too, but aren't a shortfall to warn about.
    const missingTexts = plannedTexts.length - texts.length - namedMissing.length - originalsForNamed;
    const shortfall = missingTexts <= 0
      ? null
      : texts.length
        ? "Some planned stimulus texts could not be verified and were replaced with model-written text."
        : "No planned stimulus text could be verified, so the reading texts are original (labelled Tenacity Original).";
    const warning = [namedMissing.length ? namedTextMissingWarning(namedMissing) : null, shortfall].filter(Boolean).join(" ") || null;
    return {
      used: true,
      texts,
      visuals,
      planner,
      bankUsage: fromBank.usage,
      // RES-96. The resource needs reading texts and none could be verified.
      // Withholding the stimulus field did not stop the generator writing
      // them: it put the passage inside Question 1's stem, where later stages
      // could not see it and no source line was printed. It now writes them
      // into the booklet as originals instead.
      originalTextsAllowed: texts.length === 0 && missingTexts + originalsForNamed > 0,
      replacedNamedTexts,
      ...(warning ? { warning } : {}),
    };
  }
  const unnamedMissing = plannedTexts.length - namedMissing.length;
  return {
    used: false,
    texts: [],
    visuals: [],
    planner,
    bankUsage: fromBank.usage,
    originalTextsAllowed: unnamedMissing > 0,
    replacedNamedTexts,
    warning: [
      namedMissing.length ? namedTextMissingWarning(namedMissing) : null,
      unnamedMissing - originalsForNamed > 0 ? "Planned stimulus texts could not be verified, so the reading texts are original (labelled Tenacity Original)." : null,
    ].filter(Boolean).join(" "),
  };
}

// Where a verified text came from, as printed: the archive and the edition
// ("Project Gutenberg: The Adventures of Tom Sawyer, Complete"). Wikisource's
// name already carries both.
function sourcedTextSource(item) {
  const site = String(item?.source || "").trim();
  const name = String(item?.sourceName || "").trim();
  if (!name) return site;
  if (!site || name.toLowerCase().includes(site.toLowerCase())) return name;
  return `${site}: ${name}`;
}

// An excerpted work is presented as an extract, matching exam-booklet
// convention ("Extract from Great Expectations") and staying honest about what
// the student is reading.
function stimulusDisplayTitle(sourced) {
  const title = sourced.title || sourced.selection?.title || "";
  return sourced.excerpted && title ? `Extract from ${title}` : title;
}

/**
 * Overwrite the first N entries of the generated stimulus booklet with the N
 * verified source texts, so the rendered booklet is provably the fetched texts
 * (in the same order the model was told to reference as "Text 1", "Text 2",
 * ...). Entries the model added BEYOND the sourced ones are kept: when fewer
 * texts could be verified than the tutor asked for (e.g. a poem was sourced
 * but the requested contemporary prose extract has no public-domain
 * counterpart), the model writes its own original extra text and its questions
 * reference it — deleting it would leave questions pointing at a text that is
 * not in the booklet. Found by a live generation on 2026-07-03.
 */
function applySourcedStimulus(parsed, texts, visuals = []) {
  if (!parsed || typeof parsed !== "object") return { texts: [], images: [] };
  const sourcedVisuals = Array.isArray(visuals) ? visuals.filter((item) => item?.image) : [];
  if ((!Array.isArray(texts) || !texts.length) && !sourcedVisuals.length) {
    return { texts: [], images: [] };
  }
  const sourced = (Array.isArray(texts) ? texts : []).map((item, index) => ({
    label: `Text ${index + 1}`,
    textType: isPoem(item.selection) ? "poem" : "prose",
    title: stimulusDisplayTitle(item),
    author: item.author || item.selection?.author || "",
    source: sourcedTextSource(item),
    // RES-78. A bank text is used with permission, not public domain.
    licence: item.bankStimulusId ? null : PUBLIC_DOMAIN,
    body: item.passage,
    // Verified source bytes keep their original punctuation when rendered
    // (exempt from the de-AI backstop). Model-written extras below do not.
    verbatim: true,
    ...(item.bankStimulusId ? { bankStimulusId: item.bankStimulusId } : {}),
  }));
  const existing = Array.isArray(parsed.stimulus) ? parsed.stimulus : [];
  const extras = existing.slice(sourced.length).map((entry, index) => ({
    ...entry,
    label: `Text ${sourced.length + index + 1}`,
  }));

  // Images are appended, never overwritten from the model's output: the model
  // cannot produce image bytes, so it is told how many images the booklet will
  // carry and writes questions against "Image 1", "Image 2" while the pictures
  // themselves arrive only from here.
  const images = sourcedVisuals.map((item, index) => ({
    kind: "image",
    label: `Image ${index + 1}`,
    title: item.title,
    creator: item.creator,
    date: item.date,
    licence: item.licence,
    licenceUrl: item.licenceUrl,
    source: item.sourceName || item.source || "",
    // The archive's description, for the answer stages (RES-96). Not printed.
    description: item.description || "",
    // The planner's task is carried for the generator's benefit, not the
    // page's: it tells the model what the image is for so its questions match.
    // It is deliberately not rendered under the image - the questions ask.
    task: item.selection?.task || "",
    image: item.image,
  }));

  parsed.stimulus = [...sourced, ...extras, ...images];
  return { texts: sourced, images };
}

function uniqueSourceNumbers(value, sourceCount) {
  const seen = new Set();
  const numbers = [];
  for (const candidate of Array.isArray(value) ? value : []) {
    const number = Number(candidate);
    if (!Number.isInteger(number) || number < 1 || number > sourceCount || seen.has(number)) {
      continue;
    }
    seen.add(number);
    numbers.push(number);
  }
  return numbers;
}

/**
 * Resolve a topic booklet's model-authored source selectors against verified
 * source entries. Only selectors survive generation; all displayed words are
 * copied here from source bytes. A malformed selector degrades to a reference
 * when the work is at the front, or a bounded opening excerpt when it is not,
 * so a topic never points at material the student cannot see.
 */
function applyTopicBookletStimulusPlacement(parsed, sourceEntries, images = []) {
  if (!parsed || typeof parsed !== "object" || !Array.isArray(sourceEntries)) return;
  const frontNumbers = uniqueSourceNumbers(
    parsed.frontStimulusSourceNumbers,
    sourceEntries.length
  );
  const frontSet = new Set(frontNumbers);
  parsed.sourceLibrary = sourceEntries.map((entry) => ({ ...entry }));
  parsed.stimulus = [
    ...frontNumbers.map((number) => ({ ...sourceEntries[number - 1] })),
    ...(Array.isArray(images) ? images : []),
  ];

  for (const subTopic of Array.isArray(parsed.subTopics) ? parsed.subTopics : []) {
    const localStimulus = [];
    const sourceReferences = [];
    const addReference = (sourceNumber, source) => {
      if (sourceReferences.some((reference) => reference.sourceNumber === sourceNumber)) return;
      sourceReferences.push({
        sourceNumber,
        label: source.label || `Text ${sourceNumber}`,
        title: source.title,
      });
    };
    for (const use of Array.isArray(subTopic.sourceUses) ? subTopic.sourceUses : []) {
      const sourceNumber = Number(use?.sourceNumber);
      if (!Number.isInteger(sourceNumber) || sourceNumber < 1 || sourceNumber > sourceEntries.length) {
        continue;
      }
      const source = sourceEntries[sourceNumber - 1];
      const display = use?.display;

      if (display === "reference" || (display === "full" && frontSet.has(sourceNumber))) {
        if (frontSet.has(sourceNumber)) {
          addReference(sourceNumber, source);
          continue;
        }
      }

      if (display === "full") {
        localStimulus.push({ ...source });
        continue;
      }

      const excerpt = excerptStimulusBody(source, use?.startUnit, use?.endUnit);
      if (!excerpt) continue;
      if (
        frontSet.has(sourceNumber) &&
        excerpt.startUnit === 1 &&
        excerpt.endUnit === stimulusUnits(source).length
      ) {
        addReference(sourceNumber, source);
        continue;
      }
      const range = excerpt.startUnit === excerpt.endUnit
        ? `${excerpt.unitLabel} ${excerpt.startUnit}`
        : `${excerpt.unitLabel}s ${excerpt.startUnit}-${excerpt.endUnit}`;
      const sourceTitle = String(source.title || "").replace(/^Extract from\s+/i, "");
      localStimulus.push({
        ...source,
        title: `${range} from ${sourceTitle}`,
        body: excerpt.body,
      });
    }
    subTopic.stimulus = localStimulus;
    subTopic.sourceReferences = sourceReferences.map(({ sourceNumber: _sourceNumber, ...reference }) => reference);
  }
}

/**
 * Generate a resource whose schema is too large to constrain in one call, as two
 * constrained calls: the teaching content first, then the assessment written
 * against that content, merged into one document.
 *
 * The alternative was leaving the topic booklet — the most-generated type — on
 * the unconstrained path. The cost is one extra call and the quiz being composed
 * in a second pass rather than alongside the content, which is why the
 * assessment prompt is given the content verbatim.
 */
async function generateSplitResource({
  job,
  schemas,
  callAi,
  apiKey,
  model,
  maxTokens,
  answerMode,
  hasStimulus,
  stimulusImages,
  userMessage,
  signal,
  // RES-145. Set for a booklet that can be written in sections: a call that
  // runs out of time is then split, not sent again. The teaching content goes
  // back to the caller to be written in sections; the quiz and tutor copy are
  // written in parts here, against the content already saved.
  splitAllowed = false,
  writeAssessmentInParts = null,
}) {
  const mathBearing = !isEnglishSubject(job.subject);
  const sectionPrompt = (section) =>
    buildSystemPrompt(job.resourceType, {
      year: job.year,
      subject: job.subject,
      answerMode,
      section,
      hasStimulus,
      stimulusImages,
    });

  const { parsed: content } = await callAi({
    purpose: "split.content",
    apiKey,
    model,
    maxTokens,
    effort: RESOURCE_GENERATION_EFFORT,
    systemPrompt: sectionPrompt("content"),
    userMessage,
    signal,
    responseSchema: schemas.content,
    mathBearing,
    ...(splitAllowed ? { splitAllowed: true } : {}),
  });

  let assessment;
  try {
    ({ parsed: assessment } = await callAi({
      purpose: "split.assessment",
      apiKey,
      model,
      maxTokens,
      effort: RESOURCE_GENERATION_EFFORT,
      systemPrompt: sectionPrompt("assessment"),
      userMessage: [
        userMessage,
        "---",
        "The booklet's teaching content, already written:",
        JSON.stringify(content, null, 2),
      ].join("\n\n"),
      signal,
      responseSchema: schemas.assessment,
      mathBearing,
      ...(splitAllowed && writeAssessmentInParts ? { splitAllowed: true } : {}),
    }));
  } catch (err) {
    if (!writeAssessmentInParts || err?.code !== "RESOURCE_STAGE_SPLIT") throw err;
    resourceEvent(job, "sections.fallback", { stageId: "closing.quiz.1", reason: "assessment_timed_out", recoveryDecision: "split" }, "warn");
    assessment = await writeAssessmentInParts(content);
  }

  const parsed = { ...content, ...assessment };
  // The stored raw is what a later repair attempt re-reads, and repair rewrites
  // the whole document in one pass — so it needs the merged booklet, not either
  // half on its own.
  return { parsed, raw: JSON.stringify(parsed, null, 2) };
}

/**
 * Every question or part that named a diagram type, in document order.
 *
 * Found by walking for the `diagramType` field rather than by knowing each
 * resource type's layout: questions live under `questions`, `sections[].questions`,
 * `subTopics[].practiceQuestions`, `endQuiz.sections[].questions` and inside
 * `custom` blocks, and a walker cannot fall out of step with that the way a
 * hand-written traversal would.
 */
function collectDiagramTargets(parsed) {
  const targets = [];
  const walk = (node) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (!node || typeof node !== "object") return;
    if (typeof node.diagramType === "string") targets.push(node);
    for (const value of Object.values(node)) walk(value);
  };
  walk(parsed);
  return targets;
}

// Tutor-facing labels ("Question 4 part b") for diagram targets, keyed by node.
// Parts carry no number of their own, so the enclosing question's is tracked.
function diagramTargetLabels(parsed) {
  const labels = new Map();
  const walk = (node, context) => {
    if (Array.isArray(node)) return node.forEach((child) => walk(child, context));
    if (!node || typeof node !== "object") return;
    const nested = Number.isFinite(node.number) ? { questionNumber: node.number } : context;
    if (typeof node.diagramType === "string") labels.set(node, diagramOwnerLabel(node, nested));
    for (const value of Object.values(node)) walk(value, nested);
  };
  walk(parsed, {});
  return labels;
}

// RES-117. The question each diagram target belongs to, so a part ("Find x")
// is described with its question's stem and diagram brief.
function diagramTargetContexts(parsed) {
  const contexts = new Map();
  const walk = (node, context) => {
    if (Array.isArray(node)) return node.forEach((child) => walk(child, context));
    if (!node || typeof node !== "object") return;
    const nested = Number.isFinite(node.number)
      ? { questionNumber: node.number, questionStem: questionTextFor(node), questionBrief: typeof node.diagramBrief === "string" ? node.diagramBrief.replace(/\s+/g, " ").trim() : "" }
      : context;
    if (typeof node.diagramType === "string") contexts.set(node, nested);
    for (const value of Object.values(node)) walk(value, nested);
  };
  walk(parsed, {});
  return contexts;
}

function describeDiagramTargets(targets, contexts = new Map()) {
  return targets
    .map((target, index) => {
      const context = contexts.get(target) || {};
      const text = withDiagramBrief(questionTextFor(target, context), target, context).replace(/\n/g, " | ");
      return `${index + 1}. (${target.marks} marks) ${text}`;
    })
    .join("\n");
}

/**
 * Phase B of maths generation: build the diagram objects the resource asked for,
 * one call per distinct type.
 *
 * The diagram cannot be described in the same schema as the resource — see
 * diagramSchema.js — so generation names the type and this fills it in. Types
 * whose shape no schema can express (recursive, variant, or too slow to compile)
 * run the same call unconstrained, which is exactly the pre-AWP-15 behaviour and
 * is still covered by validation.js and the diagram repair path.
 */
// A fill response that leaves out a diagram a question cannot be answered
// without is rejected before it is saved. Saved, it was replayed on every later
// attempt, so one omission failed a 32-question paper twice in a row. Rejected,
// the stage is asked again, told what was missing, within its usual retries.
function requireDiagramsFor(group) {
  return (result) => {
    const returned = new Set((result?.parsed?.diagrams || [])
      .filter((entry) => entry?.diagram)
      .map((entry) => Number(entry.index)));
    const missing = group
      .map((target, i) => ({ target, index: i + 1 }))
      .filter(({ target, index }) => target.diagramRequired !== false && !returned.has(index));
    if (missing.length) {
      throw Object.assign(controlError("RESOURCE_BATCH_INVALID", "A required diagram was not returned by the model"), {
        reason: `required diagram missing for item ${missing.map(({ index }) => index).join(", ")}; return a diagram for every item`,
      });
    }
  };
}

async function fillDiagrams(args) {
  return resourceStage(args.job, "diagrams.fill", () => fillDiagramsLogged(args));
}

// RES-129. A required diagram the fill could not produce is left out and
// reported, like an optional one, instead of failing the resource. Signals
// that stop or hand over the job still propagate; a stage that has used up its
// retries does not, because every later worker would meet the same refusal.
function fillFailureEndsJob(err) {
  if (isCancellationError(err)) return true;
  return Boolean(err?.resourceControl) && err.code !== "RESOURCE_RECOVERY_EXHAUSTED" && err.code !== "RESOURCE_STAGE_TIMEOUT";
}

/**
 * RES-162. What the English bank gave each reading text and image the plan
 * asked for, and why each of the others went to another source.
 */
function logStimulusBank(job, usage) {
  const used = usage?.used || [];
  const fallbacks = usage?.fallbacks || [];
  if (!used.length && !fallbacks.length) return;
  const reasons = {};
  for (const entry of fallbacks) reasons[String(entry.reason || "unknown").slice(0, 60)] = (reasons[String(entry.reason || "unknown").slice(0, 60)] || 0) + 1;
  resourceEvent(job, "sourcing.bank_resolved", {
    stageId: "sourcing.bank", fromBankCount: used.length, fallbackCount: fallbacks.length,
    reason: Object.entries(reasons).map(([name, count]) => `${name} ${count}`).join(", ") || undefined,
  });
  for (const entry of fallbacks.slice(0, 20)) {
    resourceEvent(job, "sourcing.bank_fallback", { stageId: "sourcing.bank", sourceKind: entry.kind, slot: entry.slot, reason: [String(entry.reason || "unknown").slice(0, 60), ...(entry.problems || [])].join(": "), recoveryDecision: "next_source" }, "warn");
  }
}

/**
 * RES-162. What the question bank did for each question that needed a
 * diagram: which took a textbook one, and why each of the others is drawn.
 * It was on the job record and nowhere in the log.
 */
function logBankFill(job, bank) {
  const used = bank?.used || [];
  const skipped = bank?.skipped || [];
  if (!used.length && !skipped.length) return;
  const label = (entry) => `Q${entry.questionNumber}${entry.partLabel ? `(${entry.partLabel})` : ""}`;
  // A reason can carry an exception's message after a colon; the code before it is enough.
  const code = (entry) => String(entry.reason || "unknown").split(":")[0].slice(0, 60);
  const reasons = {};
  for (const entry of skipped) reasons[code(entry)] = (reasons[code(entry)] || 0) + 1;
  resourceEvent(job, "bank.fill_resolved", {
    stageId: "bank.fill", outcome: bank.mode, diagramCount: used.length + skipped.length, fromBankCount: used.length, drawnCount: skipped.length,
    reason: Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([name, count]) => `${name} ${count}`).join(", ") || undefined,
  });
  for (const entry of skipped.slice(0, 60)) {
    resourceEvent(job, "bank.slot_drawn", { stageId: "bank.fill", questionLabel: label(entry), diagramType: entry.diagramType || entry.type, reason: code(entry), attempt: entry.looks });
  }
  for (const entry of used.slice(0, 60)) {
    resourceEvent(job, "bank.slot_filled", { stageId: "bank.fill", questionLabel: label(entry), diagramType: entry.diagramType || entry.type, outcome: entry.match === "type" ? "matched_by_type" : "matched_by_skill", attempt: entry.looks });
  }
}

async function fillDiagramsLogged({ job, parsed, callAi, apiKey, model, signal, onlyMissing = false }) {
  const targets = collectDiagramTargets(parsed);
  // A revision returns the diagrams it kept; only a question that names a type
  // and carries none still needs one drawn.
  const wanted = targets.filter((target) => target.diagramType !== "none" && !(onlyMissing && target.diagram));
  if (!wanted.length) resourceEvent(job, "stage.skipped", { stageId: "diagrams.fill", reason: "no_diagrams_requested" });

  const omitted = [];
  const omissionDetail = new Map();
  const labels = diagramTargetLabels(parsed);
  const contexts = diagramTargetContexts(parsed);
  const byType = new Map();
  for (const target of wanted) {
    if (!byType.has(target.diagramType)) byType.set(target.diagramType, []);
    byType.get(target.diagramType).push(target);
  }

  // One call per distinct type, run concurrently: they share no state beyond the
  // question objects they each write to, and a resource using several types was
  // otherwise paying for them end to end — three types measured 260s of a 540s
  // budget, most of it spent waiting.
  await Promise.all([...byType].map(async ([type, group]) => {
    const definition = DIAGRAM_REGISTRY[type];
    if (!definition) {
      for (const target of group) omissionDetail.set(target, `the diagram type "${String(type).slice(0, 40)}" is not one the generator can draw`);
      return;
    }
    const schema = buildDiagramFillSchema(type);
    const optionalGroup = group.every((target) => target.diagramRequired === false);
    const request = {
      purpose: "diagram.fill",
      progressPhase: "diagrams",
      apiKey,
      model,
      maxTokens: diagramFillMaxTokens(group.length),
      effort: RESOURCE_VERIFY_EFFORT,
      systemPrompt: buildDiagramFillPrompt({ job, type, definition, constrained: Boolean(schema) }),
      userMessage: [
        `Produce one "${type}" diagram for each of these ${group.length} item(s), using the matching index.`,
        describeDiagramTargets(group, contexts),
      ].join("\n\n"),
      signal,
      responseSchema: schema,
      mathBearing: true,
    };
    const apply = (filled) => {
      for (const entry of filled?.diagrams || []) {
        const target = group[Number(entry?.index) - 1];
        if (target && entry.diagram) {
          target.diagram = stripDiagramNulls(entry.diagram);
          normaliseDiagramSpec(target.diagram);
        }
      }
    };
    try {
      const { parsed: filled } = await callAi({
        ...request,
        // RES-70: a failed optional fill is recorded and not sent again by
        // later workers; the diagrams are omitted with a warning instead.
        ...(optionalGroup ? { bestEffort: true } : { validateStageResult: requireDiagramsFor(group) }),
      });
      apply(filled);
    } catch (err) {
      // RES-129. A required group whose retries are spent (a diagram left out
      // of every response, a provider that kept failing) gets one last call
      // that keeps whatever comes back. Nine diagrams out of ten is better
      // than none, and the tenth is reported like any other omission.
      if (!optionalGroup && !fillFailureEndsJob(err) && err?.code !== "RESOURCE_STAGE_TIMEOUT") {
        try {
          const { parsed: partial } = await callAi({
            ...request,
            bestEffort: true,
            userMessage: `${request.userMessage}\n\nReturn a diagram for every item you can. Leave out an item only if its diagram cannot be expressed as a "${type}".`,
          });
          apply(partial);
          resourceEvent(job, "diagrams.fill_salvaged", { diagramType: type, diagramCount: group.length, diagramsDone: group.filter((target) => target.diagram).length, recoveryDecision: "accept_partial" }, "warn");
        } catch (salvageErr) {
          if (fillFailureEndsJob(salvageErr)) throw salvageErr;
        }
        if (group.every((target) => target.diagram)) return;
      }
      // A fill that fails omits its diagrams rather than failing the resource;
      // control signals (yield, cancel, superseded) still propagate. A required
      // group's timeout is retried by the stage runner first, and reaches here
      // as RESOURCE_RECOVERY_EXHAUSTED once those retries are spent.
      if (fillFailureEndsJob(err) || (!optionalGroup && err?.code === "RESOURCE_STAGE_TIMEOUT")) throw err;
      resourceEvent(job, "diagrams.fill_failed", { stageId: "diagrams.fill", diagramType: type, diagramCount: group.length, required: !optionalGroup, ...failureFields(err), recoveryDecision: "omit" }, "warn");
      const detail = err?.code === "RESOURCE_OPTIONAL_SKIPPED"
        ? "the diagram could not be generated earlier in this run"
        : "the diagram could not be generated";
      for (const target of group) omissionDetail.set(target, detail);
    }
  }));

  for (const target of targets) {
    const diagramType = target.diagramType;
    delete target.diagramType;
    // A question that asked for a diagram and did not get one keeps its stem but
    // loses the requirement — the same degradation buildDocxWithDiagramReliability
    // already applies to a diagram that will not render. RES-129: a required
    // one too. It is reported as an omission, so the question is reworded to
    // stand without it or the tutor is told which question lost its diagram.
    const required = target.diagramRequired === true || (target.diagramRequired !== false && diagramType !== "none");
    if (!target.diagram && (diagramType !== "none" || target.diagramRequired === true)) {
      omitted.push({ label: labels.get(target), diagramType, detail: omissionDetail.get(target) || "the model did not return it", owner: target, ...(required ? { required: true } : {}) });
    }
    if (!target.diagram) target.diagramRequired = false;
  }
  const requiredOmitted = omitted.filter((entry) => entry.required).length;
  if (requiredOmitted) resourceEvent(job, "diagrams.required_omitted", { stageId: "diagrams.fill", diagramCount: requiredOmitted, recoveryDecision: "omit_required" }, "warn");

  return { requested: wanted.length, filled: wanted.filter((t) => t.diagram).length, omitted };
}

/**
 * RES-129. A revision or a whole-document repair returns the diagrams it kept,
 * but a question it wrote afresh can name a diagram type and carry no diagram.
 * Those are drawn here, as generation draws them. Before this the question
 * reached the build marked as needing a diagram it did not have, and the
 * revision failed. Returns the diagrams that still could not be made, as
 * omissions; never fails the resource.
 */
async function fillMissingDiagrams({ job, parsed, callAi, model, signal }) {
  const missing = collectDiagramTargets(parsed).filter((target) => target.diagramType !== "none" && !target.diagram);
  if (!missing.length) return [];
  try {
    const fill = await fillDiagrams({ job, parsed, callAi, apiKey: null, model, signal, onlyMissing: true });
    // RES-131. The omissions themselves, so the caller can reword or replace
    // the questions instead of only warning about them.
    return fill.omitted || [];
  } catch (err) {
    if (isCancellationError(err) || err?.resourceControl) throw err;
    // The diagram pass releases what is still missing and warns about it.
    resourceEvent(job, "diagrams.missing_not_drawn", { diagramCount: missing.length, ...failureFields(err), recoveryDecision: "release_with_warning" }, "warn");
    return [];
  }
}

/**
 * Validate, render, and where necessary repair every diagram a generated
 * document carries, before the document is built (RES-34).
 *
 * Runs for generation, revision, and repair alike: all three hand a tutor a
 * finished resource, so all three owe the same guarantee that no diagram in it
 * disagrees with its question. English resources carry no diagrams, so this
 * costs them a walk of the document and nothing else.
 */
async function runDiagramRepairPass(args) {
  return resourceStage(args.job, "diagrams.validate_repair", () => runDiagramRepairPassLogged(args));
}

async function runDiagramRepairPassLogged({ job, parsed, deps, callAi, model }) {
  const repair = deps?.repairDiagrams || repairDiagrams;
  // RES-159. Each drawn diagram is looked at beside its question by the
  // model that reads the finished booklet.
  const lookModel = deps?.diagramLook === true && typeof callAi === "function" ? bookletEditorModel() : null;
  const result = await repair({
    job,
    parsed,
    callAi,
    model,
    look: lookModel ? ({ png, question, marks }) => lookAtDiagram({ job, png, question, marks, callAi, model: lookModel, signal: deps?.signal }) : null,
    provider: providerForModel(model),
    // RES-129. Half of each diagram's attempts go to the other provider.
    backupModel: deps?.enableFailover === false ? null : backupModelFor(model),
    signal: deps?.signal,
    isCancelled: deps?.isCancelled,
  });
  if (!result.summary?.checked) resourceEvent(job, "stage.skipped", { stageId: "diagrams.validate_repair", reason: "no_diagrams_to_check" });
  if (result.summary?.looked) resourceEvent(job, "diagrams.looked", { diagramCount: result.summary.looked, issueCount: result.summary.disagreed || 0, fixedCount: result.summary.repaired || 0, droppedCount: result.summary.omitted || 0 });
  if (result.summary?.requiredOmitted) {
    resourceEvent(job, "diagrams.required_omitted", { diagramCount: result.summary.requiredOmitted, recoveryDecision: "omit_required" }, "warn");
  }
  return result;
}

/**
 * RES-106, RES-131. What every diagram that could not be made means for the
 * finished resource, for generation, revision and repair alike:
 *
 *   - the question works without it, or is reworded to: a note, no warning;
 *   - the question cannot work without it: the question is replaced by one on
 *     the same skill, difficulty and marks (a textbook question with its
 *     diagram, or a new question that needs none): a note, no warning;
 *   - the replacement fails too: the warning naming the question.
 *
 * `questionBank` is the bank step's result when it ran (generation), so a
 * question it already looked at fully is not shown the same diagrams again.
 * Returns the bank answer rows a textbook replacement wrote: the answer
 * checker cannot see the diagram, so it must leave those alone.
 */
async function settleMissingDiagrams({ job, parsed, omissions, questionBank = null, deps, storage, callAi, model, signal }) {
  const settled = await settleOmittedDiagrams({ job, parsed, omissions, callAi, model, effort: RESOURCE_VERIFY_EFFORT, signal });
  const outcome = { warnings: settled.warnings, notes: settled.notes, replaced: [], answerRows: [], bankUsed: [], families: [] };
  if (!settled.unresolved.length) return outcome;
  const applyBank = deps?.applyQuestionBank || applyQuestionBank;
  const replacement = await replaceQuestions({
    job,
    parsed,
    targets: settled.unresolved.map((entry) => ({ ...entry, why: "diagram" })),
    bank: {
      previous: questionBank,
      apply: (args) => applyBank({
        job, db: deps?.questionBankDb || deps?.db, bucket: storage?.bucket?.(), callAi,
        openaiApiKey: deps?.openaiApiKey, providerBudget: deps?.providerBudget, signal, logger, ...args,
      }),
    },
    callAi,
    model,
    effort: RESOURCE_VERIFY_EFFORT,
    signal,
    logger,
  });
  // The warning for a replaced question goes; one for a question that could
  // not be replaced stays exactly as it was.
  const stillMissing = new Set(replacement.failed.map((target) => target.label));
  outcome.warnings = settled.warnings.filter((warning) => warning.code !== "OPTIONAL_DIAGRAM_OMITTED" ||
    stillMissing.has(warning.diagramLabel) || !settled.unresolved.some((entry) => entry.label === warning.diagramLabel));
  outcome.replaced = replacement.replaced;
  outcome.answerRows = replacement.answerRows;
  outcome.bankUsed = replacement.bankUsed;
  outcome.families = replacement.families;
  return outcome;
}

/** What a completed job records about the questions it replaced. */
function replacedQuestionsPatch(...lists) {
  const replaced = lists.flatMap((list) => (Array.isArray(list) ? list : []));
  return replaced.length ? { replacedQuestions: replaced } : {};
}

/**
 * What a completed job records about its diagram repairs. Written only when
 * something actually needed repairing, so the ordinary job document — the vast
 * majority — stays exactly as small as it was.
 */
function diagramRepairPatch(diagramRepair) {
  return diagramRepair?.summary?.attempted
    ? { diagramRepairs: diagramRepair.summary }
    : {};
}

/**
 * The answer arrays in a parsed resource, each with a way to write the verified
 * rows back. Most types carry one flat `answers` array; the topic booklet nests
 * two, keyed by sub-topic and by quiz section.
 */
function answerGroupsFor(parsed) {
  const answers = parsed?.answers;
  if (Array.isArray(answers)) {
    return [{ rows: answers, replace: (target, rows) => { target.answers = rows; } }];
  }
  if (!answers || typeof answers !== "object") return [];
  return Object.entries(answers)
    .filter(([, rows]) => Array.isArray(rows) && rows.length)
    .map(([key, rows]) => ({
      rows,
      replace: (target, verified) => { target.answers[key] = verified; },
    }));
}

async function runGenerationPipeline(job, deps) {
  return resourceStage(job, "generation", () => runGenerationPipelineLogged(job, deps));
}

async function runGenerationPipelineLogged(job, deps) {
  const {
    storage,
    clock,
    callAi = callAiForResource,
    buildDocx = buildResourceDocx,
    extractText = null,
    enablePdTextSourcing = false,
    sourceText = sourceVerifiedText,
    planStimulus = planStimulusSelections,
  } = deps;
  if (!storage) throw new TypeError("runGenerationPipeline requires storage");
  if (!job?.jobId) throw new TypeError("runGenerationPipeline requires job.jobId");

  const generationModel = modelForResourceJob(job);
  const usageByProvider = {};
  const trackedCallAi = createTrackedAiCaller({ job, deps, callAi, usageByProvider });
  const sourcingCallAi = createAnalyticsAiCaller({ job, callAi });

  throwIfCancelled(deps);
  // Before any reference is read or text sourced: both make model calls, and
  // an oversized one-call request is refused whatever they return.
  assertOneCallWorkload(job);
  const uploadedContent = await downloadUploadedContent({
    job, storage, extractText, callAi: trackedCallAi, visionModel: referenceVisionModel(generationModel), signal: deps.signal,
    pdfConverter: deps.pdfConverter || null,
  });
  const hasUploadedContent = Array.isArray(uploadedContent)
    ? uploadedContent.length > 0
    : Boolean(uploadedContent);
  const answerMode = answerModeForJob(job);

  assertRequestSize(job);

  // Optionally source verified public-domain text before generation, so the
  // model builds the resource around real text instead of inventing it. A
  // single-passage type (annotation task) sources one passage; a stimulus-
  // booklet type (practice paper) sources a set of texts.
  let passageSourcing = { used: false, sourced: null };
  let stimulusSourcing = { used: false, texts: [] };
  // RES-78. As for the question bank: the replay runner keeps the job in
  // memory and reads the real bank through a separate database.
  const stimulusBank = {
    db: deps.questionBankDb || deps.db, bucket: storage?.bucket?.(), embed: deps.embedStimulus,
    providerBudget: deps.providerBudget,
    // RES-159. A text the bank's pick chose is read in full against the
    // request, by the model that reads the finished booklet.
    secondReader: deps.stimulusCheck === true && bookletEditorModel()
      ? async ({ slot, stimulus }) => {
        const verdict = await readStimulusFit({ job, slot, stimulus, callAi: sourcingCallAi, model: bookletEditorModel(), signal: deps.signal, anthropicApiKey: deps.anthropicApiKey, openaiApiKey: deps.openaiApiKey });
        resourceEvent(job, "sourcing.second_read", { stageId: "sourcing.bank.texts", outcome: verdict.fits ? "kept" : "turned_down", reason: verdict.fits ? undefined : (verdict.problems[0] || "unfit") }, verdict.fits ? "info" : "warn");
        return verdict;
      }
      : null,
  };
  if (shouldSourcePassage({ job, enablePdTextSourcing, hasUploadedContent })) {
    passageSourcing = await maybeSourcePassage({
      job,
      anthropicApiKey: deps.anthropicApiKey,
      openaiApiKey: deps.openaiApiKey,
      signal: deps.signal,
      sourceText,
      callAi: sourcingCallAi,
      selectAlternative: deps.selectAlternative,
      bank: stimulusBank,
    });
    if (passageSourcing.used) {
      resourceEvent(job, "sourcing.passage_sourced", { stageId: "sourcing.passage", source: String(passageSourcing.sourced.source || "").slice(0, 80), wordCount: passageSourcing.sourced.wordCount });
    } else if (passageSourcing.warning) {
      // The warning is the tutor's sentence, which names the text they asked for.
      resourceEvent(job, "sourcing.passage_unavailable", { stageId: "sourcing.passage", reason: passageSourcing.reasonCode || "no_verified_source", recoveryDecision: "write_original" }, "warn");
      logger.warn("[resource] public-domain sourcing skipped", {
        jobId: job.jobId,
        warning: passageSourcing.warning,
      });
    }
    throwIfCancelled(deps);
  } else if (shouldSourceStimulusSet({ job, enablePdTextSourcing })) {
    stimulusSourcing = await maybeSourceStimulusSet({
      job,
      anthropicApiKey: deps.anthropicApiKey,
      openaiApiKey: deps.openaiApiKey,
      signal: deps.signal,
      sourceText,
      uploadedContent,
      planStimulus,
      callAi: sourcingCallAi,
      selectAlternative: deps.selectAlternative,
      bank: stimulusBank,
    });
    if (stimulusSourcing.used) {
      resourceEvent(job, "sourcing.stimulus_sourced", {
        stageId: "sourcing.stimulus", added: stimulusSourcing.texts.length, diagramCount: stimulusSourcing.visuals.length,
        fallbackCount: stimulusSourcing.visuals.filter((v) => v?.regionFallbackUsed).length,
        fromBankCount: [...stimulusSourcing.texts, ...stimulusSourcing.visuals].filter((entry) => entry?.bank || entry?.fromBank || entry?.bankId).length,
      });
    } else if (stimulusSourcing.warning) {
      resourceEvent(job, "sourcing.stimulus_unavailable", { stageId: "sourcing.stimulus", reason: stimulusSourcing.reasonCode || "no_verified_source", recoveryDecision: "write_original" }, "warn");
      logger.warn("[resource] stimulus sourcing skipped", {
        jobId: job.jobId,
        warning: stimulusSourcing.warning,
      });
    }
    throwIfCancelled(deps);
  }

  logStimulusBank(job, passageSourcing?.bankUsage || stimulusSourcing?.bankUsage);
  resourceEvent(job, "sourcing.resolved", { outcome: passageSourcing.used || stimulusSourcing.used ? "sourced" : "skipped", reason: passageSourcing.used || stimulusSourcing.used ? "verified_sources" : "not_applicable_or_unavailable" });
  if (!passageSourcing.used) resourceEvent(job, "stage.skipped", { stageId: "sourcing.passage", reason: passageSourcing.warning ? "source_unavailable" : "not_required" });
  if (!stimulusSourcing.used) resourceEvent(job, "stage.skipped", { stageId: "sourcing.stimulus", reason: stimulusSourcing.warning ? "source_unavailable" : "not_required" });
  const sourceState = sourceStateFromSourcing({ passageSourcing, stimulusSourcing });
  // RES-78. The bank's text pick isn't part of the planner's usage.
  addBankUsage(usageByProvider, sourceState.stimulusBankUsage);
  if (sourceState.sourcePlanner?.usageByProvider) {
    for (const [provider, usage] of Object.entries(
      sourceState.sourcePlanner.usageByProvider
    )) {
      addUsage(usageByProvider, provider, usage);
    }
  } else if (sourceState.sourcePlanner?.usage) {
    addUsage(usageByProvider, sourceState.sourcePlanner.effectiveProvider, sourceState.sourcePlanner.usage);
  }
  if (sourceState.sourcePlanner) {
    delete sourceState.sourcePlanner.usage;
    delete sourceState.sourcePlanner.usageByProvider;
  }
  await persistAttemptSourceState({ db: deps.db, job, sourceState });

  const sourcedForPrompt = passageSourcing.used
    ? passageSourcing.sourced
    : stimulusSourcing.used
      ? { texts: stimulusSourcing.texts }
      : null;
  // RES-101. Named texts the tutor chose to replace must not be named anywhere.
  const replacedNamedTexts = [
    ...(passageSourcing.replacedNamedTexts || []),
    ...(stimulusSourcing.replacedNamedTexts || []),
  ];
  const userMessage = buildUserMessage(job, uploadedContent, sourcedForPrompt, {
    replacedNamedTexts,
    replacement: missingTextChoice(job.customPrompt),
  });
  throwIfCancelled(deps);

  // The stimulus field is offered to the model only when real public-domain
  // text was actually sourced. Without this the planner's verdict never reached
  // the generator: asked for a resource it had judged not to need reading
  // texts, the model wrote its own and passed them off as the stimulus.
  // Building the prompt after sourcing — rather than before, as it used to be —
  // is what lets the schema and the prompt agree on that.
  //
  // Images are counted separately from `hasStimulus`. The stimulus FIELD exists
  // so the model can write reading texts we then overwrite with sourced bytes;
  // offering it for a visual-only resource would invite exactly the invented
  // texts this guard was added to prevent. The model is instead told how many
  // images the booklet will carry, so it can set questions against "Image 1"
  // without ever authoring the images themselves.
  const hasVerifiedTexts = stimulusSourcing.used && stimulusSourcing.texts.length > 0;
  // A topic booklet places verified sources per sub-topic by number, so with
  // none verified there is nothing to place and it keeps its old behaviour.
  const hasStimulus = hasVerifiedTexts ||
    (Boolean(stimulusSourcing.originalTextsAllowed) && job.resourceType !== "topic-booklet");
  const stimulusImages = stimulusSourcing.used
    ? stimulusSourcing.visuals
        .filter((item) => item?.image)
        .map((item) => ({ purpose: item.selection?.purpose, task: item.selection?.task, title: item.title || "", description: item.description || "" }))
    : [];
  const systemPrompt = buildSystemPrompt(job.resourceType, {
    year: job.year,
    subject: job.subject,
    answerMode,
    hasStimulus,
    stimulusImages,
  });

  const maxTokens = maxTokensForResourceJob(job);
  const splitSchemas = buildSplitResponseSchemas(job.resourceType, {
    subject: job.subject,
    answerMode,
    hasStimulus,
  });

  const generationRequest = {
    model: generationModel, maxTokens, effort: RESOURCE_GENERATION_EFFORT,
    systemPrompt, userMessage, signal: deps.signal,
    responseSchema: buildResponseSchema(job.resourceType, { subject: job.subject, answerMode, hasStimulus }),
    mathBearing: !isEnglishSubject(job.subject),
  };
  const questionCount = assertRequestSize(job);
  const usePlan = usesPlannedGeneration(job);
  if (!usePlan) {
    resourceEvent(job, "stage.skipped", { stageId: "plan.v2", reason: job.generationVersion === 1 ? "small_explicit_request" : "legacy_job" });
    resourceEvent(job, "stage.skipped", { stageId: "content.review.v1", reason: "unplanned_resource" });
  }
  // RES-145. A long Custom resource, topic booklet, study guide or diagnostic
  // test is outlined and written a section at a time. A shorter one is still
  // written in one go, as a stage that may be split: if it runs out of time
  // the next worker writes it in sections instead of sending the same call
  // again, so a size the check above did not read still finishes.
  const sectionable = canWriteInSections(job);
  const sectionedJob = { ...job, answerMode };
  let inSections = false;
  const writeInSections = (reason) => {
    inSections = true;
    return generateSectionedResource({ job: sectionedJob, request: generationRequest, callAi: trackedCallAi, hasStimulus, stimulusImages, reason });
  };
  const writeInOneGo = async () => {
    try {
      if (splitSchemas) {
        return await generateSplitResource({
          job,
          schemas: splitSchemas,
          // These calls carry no stage id or label; they are the writing step.
          callAi: (request) => trackedCallAi({ progressPhase: "write", ...request }),
          apiKey: null,
          model: generationModel,
          maxTokens,
          answerMode,
          hasStimulus,
          stimulusImages,
          userMessage,
          signal: deps.signal,
          splitAllowed: sectionable,
          writeAssessmentInParts: sectionable
            ? (content) => writeBookletAssessment({ job: sectionedJob, request: generationRequest, callAi: trackedCallAi, content, hasStimulus, stimulusImages })
            : null,
        });
      }
      return await trackedCallAi({
        purpose: "generation.write",
        progressPhase: "write",
        model: generationModel,
        maxTokens,
        effort: RESOURCE_GENERATION_EFFORT,
        systemPrompt,
        userMessage,
        signal: deps.signal,
        // Null for maths until the diagram union lands; English is constrained
        // to a schema, so the response cannot come back as anything but valid
        // JSON.
        responseSchema: buildResponseSchema(job.resourceType, {
          subject: job.subject,
          answerMode,
          hasStimulus,
        }),
        // English resources are prose — \n is a paragraph break, not the start
        // of a LaTeX command, so parse with the prose-safe backslash vocabulary.
        mathBearing: !isEnglishSubject(job.subject),
        ...(sectionable ? { splitAllowed: true } : {}),
      });
    } catch (err) {
      if (!sectionable || err?.code !== "RESOURCE_STAGE_SPLIT") throw err;
      resourceEvent(job, "sections.fallback", { stageId: "outline.v1", reason: "one_call_timed_out", recoveryDecision: "split" }, "warn");
      return writeInSections("one_call_timed_out");
    }
  };
  let { parsed, raw, warnings: contentWarnings = [], reviewStatus = "passed", contentReview = null } = usePlan
    ? await generatePlannedResource({ job: { ...job, answerMode }, request: generationRequest, callAi: trackedCallAi, hasStimulus, stimulusImages, referenceText: uploadedContent.map((f) => f.content).join("\n"), maxTextWords: textWordLimit(paperReadingBudget(job), Math.max(1, stimulusSourcing.texts.length)), sourcedCount: stimulusSourcing.texts.length })
    : job.resourceType === "worksheet" && job.subject === "maths" && questionCount > WORKSHEET_BATCH_SIZE
    ? await generateWorksheetBatches({ job: { ...job, answerMode }, request: generationRequest, callAi: trackedCallAi, count: questionCount })
    : usesSectionedGeneration(job)
    ? await writeInSections(longRequestReason(job))
    : await writeInOneGo();
  throwIfCancelled(deps);

  // RES-71. Every diagram comes from the question bank first. This runs
  // before any diagram is drawn: a question the bank fills takes the textbook
  // diagram and its independently checked answer, and only the rest go on to
  // be drawn below. Nothing here can fail the resource.
  let questionBank = { mode: "none", used: [], skipped: [], answerRows: [] };
  try {
    questionBank = await (deps.applyQuestionBank || applyQuestionBank)({
      job,
      parsed,
      // The local replay runner keeps the job in memory but searches the real
      // bank, so it passes the bank's database separately.
      db: deps.questionBankDb || deps.db,
      bucket: storage.bucket(),
      callAi: trackedCallAi,
      openaiApiKey: deps.openaiApiKey,
      providerBudget: deps.providerBudget,
      signal: deps.signal,
      logger,
    });
  } catch (err) {
    if (isCancellationError(err) || err?.resourceControl) throw err;
    resourceEvent(job, "bank.fill_failed", { stageId: "bank.fill", ...failureFields(err), recoveryDecision: "draw_all" }, "warn");
  }
  logBankFill(job, questionBank);
  if (questionBank.used?.length) raw = JSON.stringify(parsed, withoutSourceImageBytes, 2);
  // Keyed by what the row answers rather than by object, so the set survives
  // the draft fallback below swapping in a copy of the document.
  const answerRowKey = (row) => JSON.stringify([row?.questionNumber, row?.partLabel || null, row?.subTopicTitle || null, row?.section || null]);
  const bankAnswerKeys = new Set((questionBank.answerRows || []).map(answerRowKey));
  const isBankAnswer = (row) => bankAnswerKeys.has(answerRowKey(row));
  throwIfCancelled(deps);

  // Maths questions name the diagram they need; build those now. English
  // resources carry no diagramType, so this is a no-op walk for them.
  let diagramFill;
  const beforeDiagrams = usePlan ? cloneWithSourceImages(parsed) : null;
  try {
    diagramFill = await fillDiagrams({
      job,
      parsed,
      callAi: trackedCallAi,
      apiKey: null,
      model: generationModel,
      signal: deps.signal,
    });
  } catch (err) {
    if (!usePlan || !canKeepDraftAfterReview(err) || collectDiagramTargets(beforeDiagrams).some((t) => t.diagramType !== "none" && t.diagramRequired !== false)) throw err;
    parsed = beforeDiagrams;
    reviewStatus = "draft";
    contentWarnings.push(unavailableReviewWarning());
    diagramFill = { requested: 0, filled: 0 };
    resourceEvent(job, "review.draft_retained", { stageId: "diagrams.fill", outcome: "draft", recoveryDecision: "keep_draft" }, "warn");
  }
  if (diagramFill.requested) {
    resourceEvent(job, "diagrams.filled", { stageId: "diagrams.fill", diagramCount: diagramFill.requested, diagramsDone: diagramFill.filled, droppedCount: (diagramFill.omitted || []).length });
    for (const entry of (diagramFill.omitted || []).slice(0, 30)) {
      resourceEvent(job, "diagrams.fill_omitted", { stageId: "diagrams.fill", diagramLabel: entry.label, diagramType: entry.diagramType, required: entry.required === true, reason: String(entry.detail || "").slice(0, 120) }, "warn");
    }
    // The generation response described diagrams by name only. What is stored —
    // and what a repair attempt would re-read — has to be the document that
    // actually has them.
    raw = JSON.stringify(parsed, withoutSourceImageBytes, 2);
  }
  throwIfCancelled(deps);

  // Every diagram now gets validated and drawn on its own, with a bounded repair
  // budget behind it, so a failure is met with three attempts at a better
  // specification rather than going straight to omission or taking the whole
  // resource down.
  let diagramRepair;
  try {
    diagramRepair = await runDiagramRepairPass({
      job,
      parsed,
      deps,
      callAi: trackedCallAi,
      model: generationModel,
    });
  } catch (err) {
    if (usePlan && canKeepDraftAfterReview(err)) {
      reviewStatus = "draft";
      contentWarnings.push(unavailableReviewWarning());
      diagramRepair = { changed: false, warnings: [] };
    } else {
      if (raw && !err.rawAiText) err.rawAiText = raw;
      err.usageByProvider = { ...usageByProvider };
      throw err;
    }
  }
  // RES-106. Before answers are checked, so they are checked against the final
  // wording. Only a question that can't work without its diagram is a warning.
  // RES-131. A question that can't work without its diagram is replaced by
  // one on the same skill; the warning is left for when that fails too.
  const settledDiagrams = await settleMissingDiagrams({
    job,
    parsed,
    omissions: [...(diagramFill.omitted || []), ...(diagramRepair.omissions || [])],
    questionBank,
    deps,
    storage,
    callAi: trackedCallAi,
    model: generationModel,
    signal: deps.signal,
  });
  contentWarnings.push(...settledDiagrams.warnings);
  // A textbook replacement's answer was solved twice against its diagram.
  for (const row of settledDiagrams.answerRows) bankAnswerKeys.add(answerRowKey(row));
  if (settledDiagrams.bankUsed.length) {
    // The job's record of the bank says where every textbook question went.
    const replacedSlot = (entry) => settledDiagrams.bankUsed.some((used) => used.questionNumber === entry.questionNumber &&
      String(used.partLabel || "") === String(entry.partLabel || "") && String(used.section || "") === String(entry.section || ""));
    questionBank = { ...questionBank, mode: questionBank.mode === "none" ? "first" : questionBank.mode,
      used: [...(questionBank.used || []), ...settledDiagrams.bankUsed], skipped: (questionBank.skipped || []).filter((entry) => !replacedSlot(entry)) };
  }
  throwIfCancelled(deps);
  // A repaired or omitted diagram changes the document, and `raw` is what a
  // retry or a revision re-reads — so it has to be the document that was built.
  if (diagramRepair.changed || settledDiagrams.replaced.length) raw = JSON.stringify(parsed, withoutSourceImageBytes, 2);
  throwIfCancelled(deps);

  // The verbatim flags exempt a body from the de-AI punctuation backstop, so
  // only the pipeline may grant them (below, for verified sources). Scrub any
  // the model emitted for its own text.
  stripVerbatimFlags(parsed);

  // Guarantee the rendered text equals the verified source bytes. The stimulus
  // is applied when the model chose to present a reading text, or unconditionally
  // for types whose stimulus is intrinsic (practice papers), so skill-based
  // resources are never forced to carry a passage they did not ask for.
  if (passageSourcing.used) applySourcedPassage(parsed, passageSourcing.sourced);
  if (stimulusSourcing.used) {
    const modelIncludedStimulus = Array.isArray(parsed.stimulus) && parsed.stimulus.length > 0;
    const applyTexts = modelIncludedStimulus
      || STIMULUS_REQUIRED_RESOURCE_TYPES.has(job.resourceType);
    // Sourced images are applied unconditionally. The model never writes them,
    // so there is no model-authored version to defer to — and the planner
    // asking for a visual is itself the decision that the resource wants one.
    const appliedStimulus = applySourcedStimulus(
      parsed,
      applyTexts ? stimulusSourcing.texts : [],
      stimulusSourcing.visuals
    );
    if (job.resourceType === "topic-booklet") {
      applyTopicBookletStimulusPlacement(
        parsed,
        appliedStimulus.texts,
        appliedStimulus.images
      );
    }
    // Revisions and repair attempts re-read generatedJson, not the DOCX. Store
    // the hydrated verified text and resolved per-topic excerpts rather than
    // the model's selector-only draft, or a later edit would lose its sources.
    raw = JSON.stringify(parsed, withoutSourceImageBytes, 2);
  }
  if (isEnglishSubject(job.subject) && applyEnglishIntegrity(job, parsed)) {
    raw = JSON.stringify(parsed, withoutSourceImageBytes, 2);
  }
  // RES-101. The resource title never names a text the tutor chose to replace.
  if (replacedNamedTexts.length) {
    const named = renameReplacedTexts(parsed, replacedNamedTexts);
    if (named.retitled) raw = JSON.stringify(parsed, withoutSourceImageBytes, 2);
    if (named.retitled || named.stillNamed) resourceEvent(job, "stimulus.replaced_text_named", { retitled: named.retitled, stillNamed: named.stillNamed }, named.stillNamed ? "warn" : "info");
  }

  // Verification pass: clean and cross-check maths working out. A topic booklet
  // carries its answers as { subTopicAnswers, endQuizAnswers } rather than one
  // flat array — the sub-topics restart their question numbering, so a flat
  // array could not say which question it answered. Each group is verified in
  // its own right; guarding on Array.isArray alone would silently skip the
  // booklet, which is the type that most needs the pass.
  if (!(includesWorking(answerMode) && job.subject === "maths")) resourceEvent(job, "stage.skipped", { stageId: "answers.verify", reason: "no_worked_maths_answers" });
  if (includesWorking(answerMode) && job.subject === "maths") {
    for (const group of answerGroupsFor(parsed)) {
      try {
        // A bank answer was solved twice against the textbook diagram, which
        // the checker cannot see, so only the generated answers go to it.
        const generatedRows = group.rows.filter((row) => !isBankAnswer(row));
        const verified = await verifyMathsAnswers({
          job,
          parsed: { ...parsed, answers: generatedRows },
          apiKey: null,
          callAi: trackedCallAi,
          signal: deps.signal,
        });
        const checked = [...verified.answers];
        group.replace(parsed, group.rows.map((row) => (isBankAnswer(row) ? row : checked.shift())));
      } catch (err) {
        if (!usePlan || !canKeepDraftAfterReview(err)) throw err;
        reviewStatus = "draft";
        if (!contentWarnings.some((w) => w.code === "RESOURCE_ANSWER_REVIEW_UNAVAILABLE")) contentWarnings.push({
          code: "RESOURCE_ANSWER_REVIEW_UNAVAILABLE", message: "We couldn't finish checking the answers. Check them before printing." });
        resourceEvent(job, "review.draft_retained", { stageId: "answers.verify", outcome: "draft", errorCode: err?.code || "REVIEW_FAILED", recoveryDecision: "keep_draft" }, "warn");
      }
      throwIfCancelled(deps);
    }
  }

  try {
    const saved = await saveGeneratedResource({
      job, reviewWarnings: contentWarnings, reviewStatus, contentReview,
      // RES-145. As for a planned resource: one question the build refuses is
      // left out with a warning, not allowed to fail a long booklet.
      leaveOutQuestions: usePlan || inSections,
      parsed,
      storage,
      buildDocx,
      clock,
      model: generationModel,
      callAi: trackedCallAi,
      signal: deps.signal,
      enableFixer: deps.enableAiFixer !== false,
      editorMode: deps.bookletEditor || "off",
      pdfConverter: deps.pdfConverter || null,
    });
    const sourceWarnings = [passageSourcing.warning, stimulusSourcing.warning]
      .filter(Boolean)
      .map((message) => ({
        code: "PUBLIC_DOMAIN_SOURCE_FALLBACK",
        message,
      }));
    return {
      ...saved,
      warnings: [
        ...(saved.warnings || []),
        ...diagramRepair.warnings.filter((w) => w.code !== "OPTIONAL_DIAGRAM_OMITTED"),
        ...sourceWarnings,
        ...referenceWarnings(uploadedContent),
      ],
      omittedDiagrams: settledDiagrams.notes,
      ...replacedQuestionsPatch(settledDiagrams.replaced, saved.replacedQuestions),
      ...diagramRepairPatch(diagramRepair),
      ...(questionBank.mode !== "none"
        ? { questionBankUsage: { mode: questionBank.mode, slots: questionBank.slots || 0, used: questionBank.used || [], skipped: questionBank.skipped || [] } }
        : {}),
      effectiveModel: generationModel,
      effectiveProvider: providerForModel(generationModel),
      usageByProvider,
      ...sourceState,
    };
  } catch (err) {
    if (raw && !err.rawAiText) err.rawAiText = raw;
    err.usageByProvider = { ...usageByProvider };
    throw err;
  }
}

/**
 * Post-generation verification pass for maths practice paper answers.
 * Asks the active generation model to review every answer+workingOut pair for:
 *  - meta-commentary / self-corrections in workingOut
 *  - answer ≠ working conclusion mismatches
 *  - mathematical errors
 * Returns a new parsed object with the corrected answers array.
 * Any model failure propagates so the queue can repair or fail over rather than
 * silently ship an unverified mark scheme.
 */
async function verifyMathsAnswers(args) {
  return resourceStage(args.job, "answers.verify", () => verifyMathsAnswersLogged(args));
}

async function verifyMathsAnswersLogged({ job, parsed, apiKey, signal, callAi = callAiForResource }) {
  const rows = parsed.answers;
  if (!rows.length) { resourceEvent(job, "stage.skipped", { stageId: "answers.verify", reason: "no_answers_to_check" }); return parsed; }
  if (rows.length > WORKSHEET_BATCH_SIZE) {
    const answers = [];
    for (let offset = 0; offset < rows.length; offset += WORKSHEET_BATCH_SIZE) {
      const verified = await verifyMathsAnswers({ job, parsed: { ...parsed, answers: rows.slice(offset, offset + WORKSHEET_BATCH_SIZE) }, apiKey, signal, callAi });
      answers.push(...verified.answers);
    }
    return { ...parsed, answers };
  }
  const answersJson = rows
    .map((row, index) => `${index + 1}. ${JSON.stringify(row)}`)
    .join("\n");
  const systemPrompt = `You are a senior mathematics teacher proof-reading a mark scheme.

For each answer entry, review and correct:
1. CLEAN WORKING: "workingOut" must read like a teacher's whiteboard solution. Remove any "Wait", "Actually", "Let me re-check", "Note:", self-corrections, or meta-commentary. Rewrite those steps cleanly and correctly. Keep the short plain-English reasons that explain a step (e.g. "Co-interior angles add to 180°") — they are part of the solution, not commentary.
2. COMPLETENESS: Every step must be shown. If a step is skipped, or a logical leap (a rule, property, theorem or choice of method) is left unexplained, add the missing step or a one-sentence reason. If an answer has little or no working, make sure one sentence says why it is the answer.
3. CONSISTENCY: The value in "answer" must match exactly what "workingOut" concludes. If they disagree, fix "answer" to match the correct conclusion of the working.
4. ACCURACY: If you spot a calculation error in "workingOut", correct both "workingOut" and "answer".

Return ONLY corrections, as valid JSON, for the entries you actually changed:
{ "corrections": [{ "index": number, "answer": string, "workingOut": string }, ...] }
"index" is the entry's number in the list below. Leave out any entry you would not change. No preamble, no explanation, no markdown code fences.`;

  const userMessage = `Review this mark scheme. Each entry is numbered; return corrections by index.\n\n${answersJson}`;

  try {
    const model = modelForResourceJob(job);
    const { parsed: verifiedParsed } = await callAi({
      purpose: "answers.verify",
      optionalReview: usesPlannedGeneration(job),
      apiKey,
      model,
      // Raised from 8000: thinking tokens come out of this budget, and a
      // truncated mark scheme here would silently fall back to the unverified
      // answers below.
      maxTokens: RESOURCE_VERIFY_MAX_TOKENS,
      // Proof-reading an existing answers array is a narrower job than writing
      // the resource, so it runs at lower effort to protect the 540s budget.
      effort: RESOURCE_VERIFY_EFFORT,
      systemPrompt,
      userMessage,
      signal,
      responseSchema: buildVerifiedAnswersSchema(),
      stageLabel: `Checking ${rows.length} answers`,
    });

    const corrections = Array.isArray(verifiedParsed?.corrections)
      ? verifiedParsed.corrections
      : null;
    if (!corrections) {
      const err = new Error("Answer verification returned an invalid response shape");
      err.modelFailure = true;
      throw err;
    }

    // Merge onto the original rows rather than replacing them: only `answer` and
    // `workingOut` are the pass's business, and everything else on the row —
    // marks, and the sub-topic or section that says which question it answers —
    // has to survive untouched.
    const verifiedAnswers = rows.map((row) => ({ ...row }));
    let applied = 0;
    for (const correction of corrections) {
      const target = verifiedAnswers[Number(correction?.index) - 1];
      if (!target) continue;
      target.answer = correction.answer;
      target.workingOut = correction.workingOut;
      applied += 1;
    }

    resourceEvent(job, "answers.verified", { stageId: "answers.verify", questionCount: rows.length, fixedCount: applied });

    return { ...parsed, answers: verifiedAnswers };
  } catch (err) {
    // A cancellation must abort the whole job, not be swallowed as a soft failure.
    if (isCancellationError(err) || err?.resourceControl) throw err;
    err.modelFailure = true;
    throw err;
  }
}

function buildRepairSystemPrompt(job) {
  const answerMode = answerModeForJob(job);
  if (job.repairMode === "diagram") {
    return `${buildSystemPrompt(job.resourceType, {
      year: job.year,
      subject: job.subject,
      answerMode,
      hasStimulus: true,
    })}

Diagram repair mode:
- The user will provide a previous model response whose required diagram could not be rendered safely.
- Preserve every question, answer, mark, section, title, and all non-diagram content.
- Correct only the failing diagram object and its diagramRequired flag.
- Keep diagramRequired true when the question depends on the diagram.
- Use only a supported diagram type and its documented semantic fields.
- Do not add renderer layout fields such as coordinates, canvas size, paths, SVG, scale, or positioning.
- Return the complete corrected resource as valid JSON. No markdown code fences. No explanation.`;
  }

  return `${buildSystemPrompt(job.resourceType, {
    year: job.year,
    subject: job.subject,
    answerMode,
    hasStimulus: true,
  })}

Repair mode:
- The user will provide a previous model response that failed JSON parsing or DOCX schema validation.
- Preserve the educational content, question intent, marks, answers, and marking guide as much as possible.
- Fix only the JSON structure and schema compatibility issues.
- Exception: if the failure reason says a marking guide response describes an answer instead of giving it, rewrite every such response as the model answer itself, following the MODEL ANSWER RULES above.
- Return ONLY valid JSON matching the schema above. No markdown code fences. No explanation.`;
}

function buildRepairUserMessage(job) {
  const previous = String(job.generatedJson || "").trim();
  // Prefer the technical detail (when present) so the repair prompt sees the
  // real failure reason rather than the friendlier tutor-facing summary.
  const error = String(
    job.errorDetail || job.error || job.lastErrorDetail || job.lastError || ""
  ).trim();
  return [
    "Repair this previous model response so it is valid JSON for the requested resource schema.",
    error ? `Failure reason:\n${error}` : null,
    `Previous model response:\n${previous}`,
  ]
    .filter(Boolean)
    .join("\n\n---\n\n");
}

function canRepairJob(job) {
  // Rewriting a reviewed planned resource in one call would bypass its scope gate.
  if (usesPlannedGeneration(job)) return false;
  // RES-145. A resource written in sections is too long for one call to
  // rewrite: that is why it was written in sections.
  if (writtenInSections(job)) return false;
  return (
    typeof job?.generatedJson === "string" &&
    job.generatedJson.trim().length > 0 &&
    !job.outputPath &&
    // A job whose diagrams already exhausted per-diagram repair (RES-34) is not
    // handed to the whole-document path. That path rewrites every question to
    // fix one picture, and it has strictly less to work with than the pass that
    // just failed — it sees the document, not the render error for each diagram.
    // Regenerating is both cheaper and likelier to work.
    job.diagramRepairExhausted !== true
  );
}

function diagramRepairModeForJob(job) {
  return ["DIAGRAM_LAYOUT_ERROR", "DIAGRAM_RENDER_ERROR"].includes(
    job?.errorCode || job?.lastErrorCode
  );
}

async function runRepairPipeline(job, deps) {
  return resourceStage(job, "repair", () => runRepairPipelineLogged(job, deps));
}

async function runRepairPipelineLogged(job, deps) {
  for (const stageId of ["references", "sourcing.passage", "sourcing.stimulus", "plan.v2", "content.review.v1", "diagrams.fill", "answers.verify"]) resourceEvent(job, "stage.skipped", { stageId, reason: "dedicated_repair_pipeline" });
  const {
    storage,
    clock,
    callAi = callAiForResource,
    buildDocx = buildResourceDocx,
  } = deps;
  if (!storage) throw new TypeError("runRepairPipeline requires storage");
  if (!job?.jobId) throw new TypeError("runRepairPipeline requires job.jobId");
  if (!canRepairJob(job)) {
    throw new Error("Job does not have repairable generated JSON");
  }

  throwIfCancelled(deps);
  const answerMode = answerModeForJob(job);
  const repairModel = modelForResourceJob(job);
  const usageByProvider = {};
  const trackedCallAi = createTrackedAiCaller({ job, deps, callAi, usageByProvider });
  const { parsed, raw } = await trackedCallAi({
    purpose: "document.repair",
    model: repairModel,
    maxTokens: maxTokensForResourceJob(job),
    effort: RESOURCE_GENERATION_EFFORT,
    systemPrompt: buildRepairSystemPrompt(job),
    userMessage: buildRepairUserMessage(job),
    signal: deps.signal,
    // Same schema as the generation being repaired, so a repair cannot drift off
    // shape and fail validation a step later. Two deliberate exceptions:
    // stimulus stays permitted, because repair must preserve what the document
    // already had rather than strip it for sourcing nothing this time; and maths
    // is repaired unconstrained, because the generation schema pins `diagram` to
    // null and would delete every diagram the fill pass just built.
    responseSchema: isEnglishSubject(job.subject)
      ? buildResponseSchema(job.resourceType, {
          subject: job.subject,
          answerMode,
          hasStimulus: true,
        })
      : null,
    mathBearing: !isEnglishSubject(job.subject),
  });
  throwIfCancelled(deps);

  const missingDiagrams = await fillMissingDiagrams({ job, parsed, callAi: trackedCallAi, model: repairModel, signal: deps.signal });
  let diagramRepair;
  let settledDiagrams;
  try {
    diagramRepair = await runDiagramRepairPass({
      job,
      parsed,
      deps,
      callAi: trackedCallAi,
      model: repairModel,
    });
    // RES-131. As in generation: reworded, replaced, or warned about last.
    settledDiagrams = await settleMissingDiagrams({
      job, parsed, omissions: [...missingDiagrams, ...(diagramRepair.omissions || [])],
      deps, storage, callAi: trackedCallAi, model: repairModel, signal: deps.signal,
    });
  } catch (err) {
    if (raw && !err.rawAiText) err.rawAiText = raw;
    err.usageByProvider = { ...usageByProvider };
    throw err;
  }
  throwIfCancelled(deps);

  try {
    const saved = await saveGeneratedResource({
      job,
      parsed,
      storage,
      buildDocx,
      clock,
      // RES-134. This is the repair: nothing comes after it.
      leaveOutQuestions: true,
      model: repairModel,
      callAi: trackedCallAi,
      signal: deps.signal,
      enableFixer: deps.enableAiFixer !== false,
      editorMode: deps.bookletEditor || "off",
      pdfConverter: deps.pdfConverter || null,
    });
    return {
      ...saved,
      warnings: [...(saved.warnings || []), ...settledDiagrams.warnings, ...diagramRepair.warnings.filter((w) => w.code !== "OPTIONAL_DIAGRAM_OMITTED")],
      omittedDiagrams: settledDiagrams.notes,
      ...replacedQuestionsPatch(settledDiagrams.replaced, saved.replacedQuestions),
      ...diagramRepairPatch(diagramRepair),
      effectiveModel: repairModel,
      effectiveProvider: providerForModel(repairModel),
      usageByProvider,
    };
  } catch (err) {
    if (raw && !err.rawAiText) err.rawAiText = raw;
    err.usageByProvider = { ...usageByProvider };
    throw err;
  }
}

function isRevisionJob(job) {
  return job?.derivation === "revision" && Boolean(job?.derivedFromJobId);
}

function buildRevisionSystemPrompt(job) {
  const answerMode = answerModeForJob(job);
  return `${buildSystemPrompt(job.resourceType, {
    year: job.year,
    subject: job.subject,
    answerMode,
    hasStimulus: true,
  })}

Revision mode:
- The user will give you a resource you generated earlier and one instruction describing a change to make to it.
- Make that change, and only that change.
- Every question, part, option, answer, mark, section, heading, stimulus and title the instruction does not ask you to change must come back exactly as it was given to you, word for word.
- Do not renumber, reorder, reword, rebalance or otherwise improve content the instruction did not mention, even where you can see a better version of it.
- Keep the same resource type, structure and answer mode as the original.
- Return the complete revised resource as valid JSON. No markdown code fences. No explanation.`;
}

function buildRevisionUserMessage({ job, sourceJob, uploadedContent }) {
  const previous = String(sourceJob?.generatedJson || "").trim();
  const instruction = String(job?.revisionInstruction || "").trim();
  const references = (Array.isArray(uploadedContent) ? uploadedContent : [])
    .map((file) => `Reference file: ${file.fileName}\n${file.content}`)
    .join("\n\n");
  return [
    "Revise this resource.",
    `Change requested:\n${instruction}`,
    references
      ? `Source material the resource was built from:\n${references}`
      : null,
    `Resource to revise:\n${previous}`,
  ]
    .filter(Boolean)
    .join("\n\n---\n\n");
}

/**
 * Stringify with sorted keys, so two objects that differ only in key order
 * fingerprint the same. Key order is not meaningful in the generated resource
 * and does vary between model responses.
 */
function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}

/**
 * Every top-level question in a generated resource, keyed by where it sits.
 *
 * The schemas nest questions differently per resource type — `questions`,
 * `sections[].questions`, `subTopics[].practiceQuestions`, `blocks[].questions`
 * — so this walks the whole tree rather than knowing each shape. A question is
 * an object with both a `stem` and a `number`; parts carry a `stem` and a
 * `label` instead, and are folded into their parent's fingerprint rather than
 * counted separately, so one edited part reports as one changed question.
 */
function collectRevisionQuestions(value, path = "", into = new Map()) {
  if (Array.isArray(value)) {
    value.forEach((child, index) =>
      collectRevisionQuestions(child, `${path}[${index}]`, into)
    );
    return into;
  }
  if (!value || typeof value !== "object") return into;

  if (typeof value.stem === "string" && Number.isFinite(Number(value.number))) {
    into.set(path, {
      label: `Q${value.number}`,
      fingerprint: stableStringify(value),
    });
    return into;
  }

  for (const [key, child] of Object.entries(value)) {
    collectRevisionQuestions(child, path ? `${path}.${key}` : key, into);
  }
  return into;
}

function formatLabelList(labels) {
  const unique = [...new Set(labels)];
  if (unique.length <= 3) return unique.join(", ");
  return `${unique.slice(0, 3).join(", ")} and ${unique.length - 3} more`;
}

/**
 * Compare the resource a revision started from with what came back.
 *
 * A revision is asked to change one thing and told to reproduce the rest
 * verbatim, but nothing enforces that — and a silent rewrite of a question the
 * tutor was happy with is the exact failure this feature exists to prevent. So
 * the two versions are diffed question by question and the result is recorded
 * on the job.
 *
 * The model is never told which questions the instruction "should" have
 * touched, and neither are we: intent cannot be recovered from free text. So
 * the summary is always stored, and it is escalated to a warning only when more
 * than one question moved, on the grounds that a targeted instruction usually
 * changes one. That will occasionally flag a legitimately broad revision
 * ("make every question harder"), which costs a tutor one glance — the reverse
 * mistake costs them a mangled resource they did not check.
 */
function detectRevisionChanges(previousRaw, revised) {
  let previous;
  try {
    previous = JSON.parse(String(previousRaw || ""));
  } catch {
    // Nothing to compare against. A revision is still a perfectly good result,
    // so this reports no changes rather than failing the job.
    return null;
  }

  const before = collectRevisionQuestions(previous);
  const after = collectRevisionQuestions(revised);

  const changed = [];
  const removed = [];
  for (const [questionPath, item] of before) {
    const match = after.get(questionPath);
    if (!match) removed.push(item.label);
    else if (match.fingerprint !== item.fingerprint) changed.push(item.label);
  }
  const added = [...after]
    .filter(([questionPath]) => !before.has(questionPath))
    .map(([, item]) => item.label);

  const titleChanged =
    typeof previous?.title === "string" &&
    typeof revised?.title === "string" &&
    previous.title !== revised.title;

  const total = changed.length + added.length + removed.length;
  if (!total && !titleChanged) return null;

  const parts = [];
  if (changed.length) parts.push(`changed ${formatLabelList(changed)}`);
  if (added.length) parts.push(`added ${formatLabelList(added)}`);
  if (removed.length) parts.push(`removed ${formatLabelList(removed)}`);
  if (titleChanged) parts.push("changed the title");

  return {
    changed,
    added,
    removed,
    titleChanged,
    total,
    summary: `This revision ${parts.join(", ")}.`,
  };
}

function revisionDriftWarnings(changes) {
  if (!changes || changes.total <= 1) return [];
  return [{
    code: "REVISION_CHANGED_MULTIPLE",
    changedCount: changes.total,
    message: `${changes.summary} Check anything you did not ask it to change.`,
  }];
}

/**
 * Regenerate a resource from the one it is revising plus a tutor's instruction.
 *
 * Deliberately close to runRepairPipeline: same shape of call (previous
 * response in, complete replacement out), same DOCX save path. The differences
 * are that the instruction comes from a tutor rather than a parse failure, the
 * source JSON is read off the job being revised rather than this one, and the
 * original's reference files are re-attached so an instruction like "take Q3
 * from the same past paper" has something to work from.
 *
 * The source JSON is deliberately NOT copied onto the revision's own document.
 * `generatedJson` on an unfinished job means "a previous attempt produced this
 * and it needs repairing" — see canRepairJob — so a revision carrying its
 * source there would be picked up by the repair path instead of this one.
 */
async function runRevisionPipeline(job, deps) {
  return resourceStage(job, "revision", () => runRevisionPipelineLogged(job, deps));
}

async function runRevisionPipelineLogged(job, deps) {
  for (const stageId of ["sourcing.passage", "sourcing.stimulus", "plan.v2", "content.review.v1", "diagrams.fill", "answers.verify"]) resourceEvent(job, "stage.skipped", { stageId, reason: "revision_uses_existing_resource" });
  const {
    db,
    storage,
    clock,
    callAi = callAiForResource,
    buildDocx = buildResourceDocx,
    extractText = null,
  } = deps;
  if (!db) throw new TypeError("runRevisionPipeline requires db");
  if (!storage) throw new TypeError("runRevisionPipeline requires storage");
  if (!job?.jobId) throw new TypeError("runRevisionPipeline requires job.jobId");
  if (!job.derivedFromJobId) {
    throw new Error("Revision job is missing the resource it revises");
  }

  throwIfCancelled(deps);

  const sourceSnap = await db
    .collection("resourceJobs")
    .doc(job.derivedFromJobId)
    .get();
  if (!sourceSnap.exists) {
    throw new Error("The resource this revision was based on no longer exists");
  }
  const sourceJob = sourceSnap.data() || {};
  if (
    typeof sourceJob.generatedJson !== "string" ||
    !sourceJob.generatedJson.trim()
  ) {
    throw new Error(
      "The resource this revision was based on no longer has a stored generation"
    );
  }

  const answerMode = answerModeForJob(job);
  const revisionModel = modelForResourceJob(job);
  const usageByProvider = {};
  const trackedCallAi = createTrackedAiCaller({ job, deps, callAi, usageByProvider });
  const uploadedContent = await downloadUploadedContent({
    job, storage, extractText, callAi: trackedCallAi, visionModel: referenceVisionModel(revisionModel), signal: deps.signal,
    pdfConverter: deps.pdfConverter || null,
  });
  throwIfCancelled(deps);

  const { parsed, raw } = await trackedCallAi({
    purpose: "revision.write",
    model: revisionModel,
    maxTokens: maxTokensForResourceJob(job),
    effort: RESOURCE_GENERATION_EFFORT,
    systemPrompt: buildRevisionSystemPrompt(job),
    userMessage: buildRevisionUserMessage({ job, sourceJob, uploadedContent }),
    signal: deps.signal,
    // Same two exceptions as the repair path: stimulus stays permitted so a
    // revision preserves what the document already had, and maths is left
    // unconstrained because the generation schema pins `diagram` to null and
    // would strip every diagram the original was built with.
    responseSchema: isEnglishSubject(job.subject)
      ? buildResponseSchema(job.resourceType, {
          subject: job.subject,
          answerMode,
          hasStimulus: true,
        })
      : null,
    mathBearing: !isEnglishSubject(job.subject),
  });
  throwIfCancelled(deps);

  // Before the diagram pass, deliberately: a question's drift fingerprint covers
  // its diagram, so repairing or omitting one would otherwise be reported to the
  // tutor as the revision having rewritten a question it never touched.
  const revisionChanges = detectRevisionChanges(sourceJob.generatedJson, parsed);

  const missingDiagrams = await fillMissingDiagrams({ job, parsed, callAi: trackedCallAi, model: revisionModel, signal: deps.signal });
  let diagramRepair;
  let settledDiagrams;
  try {
    diagramRepair = await runDiagramRepairPass({
      job,
      parsed,
      deps,
      callAi: trackedCallAi,
      model: revisionModel,
    });
    // RES-131. As in generation: reworded, replaced, or warned about last. A
    // revision never asked the question bank, so its first look is here.
    settledDiagrams = await settleMissingDiagrams({
      job, parsed, omissions: [...missingDiagrams, ...(diagramRepair.omissions || [])],
      deps, storage, callAi: trackedCallAi, model: revisionModel, signal: deps.signal,
    });
  } catch (err) {
    if (raw && !err.rawAiText) err.rawAiText = raw;
    err.usageByProvider = { ...usageByProvider };
    throw err;
  }
  throwIfCancelled(deps);

  try {
    const saved = await saveGeneratedResource({
      job,
      parsed,
      storage,
      buildDocx,
      clock,
      model: revisionModel,
      callAi: trackedCallAi,
      signal: deps.signal,
      enableFixer: deps.enableAiFixer !== false,
      editorMode: deps.bookletEditor || "off",
      pdfConverter: deps.pdfConverter || null,
    });
    return {
      ...saved,
      warnings: [
        ...revisionDriftWarnings(revisionChanges),
        ...settledDiagrams.warnings,
        ...diagramRepair.warnings.filter((w) => w.code !== "OPTIONAL_DIAGRAM_OMITTED"),
        ...saved.warnings,
        ...referenceWarnings(uploadedContent),
      ],
      omittedDiagrams: settledDiagrams.notes,
      ...replacedQuestionsPatch(settledDiagrams.replaced, saved.replacedQuestions),
      ...(settledDiagrams.bankUsed.length ? { questionBankUsage: { mode: "first", slots: settledDiagrams.bankUsed.length, used: settledDiagrams.bankUsed, skipped: [] } } : {}),
      ...diagramRepairPatch(diagramRepair),
      revisionChanges,
      effectiveModel: revisionModel,
      effectiveProvider: providerForModel(revisionModel),
      usageByProvider,
    };
  } catch (err) {
    if (raw && !err.rawAiText) err.rawAiText = raw;
    err.usageByProvider = { ...usageByProvider };
    throw err;
  }
}

function errorMessage(err) {
  return err?.message || String(err || "Unknown resource generation error");
}

async function finalizeResourceJobAttempt({ db, jobId, attemptId, patch, clock }) {
  if (!db) throw new TypeError("finalizeResourceJobAttempt requires db");
  if (!jobId) throw new TypeError("finalizeResourceJobAttempt requires jobId");
  if (!attemptId) throw new TypeError("finalizeResourceJobAttempt requires attemptId");

  const jobRef = db.collection("resourceJobs").doc(jobId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    if (!snap.exists) return false;

    const current = snap.data() || {};
    if (current.status !== "processing" || current.attemptId !== attemptId) {
      return false;
    }

    // A cancel that lands mid-attempt must survive a requeue: the next claim
    // clears cancelRequested, so a looping job could never be stopped.
    if (patch.status === "pending" && current.cancelRequested) {
      tx.update(jobRef, {
        status: "cancelled",
        cancelRequested: false,
        error: null,
        errorCode: null,
        errorDetail: null,
        startedAt: null,
        completedAt: now(),
        attemptId: null,
        lastAttemptId: attemptId,
        leaseExpiresAt: null,
      });
      return "cancelled";
    }

    const nextPatch = { ...patch };
    const startMs = current.startedAt?.toMillis?.();
    if (Number.isFinite(startMs)) nextPatch.activeElapsedMs = (current.activeElapsedMs || 0) + Math.max(0, (clock ? clock().getTime() : Date.now()) - startMs);
    if (patch.usageByProvider) {
      nextPatch.usageByProvider = mergeUsageByProvider(
        current.usageByProvider,
        patch.usageByProvider
      );
    }
    if (patch.status === "complete" && current.failover) {
      nextPatch.failover = {
        ...current.failover,
        completedAt: patch.completedAt || now(),
      };
    }
    tx.update(jobRef, {
      ...nextPatch,
      attemptId: null,
      lastAttemptId: attemptId,
      leaseExpiresAt: null,
    });
    return true;
  });
}

function mergeUsageByProvider(...records) {
  const merged = {};
  for (const record of records) {
    for (const [provider, usage] of Object.entries(record || {})) {
      addUsage(merged, provider, usage);
    }
  }
  return merged;
}

// The models a job has already tried, as current IDs, so a retired entry still
// counts its choice as attempted and the fallback cannot loop back to it.
function attemptedModelsForJob(job) {
  const attempted = Array.isArray(job?.attemptedModels) ? job.attemptedModels : [];
  return attempted.map(currentModelFor).filter(Boolean);
}

function fallbackTargetForJob(job) {
  const activeModel = modelForResourceJob(job);
  const target = backupModelFor(activeModel);
  const attempted = new Set(attemptedModelsForJob(job));
  return target && !attempted.has(target) ? target : null;
}

async function queueResourceFallback({ db, storage, job, err, clock }) {
  if (!db) throw new TypeError("queueResourceFallback requires db");
  const targetModel = fallbackTargetForJob(job);
  if (!targetModel) return false;

  const failure = classifyResourceFailure(err);
  if (!failure.failoverEligible) return false;

  // Confirm ownership before touching the attempt-isolated output. The
  // transaction below repeats this fence after cleanup so a cancellation or a
  // newer worker that wins the race cannot be overwritten by the handoff.
  const jobRef = db.collection("resourceJobs").doc(job.jobId);
  const ownershipSnap = await jobRef.get();
  if (!ownershipSnap.exists) return false;
  const ownedJob = ownershipSnap.data() || {};
  if (
    ownedJob.status !== "processing" ||
    ownedJob.attemptId !== job.attemptId ||
    ownedJob.cancelRequested
  ) {
    return false;
  }

  await deleteAttemptOutputs({
    storage,
    jobId: job.jobId,
    attemptId: job.attemptId,
  });

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    if (!snap.exists) return false;
    const current = snap.data() || {};
    if (current.status !== "processing" || current.attemptId !== job.attemptId) {
      return false;
    }

    const activeModel = modelForResourceJob(current);
    const currentTarget = fallbackTargetForJob(current);
    if (!currentTarget || currentTarget !== targetModel || current.cancelRequested) {
      return false;
    }
    const queuedAt = now(clock);
    const failureAttempt = {
      model: activeModel,
      provider: providerForModel(activeModel),
      reasonCode: failure.reasonCode,
      safeReason: failure.message,
      failedAt: queuedAt,
    };
    // RES-78. These tokens are in the failed attempt's usage merged below, so
    // the next attempt must not count them again.
    const { aiUsage: _countedBankUsage, readerUsage: _countedReaderUsage, ...bankUsage } = current.stimulusBankUsage || {};
    tx.update(jobRef, {
      ...(current.stimulusBankUsage ? { stimulusBankUsage: bankUsage } : {}),
      status: "fallback_pending",
      activeElapsedMs: (current.activeElapsedMs || 0) + Math.max(0, (clock ? clock().getTime() : Date.now()) - (current.startedAt?.toMillis?.() || Date.now())),
      activeModel: targetModel,
      fallbackUsed: true,
      failover: {
        fromModel: activeModel,
        toModel: targetModel,
        reasonCode: failure.reasonCode,
        safeReason: failure.message,
        queuedAt,
        completedAt: null,
      },
      failureAttempts: [
        ...(Array.isArray(current.failureAttempts) ? current.failureAttempts : []),
        failureAttempt,
      ],
      usageByProvider: mergeUsageByProvider(
        current.usageByProvider,
        err?.usageByProvider
      ),
      generatedJson: null,
      outputPath: null,
      outputFileName: null,
      previewPath: null,
      warnings: [],
      // Cleared with the generation they describe: the other provider starts
      // from nothing, and its diagrams get their own repair budget.
      diagramRepairs: null,
      omittedDiagrams: [],
      replacedQuestions: [],
      diagramRepairExhausted: false,
      error: null,
      errorCode: null,
      errorStage: null,
      errorDetail: null,
      cancelRequested: false,
      attemptId: null,
      lastAttemptId: job.attemptId,
      leaseExpiresAt: null,
      startedAt: null,
      completedAt: null,
    });
    return true;
  });
}

/** What kind of request a job is. None of it is content or a name. */
function jobShape(job) {
  return {
    subject: job?.subject, year: job?.year === undefined || job?.year === null ? undefined : String(job.year), resourceType: job?.resourceType, answerMode: job?.answerMode,
    revision: Boolean(String(job?.revisionInstruction || "").trim()) || undefined,
  };
}

async function emitResourceTerminal({ db, job, outcome, errorCode, failure = null, clock }) {
  let current = job;
  try { const snap = await db.collection("resourceJobs").doc(job.jobId).get(); if (snap.exists) current = snap.data(); }
  catch { resourceEvent(job, "summary.unavailable", { reason: "job_read_failed" }, "warn"); }
  // RES-134. A failed job says what failed, where, and on which question:
  // `failure` is the code, the safe reason and the stage, none of it content.
  resourceEvent(job, `job.${outcome === "complete" ? "completed" : outcome}`, {
    ...terminalFields(current, outcome, clock ? clock() : new Date()), ...jobShape(current), ...(failure || {}), errorCode,
    reviewStatus: current.reviewStatus || "not_requested", warningCount: current.warnings?.length || 0,
    // RES-162. What the booklet cost along the way, so a search of final
    // events finds the jobs that lost questions or diagrams without opening each.
    warningCodes: [...new Set((current.warnings || []).map((warning) => String(warning?.code || "UNCODED").slice(0, 40)))].slice(0, 12),
    replacedCount: current.replacedQuestions?.length || 0, droppedCount: current.omittedDiagrams?.length || 0,
    fromBankCount: current.questionBankUsage?.used?.length || 0,
    editorOutcome: current.visualCheck?.editor?.outcome,
  }, outcome === "failed" ? "error" : "info");
  if (outcome === "complete") await recordResourceTiming({ db, job: current });
}

// RES-73. Every completed resource teaches the ETA. Revisions and repairs are
// a different amount of work from a fresh generation, so they are left out.
async function recordResourceTiming({ db, job }) {
  const progress = job.progress || {};
  // A health-check job runs while nobody else is queued, so it would teach
  // the estimate a speed tutors never see.
  // RES-145. A run that counted sections says nothing about time per question.
  if (job.healthCheck === true || isRevisionJob(job) || !(job.activeElapsedMs > 0) || !(progress.questionCount > 0) || progress.countUnit === "sections") return;
  try {
    await recordTimingSample(db, job, {
      questions: progress.questionCount,
      activeMs: job.activeElapsedMs,
      phaseMs: phaseDurations(progress.phaseStarts, job.activeElapsedMs),
      predictedMs: progress.initialEstimateMs,
      // RES-93. Real time from the last counted item to now, the end of the run.
      ...(progress.countsDoneAtMs > 0 ? { tailMs: Math.max(0, Date.now() - progress.countsDoneAtMs) } : {}),
    });
  } catch (err) {
    resourceEvent(job, "timing.unrecorded", { reason: String(err?.code || "write_failed") }, "warn");
  }
}

async function runQueueForTutor(createdBy, deps) {
  const {
    db,
    storage,
    clock,
    generationPipeline = runGenerationPipeline,
    repairPipeline = runRepairPipeline,
    revisionPipeline = runRevisionPipeline,
  } = deps;
  if (!db) throw new TypeError("runQueueForTutor requires db");
  if (!createdBy) throw new TypeError("runQueueForTutor requires createdBy");

  const outcomes = [];
  while (true) {
    if (deps.durableStages && outcomes.length) return outcomes;
    const job = await claimNextPendingJobForTutor({
      db,
      createdBy,
      clock,
      attemptIdFactory: deps.attemptIdFactory,
    });
    if (!job) return outcomes;
    job.invocationId = randomUUID();
    job.resourceLogSink = deps.resourceLogSink;
    resourceEvent(job, "worker.claimed", { generationVersion: job.generationVersion || 0,
      stageCount: job.stageCount, retryCount: job.stageRecoveryCount || 0, model: modelForResourceJob(job),
      queueCap: job.queueCap, extraTurn: job.extraTurn,
      queueWaitMs: job.queueTurnAt?.toMillis ? Date.now() - job.queueTurnAt.toMillis() : job.createdAt?.toMillis ? Date.now() - job.createdAt.toMillis() : undefined });
    if (diagramRepairModeForJob(job)) job.repairMode = "diagram";

    // Watch this attempt for a cancel request and abort the in-flight AI call.
    const watcher = (deps.startCancelWatcher || startCancelWatcher)({
      jobRef: job.ref,
      attemptId: job.attemptId,
    });
    const jobDeps = {
      ...deps,
      signal: watcher.signal,
      isCancelled: watcher.isCancelled,
    };

    if (deps.durableStages) {
      const providerBudget = Object.keys(job.providerLimits).length
        ? createProviderBudget({ db, job, limits: job.providerLimits, extraTurn: job.extraTurn, clock: clock && (() => clock().getTime()) })
        : null;
      jobDeps.providerBudget = providerBudget;
      jobDeps.callAi = createDurableCaller({
        job, db, storage, clock, providerBudget, callAi: deps.callAi || callAiForResource,
        fallbackModel: deps.enableFailover === false ? null : fallbackTargetForJob(job),
      });
    }

    const attemptRepair = async () => {
      try {
        return {
          result: await repairPipeline(job, jobDeps),
          error: null,
        };
      } catch (err) {
        if (isCancellationError(err) || err?.resourceControl) throw err;
        if (err?.rawAiText) job.generatedJson = err.rawAiText;
        return {
          result: null,
          error: errorMessage(err),
        };
      }
    };

    try {
      let result;
      let repaired = false;
      let repairError = null;
      if (canRepairJob(job)) {
        const repairAttempt = await attemptRepair();
        result = repairAttempt.result;
        repairError = repairAttempt.error;
        repaired = Boolean(result);
      }

      if (!result) {
        // A revision rebuilds an existing resource from a tutor's instruction;
        // everything else generates from the job's inputs. The repair path
        // above still applies to both, and still runs first, because a revision
        // whose own output failed to parse is repairable in exactly the same way.
        const buildPipeline = isRevisionJob(job) ? revisionPipeline : generationPipeline;
        try {
          result = await buildPipeline(job, jobDeps);
        } catch (err) {
          if (isCancellationError(err) || err?.resourceControl) throw err;
          if (err?.rawAiText) {
            const generationError = errorMessage(err);
            job.generatedJson = err.rawAiText;
            job.error = generationError;
            job.lastError = generationError;
            job.errorCode = err.code || null;
            job.lastErrorCode = err.code || null;
            job.repairMode = isDiagramRenderError(err) ? "diagram" : "schema";

            // Diagrams that exhausted their own repair budget are done: see
            // canRepairJob. Everything else still gets the whole-document pass.
            if (!err.diagramRepairExhausted && canRepairJob(job)) {
              const repairAttempt = await attemptRepair();
              result = repairAttempt.result;
              repairError = repairAttempt.error || repairError;
              repaired = Boolean(result);
              if (!result && repairAttempt.error && isDiagramRenderError(err)) {
                err.message = `${generationError} Diagram repair failed: ${repairAttempt.error}`;
              }
            }
          }
          if (!result) {
            if (job.generatedJson) err.rawAiText = job.generatedJson;
            throw err;
          }
        }
      }
      const finalized = await finalizeResourceJobAttempt({
        db, clock,
        jobId: job.jobId,
        attemptId: job.attemptId,
        patch: {
          ...result,
          effectiveModel: result.effectiveModel || result.model || modelForResourceJob(job),
          effectiveProvider:
            result.effectiveProvider || providerForModel(result.model || modelForResourceJob(job)),
          model: result.effectiveModel || result.model || modelForResourceJob(job),
          status: "complete",
          ...(job.generationVersion === 1 ? { fallbackUsed: Boolean(job.fallbackUsed || job.stageFallbackCount) } : {}),
          completedAt: now(clock),
          diagramRepairExhausted: false,
          diagramRepairs: result.diagramRepairs || null,
          omittedDiagrams: result.omittedDiagrams || [],
          // Always written, so a retry never keeps an earlier attempt's list.
          replacedQuestions: result.replacedQuestions || [],
          error: null,
          errorCode: null,
          errorStage: null,
          errorDetail: null,
          lastError: null,
          lastErrorCode: null,
          lastErrorDetail: null,
          cancelRequested: false,
        },
      });
      if (!finalized) {
        if (result.outputPath && storage) {
          await deleteStorageObject({ storage, path: result.outputPath });
        }
        if (result.previewPath && storage) {
          await deleteStorageObject({ storage, path: result.previewPath });
        }
        logger.warn("[runQueueForTutor] stale attempt completion ignored", {
          jobId: job.jobId,
          attemptId: job.attemptId,
        });
        resourceEvent(job, "worker.superseded", { outcome: "superseded" });
        outcomes.push({ jobId: job.jobId, status: "superseded" });
        continue;
      }
      await emitResourceTerminal({ db, job, outcome: "complete", clock });
      outcomes.push({
        jobId: job.jobId,
        status: "complete",
        repaired,
        ...(result.warnings?.length ? { warnings: result.warnings } : {}),
        ...(repairError ? { repairError } : {}),
      });
    } catch (err) {
      if (err?.code === "RESOURCE_STAGE_YIELD") {
        const resumed = await finalizeResourceJobAttempt({ db, clock, jobId: job.jobId, attemptId: job.attemptId,
          patch: {
            status: "pending", stageContinuation: true,
            queueTurnAt: now(clock),
            queueNotBefore: err.queueNotBeforeMs ? fromDate(new Date(err.queueNotBeforeMs)) : null,
            startedAt: null, error: null,
            // A parse/schema failure can hand off to repair after consuming this
            // invocation's call. Preserve that repair input across the yield.
            ...(job.generatedJson ? {
              generatedJson: storableGeneratedJson(job.generatedJson),
              lastError: job.error || job.lastError || null,
              lastErrorCode: job.errorCode || job.lastErrorCode || null,
              repairMode: job.repairMode || null,
            } : {}),
          } });
        const continuationOutcome = resumed === "cancelled" ? "cancelled" : resumed ? "pending" : "superseded";
        if (continuationOutcome === "cancelled") await emitResourceTerminal({ db, job, outcome: "cancelled", clock });
        resourceEvent(job, "worker.continued", { outcome: continuationOutcome });
        return [...outcomes, { jobId: job.jobId, status: continuationOutcome }];
      }
      // A tutor stopped the job mid-flight: finalize as cancelled, not failed.
      if (isCancellationError(err) || watcher.isCancelled()) {
        const finalized = await finalizeResourceJobAttempt({
          db, clock,
          jobId: job.jobId,
          attemptId: job.attemptId,
          patch: {
            status: "cancelled",
            cancelRequested: false,
            error: null,
            errorCode: null,
            errorDetail: null,
            completedAt: now(clock),
          },
        });
        if (!finalized) {
          resourceEvent(job, "worker.superseded", { outcome: "superseded" });
          outcomes.push({ jobId: job.jobId, status: "superseded" });
          continue;
        }
        await emitResourceTerminal({ db, job, outcome: "cancelled", clock });
        logger.info("[runQueueForTutor] job cancelled by request", {
          jobId: job.jobId,
          attemptId: job.attemptId,
        });
        outcomes.push({ jobId: job.jobId, status: "cancelled" });
        continue;
      }

      // RES-94. A planned (v1) job's saved stages are reused whatever the
      // model, so after a validation failure in the build the backup rebuilds
      // the same content and fails the same way. Fail now; Retry discards the
      // saved stages after a content failure and generates afresh.
      const replaysSameContent = job.generationVersion === 1 && classifyResourceFailure(err).reasonCode === "SCHEMA_INVALID";
      if (deps.enableFailover !== false && !err?.resourceControl && !replaysSameContent) {
        const queued = await queueResourceFallback({
          db,
          storage,
          job,
          err,
          clock,
        });
        if (queued) {
          resourceEvent(job, "provider.fallback_queued", { recoveryDecision: "fallback", model: fallbackTargetForJob(job) }, "warn");
          outcomes.push({
            jobId: job.jobId,
            status: "fallback_pending",
            fromModel: modelForResourceJob(job),
            toModel: fallbackTargetForJob(job),
          });
          return outcomes;
        }
      }

      const { message: friendlyError, detail } = describeResourceFailure(err);
      const activeModel = modelForResourceJob(job);
      const failureAttempt = {
        model: activeModel,
        provider: providerForModel(activeModel),
        reasonCode: classifyResourceFailure(err).reasonCode,
        safeReason: friendlyError,
        failedAt: now(clock),
      };
      const bothProvidersFailed = Boolean(job.fallbackUsed && job.failover);
      const patch = {
        status: "failed",
        error: bothProvidersFailed
          ? `Both generation attempts failed. First attempt: ${job.failover.safeReason} Second attempt: ${friendlyError}`
          : friendlyError,
        // RES-134. Always a specific code, never empty: an error that names
        // itself keeps its name (the portal reads RESOURCE_SCOPE_CLARIFICATION
        // here), and any other is named from what it is.
        errorCode: failureCode(err),
        // The innermost stage that failed, and the question when one is to blame.
        errorStage: err?.failedStage || null,
        errorDetail: detail,
        // Always written: a later failure of another kind must not inherit the
        // suggestions from an earlier clarification.
        clarificationOptions: err?.clarificationOptions || [],
        // RES-101. "missing-text" asks for one choice, not a set of topics.
        clarificationKind: err?.clarificationKind || null,
        cancelRequested: false,
        completedAt: now(clock),
        usageByProvider: err?.usageByProvider || {},
        failureAttempts: [
          ...(Array.isArray(job.failureAttempts) ? job.failureAttempts : []),
          failureAttempt,
        ],
      };
      // RES-128. A booklet held back by the print check keeps what the check
      // found, so the record of the fault is on the job, not only in its message.
      if (err?.printSummary) patch.visualCheck = err.printSummary;
      if (err?.rawAiText && !err?.resourceControl) {
        patch.generatedJson = storableGeneratedJson(err.rawAiText);
        if (!patch.generatedJson) resourceEvent(job, "failure.raw_output_dropped", { reason: "over_firestore_field_limit" }, "warn");
      }
      // Always written, never only set: these describe the generatedJson this
      // patch stores, so a later attempt that failed some other way must clear
      // them rather than inherit the previous attempt's verdict.
      patch.diagramRepairExhausted = Boolean(err?.diagramRepairExhausted);
      patch.diagramRepairs = err?.diagramRepairs || null;
      const finalized = await finalizeResourceJobAttempt({
        db, clock,
        jobId: job.jobId,
        attemptId: job.attemptId,
        patch,
      });
      if (!finalized) {
        logger.warn("[runQueueForTutor] stale attempt failure ignored", {
          jobId: job.jobId,
          attemptId: job.attemptId,
          errorMessage: patch.error,
        });
        resourceEvent(job, "worker.superseded", { outcome: "superseded" });
        outcomes.push({ jobId: job.jobId, status: "superseded" });
        continue;
      }
      await emitResourceTerminal({ db, job, outcome: "failed", errorCode: patch.errorCode, failure: { ...failureFields(err), failedStage: err?.failedStage }, clock });
      outcomes.push({ jobId: job.jobId, status: "failed", error: patch.error });
    } finally {
      watcher.stop();
    }
  }
}

async function processResourceJobImpl({ event, deps }) {
  const job = event?.data?.data?.();
  if (!job || job.status !== "pending") return null;
  return (deps.runQueueForTutor || runQueueForTutor)(job.createdBy, deps);
}

function shouldProcessResourceFallback(before, after) {
  return Boolean(
    after?.status === "fallback_pending" && before?.status !== "fallback_pending"
  );
}

async function processResourceFallbackImpl({ event, deps }) {
  const { db, clock } = deps;
  if (!db) throw new TypeError("processResourceFallbackImpl requires db");
  const before = event?.data?.before?.data?.();
  const after = event?.data?.after?.data?.();
  if (after?.createdBy && (
    (after.status === "pending" && (before?.status !== "pending" || before?.queueWakeId !== after.queueWakeId)) ||
    (["complete", "failed", "cancelled"].includes(after.status) && before?.status !== after.status)
  )) {
    return (deps.runQueueForTutor || runQueueForTutor)(after.createdBy, deps);
  }
  if (!shouldProcessResourceFallback(before, after)) return null;

  const jobId = event?.params?.jobId || after?.jobId;
  if (!jobId) return null;
  const ref = db.collection("resourceJobs").doc(jobId);
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const current = snap.data() || {};
    if (current.status !== "fallback_pending") return null;
    if (current.cancelRequested) {
      tx.update(ref, {
        status: "cancelled",
        cancelRequested: false,
        completedAt: now(clock),
      });
      return { status: "cancelled", createdBy: current.createdBy };
    }
    tx.update(ref, {
      status: "pending",
      attemptId: null,
      leaseExpiresAt: null,
      startedAt: null,
      completedAt: null,
    });
    return { status: "pending", createdBy: current.createdBy };
  });

  if (!result || result.status !== "pending" || !result.createdBy) return result;
  const outcomes = await (deps.runQueueForTutor || runQueueForTutor)(
    result.createdBy,
    deps
  );
  return { ...result, outcomes };
}

const RESUMABLE_REASON_CODES = new Set(["PROVIDER_BUSY", "PROVIDER_ACCESS", "PROVIDER_SERVER", "PROVIDER_NETWORK"]);

function resumableFailure(job) {
  if (job.status === "cancelled") return true;
  if (String(job.errorCode || "").startsWith("RESOURCE_")) return true;
  const attempts = Array.isArray(job.failureAttempts) ? job.failureAttempts : [];
  return attempts.length > 0 && attempts.every((attempt) => RESUMABLE_REASON_CODES.has(attempt?.reasonCode));
}

const RETRY_CLAIM_MS = 60 * 1000;

// Deleting a job's saved stages tolerates files that are already gone: a file
// another request removed first is the outcome we wanted, not a failure.
async function deleteCheckpointFiles(storage, jobId) {
  try {
    await storage.bucket().deleteFiles({ prefix: `resources/checkpoints/${jobId}/`, force: true });
  } catch (err) {
    const errors = Array.isArray(err) ? err : [err];
    if (errors.some((e) => Number(e?.code) !== 404)) throw errors.find((e) => Number(e?.code) !== 404);
  }
}

async function retryResourceJobImpl({ payload, actor, deps }) {
  const { db, clock } = deps;
  if (!db) throw new TypeError("retryResourceJobImpl requires db");
  if (!actor?.uid) throw new TypeError("retryResourceJobImpl requires actor.uid");

  const jobRef = db.collection("resourceJobs").doc(payload.jobId);
  // A double-clicked Retry sent two requests 0.4 s apart. Both deleted the
  // same saved files, so both failed on files the other had already removed,
  // and the tutor saw two errors. The first request now claims the retry in a
  // transaction; a second one for the same failure is answered as queued and
  // changes nothing.
  const retryRunId = randomUUID();
  const { job, duplicate } = await db.runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    if (!snap.exists) {
      throw new HttpsError("not-found", `Resource job not found: ${payload.jobId}`);
    }
    const current = snap.data() || {};
    if (actor.role !== "admin" && current.createdBy !== actor.uid) {
      throw new HttpsError("permission-denied", "You can only retry your own resource jobs");
    }
    const claim = current.retryClaim;
    const failed = ["failed", "cancelled"].includes(current.status);
    const nowMs = clock ? clock().getTime() : Date.now();
    // A claim expires, so a retry that crashed part-way never blocks the next.
    const live = claim && nowMs - (Number(claim.atMs) || 0) < RETRY_CLAIM_MS;
    if (live && ((claim.fromRunId === (current.runId || null) && failed) || (claim.toRunId === current.runId && !failed))) {
      return { job: current, duplicate: true };
    }
    if (!failed) {
      throw new HttpsError(
        "failed-precondition",
        "Only failed or cancelled resource jobs can be retried"
      );
    }
    tx.update(jobRef, { retryClaim: { fromRunId: current.runId || null, toRunId: retryRunId, atMs: nowMs } });
    return { job: current, duplicate: false };
  });
  if (duplicate) return { jobId: payload.jobId, status: "pending", outcomes: [] };

  // Saved stages let Retry resume after a timeout, a stage limit or a busy
  // provider. After a content failure (invalid JSON, a missing required
  // diagram, a model error) a saved response may itself be the cause, and
  // replaying it would fail the same way every time, so Retry starts fresh.
  // RES-70. A job submitted before planned generation writes the whole resource
  // in one call. When that call ran out of time, resuming replays the same call
  // and times out again, so Retry moves the job to planned generation, which
  // works in small saved batches. Its legacy checkpoints cannot be reused.
  const plannedOn = deps.plannedGenerationEnabled ?? plannedGenerationEnabled.value();
  const upgradeToPlanned = plannedOn && job.generationVersion !== 1 &&
    ["RESOURCE_STAGE_TIMEOUT", "RESOURCE_STAGE_LIMIT"].includes(job.errorCode);
  const canResume = resumableFailure(job) && !upgradeToPlanned;
  // A request that fails after claiming releases its claim (if it still holds
  // it), so the next Retry is not mistaken for a duplicate and silently dropped.
  try {
    if (deps.storage && !canResume) {
      await deleteCheckpointFiles(deps.storage, payload.jobId);
    }

    const modelChoice = inferModelChoice(job);
    const requestedModel = configuredModelForResourceType(job.resourceType, modelChoice);
    await jobRef.update({
      runId: retryRunId, runStartedAt: now(clock), activeElapsedMs: 0, queueElapsedMs: 0, queueTurnAt: now(clock), queueNotBefore: null,
      stageRetryCount: 0, providerCallCount: 0, stageFallbackCount: 0, optionalReviewFailures: {}, optionalStageFailures: {}, reviewStatus: null, contentReview: null,
      progress: canResume ? job.progress || null : null,
      status: "pending",
      modelChoice,
      requestedModel,
      activeModel: requestedModel,
      effectiveModel: null,
      effectiveProvider: null,
      model: requestedModel,
      attemptedModels: [],
      fallbackUsed: false,
      failover: null,
      failureAttempts: [],
      recoveryCount: 0,
      ...(upgradeToPlanned ? { generationVersion: 1 } : {}),
      ...(job.generationVersion === 1 || upgradeToPlanned ? {
        stageRecoveryCount: 0,
        stageRecovery: Object.fromEntries(Object.entries(canResume ? job.stageRecovery || {} : {}).filter(([, v]) => v.split).map(([k]) => [k, { split: true, failures: 0 }])),
      } : {}),
      usageByProvider: {},
      warnings: [],
      error: null,
      errorCode: null,
      errorDetail: null,
      lastError: job.error || null,
      lastErrorCode: job.errorCode || null,
      lastErrorDetail: job.errorDetail || null,
      cancelRequested: false,
      attemptId: null,
      leaseExpiresAt: null,
      startedAt: null,
      completedAt: null,
    });
  } catch (err) {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(jobRef);
      if (snap.exists && snap.data()?.retryClaim?.toRunId === retryRunId) tx.update(jobRef, { retryClaim: null });
    }).catch(() => {});
    throw err;
  }

  resourceEvent({ ...job, runId: retryRunId, attemptId: null }, "job.retry_queued", { recoveryDecision: upgradeToPlanned ? "manual_retry_planned" : "manual_retry", generationVersion: upgradeToPlanned ? 1 : job.generationVersion || 0 });
  const outcomes = deps.durableStages ? [] : await (deps.runQueueForTutor || runQueueForTutor)(
    job.createdBy,
    deps
  );
  return { jobId: payload.jobId, status: "pending", outcomes };
}

async function cancelResourceJobImpl({ payload, actor, deps }) {
  const { db, clock } = deps;
  if (!db) throw new TypeError("cancelResourceJobImpl requires db");
  if (!actor?.uid) throw new TypeError("cancelResourceJobImpl requires actor.uid");

  const jobRef = db.collection("resourceJobs").doc(payload.jobId);
  let committedJob;
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(jobRef);
    if (!snap.exists) {
      throw new HttpsError("not-found", `Resource job not found: ${payload.jobId}`);
    }

    const job = snap.data() || {};
    committedJob = job;
    if (actor.role !== "admin" && job.createdBy !== actor.uid) {
      throw new HttpsError("permission-denied", "You can only stop your own resource jobs");
    }

    // Still queued: it has not been claimed by a worker, so cancel outright.
    if (["pending", "fallback_pending"].includes(job.status)) {
      tx.update(jobRef, {
        status: "cancelled",
        cancelRequested: false,
        error: null,
        errorCode: null,
        errorDetail: null,
        attemptId: null,
        leaseExpiresAt: null,
        startedAt: null,
        completedAt: now(clock),
      });
      return { jobId: payload.jobId, status: "cancelled" };
    }

    // Mid-generation: flag it; the worker's watcher aborts the AI call and
    // finalizes the job as cancelled.
    if (job.status === "processing") {
      tx.update(jobRef, { cancelRequested: true });
      return { jobId: payload.jobId, status: "cancelling" };
    }

    throw new HttpsError(
      "failed-precondition",
      "This job has already finished — there is nothing to stop."
    );
  });
  if (result.status === "cancelled") await emitResourceTerminal({ db, job: { ...committedJob, jobId: payload.jobId }, outcome: "cancelled", clock });
  else resourceEvent({ ...committedJob, jobId: payload.jobId }, "job.cancel_requested", { outcome: result.status });
  return result;
}

async function deleteStorageObject({ storage, path }) {
  if (!path) return { attempted: false, deleted: false };
  try {
    await storage.bucket().file(path).delete();
    return { attempted: true, deleted: true };
  } catch (err) {
    const code = err?.code || err?.errors?.[0]?.reason;
    if (code === 404 || code === "notFound") {
      return { attempted: true, deleted: false, missing: true };
    }
    logger.warn("[deleteResourceJob] storage delete failed", {
      path,
      errorMessage: err?.message,
    });
    return {
      attempted: true,
      deleted: false,
      errorMessage: err?.message || "Storage delete failed",
    };
  }
}

async function deleteAttemptOutputs({ storage, jobId, attemptId }) {
  if (!storage || !jobId || !attemptId) return;
  try {
    await storage.bucket().deleteFiles({
      prefix: `resources/output/${jobId}/${attemptId}_`,
    });
  } catch (err) {
    logger.warn("[recoverStuckResourceJobs] stale output cleanup failed", {
      jobId,
      attemptId,
      errorMessage: err?.message,
    });
  }
}

async function deleteResourceJobImpl({ payload, actor, deps }) {
  const { db, storage, clock } = deps;
  if (!db) throw new TypeError("deleteResourceJobImpl requires db");
  if (!storage) throw new TypeError("deleteResourceJobImpl requires storage");
  if (!actor?.uid) throw new TypeError("deleteResourceJobImpl requires actor.uid");

  const jobRef = db.collection("resourceJobs").doc(payload.jobId);
  const snap = await jobRef.get();
  if (!snap.exists) {
    throw new HttpsError("not-found", `Resource job not found: ${payload.jobId}`);
  }

  const job = snap.data() || {};
  if (actor.role !== "admin") {
    throw new HttpsError("permission-denied", "Only admins can delete resource jobs");
  }
  if (!["complete", "failed", "cancelled"].includes(job.status)) {
    throw new HttpsError(
      "failed-precondition",
      "Only completed, failed, or cancelled resource jobs can be deleted"
    );
  }

  const outputDelete = await deleteStorageObject({
    storage,
    path: job.outputPath,
  });
  const previewDelete = await deleteStorageObject({
    storage,
    path: job.previewPath,
  });
  const uploadDeletes = await Promise.all(
    uploadedFilesForJob(job).map((file) =>
      deleteStorageObject({
        storage,
        path: file.path,
      })
    )
  );
  const uploadDelete = uploadDeletes[0] || {
    attempted: false,
    deleted: false,
  };
  // The private journal contains the same student resource content as the
  // output. Remove it when an administrator deletes the resource.
  await deleteCheckpointFiles(storage, payload.jobId);
  await jobRef.delete();

  await writeAuditLog(
    db,
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.claims?.role || actor.role || null,
      action: "resource.delete",
      targetType: "resourceJob",
      targetId: payload.jobId,
      targetName: job.outputFileName || job.resourceType || payload.jobId,
      before: {
        createdBy: job.createdBy,
        studentId: job.studentId,
        studentName: job.studentName,
        subject: job.subject,
        year: job.year,
        resourceType: job.resourceType,
        status: job.status,
      },
      payloadSummary: {
        outputDelete,
        previewDelete,
        uploadDelete,
        uploadDeletes,
      },
    },
    { logger, clock }
  );

  return {
    jobId: payload.jobId,
    deleted: true,
    outputDelete,
    previewDelete,
    uploadDelete,
    uploadDeletes,
  };
}

async function recoverStuckResourceJobsImpl({ deps }) {
  const { db, storage, clock } = deps;
  if (!db) throw new TypeError("recoverStuckResourceJobsImpl requires db");

  const currentDate = clock ? clock() : new Date();
  const thresholdDate = new Date(currentDate.getTime() - RESOURCE_JOB_LEASE_MS);
  const threshold = fromDate(thresholdDate);
  const snap = await db
    .collection("resourceJobs")
    .where("status", "==", "processing")
    .where("startedAt", "<", threshold)
    .limit(100)
    .get();

  const createdBySet = new Set();
  const recoveredJobIds = [];
  const recoveryLogContext = { invocationId: randomUUID(), resourceLogSink: deps.resourceLogSink };
  for (const doc of snap.docs) {
    const queriedJob = doc.data() || {};
    const queriedAttemptId = queriedJob.attemptId || null;
    const recovered = await db.runTransaction(async (tx) => {
      const currentSnap = await tx.get(doc.ref);
      if (!currentSnap.exists) return false;

      const currentJob = currentSnap.data() || {};
      const startedAt = currentJob.startedAt?.toMillis?.();
      const leaseExpiry = currentJob.leaseExpiresAt?.toMillis?.();
      const currentAttemptId = currentJob.attemptId || null;
      const currentAttemptMatches =
        currentAttemptId === null
          ? queriedAttemptId === null && !currentJob.leaseExpiresAt
          : currentAttemptId === queriedAttemptId &&
            Number.isFinite(leaseExpiry) &&
            leaseExpiry < currentDate.getTime();
      if (
        currentJob.status !== "processing" ||
        !Number.isFinite(startedAt) ||
        startedAt >= thresholdDate.getTime() ||
        !currentAttemptMatches
      ) {
        return false;
      }

      tx.update(doc.ref, {
        status: currentJob.cancelRequested ? "cancelled" : (Number(currentJob.recoveryCount) || 0) >= MAX_RECOVERIES ? "failed" : "pending",
        recoveryCount: (Number(currentJob.recoveryCount) || 0) + 1,
        attemptId: null,
        lastAttemptId: queriedAttemptId || currentJob.lastAttemptId || null,
        leaseExpiresAt: null,
        startedAt: null,
        error: (Number(currentJob.recoveryCount) || 0) >= MAX_RECOVERIES
          ? "Generation repeatedly stopped unexpectedly. Saved progress is retained. Retry or split the request into smaller resources."
          : "Job recovered after worker lease expired",
      });
      return true;
    });
    if (!recovered) continue;

    await deleteAttemptOutputs({
      storage,
      jobId: doc.id,
      attemptId: queriedAttemptId,
    });
    resourceEvent({ ...queriedJob, ...recoveryLogContext, jobId: doc.id }, "worker.lease_recovered", { recoveryDecision: queriedJob.cancelRequested ? "cancel" : (queriedJob.recoveryCount || 0) >= MAX_RECOVERIES ? "exhausted" : "requeue" }, "warn");
    if (queriedJob.cancelRequested || (queriedJob.recoveryCount || 0) >= MAX_RECOVERIES) {
      await emitResourceTerminal({ db, job: { ...queriedJob, ...recoveryLogContext, jobId: doc.id }, outcome: queriedJob.cancelRequested ? "cancelled" : "failed", errorCode: queriedJob.cancelRequested ? undefined : "RESOURCE_WORKER_RECOVERY_EXHAUSTED", clock });
    }
    recoveredJobIds.push(doc.id);
    if (queriedJob.createdBy) createdBySet.add(queriedJob.createdBy);
  }

  const fallbackSnap = await db
    .collection("resourceJobs")
    .where("status", "==", "fallback_pending")
    .limit(100)
    .get();
  for (const doc of fallbackSnap.docs) {
    const queriedJob = doc.data() || {};
    const queuedAtMs = queriedJob.failover?.queuedAt?.toMillis?.();
    if (!Number.isFinite(queuedAtMs) || queuedAtMs >= thresholdDate.getTime()) {
      continue;
    }
    const recovered = await db.runTransaction(async (tx) => {
      const currentSnap = await tx.get(doc.ref);
      if (!currentSnap.exists) return false;
      const current = currentSnap.data() || {};
      const currentQueuedAtMs = current.failover?.queuedAt?.toMillis?.();
      if (
        current.status !== "fallback_pending" ||
        !Number.isFinite(currentQueuedAtMs) ||
        currentQueuedAtMs >= thresholdDate.getTime()
      ) {
        return false;
      }
      tx.update(doc.ref, {
        status: "pending",
        attemptId: null,
        leaseExpiresAt: null,
        startedAt: null,
        error: "Fallback handoff recovered after its worker did not start",
      });
      return true;
    });
    if (!recovered) continue;
    resourceEvent({ ...queriedJob, ...recoveryLogContext, jobId: doc.id }, "worker.handoff_recovered", { recoveryDecision: "requeue", reason: "fallback_worker_not_started" }, "warn");
    recoveredJobIds.push(doc.id);
    if (queriedJob.createdBy) createdBySet.add(queriedJob.createdBy);
  }

  const tutorsQueued = [...createdBySet];
  // Re-deliver an abandoned pending handoff too, including missed create events.
  // The update trigger claims transactionally; overlapping schedules cannot
  // supersede a processing attempt and no model call runs in this scheduler.
  const pending = await db.collection("resourceJobs").where("status", "==", "pending").limit(100).get();
  for (const doc of pending.docs) {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(doc.ref);
      const current = snap.data() || {};
      if (current.status === "pending" && timestampMs(current.queueNotBefore) <= currentDate.getTime()) {
        tx.update(doc.ref, { queueWakeId: randomUUID() });
      }
    });
  }

  return { recoveredJobIds, tutorsQueued };
}

/**
 * Decide whether a resourceJobs update should trigger preview generation.
 *
 * Deliberately fires only on the transition *into* complete. That makes it
 * single-shot per attempt, and — because attaching the preview is itself an
 * update — stops this trigger from re-entering on its own write.
 */
function shouldGeneratePreview(before, after) {
  if (!after || after.status !== "complete") return false;
  if (!after.outputPath || after.previewPath) return false;
  return before?.status !== "complete";
}

const generateResourcePreviewOnComplete = onDocumentUpdated(
  {
    document: "resourceJobs/{jobId}",
    ...RESOURCE_PREVIEW_WORKER_OPTIONS,
  },
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!shouldGeneratePreview(before, after)) return;

    try {
      return await generateResourcePreview({
        job: { ...after, jobId: event.params.jobId },
        db: admin.firestore(),
        storage: admin.storage(),
        pdfConverter: createPdfPreviewConverter({ url: pdfPreviewUrl.value(), printEngine: printEngineParam.value() }),
      });
    } catch (err) {
      // Never rethrow: a failed preview must not retry the trigger or surface
      // as a job failure. The resource itself is already complete.
      logger.warn("[generateResourcePreviewOnComplete] failed", {
        jobId: event?.params?.jobId,
        errorMessage: err?.message,
      });
      return null;
    }
  }
);

const processResourceJob = onDocumentCreated(
  {
    document: "resourceJobs/{jobId}",
    ...RESOURCE_WORKER_OPTIONS,
  },
  async (event) => {
    await refreshModelConfig(admin.firestore());
    try {
      return await processResourceJobImpl({
        event,
        deps: {
          db: admin.firestore(),
          storage: admin.storage(),
          anthropicApiKey: anthropicApiKey.value(),
          openaiApiKey: openaiApiKey.value(),
          enablePdTextSourcing: pdTextSourcing.value(),
          enableFailover: llmFailoverEnabled.value(),
          enableAiFixer: aiFixerEnabled.value(),
          bookletEditor: bookletEditorMode.value(),
          diagramLook: diagramLookEnabled.value(),
          stimulusCheck: stimulusCheckEnabled.value(),
          durableStages: true,
          pdfConverter: createPdfPreviewConverter({ url: pdfPreviewUrl.value(), printEngine: printEngineParam.value() }),
        },
      });
    } catch (err) {
      logger.error("[processResourceJob] failed", {
        jobId: event?.params?.jobId,
        errorMessage: err?.message,
      });
      throw err;
    }
  }
);

const processResourceFallback = onDocumentUpdated(
  {
    document: "resourceJobs/{jobId}",
    ...RESOURCE_WORKER_OPTIONS,
  },
  async (event) => {
    await refreshModelConfig(admin.firestore());
    try {
      return await processResourceFallbackImpl({
        event,
        deps: {
          db: admin.firestore(),
          storage: admin.storage(),
          anthropicApiKey: anthropicApiKey.value(),
          openaiApiKey: openaiApiKey.value(),
          enablePdTextSourcing: pdTextSourcing.value(),
          enableFailover: llmFailoverEnabled.value(),
          enableAiFixer: aiFixerEnabled.value(),
          bookletEditor: bookletEditorMode.value(),
          diagramLook: diagramLookEnabled.value(),
          stimulusCheck: stimulusCheckEnabled.value(),
          durableStages: true,
          pdfConverter: createPdfPreviewConverter({ url: pdfPreviewUrl.value(), printEngine: printEngineParam.value() }),
        },
      });
    } catch (err) {
      logger.error("[processResourceFallback] failed", {
        jobId: event?.params?.jobId,
        reasonCode: classifyResourceFailure(err).reasonCode,
      });
      throw err;
    }
  }
);

const submitResourceRevision = onCall(RESOURCE_CALLABLE_OPTIONS, async (request) => {
  const actor = requireResourceStaffCallable(request);
  await refreshModelConfig(admin.firestore());
  let payload;
  try {
    payload = validateSubmitResourceRevisionPayload(request.data);
  } catch (err) {
    throw toHttpsError(err);
  }

  try {
    return await createResourceRevisionImpl({
      payload,
      actor,
      deps: { db: admin.firestore() },
    });
  } catch (err) {
    logger.error("[submitResourceRevision] failed", {
      sourceJobId: payload?.sourceJobId,
      actorUid: actor.uid,
      errorMessage: err?.message,
    });
    throw toHttpsError(err);
  }
});

const chatAboutResource = onCall(RESOURCE_CHAT_OPTIONS, async (request) => {
  const actor = requireResourceStaffCallable(request);
  await refreshModelConfig(admin.firestore());
  let payload;
  try {
    payload = validateChatAboutResourcePayload(request.data);
  } catch (err) {
    throw toHttpsError(err);
  }

  try {
    return await chatAboutResourceImpl({
      payload,
      actor,
      deps: {
        db: admin.firestore(),
        storage: admin.storage(),
        anthropicApiKey: anthropicApiKey.value(),
        openaiApiKey: openaiApiKey.value(),
        pdfConverter: createPdfPreviewConverter({ url: pdfPreviewUrl.value(), printEngine: printEngineParam.value() }),
      },
    });
  } catch (err) {
    logger.error("[chatAboutResource] failed", {
      actorUid: actor.uid,
      errorMessage: err?.message,
    });
    throw toHttpsError(err);
  }
});

const retryResourceJob = onCall(
  RESOURCE_WORKER_OPTIONS,
  async (request) => {
    const actor = requireResourceStaffCallable(request);
    await refreshModelConfig(admin.firestore());
    let payload;
    try {
      payload = validateRetryResourceJobPayload(request.data);
    } catch (err) {
      throw toHttpsError(err);
    }

    try {
      return await retryResourceJobImpl({
        payload,
        actor,
        deps: {
          db: admin.firestore(),
          storage: admin.storage(),
          anthropicApiKey: anthropicApiKey.value(),
          openaiApiKey: openaiApiKey.value(),
          enablePdTextSourcing: pdTextSourcing.value(),
          enableFailover: llmFailoverEnabled.value(),
          enableAiFixer: aiFixerEnabled.value(),
          bookletEditor: bookletEditorMode.value(),
          diagramLook: diagramLookEnabled.value(),
          stimulusCheck: stimulusCheckEnabled.value(),
          durableStages: true,
          pdfConverter: createPdfPreviewConverter({ url: pdfPreviewUrl.value(), printEngine: printEngineParam.value() }),
        },
      });
    } catch (err) {
      logger.error("[retryResourceJob] failed", {
        jobId: payload?.jobId,
        actorUid: actor.uid,
        errorMessage: err?.message,
      });
      throw toHttpsError(err);
    }
  }
);

const deleteResourceJob = onCall(
  RESOURCE_CALLABLE_OPTIONS,
  async (request) => {
    const actor = requireResourceStaffCallable(request);
    let payload;
    try {
      payload = validateDeleteResourceJobPayload(request.data);
    } catch (err) {
      throw toHttpsError(err);
    }

    try {
      return await deleteResourceJobImpl({
        payload,
        actor,
        deps: {
          db: admin.firestore(),
          storage: admin.storage(),
        },
      });
    } catch (err) {
      logger.error("[deleteResourceJob] failed", {
        jobId: payload?.jobId,
        actorUid: actor.uid,
        errorMessage: err?.message,
      });
      throw toHttpsError(err);
    }
  }
);

const cancelResourceJob = onCall(
  RESOURCE_CALLABLE_OPTIONS,
  async (request) => {
    const actor = requireResourceStaffCallable(request);
    let payload;
    try {
      payload = validateCancelResourceJobPayload(request.data);
    } catch (err) {
      throw toHttpsError(err);
    }

    try {
      return await cancelResourceJobImpl({
        payload,
        actor,
        deps: { db: admin.firestore() },
      });
    } catch (err) {
      logger.error("[cancelResourceJob] failed", {
        jobId: payload?.jobId,
        actorUid: actor.uid,
        errorMessage: err?.message,
      });
      throw toHttpsError(err);
    }
  }
);

// RES-128. Once a day: print a canary booklet through the real converter,
// print again the booklets that passed the check, and count the week's held
// back and fallback prints (print/printHealth.js). Anything wrong is logged as
// resource_print_health_alert, which the Cloud Monitoring alert emails.
const checkResourcePrintHealth = onSchedule(
  {
    schedule: "0 5 * * *",
    timeZone: "Australia/Sydney",
    region: "us-central1",
    memory: "2GiB",
    timeoutSeconds: 540,
  },
  async () => {
    try {
      await runPrintHealthCheck({
        db: admin.firestore(),
        storage: admin.storage(),
        pdfConverter: createPdfPreviewConverter({ url: pdfPreviewUrl.value(), printEngine: printEngineParam.value() }),
        logger,
      });
    } catch (err) {
      // A check that cannot run is itself the alert: nothing is watching.
      logger.error("resource_print_health_alert", {
        problemCount: 1,
        problems: [`The print health check could not run: ${String(err?.message || err).slice(0, 300)}`],
      });
    }
  }
);

const recoverStuckResourceJobs = onSchedule(
  {
    schedule: "every 1 minutes",
    region: "us-central1",
    memory: "512MiB",
    timeoutSeconds: 120,
  },
  async () => {
    try {
      return await recoverStuckResourceJobsImpl({
        deps: {
          db: admin.firestore(),
          storage: admin.storage(),
        },
      });
    } catch (err) {
      logger.error("[recoverStuckResourceJobs] failed", {
        errorMessage: err?.message,
      });
      throw err;
    }
  }
);

module.exports = {
  addBankUsage,
  logBankFill,
  logStimulusBank,
  jobShape,
  answerModeForJob,
  canRepairJob,
  saveGeneratedResource,
  settleMissingDiagrams,
  applySourcedPassage,
  stripVerbatimFlags,
  buildDocxWithDiagramReliability,
  buildResourceJobDoc,
  cancelResourceJob,
  cancelResourceJobImpl,
  chatAboutResource,
  chatAboutResourceImpl,
  claimNextPendingJobForTutor,
  createResourceJobImpl,
  createResourceRevisionImpl,
  assertUploadedFilesAllowed,
  loadSourceResourceJob,
  revisionPayloadFromSourceJob,
  collectRevisionQuestions,
  detectRevisionChanges,
  revisionDriftWarnings,
  isRevisionJob,
  maybeSourcePassage,
  shouldSourcePassage,
  applySourcedStimulus,
  applyTopicBookletStimulusPlacement,
  maybeSourceStimulusSet,
  MISSING_TEXT_OPTIONS,
  missingTextChoice,
  renameReplacedTexts,
  shouldSourceStimulusSet,
  planStimulusSelections,
  deleteResourceJob,
  deleteResourceJobImpl,
  deleteAttemptOutputs,
  deleteStorageObject,
  downloadUploadedContent,
  extractJobTopics,
  finalizeResourceJobAttempt,
  configuredModelForResourceType,
  maxTokensForResourceJob,
  modelForResourceJob,
  outputPathForJob,
  generateResourcePreview,
  generateResourcePreviewOnComplete,
  processResourceJob,
  processResourceJobImpl,
  processResourceFallback,
  processResourceFallbackImpl,
  queueResourceFallback,
  shouldProcessResourceFallback,
  shouldGeneratePreview,
  checkResourcePrintHealth,
  recoverStuckResourceJobs,
  recoverStuckResourceJobsImpl,
  requireResourceStaffCallable,
  retryResourceJob,
  retryResourceJobImpl,
  fillDiagrams,
  runDiagramRepairPass,
  runRepairPipeline,
  runVisualCheck,
  runRevisionPipeline,
  runGenerationPipeline,
  runQueueForTutor,
  safetyIdentifierForUid,
  submitResourceJob,
  submitResourceRevision,
  validateCancelResourceJobPayload,
  validateChatAboutResourcePayload,
  validateSubmitResourceRevisionPayload,
  validateRetryResourceJobPayload,
  validateDeleteResourceJobPayload,
  validateSubmitResourceJobPayload,
  uploadedFilesForJob,
};

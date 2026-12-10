"use strict";

/**
 * RES-134. Every failure has a name.
 *
 * Lifecycle logs carry no exception messages, because providers sometimes echo
 * prompts. Until now an error with no `code` of its own was logged as
 * UNCLASSIFIED, so six November jobs could not be told apart or counted. This
 * gives every error a specific code and a reason that is safe to log: a fixed
 * slug, the field a check refused, or the place in our own code that threw.
 * None of it is content.
 *
 * No dependencies, so the log module can use it without loading the builder.
 */

const GRPC_CODES = Object.freeze({
  1: "CANCELLED", 2: "UNKNOWN", 3: "INVALID_ARGUMENT", 4: "DEADLINE_EXCEEDED", 5: "NOT_FOUND",
  6: "ALREADY_EXISTS", 7: "PERMISSION_DENIED", 8: "RESOURCE_EXHAUSTED", 9: "FAILED_PRECONDITION",
  10: "ABORTED", 11: "OUT_OF_RANGE", 12: "UNIMPLEMENTED", 13: "INTERNAL", 14: "UNAVAILABLE",
  15: "DATA_LOSS", 16: "UNAUTHENTICATED",
});

const HTTP_NAMES = Object.freeze({
  400: "BAD_REQUEST", 401: "UNAUTHENTICATED", 403: "FORBIDDEN", 404: "NOT_FOUND", 408: "TIMEOUT",
  409: "CONFLICT", 412: "PRECONDITION_FAILED", 413: "TOO_LARGE", 429: "RATE_LIMITED",
});

/** What failed outside the model, as tagged where it is thrown. */
const INFRASTRUCTURE_CODES = Object.freeze({
  docx: "DOCUMENT_BUILD_FAILED",
  storage: "STORAGE_FAILED",
  firestore: "FIRESTORE_FAILED",
  preview: "PREVIEW_FAILED",
});

const PROGRAMMING_ERRORS = new Set(["TypeError", "RangeError", "ReferenceError", "SyntaxError", "EvalError", "URIError"]);
const NETWORK_PATTERN = /timeout|timed out|etimedout|econnreset|econnrefused|socket hang up|network/i;
const STORAGE_LIMIT_PATTERN = /is longer than \d+ bytes|exceeds the maximum allowed size|maximum entity size|request payload size exceeds/i;
const STORAGE_NOT_FOUND_PATTERN = /no such object|specified key does not exist/i;
const MAX_REASON_LENGTH = 120;

function messageOf(err) {
  if (!err) return "";
  if (typeof err === "string") return err;
  return String(err.message || "");
}

function statusOf(err) {
  const status = err?.status ?? err?.statusCode ?? err?.response?.status;
  return Number.isFinite(Number(status)) && Number(status) > 0 ? Number(status) : null;
}

function slug(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, MAX_REASON_LENGTH);
}

/**
 * Where in our own code an error was thrown: "builder/worksheet.js:142
 * (questionBlock)". A stack frame names a file and a function, never content,
 * so an unexpected error can be found from its log line alone.
 */
function thrownAt(err) {
  const lines = String(err?.stack || "").split("\n").slice(1);
  // The first frame in our own code: where it was thrown, or, for an error
  // from inside a library, the line of ours that called it.
  const own = lines.find((line) => /^\s*at /.test(line) && !/node:|node_modules/.test(line));
  if (!own) return null;
  const match = /at (?:async )?(?:(.+?) \()?(?:file:\/\/)?(.+?):(\d+):\d+\)?$/.exec(own.trim());
  if (!match) return null;
  const file = match[2].includes("/src/") ? match[2].split("/src/").pop() : match[2].split("/").slice(-2).join("/");
  const fn = match[1] && !/^Object\.<anonymous>$/.test(match[1]) ? ` (${match[1].replace(/^(?:async |Object\.)/, "").slice(0, 60)})` : "";
  return `${file}:${match[3]}${fn}`.replace(/[^\w./:()<> -]/g, "").slice(0, MAX_REASON_LENGTH);
}

/** The code for an error that carries a number, as Google's clients throw. */
function numericCode(code, err) {
  const prefix = INFRASTRUCTURE_CODES[err?.resourceInfrastructure] ? String(err.resourceInfrastructure).toUpperCase() : null;
  if (code >= 1 && code <= 16) return `${prefix || "FIRESTORE"}_${GRPC_CODES[code]}`;
  if (code >= 500) return `${prefix || "SERVICE"}_UNAVAILABLE`;
  if (HTTP_NAMES[code]) return `${prefix || "SERVICE"}_${HTTP_NAMES[code]}`;
  return `${prefix || "SERVICE"}_HTTP_${code}`;
}

/**
 * A specific code for any error. An error that names itself keeps its name
 * (RESOURCE_STAGE_TIMEOUT, DIAGRAM_RENDER_ERROR, a provider's own
 * "invalid_json_schema"); everything else is worked out from what it is.
 * Never returns UNCLASSIFIED, and never returns an empty value.
 */
function failureCode(err) {
  const code = err?.code;
  if (typeof code === "string" && code.trim()) {
    const text = code.trim().slice(0, 60);
    // Node's own codes say what broke but not that it is infrastructure.
    if (/^E[A-Z]{3,}$/.test(text)) return `NETWORK_${text}`;
    if (/^ERR_[A-Z_]+$/.test(text)) return `INTERNAL_${text.slice(4)}`;
    return text;
  }
  const raw = messageOf(err);
  if (typeof code === "number" && Number.isFinite(code) && code > 0) {
    if (STORAGE_NOT_FOUND_PATTERN.test(raw)) return "STORAGE_NOT_FOUND";
    return numericCode(code, err);
  }

  const name = String(err?.name || "");
  const status = statusOf(err);

  if (name === "AbortError") return "ABORTED";
  if (STORAGE_LIMIT_PATTERN.test(raw)) return "STORAGE_LIMIT";
  if (err?.refusal === true || err?.stopReason === "refusal") return "REFUSAL";
  if (err?.stopReason === "max_tokens" || /truncated/i.test(raw)) return "TOKEN_TRUNCATION";
  if (name === "ResourceValidationError" || /invalid resource json/i.test(raw)) return "SCHEMA_INVALID";
  if (name === "ReferenceFileError") return "REFERENCE_FILE_UNREADABLE";
  if (/not valid json|output text block|did not include a text content block/i.test(raw)) return "MALFORMED_OUTPUT";
  if (status === 429 || status === 529 || name === "RateLimitError" || name === "OverloadedError") return "PROVIDER_BUSY";
  if ([401, 402, 403].includes(status) || name === "AuthenticationError" || name === "PermissionDeniedError") return "PROVIDER_ACCESS";
  if (status === 404 || name === "NotFoundError") return err?.resourceInfrastructure ? `${String(err.resourceInfrastructure).toUpperCase()}_NOT_FOUND` : "PROVIDER_NOT_FOUND";
  if (status && status >= 500) return "PROVIDER_SERVER";
  if (status && status >= 400) return "PROVIDER_REJECTED";
  if (name === "APIConnectionError" || name === "APIConnectionTimeoutError") return "PROVIDER_NETWORK";
  if (INFRASTRUCTURE_CODES[err?.resourceInfrastructure]) return INFRASTRUCTURE_CODES[err.resourceInfrastructure];
  if (STORAGE_NOT_FOUND_PATTERN.test(raw)) return "STORAGE_NOT_FOUND";
  if (NETWORK_PATTERN.test(raw)) return "PROVIDER_NETWORK";
  if (err?.modelFailure === true || err?.rawAiText) return "MODEL_FAILURE";
  if (PROGRAMMING_ERRORS.has(name)) return "INTERNAL_ERROR";
  return "UNEXPECTED_ERROR";
}

/**
 * Why, in words that are safe to log. An error that states its own reason (a
 * plan check, a document check) keeps it; a named question is given; an error
 * nobody planned for says what kind it was and where it was thrown.
 */
function failureReason(err) {
  // Set by our own checks, from fixed wording (builder/validation.js).
  if (typeof err?.safeReason === "string" && err.safeReason.trim()) return slug(err.safeReason);
  // A control error's reason is one of a fixed list (plan checks, stage limits).
  if (err?.resourceControl && typeof err.reason === "string" && err.reason.trim()) return slug(err.reason);
  if (typeof err?.previousCode === "string" && err.previousCode) return slug(`earlier_${err.previousCode}`);
  const code = failureCode(err);
  if (["INTERNAL_ERROR", "UNEXPECTED_ERROR", "DOCUMENT_BUILD_FAILED"].includes(code) || /^INTERNAL_/.test(code)) {
    const at = thrownAt(err);
    const name = String(err?.name || "Error").replace(/[^\w]/g, "").slice(0, 40) || "Error";
    return at ? `${name} at ${at}`.slice(0, MAX_REASON_LENGTH) : name;
  }
  // RES-162. A fault in our own code that surfaces inside a model call (a
  // request built without a field the client requires) is filed as a model
  // or provider failure, which hides it: the diagram look failed that way on
  // every booklet. Say what was thrown and where.
  if (isProgrammingError(err)) {
    const at = thrownAt(err);
    return at ? `${err.name} at ${at}`.slice(0, MAX_REASON_LENGTH) : err.name;
  }
  return undefined;
}

/** A TypeError and its kin, thrown by code and not answered by a provider. */
function isProgrammingError(err) {
  return ["TypeError", "RangeError", "ReferenceError", "SyntaxError"].includes(String(err?.name || "")) && !statusOf(err) && !err?.resourceControl;
}

/**
 * The fields a failure adds to a lifecycle event. `questionLabel` and
 * `fieldPath` are set by the document checks: "Question 4" and
 * "worksheet.questions[3].marks" are positions, not content.
 */
function failureFields(err) {
  const fields = { errorCode: failureCode(err) };
  const reason = failureReason(err);
  if (reason) fields.reason = reason;
  if (typeof err?.questionLabel === "string" && err.questionLabel) fields.questionLabel = err.questionLabel.slice(0, 60);
  if (typeof err?.fieldPath === "string" && err.fieldPath) fields.fieldPath = err.fieldPath.slice(0, 160);
  const status = statusOf(err);
  if (status) fields.httpStatus = status;
  return fields;
}

module.exports = { failureCode, failureFields, failureReason, isProgrammingError, slug, thrownAt };

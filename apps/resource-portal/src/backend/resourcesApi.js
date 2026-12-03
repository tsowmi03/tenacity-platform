import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import {
  getBytes,
  ref,
  uploadBytesResumable,
} from "firebase/storage";
import { db, firebaseConfig, storage } from "../firebaseConfig";
import { callFunction, BackendError } from "./callable";
import { requestedModelForJob } from "../components/resources/modelOptions";
import { clarifiedResourcePrompt } from "../components/resources/clarifiedPrompt";
import { assertFirestoreConfigured, listDocuments, timestampToIso } from "./firestoreReads";
import { EVENTS, createJobOutcomeTracker, track } from "../analytics";
import { resourceDownloadFormats } from "../components/resources/resourceDownloads";
import { deliveryRequestFromJob } from "../components/resources/resourceDelivery";

export function normalizeResourceJob(id, data = {}) {
  const warnings = Array.isArray(data.warnings)
    ? data.warnings.filter((warning) => warning && typeof warning === "object")
    : [];
  return {
    id,
    jobId: data.jobId || id,
    ...data,
    lineageRootId: data.lineageRootId || data.jobId || id,
    derivation: data.derivation || null,
    derivedFromJobId: data.derivedFromJobId || null,
    revisionInstruction: data.revisionInstruction || "",
    warnings,
    createdAtIso: timestampToIso(data.createdAt),
    startedAtIso: timestampToIso(data.startedAt),
    completedAtIso: timestampToIso(data.completedAt),
    failoverQueuedAtIso: timestampToIso(data.failover?.queuedAt),
    failoverCompletedAtIso: timestampToIso(data.failover?.completedAt),
  };
}

// Weekly health-check jobs (submitted by a script, flagged healthCheck) are
// for admins' logs and reports, never a tutor's queue, history or suggestions.
function tutorJobs(snap) {
  return snap.docs
    .filter((docSnap) => docSnap.data()?.healthCheck !== true)
    .map((docSnap) => normalizeResourceJob(docSnap.id, docSnap.data() || {}));
}

export function subscribeResourceJobs({ user }, onNext, onError) {
  assertFirestoreConfigured();
  if (!user?.uid) {
    onNext([]);
    return () => {};
  }

  const constraints = [orderBy("createdAt", "desc"), limit(50)];
  const reportOutcomes = createJobOutcomeTracker(user.uid);

  return onSnapshot(
    query(collection(db, "resourceJobs"), ...constraints),
    (snap) => {
      const jobs = tutorJobs(snap);
      reportOutcomes(jobs);
      onNext(jobs);
    },
    onError
  );
}

export function subscribeResourceJobHistory({ user, studentId }, onNext, onError) {
  assertFirestoreConfigured();
  if (!user?.uid) {
    onNext([]);
    return () => {};
  }

  const trimmedStudentId = String(studentId || "").trim();
  const constraints = [];

  if (trimmedStudentId) {
    constraints.push(where("studentId", "==", trimmedStudentId));
  }
  constraints.push(orderBy("createdAt", "desc"), limit(50));

  return onSnapshot(
    query(collection(db, "resourceJobs"), ...constraints),
    (snap) => onNext(tutorJobs(snap)),
    onError
  );
}

/**
 * Find previously-generated, completed resources on the same subject that share
 * a topic with the resource a tutor is about to create, so they can reuse one
 * instead of regenerating. Matches on subject + status + any overlapping topic
 * (Firestore array-contains-any, capped at 10 terms), then splits client-side:
 *  - `sameType`: same resourceType — a direct drop-in replacement.
 *  - `otherType`: the same topic in a different format (essay scaffold vs
 *    annotation task, etc.) — useful to know about, not a straight swap.
 * Both buckets are ranked by topic overlap, then year proximity, then recency.
 */
export async function findSimilarResources({
  subject,
  resourceType,
  topics,
  year,
  max = 3,
  maxOther = 6,
} = {}) {
  assertFirestoreConfigured();
  const terms = Array.isArray(topics)
    ? [...new Set(topics.filter(Boolean))].slice(0, 10)
    : [];
  if (!subject || !resourceType || !terms.length) {
    return { sameType: [], otherType: [] };
  }

  const snap = await getDocs(
    query(
      collection(db, "resourceJobs"),
      where("subject", "==", subject),
      where("status", "==", "complete"),
      where("extractedTopics", "array-contains-any", terms),
      orderBy("createdAt", "desc"),
      limit(40)
    )
  );

  const wanted = new Set(terms);
  const targetYear = Number(year) || null;
  const rows = tutorJobs(snap)
    .filter((job) => job.outputPath)
    .map((job) => {
      const jobTopics = Array.isArray(job.extractedTopics) ? job.extractedTopics : [];
      const overlap = jobTopics.reduce((n, t) => (wanted.has(t) ? n + 1 : n), 0);
      const yearGap = targetYear && job.year ? Math.abs(job.year - targetYear) : 0;
      return { job, overlap, yearGap };
    })
    .filter((row) => row.yearGap <= 2)
    .sort((a, b) => {
      if (b.overlap !== a.overlap) return b.overlap - a.overlap;
      if (a.yearGap !== b.yearGap) return a.yearGap - b.yearGap;
      return String(b.job.createdAtIso || "").localeCompare(String(a.job.createdAtIso || ""));
    });

  // One suggestion per resource, not per generation. A revised resource is a
  // new job on the same lineage, so without this the list fills with three
  // near-identical versions of the same worksheet. Rows are already ranked, so
  // the first of a lineage to appear is the one worth offering.
  const seenLineages = new Set();
  const sameType = [];
  const otherType = [];
  for (const { job } of rows) {
    const lineage = job.lineageRootId || job.jobId || job.id;
    if (seenLineages.has(lineage)) continue;
    seenLineages.add(lineage);
    if (job.resourceType === resourceType) sameType.push(job);
    else otherType.push(job);
  }

  return {
    sameType: sameType.slice(0, max),
    otherType: otherType.slice(0, maxOther),
  };
}

// What a submission was, without its prompt or the student's name.
function submissionProperties(payload = {}) {
  return {
    resource_type: payload.resourceType || null,
    subject: payload.subject || null,
    year: payload.year ?? null,
    answer_mode: payload.answerMode || null,
    model_choice: payload.modelChoice || null,
    file_count: Array.isArray(payload.uploadedFiles) ? payload.uploadedFiles.length : 0,
    has_custom_prompt: Boolean(payload.customPrompt),
    resubmit: Boolean(payload.sourceJobId),
  };
}

// Reports a call's outcome and passes its result or error straight through.
async function tracked(event, properties, run) {
  try {
    const result = await run();
    track(event, { ...properties, outcome: "succeeded", job_id: result?.jobId || properties.job_id || null });
    return result;
  } catch (error) {
    track(event, { ...properties, outcome: "failed", error_code: error?.code || null });
    throw error;
  }
}

export function submitResourceJob(payload) {
  return tracked(EVENTS.GENERATION_SUBMITTED, submissionProperties(payload), () =>
    callFunction("submitResourceJob", payload)
  );
}

// The reference files a job was generated from, as the `{ path, name }` shape
// the builder and the submit payload both use. Older jobs stored a single file
// on `uploadedFilePath`/`uploadedFileName`, so fall back to that.
export function resourceJobUploadedFiles(job = {}) {
  if (Array.isArray(job.uploadedFiles) && job.uploadedFiles.length) {
    return job.uploadedFiles
      .filter((file) => file && file.path)
      .map((file) => ({ path: file.path, name: file.name || "reference-file" }));
  }
  if (job.uploadedFilePath) {
    return [{ path: job.uploadedFilePath, name: job.uploadedFileName || "reference-file" }];
  }
  return [];
}

// Rebuild a fresh submission payload from an existing job document, replaying
// the exact inputs a resource was generated from — student, subject/year/type,
// answer mode, custom prompt, and the same attached reference files (which
// still live in Storage). The backend re-derives everything else (studentName,
// createdBy, model, etc.), so a resubmit registers as a brand-new generation
// rather than mutating the original job.
export function buildResubmitPayload(job = {}, { keepRecipient = false } = {}) {
  const uploadedFiles = resourceJobUploadedFiles(job);
  const modelChoice = requestedModelForJob(job);

  const payload = {
    studentId: job.studentId,
    subject: job.subject,
    year: job.year,
    resourceType: job.resourceType,
    modelChoice,
    customPrompt: job.customPrompt || "",
    // Names the resource this run is replaying. It joins the new job to the
    // same version stack, and it is what lets the server carry the original's
    // reference files across when the person regenerating is not the tutor who
    // uploaded them.
    sourceJobId: job.jobId || job.id || null,
  };
  if (job.answerMode) payload.answerMode = job.answerMode;
  if (typeof job.showMarks === "boolean") payload.showMarks = job.showMarks;
  if (uploadedFiles.length) payload.uploadedFiles = uploadedFiles;
  // RES-141. The tutor is told about the new run as they were about the old
  // one. Whoever the booklet was for is emailed again only when this run
  // continues the same request (`keepRecipient`).
  const delivery = deliveryRequestFromJob(job, { keepRecipient });
  if (delivery) payload.delivery = delivery;
  return payload;
}

// Submit a completed (or any historical) job again as a new generation, reusing
// its original inputs verbatim.
export function resubmitResourceJob(job) {
  return submitResourceJob(buildResubmitPayload(job));
}

// Answer a "Needs your input" job. A new job with the same settings, so the
// stopped one stays in history as the earlier version.
export function answerResourceClarification(job, answer) {
  // The stopped job never finished, so its booklet is still owed to whoever
  // it was for.
  return submitResourceJob(buildResubmitPayload({
    ...job,
    customPrompt: clarifiedResourcePrompt(job.customPrompt, answer),
  }, { keepRecipient: true }));
}

/**
 * Ask for a revised version of an existing resource: same inputs and reference
 * files, plus a plain-English instruction describing the one change to make.
 *
 * This queues a new generation and leaves the original untouched, so the pair
 * reads as two versions of one resource rather than a replacement.
 */
export function submitResourceRevision({ sourceJobId, instruction }) {
  return tracked(EVENTS.REVISION_SUBMITTED, { source_job_id: sourceJobId || null }, () =>
    callFunction("submitResourceRevision", {
      sourceJobId,
      instruction: String(instruction || "").trim(),
    })
  );
}

/**
 * One turn of the pre-generation chat (RES-24). Sends the builder's current
 * form, the file summaries already held for attached files, and the transcript
 * so far; returns the AI's reply, an optional draft prompt, suggested replies,
 * summaries for any newly read files, and the past resources the AI could see.
 * Nothing is stored server-side.
 */
// RES-122. A chat turn reads newly attached photos, scans and slide decks
// before replying, which can take minutes: just under the function's
// 540-second limit, so the server's own error reaches the tutor first.
const CHAT_TIMEOUT_MS = 550_000;

export function chatAboutResource({ draft, fileSummaries = {}, messages = [] }) {
  const uploadedFiles = (draft.uploadedFiles || []).map((file) => ({ path: file.path, name: file.name }));
  const chatProperties = {
    ...submissionProperties({ ...draft, uploadedFiles }),
    message_count: messages.length,
  };
  return tracked(EVENTS.CHAT_TURN, chatProperties, () => callFunction("chatAboutResource", {
    studentId: draft.studentId,
    subject: draft.subject,
    // RES-102. The assistant can be used before a year or type is chosen.
    year: draft.year ? Number(draft.year) : null,
    resourceType: draft.resourceType || null,
    answerMode: draft.answerMode,
    showMarks: Boolean(draft.showMarks),
    customPrompt: draft.customPrompt || "",
    sourceJobId: draft.sourceJobId || null,
    uploadedFiles,
    fileSummaries: uploadedFiles
      .filter((file) => fileSummaries[file.path])
      .map((file) => ({ path: file.path, summary: fileSummaries[file.path] })),
    messages: messages.map((message) => ({
      role: message.role,
      content: message.content,
      proposedPrompt: message.proposedPrompt || null,
      proposal: message.role === "assistant" && message.proposal?.resourceType ? message.proposal : null,
    })),
  }, { timeoutMs: CHAT_TIMEOUT_MS }));
}

// RES-141. Who a student's resources can be emailed to: their parents, the
// staff, and addresses typed for them before.
export function listResourceRecipients(studentId) {
  return callFunction("listResourceRecipients", { studentId });
}

// RES-147. Corrects, removes or puts back an address saved for a student.
// `action` is "update" (with `newEmail` and `name`), "remove", or "restore"
// (with `name` and the `index` it was removed from). Returns the saved
// addresses as they now stand, and for a removal the `index` it came from.
export function editResourceRecipient({ studentId, action, email, newEmail, name, index }) {
  return callFunction("editResourceRecipient", {
    studentId,
    action,
    email,
    ...(newEmail ? { newEmail } : {}),
    ...(name ? { name } : {}),
    ...(Number.isInteger(index) ? { index } : {}),
  });
}

// Emails a finished resource. `recipient` is `{kind: "parent" | "staff", uid}`
// or `{kind: "custom", email, name}`; the server looks the first two up.
export function emailResource({ jobId, recipient, note = "" }) {
  return callFunction("emailResource", { jobId, recipient, ...(note ? { note } : {}) });
}

export function retryResourceJob(jobId) {
  return tracked(EVENTS.RESOURCE_RETRIED, { job_id: jobId }, () =>
    callFunction("retryResourceJob", { jobId })
  );
}

export function cancelResourceJob(jobId) {
  return tracked(EVENTS.RESOURCE_CANCELLED, { job_id: jobId }, () =>
    callFunction("cancelResourceJob", { jobId })
  );
}

export function deleteResourceJob(jobId) {
  return tracked(EVENTS.RESOURCE_DELETED, { job_id: jobId }, () =>
    callFunction("deleteResourceJob", { jobId })
  );
}

export function assertResourceStorageConfigured() {
  if (!firebaseConfig?.projectId) {
    throw new BackendError({
      code: "failed-precondition",
      message: "Firebase is not configured. Check your VITE_FIREBASE_* env vars.",
    });
  }
  if (!storage) {
    throw new BackendError({
      code: "failed-precondition",
      message: "Firebase Storage is not configured.",
    });
  }
}

export function uploadResourceReference({ file, uid, onProgress }) {
  assertResourceStorageConfigured();
  if (!file) {
    throw new BackendError({ code: "invalid-argument", message: "File is required." });
  }
  if (!uid) {
    throw new BackendError({ code: "unauthenticated", message: "Sign in before uploading a file." });
  }

  const safeName = file.name.replace(/[^\w.\-() ]+/g, "_");
  const path = `resources/uploads/${uid}/${Date.now()}_${safeName}`;
  const task = uploadBytesResumable(ref(storage, path), file, {
    contentType: file.type || undefined,
    customMetadata: { originalName: file.name },
  });

  const promise = new Promise((resolve, reject) => {
    task.on(
      "state_changed",
      (snapshot) => {
        const total = snapshot.totalBytes || file.size || 1;
        onProgress?.(snapshot.bytesTransferred / total);
      },
      reject,
      () => resolve({ uploadedFilePath: path, uploadedFileName: file.name })
    );
  });

  return { task, promise };
}

const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// The file a tutor prints is the PDF the print check made (RES-128). The Word
// file is an editable copy of the same booklet, and the only download for a
// job from before the print check (components/resources/resourceDownloads.js).
export async function downloadResourceJob(job, format = null) {
  if (!job?.outputPath) {
    throw new BackendError({ code: "failed-precondition", message: "This job does not have an output file yet." });
  }
  const chosen = format || resourceDownloadFormats(job)[0];
  if (chosen === "pdf" && !job.previewPath) {
    throw new BackendError({ code: "failed-precondition", message: "This job does not have a PDF. Download the Word file instead." });
  }

  assertResourceStorageConfigured();
  const baseName = String(job.outputFileName || "tenacity-resource.docx").replace(/\.docx$/i, "");
  if (chosen === "pdf") {
    const data = await getBytes(ref(storage, job.previewPath), 25 * 1024 * 1024);
    triggerBrowserDownload(new Blob([data], { type: "application/pdf" }), `${baseName}.pdf`);
  } else {
    const data = await getBytes(ref(storage, job.outputPath), 25 * 1024 * 1024);
    triggerBrowserDownload(new Blob([data], { type: DOCX_TYPE }), `${baseName}.docx`);
  }
  track(EVENTS.RESOURCE_DOWNLOADED, {
    job_id: job.jobId || job.id || null,
    resource_type: job.resourceType || null,
    format: chosen,
  });
}

// Fetch the booklet's PDF as a Blob the caller can show inline (via
// URL.createObjectURL) before downloading. Only jobs generated with the PDF
// converter enabled have a previewPath.
export async function fetchResourceJobPreview(job) {
  if (!job?.previewPath) {
    throw new BackendError({ code: "failed-precondition", message: "This job does not have a preview." });
  }

  assertResourceStorageConfigured();
  const data = await getBytes(ref(storage, job.previewPath), 25 * 1024 * 1024);
  track(EVENTS.PREVIEW_OPENED, {
    job_id: job.jobId || job.id || null,
    resource_type: job.resourceType || null,
  });
  return new Blob([data], { type: "application/pdf" });
}

// Download an uploaded reference file (the source material a generation was
// built from) by its storage path. Used by the job details view.
export async function downloadResourceUpload(file) {
  if (!file?.path) {
    throw new BackendError({ code: "failed-precondition", message: "This reference file is no longer available." });
  }

  assertResourceStorageConfigured();
  const data = await getBytes(ref(storage, file.path), 25 * 1024 * 1024);
  triggerBrowserDownload(new Blob([data]), file.name || "reference-file");
}

function triggerBrowserDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// RES-61. Question bank questions a resource used, and flagging them.
export function getResourceBankQuestions(jobId) {
  return callFunction("manageQuestionBank", { action: "forJob", jobId });
}

export function flagBankQuestion({ jobId, questionId, reason, note, stopUsing = false }) {
  return callFunction("manageQuestionBank", { action: "flag", jobId, questionId, reason, note: note || "", stopUsing: Boolean(stopUsing) });
}

// Admin only.
export function resolveBankFlag({ flagId, resolution, updates }) {
  return callFunction("manageQuestionBank", { action: "resolve", flagId, resolution, ...(updates ? { updates } : {}) });
}

// RES-104. The Question bank page. Admin only, except that a tutor may read
// the live English stimuli (options, browse, images, record): RES-68.
export function getBankOptions() {
  return callFunction("manageQuestionBank", { action: "bankOptions" });
}

// RES-74. The nightly summary of what the bank holds, what was needed and what was drawn.
export function getBankGaps() {
  return callFunction("manageQuestionBank", { action: "bankGaps" });
}

export function browseBank({ bank, status, filters, cursor }) {
  return callFunction("manageQuestionBank", { action: "browseBank", bank, status, filters, ...(cursor ? { cursor } : {}) });
}

export function getBankImages({ bank, ids }) {
  return callFunction("manageQuestionBank", { action: "bankImages", bank, ids });
}

export function getBankRecord({ bank, id }) {
  return callFunction("manageQuestionBank", { action: "bankRecord", bank, id });
}

export function hideBankRecord({ bank, id }) {
  return callFunction("manageQuestionBank", { action: "hideRecord", bank, id });
}

export function restoreBankRecord({ bank, id }) {
  return callFunction("manageQuestionBank", { action: "restoreRecord", bank, id });
}

export function editBankRecord({ bank, id, updates }) {
  return callFunction("manageQuestionBank", { action: "editRecord", bank, id, updates });
}

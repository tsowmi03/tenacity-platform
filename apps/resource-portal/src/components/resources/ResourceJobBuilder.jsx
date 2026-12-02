import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../AuthProvider";
import { EVENTS, track } from "../../analytics";
import {
  downloadResourceJob,
  findSimilarResources,
  resourceJobUploadedFiles,
  uploadResourceReference,
} from "../../backend/resourcesApi";
import { extractQueryTopics } from "../../backend/topicTaxonomy";
import Button from "../Button";
import Icon from "../Icon";
import { useToast } from "../ToastProvider";
import ResourceAssistantPane from "./ResourceAssistantPane";
import ResourcePreviewModal from "./ResourcePreviewModal";
import RecipientPicker from "./RecipientPicker";
import { MAX_DELIVERY_NOTE, loadNotifyPreference, saveNotifyPreference } from "./resourceDelivery";
import { exemplarForType } from "./exemplars";
import {
  DEFAULT_GENERATION_MODEL,
  GENERATION_MODELS,
  requestedModelForJob,
} from "./modelOptions";
import {
  ANSWER_MODES,
  PROMPT_PLACEHOLDERS,
  RESOURCE_BY_KEY,
  RESOURCE_TYPES,
  answerModeLabel,
  resourceLabel,
} from "./resourceTypes";

const YEARS = [5, 6, 7, 8, 9, 10];
const MAX_REFERENCE_FILES = 5;
// RES-122. Keep in step with referenceReader.js and the storage rules.
// Office files other than DOCX are converted to PDF first, and the converter
// takes up to 30 MB.
const CONVERTED_REFERENCE_EXTENSIONS = new Set(["doc", "odt", "rtf", "pptx", "ppt", "ppsx", "pps", "xlsx", "xls"]);
const REFERENCE_FILE_EXTENSIONS = new Set([
  "pdf", "docx", "md", "markdown", "txt", "csv", "json",
  "jpg", "jpeg", "png", "heic", "heif", "webp", "gif", "bmp", "tif", "tiff",
  ...CONVERTED_REFERENCE_EXTENSIONS,
]);
const REFERENCE_FILE_ACCEPT = [...REFERENCE_FILE_EXTENSIONS].map((ext) => `.${ext}`).join(",");
const MAX_REFERENCE_MB = 50;
const MAX_CONVERTED_REFERENCE_MB = 30;
const MAX_REFERENCE_PAGES = 100;
const REFERENCE_FORMATS_LABEL = "PDF, Word, PowerPoint, Excel, CSV, text or images (JPG, PNG, HEIC and more)";

function initialDraft(subject = "maths") {
  return {
    draftId: Math.random().toString(36).slice(2, 10),
    // Set only on a draft loaded from history, so the submission records which
    // resource it was built from.
    sourceJobId: null,
    studentId: "",
    studentName: "",
    year: "",
    subject,
    resourceType: "",
    modelChoice: DEFAULT_GENERATION_MODEL,
    answerMode: "none",
    showMarks: false,
    customPrompt: "",
    uploadedFiles: [],
    uploadProgress: null,
    uploadError: "",
    // RES-141. Who the finished resource is emailed to, and whether the tutor
    // is told when it is ready.
    deliveryRecipient: null,
    deliveryRecipientLabel: "",
    // Someone was chosen but their address is not usable yet. The resource
    // cannot be staged or submitted until it is, or "No one" is chosen:
    // otherwise it would be made and silently emailed to nobody.
    deliveryIncomplete: false,
    deliveryNote: "",
    notifyTutor: loadNotifyPreference(),
  };
}

// Turn a past job back into an editable draft. The reference files already
// live in Storage, so they carry over by path without re-uploading.
function draftFromJob(job) {
  const subject = job.subject || "maths";
  return {
    ...initialDraft(subject),
    sourceJobId: job.jobId || job.id || null,
    studentId: job.studentId || "",
    studentName: job.studentName || "",
    year: Number(job.year) || "",
    subject,
    resourceType: job.resourceType || "",
    modelChoice: requestedModelForJob(job),
    answerMode: job.answerMode || "none",
    showMarks: job.showMarks === true,
    customPrompt: job.customPrompt || "",
    uploadedFiles: resourceJobUploadedFiles(job),
    // The copy tells the tutor as the original did. Who it is emailed to is
    // chosen again: a copy is a new resource.
    ...(job.delivery ? { notifyTutor: job.delivery.notifyTutor === true } : {}),
  };
}

function studentName(student) {
  return student?.displayName || `${student?.firstName || ""} ${student?.lastName || ""}`.trim() || student?.id || "Unknown student";
}

function parseYear(student) {
  const value = student?.grade ?? student?.studentYear ?? student?.year;
  if (typeof value === "number") return value;
  const match = String(value || "").match(/\d+/);
  return match ? Number(match[0]) : "";
}

function capitalise(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

function truncate(value, length = 90) {
  if (!value || value.length <= length) return value;
  return `${value.slice(0, length).trim()}...`;
}

function formatShortDate(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export default function ResourceJobBuilder({
  students,
  studentsLoading,
  onSubmitJobs,
  onSelectedStudentChange,
  prefill,
  onPrefillApplied,
  // RES-102. Where the resource assistant renders (the page's side column).
  // Without one it renders below the builder.
  assistantHost = null,
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [draft, setDraft] = useState(() => initialDraft());
  const [staged, setStaged] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [rowErrors, setRowErrors] = useState({});
  const [suggestions, setSuggestions] = useState({ sameType: [], otherType: [] });
  const [suggestStatus, setSuggestStatus] = useState("idle");
  const [showAllOther, setShowAllOther] = useState(false);
  const [previewType, setPreviewType] = useState(null);
  const [editingFrom, setEditingFrom] = useState(null);
  // RES-102 resource assistant. Summaries are keyed by storage path, which is
  // unique per upload, so they stay valid across chats and drafts. A new
  // session (new student, new draft, New chat) starts an empty conversation.
  const [chatSession, setChatSession] = useState(0);
  const [fileSummaries, setFileSummaries] = useState({});
  const [promptFromChat, setPromptFromChat] = useState(false);
  // The last proposal applied, with the values it replaced, for Undo; and the
  // fields it set, marked "from assistant" until the tutor changes them.
  const [appliedProposal, setAppliedProposal] = useState(null);
  const [fromAssistant, setFromAssistant] = useState(() => new Set());
  const activeUploadRef = useRef(null);
  const sectionRef = useRef(null);

  useEffect(() => {
    if (draft.subject === "maths" && draft.resourceType && RESOURCE_BY_KEY[draft.resourceType]?.maths === false) {
      setDraft((current) => ({ ...current, resourceType: "", showMarks: false }));
    }
  }, [draft.subject, draft.resourceType]);

  useEffect(() => {
    if (!RESOURCE_BY_KEY[draft.resourceType]?.hasQuestions) {
      setDraft((current) => ({ ...current, answerMode: "none", showMarks: false }));
    }
  }, [draft.resourceType]);

  useEffect(() => {
    return () => activeUploadRef.current?.cancel?.();
  }, []);

  // Load a past job into the builder so the tutor can change the inputs before
  // generating again. This replaces the working draft (staged jobs are kept)
  // and never touches the original job — submitting creates a new generation.
  useEffect(() => {
    if (!prefill) return;
    activeUploadRef.current?.cancel?.();
    activeUploadRef.current = null;
    setDraft(draftFromJob(prefill));
    resetAssistant();
    setEditingFrom({
      resourceType: prefill.resourceType,
      studentName: prefill.studentName || "",
    });
    setRowErrors({});
    onSelectedStudentChange?.(
      prefill.studentId
        ? { id: prefill.studentId, name: prefill.studentName || "Unknown student" }
        : null
    );
    sectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    onPrefillApplied?.();
  }, [prefill]);

  // Suggest previously-generated resources that match the current draft, so the
  // tutor can reuse one instead of regenerating. Debounced; topic terms are
  // derived from the custom prompt.
  useEffect(() => {
    const { subject, resourceType, year, customPrompt } = draft;
    const topics = extractQueryTopics(customPrompt, subject);
    if (!resourceType || !year || !topics.length) {
      setSuggestions({ sameType: [], otherType: [] });
      setSuggestStatus("idle");
      return undefined;
    }

    let cancelled = false;
    setSuggestStatus("searching");
    setShowAllOther(false);
    const handle = setTimeout(async () => {
      try {
        const rows = await findSimilarResources({ subject, resourceType, topics, year });
        if (!cancelled) {
          setSuggestions(rows);
          setSuggestStatus("ready");
        }
      } catch (error) {
        if (!cancelled) {
          setSuggestions({ sameType: [], otherType: [] });
          setSuggestStatus("ready");
        }
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [draft.subject, draft.resourceType, draft.year, draft.customPrompt]);

  async function handleDownloadSuggestion(job) {
    try {
      await downloadResourceJob(job);
    } catch (error) {
      toast.error("Download failed", error?.userMessage || error?.message || "Could not download this resource.");
    }
  }

  // A single suggestion row. `leadWithType` surfaces the resource format as the
  // headline (used for other-format matches, where the format is the point).
  function renderSuggestionRow(job, { leadWithType = false } = {}) {
    const meta = [
      leadWithType ? null : resourceLabel(job.resourceType),
      job.studentName,
      job.year ? `Year ${job.year}` : null,
      Array.isArray(job.extractedTopics) && job.extractedTopics.length
        ? job.extractedTopics.slice(0, 4).join(", ")
        : null,
      formatShortDate(job.createdAtIso),
    ].filter(Boolean).join(" · ");
    return (
      <li className="rg-suggestion" key={job.id}>
        <div className="rg-suggestion-main">
          <div className="weight-600 text-sm">
            {leadWithType ? resourceLabel(job.resourceType) : job.outputFileName || resourceLabel(job.resourceType)}
          </div>
          <div className="text-xs muted">{meta}</div>
        </div>
        <Button icon="download" onClick={() => handleDownloadSuggestion(job)} size="sm" variant="secondary">
          Download
        </Button>
      </li>
    );
  }

  const selectedType = RESOURCE_BY_KEY[draft.resourceType];
  const selectedExemplar = selectedType ? exemplarForType(draft.subject, selectedType.key) : null;
  const previewExemplar = previewType ? exemplarForType(draft.subject, previewType) : null;
  const { sameType: sameTypeSuggestions, otherType: otherTypeSuggestions } = suggestions;
  const visibleOther = showAllOther ? otherTypeSuggestions : otherTypeSuggestions.slice(0, 2);
  const hasAnySuggestion = sameTypeSuggestions.length > 0 || otherTypeSuggestions.length > 0;
  const canStage = Boolean(
    draft.studentId &&
    draft.year &&
    draft.resourceType &&
    draft.uploadProgress == null &&
    !draft.uploadError &&
    !draft.deliveryIncomplete
  );
  const stagedCountForSubmit = staged.length + (canStage ? 1 : 0);
  // RES-102. A different student is a different conversation. Changing the
  // year, subject or type keeps it: the assistant reads the form every turn.
  useEffect(() => {
    setChatSession((n) => n + 1);
  }, [draft.studentId]);

  function resetAssistant() {
    setChatSession((n) => n + 1);
    setAppliedProposal(null);
    setFromAssistant(new Set());
  }

  // Apply a proposal from the assistant to the form. Only the fields it sets
  // and that differ are changed; the old values are kept for Undo.
  function applyProposal(proposal) {
    const patch = {};
    if (proposal.subject && proposal.subject !== draft.subject) patch.subject = proposal.subject;
    if (proposal.resourceType && proposal.resourceType !== draft.resourceType) patch.resourceType = proposal.resourceType;
    const type = RESOURCE_BY_KEY[proposal.resourceType];
    if (type) {
      const answerMode = type.hasQuestions ? proposal.answerMode || "none" : "none";
      const showMarks = type.hasQuestions ? Boolean(proposal.showMarks) : false;
      if (answerMode !== draft.answerMode) patch.answerMode = answerMode;
      if (showMarks !== draft.showMarks) patch.showMarks = showMarks;
    }
    // A whole-job proposal sets the brief even when it's empty (the tutor asked
    // to drop the instructions); a brief-only one from an older server can't.
    const brief = proposal.resourceType ? proposal.brief ?? "" : proposal.brief;
    if (typeof brief === "string" && (proposal.resourceType || brief) && brief.trim() !== draft.customPrompt.trim()) {
      patch.customPrompt = brief;
    }
    const fields = Object.keys(patch);
    if (!fields.length) return;
    const previous = Object.fromEntries(fields.map((field) => [field, draft[field]]));
    setDraft((current) => ({ ...current, ...patch }));
    setAppliedProposal({ previous, fields });
    setFromAssistant(new Set(fields));
    track(EVENTS.PROPOSAL_APPLIED, {
      resource_type: patch.resourceType || draft.resourceType || null,
      subject: patch.subject || draft.subject,
      fields_changed: fields,
      type_changed: Boolean(patch.resourceType),
    });
    if (patch.customPrompt) setPromptFromChat(true);
  }

  function undoProposal() {
    if (!appliedProposal) return;
    setDraft((current) => ({ ...current, ...appliedProposal.previous }));
    track(EVENTS.PROPOSAL_UNDONE, { fields_changed: appliedProposal.fields });
    setAppliedProposal(null);
    setFromAssistant(new Set());
  }

  function fromAssistantTag(field) {
    return fromAssistant.has(field) ? (
      <span className="rg-from-assistant"><Icon name="sparkles" size={12} /> from assistant</span>
    ) : null;
  }

  function addFileSummaries(entries) {
    setFileSummaries((current) => ({
      ...current,
      ...Object.fromEntries(entries.map((entry) => [entry.path, entry.summary])),
    }));
  }

  function set(patch) {
    setDraft((current) => ({ ...current, ...patch }));
    // A field the tutor changes is theirs again, and Undo would now overwrite
    // their edit, so it goes.
    if (Object.keys(patch).some((field) => fromAssistant.has(field))) {
      setFromAssistant((current) => new Set([...current].filter((field) => !(field in patch))));
    }
    if (appliedProposal && Object.keys(patch).some((field) => appliedProposal.fields.includes(field))) {
      setAppliedProposal(null);
    }
  }

  function setSelectedStudent(student) {
    onSelectedStudentChange?.(
      student
        ? {
            id: student.id,
            name: studentName(student),
          }
        : null
    );
  }

  function clearStudent() {
    set({
      studentId: "",
      studentName: "",
      // The recipient was chosen from this student's contacts.
      deliveryRecipient: null,
      deliveryRecipientLabel: "",
      deliveryIncomplete: false,
    });
    setSelectedStudent(null);
  }

  function addToStaging() {
    if (!canStage) return;
    setStaged((current) => [...current, { ...draft }]);
    setDraft(initialDraft(draft.subject));
    resetAssistant();
    setSelectedStudent(null);
    setRowErrors({});
    setEditingFrom(null);
  }

  // Drop a draft loaded from history and start from an empty form.
  function discardEdits() {
    activeUploadRef.current?.cancel?.();
    activeUploadRef.current = null;
    setDraft(initialDraft());
    resetAssistant();
    setSelectedStudent(null);
    setRowErrors({});
    setEditingFrom(null);
  }

  function removeStaged(draftId) {
    setStaged((current) => current.filter((row) => row.draftId !== draftId));
    setRowErrors((current) => {
      const next = { ...current };
      delete next[draftId];
      return next;
    });
  }

  async function handleUpload(files) {
    const selectedFiles = Array.from(files || []);
    if (!selectedFiles.length) return;
    if (draft.uploadedFiles.length + selectedFiles.length > MAX_REFERENCE_FILES) {
      set({ uploadError: `Add up to ${MAX_REFERENCE_FILES} reference documents.`, uploadProgress: null });
      return;
    }
    const unsupported = selectedFiles.find((file) => !REFERENCE_FILE_EXTENSIONS.has(file.name.split(".").pop()?.toLowerCase()));
    if (unsupported) {
      set({ uploadError: `“${unsupported.name}” isn't supported. Upload ${REFERENCE_FORMATS_LABEL}.`, uploadProgress: null });
      return;
    }
    const tooLarge = selectedFiles.find((file) => file.size > MAX_REFERENCE_MB * 1024 * 1024);
    if (tooLarge) {
      set({ uploadError: `“${tooLarge.name}” is over ${MAX_REFERENCE_MB} MB. Compress or split it, then upload it again.`, uploadProgress: null });
      return;
    }
    const tooLargeToConvert = selectedFiles.find((file) =>
      CONVERTED_REFERENCE_EXTENSIONS.has(file.name.split(".").pop()?.toLowerCase()) &&
      file.size > MAX_CONVERTED_REFERENCE_MB * 1024 * 1024);
    if (tooLargeToConvert) {
      set({ uploadError: `“${tooLargeToConvert.name}” is over ${MAX_CONVERTED_REFERENCE_MB} MB. Save it as a PDF and upload that instead.`, uploadProgress: null });
      return;
    }

    activeUploadRef.current?.cancel?.();
    set({ uploadProgress: 0, uploadError: "" });

    try {
      for (let index = 0; index < selectedFiles.length; index += 1) {
        const file = selectedFiles[index];
        const upload = uploadResourceReference({
          file,
          uid: user?.uid,
          onProgress: (progress) => setDraft((current) => ({
            ...current,
            uploadProgress: (index + progress) / selectedFiles.length,
          })),
        });
        activeUploadRef.current = upload.task;
        const result = await upload.promise;
        setDraft((current) => ({
          ...current,
          uploadedFiles: [
            ...current.uploadedFiles,
            {
              path: result.uploadedFilePath,
              name: result.uploadedFileName,
            },
          ],
        }));
      }
      activeUploadRef.current = null;
      setDraft((current) => ({
        ...current,
        uploadProgress: null,
        uploadError: "",
      }));
    } catch (error) {
      activeUploadRef.current = null;
      setDraft((current) => ({
        ...current,
        uploadProgress: null,
        uploadError: error?.userMessage || error?.message || "Upload failed. Check your connection and try again.",
      }));
    }
  }

  async function submit() {
    // Staged rows are never sent without the draft the tutor is still on.
    if (draft.deliveryIncomplete) return;
    const rows = [...staged, ...(canStage ? [{ ...draft }] : [])];
    if (!rows.length || submitting) return;

    setSubmitting(true);
    setRowErrors({});
    const result = await onSubmitJobs(rows);
    setSubmitting(false);

    if (result?.ok) {
      setStaged([]);
      setDraft(initialDraft());
      resetAssistant();
      setSelectedStudent(null);
      setEditingFrom(null);
      return;
    }

    setRowErrors(result?.errors || {});
  }

  return (
    <section className="rg-builder" ref={sectionRef}>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>New resource</h3>
            <div className="card-sub">Choose a student and what to make. Add another to submit several together.</div>
          </div>
        </div>

        {editingFrom ? (
          <div className="banner banner-info rg-card-banner rg-edit-note">
            <Icon name="edit" />
            <div className="rg-edit-note-main">
              <div className="banner-title">Editing a copy from history</div>
              <div>
                {resourceLabel(editingFrom.resourceType)}
                {editingFrom.studentName ? ` for ${editingFrom.studentName}` : ""} — change
                anything below, then submit. The original is kept.
              </div>
            </div>
            <Button onClick={discardEdits} size="sm" variant="ghost">Start fresh</Button>
          </div>
        ) : null}

        {appliedProposal ? (
          <div className="banner banner-info rg-card-banner rg-applied-note" role="status">
            <Icon name="sparkles" />
            <div className="grow">
              Applied the assistant&apos;s proposal: {appliedProposal.fields.length} field
              {appliedProposal.fields.length === 1 ? "" : "s"} changed.
            </div>
            <Button onClick={undoProposal} size="sm" variant="ghost">Undo</Button>
          </div>
        ) : null}

        <div className="card-body col gap-5">
          <div className="grid grid-2 gap-4">
            <div className="field">
              <label className="label">Student <span className="req">*</span></label>
              <StudentPicker
                fallbackName={draft.studentName}
                loading={studentsLoading}
                students={students}
                value={draft.studentId}
                onChange={(student) => {
                  set({
                    studentId: student.id,
                    studentName: studentName(student),
                    year: parseYear(student) || draft.year,
                  });
                  setSelectedStudent(student);
                }}
                onClear={clearStudent}
              />
            </div>

            <div className="field">
              <label className="label">Year <span className="req">*</span></label>
              <select
                aria-label="Year"
                className="select"
                value={draft.year}
                onChange={(event) => set({ year: Number(event.target.value) || "" })}
              >
                <option value="">Select year</option>
                {YEARS.map((year) => <option key={year} value={year}>Year {year}</option>)}
              </select>
            </div>
          </div>

          <div className="field">
            <label className="label">Subject <span className="req">*</span>{fromAssistantTag("subject")}</label>
            <div className="rg-segments" role="group" aria-label="Subject">
              <button className={draft.subject === "maths" ? "active" : ""} onClick={() => set({ subject: "maths" })} type="button">
                <Icon name="grid" size={15} /> Maths
              </button>
              <button className={draft.subject === "english" ? "active" : ""} onClick={() => set({ subject: "english" })} type="button">
                <Icon name="book" size={15} /> English
              </button>
            </div>
          </div>

          <div className="field">
            <label className="label">Resource type <span className="req">*</span>{fromAssistantTag("resourceType")}</label>
            <div className="rg-type-grid">
              {RESOURCE_TYPES
                .filter((type) => (draft.subject === "english" ? type.english : type.maths))
                .map((type) => {
                  const active = draft.resourceType === type.key;
                  return (
                    <button
                      aria-pressed={active}
                      className={`rg-type ${active ? "active" : ""}`}
                      key={type.key}
                      onClick={() => set({
                        resourceType: type.key,
                        showMarks: type.key === "practice-paper",
                      })}
                      title={type.blurb}
                      type="button"
                    >
                      <span className="rg-type-icon"><Icon name={type.icon} size={16} /></span>
                      <span>{type.label}</span>
                      {active ? <Icon className="rg-type-check" name="check" size={14} /> : null}
                    </button>
                  );
                })}
            </div>
            {selectedType ? (
              <div className="hint">
                {selectedType.blurb}
                {selectedExemplar ? (
                  <button
                    className="rg-type-preview-link"
                    onClick={() => setPreviewType(selectedType.key)}
                    type="button"
                  >
                    <Icon name="eye" size={13} /> Preview example
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {selectedType?.hasQuestions ? (
            <>
              <div className="field">
                <label className="label">Answer section{fromAssistantTag("answerMode")}</label>
                <div className="rg-segments rg-segments-3" role="group" aria-label="Answer section">
                  {ANSWER_MODES.map((answerMode) => (
                    <button
                      className={draft.answerMode === answerMode ? "active" : ""}
                      key={answerMode}
                      onClick={() => set({ answerMode })}
                      type="button"
                    >
                      {answerModeLabel(answerMode, draft.subject)}
                    </button>
                  ))}
                </div>
                <div className="hint">
                  {draft.subject === "english"
                    ? {
                        none: "The resource will not include a tutor answer section.",
                        answers: "Includes marking criteria and brief expected-response guidance.",
                        worked: "Includes full model responses and marking criteria.",
                      }[draft.answerMode]
                    : {
                        none: "The resource will contain questions only.",
                        answers: "Includes final answers without working steps.",
                        worked: "Includes final answers with step-by-step working.",
                      }[draft.answerMode]}
                </div>
              </div>

              <div className="rg-option-row">
                <div className="rg-option-label">Show marks beside questions{fromAssistantTag("showMarks")}</div>
                <button
                  aria-checked={draft.showMarks}
                  aria-label="Show marks beside questions"
                  className={`switch${draft.showMarks ? " on" : ""}`}
                  onClick={() => set({ showMarks: !draft.showMarks })}
                  role="switch"
                  type="button"
                />
              </div>
            </>
          ) : null}

          <div className="field">
            <label className="label">
              Reference documents <span className="opt">{selectedType?.uploadHint?.toLowerCase() || "optional"}</span>
            </label>
            <UploadField
              error={draft.uploadError}
              files={draft.uploadedFiles}
              maxFiles={MAX_REFERENCE_FILES}
              onClearAll={() => {
                activeUploadRef.current?.cancel?.();
                set({ uploadedFiles: [], uploadProgress: null, uploadError: "" });
              }}
              onFiles={handleUpload}
              onRemove={(index) => setDraft((current) => ({
                ...current,
                uploadedFiles: current.uploadedFiles.filter((_, fileIndex) => fileIndex !== index),
                uploadError: "",
              }))}
              progress={draft.uploadProgress}
            />
          </div>

          <div className="field">
            <div className="rg-prompt-head">
              <label className="label" htmlFor="rg-custom-prompt">
                Custom prompt <span className="opt">optional</span>{fromAssistantTag("customPrompt")}
              </label>
            </div>
            <textarea
              className={`textarea${promptFromChat ? " rg-prompt-flash" : ""}`}
              id="rg-custom-prompt"
              onAnimationEnd={() => setPromptFromChat(false)}
              onChange={(event) => set({ customPrompt: event.target.value })}
              placeholder={PROMPT_PLACEHOLDERS[draft.resourceType] || "Give extra context: topic focus, difficulty, length, format."}
              rows={draft.customPrompt.length > 240 ? 6 : 3}
              value={draft.customPrompt}
            />
            <div className="hint">
              {draft.customPrompt.trim()
                ? "Edit directly, or ask the resource assistant to change it."
                : "Not sure what to ask for? Tell the resource assistant what the student needs and it will write this for you."}
            </div>
          </div>

          <div className="rg-delivery">
            <div className="rg-option-row">
              <div className="rg-option-label">Email me when it&apos;s done</div>
              <button
                aria-checked={draft.notifyTutor}
                aria-label="Email me when it's done"
                className={`switch${draft.notifyTutor ? " on" : ""}`}
                onClick={() => {
                  saveNotifyPreference(!draft.notifyTutor);
                  set({ notifyTutor: !draft.notifyTutor });
                }}
                role="switch"
                type="button"
              />
            </div>
            {draft.studentId ? (
              <RecipientPicker
                allowNone
                idPrefix="rg-delivery"
                key={`${draft.draftId}:${draft.studentId}`}
                label="Email the finished resource to"
                onChange={(recipient, label, incomplete) => set({ deliveryRecipient: recipient, deliveryRecipientLabel: label, deliveryIncomplete: Boolean(incomplete) })}
                studentId={draft.studentId}
              />
            ) : (
              <div className="hint">Choose a student to have the finished resource emailed to them, a parent or a colleague.</div>
            )}
            {draft.deliveryRecipient ? (
              <div className="field">
                <label className="label" htmlFor="rg-delivery-note">
                  Add a note <span className="opt">optional</span>
                </label>
                <textarea
                  className="textarea"
                  id="rg-delivery-note"
                  maxLength={MAX_DELIVERY_NOTE}
                  onChange={(event) => set({ deliveryNote: event.target.value })}
                  placeholder="e.g. Aim for two pages a day. Bring it to our first lesson back."
                  rows={2}
                  value={draft.deliveryNote}
                />
                <div className="hint">
                  Sent as soon as it finishes, answers included, even if it has warnings. It comes from
                  Tenacity Tutoring in your name, and replies come to you.
                </div>
              </div>
            ) : null}
          </div>

          <details className="rg-generation-settings">
            <summary>
              <span className="rg-generation-settings-title">
                <Icon name="chevron-right" size={14} /> Generation settings
              </span>
              {draft.modelChoice !== DEFAULT_GENERATION_MODEL ? (
                <span className="rg-generation-settings-current">Changed</span>
              ) : null}
            </summary>
            <div className="rg-generation-settings-body">
              <label className="label">Generation model</label>
              <div
                className="rg-segments rg-model-segments"
                data-selected={
                  GENERATION_MODELS.findIndex((model) => model.value === draft.modelChoice) === 1
                    ? "second"
                    : "first"
                }
                role="group"
                aria-label="Generation model"
              >
                {GENERATION_MODELS.map((model) => (
                  <button
                    aria-pressed={draft.modelChoice === model.value}
                    className={draft.modelChoice === model.value ? "active" : ""}
                    key={model.value}
                    onClick={() => set({ modelChoice: model.value })}
                    type="button"
                  >
                    {model.label}{model.value === DEFAULT_GENERATION_MODEL ? " — Default" : ""}
                  </button>
                ))}
              </div>
              <div className="hint">
                If the selected provider cannot complete generation, the other model is tried once automatically.
              </div>
            </div>
          </details>

          {draft.resourceType && draft.year ? (
            <div className="field rg-suggestions">
              <label className="label">
                <Icon name="sparkles" size={14} /> Existing resources
              </label>
              {suggestStatus === "idle" ? (
                <div className="hint">
                  Describe the topic in the prompt above and we&apos;ll check for resources you can reuse.
                </div>
              ) : suggestStatus === "searching" ? (
                <div className="hint rg-suggestion-status">
                  <Icon name="search" size={14} /> Checking for similar resources…
                </div>
              ) : hasAnySuggestion ? (
                <>
                  {sameTypeSuggestions.length ? (
                    <>
                      <div className="hint">Download one of these instead of generating a new resource.</div>
                      <ul className="rg-suggestion-list">
                        {sameTypeSuggestions.map((job) => renderSuggestionRow(job))}
                      </ul>
                    </>
                  ) : (
                    <div className="hint rg-suggestion-status">
                      <Icon name="check-circle" size={14} /> No {resourceLabel(draft.resourceType)} for this topic yet.
                    </div>
                  )}

                  {otherTypeSuggestions.length ? (
                    <div className="rg-suggestion-other">
                      <div className="rg-suggestion-other-head">Same topic, other formats</div>
                      <ul className="rg-suggestion-list">
                        {visibleOther.map((job) => renderSuggestionRow(job, { leadWithType: true }))}
                      </ul>
                      {otherTypeSuggestions.length > 2 ? (
                        <button
                          className="rg-suggestion-toggle"
                          onClick={() => setShowAllOther((prev) => !prev)}
                          type="button"
                        >
                          {showAllOther
                            ? "Show fewer"
                            : `View all ${otherTypeSuggestions.length}`}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="hint rg-suggestion-status">
                  <Icon name="check-circle" size={14} /> No similar resources found — generate a new one below.
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div className="rg-builder-foot">
          <div className="row gap-2 wrap">
            <Button disabled={!canStage || submitting} icon="plus" onClick={addToStaging} variant="secondary">
              Add another
            </Button>
            {staged.length ? <span className="text-sm muted">{staged.length} staged</span> : null}
          </div>
          <Button disabled={!stagedCountForSubmit || submitting || draft.deliveryIncomplete} icon="send" loading={submitting} onClick={submit} variant="primary">
            {stagedCountForSubmit > 1 ? `Submit all (${stagedCountForSubmit})` : "Submit"}
          </Button>
        </div>
      </div>

      {staged.length ? (
        <div className="card mt-4">
          <div className="card-head">
            <div>
              <h3>Ready to submit</h3>
              <div className="card-sub">These are submitted together. Up to two are made at a time.</div>
            </div>
          </div>
          <div className="card-body flush">
            <ul className="rg-staged-list">
              {staged.map((row, index) => (
                <li className="rg-staged" key={row.draftId}>
                  <div className="rg-staged-num">{index + 1}</div>
                  <div className="rg-staged-main">
                    <div className="weight-600">{resourceLabel(row.resourceType)} for {row.studentName}</div>
                    <div className="text-sm muted">
                      Year {row.year} {capitalise(row.subject)}
                      {RESOURCE_BY_KEY[row.resourceType]?.hasQuestions
                        ? ` · ${answerModeLabel(row.answerMode, row.subject).toLowerCase()}`
                        : null}
                      {RESOURCE_BY_KEY[row.resourceType]?.hasQuestions
                        ? ` · marks ${row.showMarks ? "shown" : "hidden"}`
                        : null}
                      {row.uploadedFiles.length
                        ? ` - ${row.uploadedFiles.map((file) => file.name).join(", ")}`
                        : ""}
                      {row.customPrompt ? ` - "${truncate(row.customPrompt)}"` : ""}
                    </div>
                    {row.deliveryRecipient && row.deliveryRecipientLabel ? (
                      <div className="text-sm muted">Emailed to {row.deliveryRecipientLabel} when it&apos;s ready</div>
                    ) : null}
                    {rowErrors[row.draftId] ? <div className="error mt-2">{rowErrors[row.draftId]}</div> : null}
                  </div>
                  <button aria-label="Remove staged job" className="icon-btn" onClick={() => removeStaged(row.draftId)} type="button">
                    <Icon name="x" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {(() => {
        const pane = (
          <ResourceAssistantPane
            draft={draft}
            key={`${draft.studentId || "none"}-${chatSession}`}
            onApplyProposal={applyProposal}
            onNewChat={resetAssistant}
            onSummaries={addFileSummaries}
            summaries={fileSummaries}
          />
        );
        return assistantHost ? createPortal(pane, assistantHost) : pane;
      })()}

      <ResourcePreviewModal
        open={Boolean(previewType)}
        onClose={() => setPreviewType(null)}
        title={`${resourceLabel(previewType)} — example`}
        subtitle={
          previewExemplar
            ? previewExemplar.exactSubject
              ? "A sample generation showing the format and layout."
              : `Format shown from a ${previewExemplar.subject} sample — ${capitalise(draft.subject)} generations follow the same layout.`
            : ""
        }
        src={previewExemplar?.url}
      />
    </section>
  );
}

function StudentPicker({ fallbackName = "", loading, onChange, onClear, students, value }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    function onPointerDown(event) {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const selected = students.find((student) => student.id === value);
  // A draft loaded from history can name a student who has since left the
  // roster; show the name recorded on the job rather than an empty field.
  const missingName = !selected && value ? fallbackName : "";
  const hasValue = Boolean(selected || missingName);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = needle
      ? students.filter((student) => {
          const haystack = `${studentName(student)} ${student.grade || ""} ${student.studentYear || ""} ${student.year || ""}`.toLowerCase();
          return haystack.includes(needle);
        })
      : students;
    return rows.slice(0, 12);
  }, [query, students]);

  return (
    <div className="rg-combo" ref={ref}>
      <div className="rg-combo-control">
        <button
          className={`rg-combo-trigger ${hasValue ? "filled" : ""}`}
          disabled={loading}
          onClick={() => setOpen((current) => !current)}
          type="button"
        >
          {loading ? (
            <span className="row gap-2"><span className="spinner" /> Loading students...</span>
          ) : selected ? (
            <span className="rg-combo-selected">
              <span className="avatar sm">{studentName(selected).slice(0, 2).toUpperCase()}</span>
              <span className="col">
                <span className="weight-600">{studentName(selected)}</span>
                <span className="text-xs muted">Year {parseYear(selected) || "-"}</span>
              </span>
            </span>
          ) : missingName ? (
            <span className="rg-combo-selected">
              <span className="avatar sm">{missingName.slice(0, 2).toUpperCase()}</span>
              <span className="col">
                <span className="weight-600">{missingName}</span>
                <span className="text-xs muted">Not in your student list</span>
              </span>
            </span>
          ) : (
            <span className="muted">Search by name or year...</span>
          )}
          <Icon name="chevron-down" size={14} />
        </button>
        {hasValue ? (
          <button
            aria-label="Clear selected student"
            className="rg-combo-clear"
            onClick={() => {
              onClear?.();
              setOpen(false);
              setQuery("");
            }}
            type="button"
          >
            <Icon name="x" size={14} />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="rg-combo-menu">
          <div className="rg-combo-search">
            <Icon name="search" size={14} />
            <input autoFocus onChange={(event) => setQuery(event.target.value)} placeholder="Search students..." type="text" value={query} />
          </div>
          <div className="rg-combo-list">
            {filtered.length ? filtered.map((student) => (
              <button
                className={`rg-combo-item ${student.id === value ? "active" : ""}`}
                key={student.id}
                onClick={() => {
                  onChange(student);
                  setOpen(false);
                  setQuery("");
                }}
                type="button"
              >
                <span className="avatar sm">{studentName(student).slice(0, 2).toUpperCase()}</span>
                <span className="col">
                  <span className="weight-600">{studentName(student)}</span>
                  <span className="text-xs muted">Year {parseYear(student) || "-"}</span>
                </span>
                {student.id === value ? <Icon name="check" size={14} /> : null}
              </button>
            )) : (
              <div className="rg-combo-empty">No students match "{query}".</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function UploadField({
  error,
  files,
  maxFiles,
  onClearAll,
  onFiles,
  onRemove,
  progress,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const uploading = progress != null;
  const hasFiles = files.length > 0;
  const canAddFiles = files.length < maxFiles && !uploading;

  return (
    <div
      className={`rg-upload ${hasFiles ? "filled" : "empty"} ${dragging ? "dragging" : ""}`}
      onClick={() => {
        if (!hasFiles && canAddFiles) inputRef.current?.click();
      }}
      onDragLeave={() => setDragging(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (canAddFiles) onFiles(event.dataTransfer.files);
      }}
      onKeyDown={(event) => {
        if (
          event.target === event.currentTarget &&
          canAddFiles &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          inputRef.current?.click();
        }
      }}
      role={hasFiles ? undefined : "button"}
      tabIndex={hasFiles ? undefined : 0}
    >
      <input
        accept={REFERENCE_FILE_ACCEPT}
        multiple
        onChange={(event) => {
          onFiles(event.target.files);
          event.target.value = "";
        }}
        ref={inputRef}
        style={{ display: "none" }}
        type="file"
      />

      <div className="rg-upload-icon">
        <Icon name={hasFiles ? "file-text" : "upload"} size={18} />
      </div>
      <div className="rg-upload-main">
        <div className="weight-600 text-sm">
          {hasFiles
            ? `${files.length} reference document${files.length === 1 ? "" : "s"}`
            : "Drop past papers or assessment notifications"}
        </div>
        {uploading ? (
          <div className="rg-progress"><div style={{ width: `${Math.round((progress || 0) * 100)}%` }} /></div>
        ) : (
          <div className={`text-xs ${error ? "error" : "muted"}`}>
            {error || `${REFERENCE_FORMATS_LABEL} · up to ${maxFiles} files, ${MAX_REFERENCE_MB} MB (Office files ${MAX_CONVERTED_REFERENCE_MB} MB) and ${MAX_REFERENCE_PAGES} pages, slides or sheets each`}
          </div>
        )}
        {hasFiles ? (
          <ul className="rg-upload-files">
            {files.map((file, index) => (
              <li key={file.path}>
                <span title={file.name}>{file.name}</span>
                {!uploading ? (
                  <button
                    aria-label={`Remove ${file.name}`}
                    className="icon-btn"
                    onClick={(event) => {
                      event.stopPropagation();
                      onRemove(index);
                    }}
                    type="button"
                  >
                    <Icon name="x" size={14} />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="rg-upload-actions">
        {hasFiles && !uploading ? (
          <button
            className="rg-upload-clear"
            onClick={(event) => {
              event.stopPropagation();
              onClearAll();
            }}
            type="button"
          >
            Clear all
          </button>
        ) : null}
        <Button
          disabled={!canAddFiles}
          onClick={(event) => {
            event.stopPropagation();
            inputRef.current?.click();
          }}
          size="sm"
          variant="secondary"
        >
          {hasFiles ? "Add files" : "Browse"}
        </Button>
      </div>
    </div>
  );
}

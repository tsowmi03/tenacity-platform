import React from "react";
import Button from "../Button";
import Icon from "../Icon";
import Modal from "../Modal";
import BankQuestionsSection from "./BankQuestionsSection";
import StimulusBankSection from "./StimulusBankSection";
import { answerModeLabel, resourceLabel } from "./resourceTypes";
import { hasCheckedPdf } from "./resourceDownloads";
import { deliverySends, formatSendTime, recipientLabel } from "./resourceDelivery";

function capitalise(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

function formatDate(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function DetailRow({ label, children }) {
  return (
    <div className="rg-details-row">
      <dt className="rg-details-label">{label}</dt>
      <dd className="rg-details-value">{children}</dd>
    </div>
  );
}

// Shows the inputs a generation was created from — type, prompt, attached
// reference files, and the rest of the request metadata — so tutors can see
// exactly what produced a resource (and reproduce or tweak it).
export default function ResourceJobDetailsModal({ job, open, onClose, onDownload, onDownloadFile, onEdit, onEmail, onPreview, onRegenerate, onRevise }) {
  if (!job) return null;

  const files = Array.isArray(job.uploadedFiles) && job.uploadedFiles.length
    ? job.uploadedFiles
    : job.uploadedFileName
      ? [{ name: job.uploadedFileName }]
      : [];
  const topics = Array.isArray(job.extractedTopics)
    ? job.extractedTopics.filter(Boolean)
    : [];
  const prompt = String(job.customPrompt || "").trim();
  const sends = deliverySends(job);
  const subtitle = [
    job.studentName || "Unknown student",
    `Year ${job.year || "—"} ${capitalise(job.subject)}`.trim(),
  ].join("  ·  ");

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={resourceLabel(job.resourceType)}
      subtitle={subtitle}
      footer={
        <div className="row gap-2">
          {onEdit ? (
            <Button icon="edit" onClick={() => onEdit(job)} variant="secondary">
              Edit
            </Button>
          ) : null}
          {onRegenerate ? (
            <Button icon="refresh" onClick={() => onRegenerate(job)} variant="secondary">
              Regenerate
            </Button>
          ) : null}
          {onRevise ? (
            <Button icon="sparkles" onClick={() => onRevise(job)} variant="secondary">
              Revise
            </Button>
          ) : null}
          {onEmail ? (
            <Button icon="send" onClick={() => onEmail(job)} variant="secondary">
              Email
            </Button>
          ) : null}
          {job.status === "complete" && job.previewPath && onPreview ? (
            <Button icon="eye" onClick={() => onPreview(job)} variant="secondary">
              Preview
            </Button>
          ) : null}
          {job.status === "complete" && onDownload && hasCheckedPdf(job) ? (
            <>
              <Button onClick={() => onDownload(job, "docx")} title="An editable copy. Only the PDF's pages were checked." variant="secondary">
                Word copy
              </Button>
              <Button icon="download" onClick={() => onDownload(job, "pdf")} title="The checked booklet, ready to print" variant="secondary">
                Download PDF
              </Button>
            </>
          ) : job.status === "complete" && onDownload ? (
            <Button icon="download" onClick={() => onDownload(job, "docx")} variant="secondary">
              Download .docx
            </Button>
          ) : null}
          <Button onClick={onClose} variant="primary">Close</Button>
        </div>
      }
    >
      <dl className="rg-details">
        {job.reviewStatus ? <DetailRow label="Review status">{job.reviewStatus === "draft" ? "Draft available - tutor review required" : job.reviewStatus === "passed" ? "Review completed" : "Review recommended"}</DetailRow> : null}
        {job.warnings?.length ? <DetailRow label="Review notes"><ul>{job.warnings.map((warning, index) => <li key={`${warning.code || "warning"}-${index}`}>{warning.message || "Check this resource before printing."}</li>)}</ul></DetailRow> : null}
        {job.replacedQuestions?.length ? <DetailRow label="Questions replaced"><ul>{job.replacedQuestions.map((item, index) => <li key={`${item.label}-${index}`}>{item.label}: {item.note || "Replaced with a new question on the same skill."}</li>)}</ul></DetailRow> : null}
        {job.omittedDiagrams?.length ? <DetailRow label="Diagrams left out"><ul>{job.omittedDiagrams.map((item, index) => <li key={`${item.label}-${index}`}>{item.label}: {item.note}</li>)}</ul></DetailRow> : null}
        <DetailRow label="Type">{resourceLabel(job.resourceType)}</DetailRow>
        <DetailRow label="Subject">{capitalise(job.subject) || "—"}</DetailRow>
        <DetailRow label="Year">{job.year || "—"}</DetailRow>
        <DetailRow label="Answers">{answerModeLabel(job.answerMode, job.subject)}</DetailRow>
        <DetailRow label="Student">{job.studentName || "—"}</DetailRow>
        <DetailRow label="Requested by">{job.createdByName || "—"}</DetailRow>
        {job.derivation ? (
          <DetailRow label="Built from">
            {job.derivation === "revision"
              ? "An earlier version of this resource, revised"
              : "An earlier version of this resource, with the inputs changed"}
          </DetailRow>
        ) : null}
        {job.revisionInstruction ? (
          <DetailRow label="Change requested">
            <pre className="rg-details-prompt">{job.revisionInstruction}</pre>
          </DetailRow>
        ) : null}
        {job.revisionChanges?.summary ? (
          <DetailRow label="What changed">{job.revisionChanges.summary}</DetailRow>
        ) : null}
        {sends.length ? (
          <DetailRow label="Emailed">
            <ul>
              {sends.map((send, index) => (
                <li key={`${send.to}-${index}`}>
                  {send.result === "sent" ? "Sent to " : "Not sent to "}
                  {recipientLabel(send)}
                  {formatSendTime(send.at) ? `, ${formatSendTime(send.at)}` : ""}
                  {send.automatic ? ", when it finished" : send.byName ? `, by ${send.byName}` : ""}
                  {send.result !== "sent" && send.error ? `. ${send.error}` : ""}
                </li>
              ))}
            </ul>
          </DetailRow>
        ) : null}
        <DetailRow label="Created">{formatDate(job.createdAtIso)}</DetailRow>
        {job.completedAtIso ? (
          <DetailRow label="Completed">{formatDate(job.completedAtIso)}</DetailRow>
        ) : null}
        {job.fallbackUsed ? (
          <>
            <DetailRow label="Generation">Retried on a backup provider</DetailRow>
            {job.failover ? (
              <>
                <DetailRow label="Retry reason">
                  {job.failover.safeReason
                    || job.failover.reasonCode
                    || "The first attempt did not complete"}
                </DetailRow>
                <DetailRow label="Retry queued">{formatDate(job.failoverQueuedAtIso)}</DetailRow>
              </>
            ) : null}
          </>
        ) : null}
        {job.sourcePlanner?.fallbackUsed || job.sourcePlanner?.alternateWorkRequired ? (
          <DetailRow label="Source curation">
            {[
              job.sourcePlanner.fallbackUsed ? "Backup curator used" : "",
              job.sourcePlanner.alternateWorkRequired ? "Alternate work selected" : "",
            ].filter(Boolean).join(" · ")}
          </DetailRow>
        ) : null}
        {topics.length ? (
          <DetailRow label="Topics">
            <div className="rg-details-chips">
              {topics.map((topic) => (
                <span className="rg-details-chip" key={topic}>{topic}</span>
              ))}
            </div>
          </DetailRow>
        ) : null}
        <DetailRow label="Attached files">
          {files.length ? (
            <ul className="rg-details-files">
              {files.map((file, index) => (
                <li key={file.path || file.name || index}>
                  <Icon name="file-text" size={13} />
                  {file.path && onDownloadFile ? (
                    <button
                      className="rg-details-file-link"
                      onClick={() => onDownloadFile(file)}
                      title={`Download ${file.name || "file"}`}
                      type="button"
                    >
                      <span>{file.name || "Unnamed file"}</span>
                      <Icon name="download" size={13} />
                    </button>
                  ) : (
                    <span>{file.name || "Unnamed file"}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <span className="muted">No files attached</span>
          )}
        </DetailRow>
        {job.questionBankUsage?.used?.length || job.questionBankUsage?.skipped?.length ? (
          <DetailRow label="Textbook diagrams">
            <BankQuestionsSection job={job} />
          </DetailRow>
        ) : null}
        {job.stimulusBankUsage?.used?.length || job.stimulusBankUsage?.fallbacks?.length ? (
          <DetailRow label="English bank">
            <StimulusBankSection job={job} />
          </DetailRow>
        ) : null}
        <DetailRow label="Prompt">
          {prompt ? (
            <pre className="rg-details-prompt">{prompt}</pre>
          ) : (
            <span className="muted">No custom prompt provided</span>
          )}
        </DetailRow>
      </dl>
    </Modal>
  );
}

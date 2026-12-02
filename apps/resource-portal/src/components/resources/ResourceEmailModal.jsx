import React, { useEffect, useState } from "react";
import Button from "../Button";
import Icon from "../Icon";
import Modal from "../Modal";
import RecipientPicker from "./RecipientPicker";
import { MAX_DELIVERY_NOTE, deliverySends, formatSendTime, recipientLabel } from "./resourceDelivery";
import { hasCheckedPdf } from "./resourceDownloads";
import { resourceLabel } from "./resourceTypes";

// Emails a finished resource to a student, a parent or a colleague. It goes
// from Tenacity in the sender's name, with replies coming back to them.
export default function ResourceEmailModal({ busy = false, job, open, onClose, onSubmit }) {
  const [recipient, setRecipient] = useState(null);
  const [note, setNote] = useState("");

  // A note written for one resource must not ride along with the next.
  useEffect(() => {
    if (open) setNote("");
  }, [open, job?.jobId]);

  if (!job) return null;

  const canSubmit = Boolean(recipient) && !busy;
  const sends = deliverySends(job);
  const fileWord = hasCheckedPdf(job) ? "PDF" : "Word file";
  const subtitle = [job.studentName || "Unknown student", `Year ${job.year || "—"}`].join("  ·  ");

  function submit() {
    if (!canSubmit) return;
    onSubmit?.({ recipient, note: note.trim() });
  }

  return (
    <Modal
      busy={busy}
      onClose={onClose}
      open={open}
      size="lg"
      subtitle={subtitle}
      title={`Email this ${resourceLabel(job.resourceType).toLowerCase()}`}
      footer={
        <div className="row gap-2">
          <Button disabled={busy} onClick={onClose} variant="ghost">Cancel</Button>
          <Button disabled={!canSubmit} icon="send" onClick={submit} variant="primary">
            {busy ? "Sending…" : "Send"}
          </Button>
        </div>
      }
    >
      <div className="rg-email">
        <p className="rg-email-lede">
          Sends the {fileWord}, answers included, from Tenacity Tutoring in your name.
          Replies come to your email.
        </p>

        <RecipientPicker disabled={busy} idPrefix="rg-email" onChange={setRecipient} studentId={open ? job.studentId : null} />

        <div className="field">
          <label className="label" htmlFor="rg-email-note">
            Add a note <span className="opt">(optional)</span>
          </label>
          <textarea
            className="textarea"
            disabled={busy}
            id="rg-email-note"
            maxLength={MAX_DELIVERY_NOTE}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Aim for two pages a day. Bring it to our first lesson back."
            rows={3}
            value={note}
          />
          <span className="hint">{note.length}/{MAX_DELIVERY_NOTE}</span>
        </div>

        {sends.length ? (
          <div className="rg-email-history">
            <div className="text-sm weight-600">Already sent</div>
            <ul>
              {sends.map((send, index) => (
                <li className={send.result === "sent" ? "" : "rg-email-history-failed"} key={`${send.to}-${index}`}>
                  <Icon name={send.result === "sent" ? "check" : "alert"} size={12} />
                  <span>
                    {send.result === "sent" ? "Sent to " : "Not sent to "}
                    {recipientLabel(send)}
                    {formatSendTime(send.at) ? ` · ${formatSendTime(send.at)}` : ""}
                    {send.automatic ? " · when it finished" : send.byName ? ` · by ${send.byName}` : ""}
                    {send.result !== "sent" && send.error ? ` · ${send.error}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

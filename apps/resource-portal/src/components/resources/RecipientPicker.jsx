import React, { useEffect, useMemo, useRef, useState } from "react";
import Button from "../Button";
import { editResourceRecipient, listResourceRecipients } from "../../backend/resourcesApi";
import {
  NO_RECIPIENT,
  OTHER_RECIPIENT,
  chosenLabel,
  chosenRecipient,
  isEmailAddress,
  recipientOptions,
  rememberedValue,
} from "./resourceDelivery";

const EMPTY = { remembered: [], parents: [], staff: [] };

// Who a resource is emailed to: an address used before for this student, one
// of their parents, a tutor or admin, or any address typed in. Student emails
// are not on record, so a student's is typed once and remembered.
//
// A remembered address can be corrected or removed here (RES-147): choose it,
// then Edit or Remove. A removal can be undone straight away.
//
// `onChange` receives the recipient to send (or null while nothing usable is
// chosen), how it reads on the page, and whether the choice is incomplete:
// someone was chosen but there is no usable address yet. That is not the same
// as choosing no one, and a form must not treat it as such. With `allowNone`
// the first option is "No one", and nothing is chosen until the tutor chooses.
export default function RecipientPicker({ allowNone = false, disabled = false, idPrefix = "rg-recipient", label = "Send to", onChange, studentId }) {
  const [options, setOptions] = useState(EMPTY);
  const [loading, setLoading] = useState(Boolean(studentId));
  const [loadFailed, setLoadFailed] = useState(false);
  const [choice, setChoice] = useState(allowNone ? NO_RECIPIENT : OTHER_RECIPIENT);
  const [typedEmail, setTypedEmail] = useState("");
  const [typedName, setTypedName] = useState("");
  // The saved address being corrected, as it was before the tutor touched it.
  const [editing, setEditing] = useState(null);
  const [editEmail, setEditEmail] = useState("");
  const [editName, setEditName] = useState("");
  const [saving, setSaving] = useState(false);
  // What the last edit did: `{ tone, text, undo }`, where `undo` is a removed
  // address that can still be put back.
  const [notice, setNotice] = useState(null);
  // Whether the tutor has chosen or typed anything for this student yet. The
  // remembered address is only a default: it never replaces their own choice.
  const touched = useRef(false);
  const selectRef = useRef(null);
  // The student on screen now, so a slow answer about another is dropped.
  const student = useRef(studentId);
  student.current = studentId;

  useEffect(() => {
    let cancelled = false;
    touched.current = false;
    setOptions(EMPTY);
    setLoadFailed(false);
    setTypedEmail("");
    setTypedName("");
    setEditing(null);
    setSaving(false);
    setNotice(null);
    setChoice(allowNone ? NO_RECIPIENT : OTHER_RECIPIENT);
    if (!studentId) return undefined;
    setLoading(true);
    listResourceRecipients(studentId)
      .then((list) => {
        if (cancelled) return;
        const next = recipientOptions(list);
        setOptions(next);
        // The address used last time for this student is the likeliest again.
        if (!allowNone && next.remembered.length && !touched.current) setChoice(next.remembered[0].value);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, allowNone]);

  // Nothing is sendable until the contacts have loaded: the form's default
  // may still change, and Send must act on what the tutor can see. The same
  // holds while a saved address is being corrected or removed: it may be the
  // wrong one, and sending to it would save it for the student again.
  const recipient = useMemo(
    () => (loading || editing || saving ? null : chosenRecipient({ choice, options, typedEmail, typedName })),
    [loading, editing, saving, choice, options, typedEmail, typedName]
  );

  function choose(value) {
    touched.current = true;
    setNotice(null);
    setChoice(value);
  }

  function type(setter, value) {
    touched.current = true;
    setter(value);
  }

  const incomplete = !loading && choice !== NO_RECIPIENT && !recipient;

  useEffect(() => {
    onChange?.(recipient, recipient ? chosenLabel({ choice, options, typedEmail, typedName }) : "", incomplete);
    // The recipient is derived from this component's own state, so its
    // identity changes exactly when the choice does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipient, incomplete]);

  // --- correcting a saved address ---------------------------------------------

  const saved = options.remembered.find((option) => option.value === choice)?.recipient || null;
  const locked = disabled || loading || saving;
  const editValid = isEmailAddress(editEmail);
  const editInvalid = editEmail.trim().length > 0 && !editValid;

  // The button that was pressed is gone or disabled once an edit lands, so
  // the keyboard goes back to the list it changed.
  function focusChoice() {
    window.requestAnimationFrame(() => selectRef.current?.focus());
  }

  /**
   * Sends one edit and shows the list the server returns. `then` receives the
   * new saved options; `failed` is what to say, and offer, if it did not work.
   */
  async function apply(request, then, failed) {
    const forStudent = studentId;
    touched.current = true;
    setSaving(true);
    setNotice(null);
    try {
      const result = await editResourceRecipient({ studentId, ...request });
      if (student.current !== forStudent) return;
      const remembered = recipientOptions({ remembered: result?.remembered }).remembered;
      setOptions((current) => ({ ...current, remembered }));
      then(remembered, result);
      focusChoice();
    } catch (err) {
      if (student.current !== forStudent) return;
      setNotice({ tone: "error", ...failed(err) });
    } finally {
      if (student.current === forStudent) setSaving(false);
    }
  }

  function startEdit() {
    if (!saved) return;
    touched.current = true;
    setNotice(null);
    setEditEmail(saved.email);
    setEditName(saved.name || "");
    setEditing({ email: saved.email, name: saved.name || "" });
  }

  function cancelEdit() {
    setEditing(null);
    focusChoice();
  }

  function saveEdit() {
    if (!editing || !editValid || saving) return;
    const email = editEmail.trim().toLowerCase();
    const name = editName.trim();
    if (email === editing.email && name === editing.name) {
      cancelEdit();
      return;
    }
    apply(
      { action: "update", email: editing.email, newEmail: email, name },
      () => {
        setEditing(null);
        setChoice(rememberedValue(email));
        setNotice({ tone: "ok", text: "Address updated." });
      },
      (err) => {
        // Another tutor removed it meanwhile: there is nothing left to correct.
        if (err?.code !== "not-found") return { text: "The change couldn't be saved. Try again." };
        setEditing(null);
        setOptions((current) => ({ ...current, remembered: current.remembered.filter((option) => option.recipient.email !== editing.email) }));
        setChoice(allowNone ? NO_RECIPIENT : OTHER_RECIPIENT);
        return { text: "That address is no longer saved for this student." };
      }
    );
  }

  function remove() {
    if (!saved) return;
    const { email, name = "" } = saved;
    apply(
      { action: "remove", email },
      (remembered, result) => {
        setChoice(allowNone ? NO_RECIPIENT : remembered[0]?.value || OTHER_RECIPIENT);
        setNotice({ tone: "ok", text: `Removed ${email}.`, undo: { email, name, index: Number.isInteger(result?.index) ? result.index : null } });
      },
      () => ({ text: "The address couldn't be removed. Try again." })
    );
  }

  function undoRemove() {
    const undo = notice?.undo;
    if (!undo) return;
    apply(
      { action: "restore", email: undo.email, name: undo.name, index: undo.index },
      () => setChoice(rememberedValue(undo.email)),
      () => ({ text: `${undo.email} couldn't be put back. Try again.`, undo })
    );
  }

  function editKey(event) {
    if (event.key === "Enter") {
      // Never the form around the picker: Enter saves this address only.
      event.preventDefault();
      saveEdit();
    } else if (event.key === "Escape" && !saving) {
      // Closes the edit, not the dialog the picker may be in.
      event.stopPropagation();
      cancelEdit();
    }
  }

  const typing = choice === OTHER_RECIPIENT;
  const emailInvalid = typing && typedEmail.trim().length > 0 && !isEmailAddress(typedEmail);

  return (
    <div className="rg-recipient">
      <div className="field">
        <label className="label" htmlFor={`${idPrefix}-choice`}>{label}</label>
        <select
          className="select"
          disabled={locked || Boolean(editing)}
          id={`${idPrefix}-choice`}
          onChange={(event) => choose(event.target.value)}
          ref={selectRef}
          value={choice}
        >
          {allowNone ? <option value={NO_RECIPIENT}>No one</option> : null}
          {options.remembered.length ? (
            <optgroup label="Used before for this student">
              {options.remembered.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </optgroup>
          ) : null}
          {options.parents.length ? (
            <optgroup label="Parents">
              {options.parents.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </optgroup>
          ) : null}
          {options.staff.length ? (
            <optgroup label="Tutors and admins">
              {options.staff.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </optgroup>
          ) : null}
          <option value={OTHER_RECIPIENT}>{loading ? "Loading contacts…" : "Another email address…"}</option>
        </select>
        {loadFailed ? (
          <span className="hint">Saved contacts couldn't be loaded. You can still type an address.</span>
        ) : null}
        {/* Always on the page, so a screen reader hears what an edit did. */}
        <div aria-live="polite" className="rg-recipient-line rg-recipient-notice" role="status">
          {notice ? (
            <>
              <span className={`hint${notice.tone === "error" ? " rg-recipient-error" : ""}`}>{notice.text}</span>
              {notice.undo ? (
                <button className="rg-recipient-action" disabled={locked} onClick={undoRemove} type="button">
                  {notice.tone === "error" ? "Try again" : "Undo"}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
        {saved && !editing ? (
          <div className="rg-recipient-line">
            <span className="hint">Saved for this student.</span>
            <button aria-label="Edit saved address" className="rg-recipient-action" disabled={locked} onClick={startEdit} type="button">
              Edit
            </button>
            <button aria-label="Remove saved address" className="rg-recipient-action" disabled={locked} onClick={remove} type="button">
              Remove
            </button>
          </div>
        ) : null}
      </div>

      {editing ? (
        <div aria-label="Edit saved address" className="rg-recipient-typed rg-recipient-edit" role="group">
          <div className="field">
            <label className="label" htmlFor={`${idPrefix}-edit-email`}>Email address</label>
            <input
              autoComplete="off"
              autoFocus
              className={`input${editInvalid ? " error-state" : ""}`}
              disabled={locked}
              id={`${idPrefix}-edit-email`}
              inputMode="email"
              maxLength={254}
              onChange={(event) => setEditEmail(event.target.value)}
              onKeyDown={editKey}
              type="email"
              value={editEmail}
            />
            {editInvalid ? <span className="hint rg-recipient-error">Enter a full email address.</span> : null}
          </div>
          <div className="field">
            <label className="label" htmlFor={`${idPrefix}-edit-name`}>
              Their name <span className="opt">(optional)</span>
            </label>
            <input
              autoComplete="off"
              className="input"
              disabled={locked}
              id={`${idPrefix}-edit-name`}
              maxLength={80}
              onChange={(event) => setEditName(event.target.value)}
              onKeyDown={editKey}
              placeholder="Used in the greeting"
              type="text"
              value={editName}
            />
          </div>
          <div className="rg-recipient-line rg-recipient-remember">
            <Button disabled={!editValid || disabled} loading={saving} onClick={saveEdit} size="sm" variant="primary">Save address</Button>
            <Button disabled={locked} onClick={cancelEdit} size="sm" variant="ghost">Cancel edit</Button>
            <span className="hint">This replaces the address saved for this student.</span>
          </div>
        </div>
      ) : null}

      {typing ? (
        <div className="rg-recipient-typed">
          <div className="field">
            <label className="label" htmlFor={`${idPrefix}-email`}>Email address</label>
            <input
              autoComplete="off"
              className={`input${emailInvalid ? " error-state" : ""}`}
              disabled={disabled || loading}
              id={`${idPrefix}-email`}
              inputMode="email"
              maxLength={254}
              onChange={(event) => type(setTypedEmail, event.target.value)}
              placeholder="e.g. the student's email"
              type="email"
              value={typedEmail}
            />
            {emailInvalid ? (
              <span className="hint rg-recipient-error">Enter a full email address.</span>
            ) : allowNone && incomplete ? (
              <span className="hint rg-recipient-error">Enter the address, or choose No one.</span>
            ) : null}
          </div>
          <div className="field">
            <label className="label" htmlFor={`${idPrefix}-name`}>
              Their name <span className="opt">(optional)</span>
            </label>
            <input
              autoComplete="off"
              className="input"
              disabled={disabled || loading}
              id={`${idPrefix}-name`}
              maxLength={80}
              onChange={(event) => type(setTypedName, event.target.value)}
              placeholder="Used in the greeting"
              type="text"
              value={typedName}
            />
          </div>
          <span className="hint rg-recipient-remember">
            This address is remembered for this student and offered next time. You can edit or remove it later.
          </span>
        </div>
      ) : null}
    </div>
  );
}

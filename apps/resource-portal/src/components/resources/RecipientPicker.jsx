import React, { useEffect, useMemo, useState } from "react";
import { listResourceRecipients } from "../../backend/resourcesApi";
import {
  NO_RECIPIENT,
  OTHER_RECIPIENT,
  chosenRecipient,
  isEmailAddress,
  recipientOptions,
} from "./resourceDelivery";

const EMPTY = { remembered: [], parents: [], staff: [] };

// Who a resource is emailed to: an address used before for this student, one
// of their parents, a tutor or admin, or any address typed in. Student emails
// are not on record, so a student's is typed once and remembered.
//
// `onChange` receives the recipient to send, or null while nothing usable is
// chosen. With `allowNone` the first option is "No one".
export default function RecipientPicker({ allowNone = false, disabled = false, idPrefix = "rg-recipient", onChange, studentId }) {
  const [options, setOptions] = useState(EMPTY);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [choice, setChoice] = useState(allowNone ? NO_RECIPIENT : OTHER_RECIPIENT);
  const [typedEmail, setTypedEmail] = useState("");
  const [typedName, setTypedName] = useState("");

  useEffect(() => {
    let cancelled = false;
    setOptions(EMPTY);
    setLoadFailed(false);
    setTypedEmail("");
    setTypedName("");
    setChoice(allowNone ? NO_RECIPIENT : OTHER_RECIPIENT);
    if (!studentId) return undefined;
    setLoading(true);
    listResourceRecipients(studentId)
      .then((list) => {
        if (cancelled) return;
        const next = recipientOptions(list);
        setOptions(next);
        // The address used last time for this student is the likeliest again.
        if (!allowNone && next.remembered.length) setChoice(next.remembered[0].value);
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

  const recipient = useMemo(
    () => chosenRecipient({ choice, options, typedEmail, typedName }),
    [choice, options, typedEmail, typedName]
  );

  useEffect(() => {
    onChange?.(recipient);
    // The recipient is derived from this component's own state, so its
    // identity changes exactly when the choice does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipient]);

  const typing = choice === OTHER_RECIPIENT;
  const emailInvalid = typing && typedEmail.trim().length > 0 && !isEmailAddress(typedEmail);

  return (
    <div className="rg-recipient">
      <div className="field">
        <label className="label" htmlFor={`${idPrefix}-choice`}>Send to</label>
        <select
          className="select"
          disabled={disabled || loading}
          id={`${idPrefix}-choice`}
          onChange={(event) => setChoice(event.target.value)}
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
      </div>

      {typing ? (
        <div className="rg-recipient-typed">
          <div className="field">
            <label className="label" htmlFor={`${idPrefix}-email`}>Email address</label>
            <input
              autoComplete="off"
              className={`input${emailInvalid ? " error-state" : ""}`}
              disabled={disabled}
              id={`${idPrefix}-email`}
              inputMode="email"
              maxLength={254}
              onChange={(event) => setTypedEmail(event.target.value)}
              placeholder="e.g. the student's email"
              type="email"
              value={typedEmail}
            />
            {emailInvalid ? <span className="hint rg-recipient-error">Enter a full email address.</span> : null}
          </div>
          <div className="field">
            <label className="label" htmlFor={`${idPrefix}-name`}>
              Their name <span className="opt">(optional)</span>
            </label>
            <input
              autoComplete="off"
              className="input"
              disabled={disabled}
              id={`${idPrefix}-name`}
              maxLength={80}
              onChange={(event) => setTypedName(event.target.value)}
              placeholder="Used in the greeting"
              type="text"
              value={typedName}
            />
          </div>
          <span className="hint rg-recipient-remember">This address is remembered for this student and offered next time.</span>
        </div>
      ) : null}
    </div>
  );
}

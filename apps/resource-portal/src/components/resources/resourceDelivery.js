// RES-141. Emailing a finished resource: what the portal shows about it, and
// the shape of the request it sends. The sending itself is on the server.

export const MAX_DELIVERY_NOTE = 600;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmailAddress(value) {
  const text = String(value || "").trim();
  return text.length <= 254 && EMAIL_RE.test(text);
}

// A send's time arrives as a Firestore Timestamp, and as a string in tests
// and the preview.
function toDate(value) {
  if (!value) return null;
  const date = typeof value.toDate === "function"
    ? value.toDate()
    : typeof value.seconds === "number"
    ? new Date(value.seconds * 1000)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatSendTime(value) {
  const date = toDate(value);
  if (!date) return "";
  return date.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function recipientLabel(recipient) {
  if (!recipient?.email && !recipient?.to) return "";
  const email = recipient.email || recipient.to;
  return recipient.name ? `${recipient.name} (${email})` : email;
}

/** A job's sends, newest first. */
export function deliverySends(job) {
  const sends = Array.isArray(job?.deliverySends) ? job.deliverySends : [];
  return sends
    .filter((send) => send && typeof send === "object" && send.to)
    .map((send) => ({ ...send, atDate: toDate(send.at) }))
    .reverse();
}

/**
 * The one line a job row shows about its email, or null when there is nothing
 * to say. `tone` is ok (sent), info (still to come) or warn (not sent).
 */
export function deliverySummary(job) {
  const delivery = job?.delivery || null;
  const sends = deliverySends(job);
  const lastSent = sends.find((send) => send.result === "sent");

  if (delivery?.status === "failed" && delivery.recipient) {
    return {
      tone: "warn",
      text: `Not emailed to ${recipientLabel(delivery.recipient)}. ${delivery.error || "The email could not be sent."} Use Email to send it.`,
    };
  }
  if (lastSent) {
    const others = sends.filter((send) => send.result === "sent").length - 1;
    const when = formatSendTime(lastSent.at);
    return {
      tone: "ok",
      text: `Emailed to ${recipientLabel(lastSent)}${when ? ` · ${when}` : ""}${others > 0 ? ` · ${others} earlier` : ""}`,
    };
  }
  if (!delivery || !["pending", "sending"].includes(delivery.status)) return null;
  const active = ["pending", "processing", "fallback_pending"].includes(job.status);
  if (delivery.recipient && (active || job.status === "complete")) {
    return {
      tone: "info",
      text: active
        ? `Will be emailed to ${recipientLabel(delivery.recipient)} when it's ready`
        : `Emailing to ${recipientLabel(delivery.recipient)}…`,
    };
  }
  if (!delivery.recipient && delivery.notifyTutor && active) {
    return { tone: "info", text: "You'll get an email when it's ready" };
  }
  return null;
}

// --- choosing who it goes to ------------------------------------------------

export const OTHER_RECIPIENT = "other";
export const NO_RECIPIENT = "none";

/** The options a picker offers, from the server's list for one student. */
export function recipientOptions(list) {
  const safe = (items) => (Array.isArray(items) ? items.filter((item) => item && item.email) : []);
  return {
    remembered: safe(list?.remembered).map((c) => ({ value: `remembered:${c.email}`, label: recipientLabel(c), recipient: { kind: "custom", email: c.email, ...(c.name ? { name: c.name } : {}) } })),
    parents: safe(list?.parents).map((p) => ({ value: `parent:${p.uid}`, label: recipientLabel(p), recipient: { kind: "parent", uid: p.uid } })),
    staff: safe(list?.staff).map((s) => ({ value: `staff:${s.uid}`, label: recipientLabel(s), recipient: { kind: "staff", uid: s.uid } })),
  };
}

/**
 * The recipient to send for a picker's state, or null when it is not yet
 * usable (nothing chosen, or a typed address that is not an address).
 */
export function chosenRecipient({ choice, options, typedEmail = "", typedName = "" }) {
  if (!choice || choice === NO_RECIPIENT) return null;
  if (choice === OTHER_RECIPIENT) {
    if (!isEmailAddress(typedEmail)) return null;
    const name = typedName.trim();
    return { kind: "custom", email: typedEmail.trim().toLowerCase(), ...(name ? { name } : {}) };
  }
  const all = [...(options?.remembered || []), ...(options?.parents || []), ...(options?.staff || [])];
  return all.find((option) => option.value === choice)?.recipient || null;
}

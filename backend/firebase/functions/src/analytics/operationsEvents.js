"use strict";

const {
  EVENTS,
  amount,
  count,
  eventUuid,
  toDate,
  trimmed,
} = require("./businessEvents");

/**
 * Day-to-day operations as PostHog events (TP-42), read from records the
 * platform already writes, the same way as the TP-35 business events:
 *
 *   attendance_marked        a roll mark: status attended or absent
 *   session_cancelled        a week's session called off, per student on it
 *   booking_blocked          a family wanted a class place it couldn't have
 *   waitlist_spot_offered    a waitlisted family offered a place
 *   waitlist_spot_taken      a waitlisted student moved into the class
 *   waitlist_offer_expired   an offer marked expired
 *   notification_sent        a push sent to one person
 *   invoice_created          an invoice raised
 *   invoice_sent             an invoice emailed to the family through Xero
 *   invoice_overdue          an invoice a day past due and still unpaid
 *
 * `invoice_voided` and `weekly_update_sent` come off the audit log, so they
 * are in `businessEvents.js` with the other audit events.
 *
 * Everything here is pure. Properties are IDs, fixed choices, counts, amounts
 * and dates: never a name, an email, a notification's wording or a note.
 */

const MARK_STATUS = new Map([
  ["here", "attended"],
  ["away", "absent"],
]);
const BLOCK_REASONS = new Set(["class_full", "class_not_open"]);
// An entry that had run its course. Going back to `active` from one of these
// is the family asking again; from `offered` it is only an offer withdrawn.
const ENDED_STATUSES = new Set(["declined", "expired", "cancelled", "promoted"]);

function isoDate(value) {
  const date = toDate(value);
  return date ? date.toISOString() : null;
}

function listLength(value) {
  return Array.isArray(value) ? value.length : 0;
}

function weekNumber(attendance) {
  const week = attendance?.weekNum ?? attendance?.weekNumber;
  return Number.isInteger(week) ? week : null;
}

/**
 * What one write to `classes/{classId}/attendance/{attendanceId}` means.
 *
 * Returns drafts of `{ event, studentId, timestamp, uuid, properties }`; the
 * caller finds each student's parent. Two things are read off the write:
 *
 * - Roll marks that changed. One `attendance_marked` per student per session,
 *   dated at the session and keyed by it, so a corrected mark replaces the
 *   earlier event in PostHog rather than adding a second one. That is why
 *   attended and absent are one event with a `status`, not two events.
 * - The session being cancelled: one `session_cancelled` per student on the
 *   roll, so it shows on each family's timeline.
 *
 * A student taken off the roll ahead of time is the app's `absence_reported`,
 * not a mark, and isn't repeated here.
 */
function attendanceEvents({ classId, attendanceId, before, after, eventTime }) {
  if (!after) return [];
  const sessionDate = toDate(after.date);
  const changedAt = toDate(eventTime);
  const session = {
    class_id: classId,
    attendance_id: attendanceId,
    term_id: trimmed(after.termId),
    week: weekNumber(after),
  };
  const drafts = [];

  const marksBefore = before?.marks || {};
  const marksAfter = after.marks || {};
  for (const [studentId, mark] of Object.entries(marksAfter)) {
    const status = MARK_STATUS.get(mark);
    const timestamp = sessionDate || changedAt;
    if (!status || marksBefore[studentId] === mark || !timestamp) continue;
    drafts.push({
      event: EVENTS.ATTENDANCE_MARKED,
      studentId,
      timestamp,
      uuid: eventUuid(`${EVENTS.ATTENDANCE_MARKED}:${classId}:${attendanceId}:${studentId}`),
      properties: {
        ...session,
        status,
        student_id: studentId,
        corrected: MARK_STATUS.has(marksBefore[studentId]),
      },
    });
  }

  if (after.cancelled === true && before?.cancelled !== true && changedAt) {
    const roll = Array.isArray(after.attendance) ? after.attendance : [];
    for (const studentId of new Set(roll)) {
      if (!trimmed(studentId)) continue;
      drafts.push({
        event: EVENTS.SESSION_CANCELLED,
        studentId,
        timestamp: changedAt,
        // The session can be restored and cancelled again; each time counts.
        uuid: eventUuid(
          `${EVENTS.SESSION_CANCELLED}:${classId}:${attendanceId}:${studentId}:${changedAt.toISOString()}`
        ),
        properties: {
          ...session,
          student_id: studentId,
          session_date: isoDate(sessionDate),
          students_on_roll: roll.length,
        },
      });
    }
  }

  return drafts;
}

const WAITLIST_STATUS_EVENTS = new Map([
  ["offered", EVENTS.WAITLIST_SPOT_OFFERED],
  ["promoted", EVENTS.WAITLIST_SPOT_TAKEN],
  ["expired", EVENTS.WAITLIST_OFFER_EXPIRED],
]);

/**
 * What one write to `waitlistEntries/{entryId}` means. `before` is null when
 * the entry was just created.
 *
 * An entry starting (or going back to) `active` is the durable record of a
 * family asking for a place the class couldn't give, so it is the
 * `booking_blocked` event with the reason the platform recorded. After that
 * only the status moving to offered, promoted or expired is an event.
 *
 * `eventId` and `eventTime` are the trigger's CloudEvent id and time, which
 * stay the same when Firestore redelivers the write.
 */
function waitlistEvents({ entryId, before, after, eventId, eventTime }) {
  if (!after) return [];
  const distinctId = trimmed(after.parentId);
  const timestamp = toDate(eventTime);
  const status = trimmed(after.status) || "active";
  const previous = before ? trimmed(before.status) || "active" : null;
  if (!distinctId || !timestamp || status === previous) return [];

  const asked = status === "active" && (!before || ENDED_STATUSES.has(previous));
  const event = asked ? EVENTS.BOOKING_BLOCKED : WAITLIST_STATUS_EVENTS.get(status);
  if (!event) return [];

  const reason = BLOCK_REASONS.has(after.reason) ? after.reason : null;
  const joinedAt = toDate(after.createdAt);
  const properties = {
    waitlist_entry_id: entryId,
    class_id: trimmed(after.classId),
    student_id: trimmed(after.studentId),
    reason,
    position: count(after.position),
    previous_status: previous,
  };
  if (event === EVENTS.BOOKING_BLOCKED) {
    properties.outcome = "waitlisted";
    properties.rejoined = Boolean(before);
  } else {
    properties.days_on_waitlist = joinedAt
      ? Math.max(0, Math.round((timestamp.getTime() - joinedAt.getTime()) / 86400000))
      : null;
  }
  if (event === EVENTS.WAITLIST_SPOT_OFFERED) {
    properties.offer_expires_at = isoDate(after.offerExpiresAt);
  }
  if (event === EVENTS.WAITLIST_SPOT_TAKEN) {
    properties.was_offered = previous === "offered" || previous === "accepted" || Boolean(toDate(after.offeredAt));
  }

  return [
    {
      event,
      distinctId,
      timestamp,
      uuid: eventUuid(`${event}:${entryId}:${eventId || timestamp.toISOString()}`),
      properties,
    },
  ];
}

/**
 * A `notifications/{notificationId}` ledger row as `notification_sent`: one
 * push, to one person, on however many devices they have. The row's id is
 * already stable across retries, so it keys the event.
 *
 * The title, the body and the tap payload stay in the ledger. `type` matches
 * the `type` on the app's `notification_opened`.
 */
function notificationSent({ notificationId, notification, fallbackTime }) {
  if (!notification) return null;
  const distinctId = trimmed(notification.recipientId);
  const timestamp = toDate(notification.createdAt) || toDate(fallbackTime);
  if (!distinctId || !timestamp) return null;
  const delivery = notification.delivery || {};
  const delivered = count(delivery.successCount);
  return {
    event: EVENTS.NOTIFICATION_SENT,
    distinctId,
    timestamp,
    uuid: eventUuid(`${EVENTS.NOTIFICATION_SENT}:${notificationId}`),
    properties: {
      notification_id: notificationId,
      type: trimmed(notification.type),
      recipient_role: trimmed(notification.recipientRole),
      // The code path that sent it, e.g. "schedule:invoiceReminderScheduler".
      sent_from: trimmed(notification.source),
      device_count: count(delivery.tokenCount),
      delivered_count: delivered,
      failed_count: count(delivery.failureCount),
      // Accepted by FCM for at least one device. Not proof it was seen.
      delivered: delivered === null ? null : delivered > 0,
    },
  };
}

function invoiceFacts(invoiceId, invoice) {
  return {
    invoice_id: invoiceId,
    invoice_number: invoice.invoiceNumber ?? null,
    amount: invoice.amountDue == null ? null : amount(invoice.amountDue),
    currency: "aud",
    student_count: listLength(invoice.studentIds),
    due_date: isoDate(invoice.dueDate),
  };
}

/** A new `invoices/{invoiceId}` doc. A one-off booking's is born paid. */
function invoiceCreated({ invoiceId, invoice, fallbackTime }) {
  if (!invoice) return null;
  const distinctId = trimmed(invoice.parentId);
  const timestamp = toDate(invoice.createdAt) || toDate(fallbackTime);
  if (!distinctId || !timestamp) return null;
  return {
    event: EVENTS.INVOICE_CREATED,
    distinctId,
    timestamp,
    uuid: eventUuid(`${EVENTS.INVOICE_CREATED}:${invoiceId}`),
    properties: {
      ...invoiceFacts(invoiceId, invoice),
      status: trimmed(invoice.status),
      line_item_count: listLength(invoice.lineItems),
      created_by: trimmed(invoice.createdByAdminId) ? "admin" : "system",
    },
  };
}

/**
 * An invoice emailed to the family by Xero. `sentBy` is "invoice_created"
 * (the usual path, straight after the invoice is raised) or "xero_backfill"
 * (the recovery run that emails invoices Xero missed).
 */
function invoiceSent({ invoiceId, invoice, sentAt, sentBy }) {
  if (!invoice) return null;
  const distinctId = trimmed(invoice.parentId);
  const timestamp = toDate(sentAt);
  if (!distinctId || !timestamp) return null;
  return {
    event: EVENTS.INVOICE_SENT,
    distinctId,
    timestamp,
    uuid: eventUuid(`${EVENTS.INVOICE_SENT}:${invoiceId}:${sentBy}`),
    properties: {
      ...invoiceFacts(invoiceId, invoice),
      channel: "xero_email",
      sent_by: sentBy,
    },
  };
}

/** The recovery run stamps `xeroBackfillEmailedAt` once it has emailed one. */
function invoiceSentByBackfill({ invoiceId, before, after }) {
  if (!after?.xeroBackfillEmailedAt || before?.xeroBackfillEmailedAt) return null;
  return invoiceSent({
    invoiceId,
    invoice: after,
    sentAt: after.xeroBackfillEmailedAt,
    sentBy: "xero_backfill",
  });
}

/**
 * An unpaid invoice on the first day after its due date. `overdueOn` is that
 * day (the daily reminder run's "today"), so a rerun of the same day's
 * schedule sends the same event, and a moved due date can go overdue again.
 */
function invoiceOverdue({ invoiceId, invoice, overdueOn }) {
  if (!invoice || invoice.status === "paid") return null;
  const distinctId = trimmed(invoice.parentId);
  const timestamp = toDate(overdueOn);
  const dueDate = isoDate(invoice.dueDate);
  if (!distinctId || !timestamp || !dueDate) return null;
  return {
    event: EVENTS.INVOICE_OVERDUE,
    distinctId,
    timestamp,
    uuid: eventUuid(`${EVENTS.INVOICE_OVERDUE}:${invoiceId}:${dueDate}`),
    properties: invoiceFacts(invoiceId, invoice),
  };
}

module.exports = {
  attendanceEvents,
  invoiceCreated,
  invoiceOverdue,
  invoiceSent,
  invoiceSentByBackfill,
  notificationSent,
  waitlistEvents,
};

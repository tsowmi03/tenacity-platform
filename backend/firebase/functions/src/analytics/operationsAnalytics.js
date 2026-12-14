"use strict";

const { getFirestore } = require("firebase-admin/firestore");
const functionsLogger = require("firebase-functions/logger");

const {
  attendanceEvents,
  invoiceCreated,
  invoiceOverdue,
  invoiceSent,
  waitlistEvents,
} = require("./operationsEvents");
const { parentForStudent, sendToPostHog } = require("./serverAnalytics");

/**
 * Sending the TP-42 operations events from triggers and schedules that
 * already exist for another reason (admin notifications, Xero, reminders),
 * so none of them needed a Cloud Function of its own.
 *
 * Two rules hold for everything here:
 *
 * - Nothing throws. A PostHog outage, or a bug in this file, must not fail
 *   the trigger it rides on: Firestore would retry it and re-send the
 *   notifications that had already gone out.
 * - Nothing waits in front of the real work. PostHog can take up to 30
 *   seconds to give up when it is down, so analytics runs beside the
 *   trigger's own work (`alongside`) or after it, never before.
 *
 * None of it runs inside a callable, where a slow PostHog would be a slow
 * app.
 */

function defaults({ logger, send } = {}) {
  return { logger: logger || functionsLogger, send: send || sendToPostHog };
}

/** Runs `work` and swallows whatever goes wrong, with a warning. */
async function quietly(label, work, logger = functionsLogger) {
  try {
    return await work();
  } catch (err) {
    logger.warn?.(`[analytics] ${label} failed`, { errorMessage: err?.message });
    return null;
  }
}

/**
 * A trigger handler that does `work` and `analytics` at the same time.
 *
 * The result and any error are `work`'s alone. The invocation stays open
 * until the analytics send has finished or given up, because a send left
 * running after a function returns is not guaranteed to complete.
 */
function alongside(work, analytics, { logger = functionsLogger } = {}) {
  return async (event) => {
    const sent = quietly("trigger analytics", () => analytics(event), logger);
    try {
      return await work(event);
    } finally {
      await sent;
    }
  };
}

/** Roll marks and cancellations from a write to a class's attendance doc. */
async function attendanceAnalytics(event, deps) {
  const { logger, send } = defaults(deps);
  return quietly(
    "attendance",
    async () => {
      const db = deps?.db || getFirestore();
      const drafts = attendanceEvents({
        classId: event.params.classId,
        attendanceId: event.params.attendanceId,
        before: event.data?.before?.data(),
        after: event.data?.after?.data(),
        eventTime: event.time,
      });
      if (!drafts.length) return null;

      const parents = new Map();
      const events = [];
      for (const draft of drafts) {
        if (!parents.has(draft.studentId)) {
          parents.set(draft.studentId, await parentForStudent(db, draft.studentId));
        }
        const distinctId = parents.get(draft.studentId);
        // A student with no parent on file has nobody to attribute it to.
        if (distinctId) events.push({ ...draft, distinctId });
      }
      return events.length ? send({ events }, { logger }) : null;
    },
    logger
  );
}

/** Waitlist events from a `waitlistEntries` doc being created or updated. */
async function waitlistAnalytics(event, deps) {
  const { logger, send } = defaults(deps);
  return quietly(
    "waitlist",
    async () => {
      const updated = Boolean(event.data?.after);
      const events = waitlistEvents({
        entryId: event.params.waitlistEntryId,
        before: updated ? event.data.before?.data() || {} : null,
        after: updated ? event.data.after.data() : event.data?.data(),
        eventId: event.id,
        eventTime: event.time,
      });
      return events.length ? send({ events }, { logger }) : null;
    },
    logger
  );
}

/** `invoice_created` from a new `invoices` doc. */
async function invoiceCreatedAnalytics(event, deps) {
  const { logger, send } = defaults(deps);
  return quietly(
    "invoice created",
    async () => {
      const evt = invoiceCreated({
        invoiceId: event.params.invoiceId,
        invoice: event.data?.data(),
        fallbackTime: event.time,
      });
      return evt ? send({ events: [evt] }, { logger }) : null;
    },
    logger
  );
}

/** `invoice_sent`, once Xero has accepted the email. Call it after, not before. */
async function captureInvoiceSent({ invoiceId, invoice, sentAt = new Date(), sentBy = "invoice_created" }, deps) {
  const { logger, send } = defaults(deps);
  return quietly(
    "invoice sent",
    async () => {
      const evt = invoiceSent({ invoiceId, invoice, sentAt, sentBy });
      return evt ? send({ events: [evt] }, { logger }) : null;
    },
    logger
  );
}

/**
 * `invoice_overdue` for the invoices the daily reminder run found one day
 * past due: `[{ invoiceId, invoice, overdueOn }]`. One send for the lot, after
 * the run's reminders have gone out.
 */
async function captureInvoicesOverdue(invoices, deps) {
  const { logger, send } = defaults(deps);
  return quietly(
    "invoices overdue",
    async () => {
      const events = (invoices || []).map(invoiceOverdue).filter(Boolean);
      return events.length ? send({ events }, { logger }) : null;
    },
    logger
  );
}

module.exports = {
  alongside,
  attendanceAnalytics,
  captureInvoiceSent,
  captureInvoicesOverdue,
  invoiceCreatedAnalytics,
  waitlistAnalytics,
};

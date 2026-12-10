"use strict";

/*
 * RES-141. The Cloud Functions that email a finished resource. The logic is
 * in ./delivery; this file binds it to triggers, callables and SendGrid.
 */

const admin = require("firebase-admin");
const logger = require("firebase-functions/logger");
const { resourceEvent } = require("./resourceLog");
const { failureFields } = require("./failureName");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { sendgridApiKey } = require("../email/sendgridSecret");
// The guarded shim, never @sendgrid/mail directly: outside production it
// redirects or drops every message. It loads SendGrid itself on the first send.
const sgMail = require("../email/sendGuard");
const { ValidationError, assertString } = require("../shared/validation");
const {
  deliverOnComplete,
  deliveryActionFor,
  editStudentContact,
  emailResourceNow,
  listRecipients,
  noticeOnFailure,
  sweepDeliveries,
  validateContactEdit,
  validateDeliveryRequest,
} = require("./delivery");

const STAFF_ROLES = ["admin", "tutor"];
const REGION = "us-central1";

function sendEmail(message) {
  sgMail.setApiKey(sendgridApiKey.value());
  return sgMail.send(message);
}

function requireStaff(request) {
  const auth = request?.auth;
  if (!auth?.uid) throw new HttpsError("unauthenticated", "Sign-in required");
  const role = auth.token?.role || null;
  if (!STAFF_ROLES.includes(role)) throw new HttpsError("permission-denied", "Admin or tutor role required");
  return { uid: auth.uid, email: auth.token?.email || null, role, claims: auth.token || {} };
}

function validated(fn) {
  try {
    return fn();
  } catch (err) {
    if (err instanceof ValidationError) throw new HttpsError("invalid-argument", err.message);
    throw err;
  }
}

// Runs on every change to a job, as the preview and fallback triggers do, and
// returns at once unless the job has a delivery waiting.
const deliverResourceOnChange = onDocumentUpdated(
  { document: "resourceJobs/{jobId}", region: REGION, memory: "512MiB", timeoutSeconds: 120, secrets: [sendgridApiKey] },
  async (event) => {
    const action = deliveryActionFor(event.data?.before?.data(), event.data?.after?.data());
    if (!action) return null;
    const jobId = event.params.jobId;
    try {
      const deps = { db: admin.firestore(), storage: admin.storage(), send: sendEmail, jobId };
      const result = action === "deliver" ? await deliverOnComplete(deps) : await noticeOnFailure(deps);
      // RES-162. In the job's own event stream, so its trace ends with the email.
      resourceEvent({ jobId }, "delivery.resolved", { action, outcome: result.outcome }, result.outcome === "failed" ? "warn" : "info");
      return null;
    } catch (err) {
      // Never rethrown: a retried trigger must not send a second email.
      resourceEvent({ jobId }, "delivery.failed", { action, ...failureFields(err) }, "error");
      logger.error("[deliverResourceOnChange] failed", { jobId, action, errorMessage: err?.message });
      return null;
    }
  }
);

const sweepResourceDeliveries = onSchedule(
  { schedule: "every 5 minutes", region: REGION, memory: "512MiB", timeoutSeconds: 240, secrets: [sendgridApiKey] },
  async () => {
    const result = await sweepDeliveries({ db: admin.firestore(), storage: admin.storage(), send: sendEmail });
    if (result.delivered || result.lost) logger.info("[sweepResourceDeliveries]", result);
  }
);

const emailResource = onCall(
  { region: REGION, memory: "512MiB", timeoutSeconds: 60, secrets: [sendgridApiKey] },
  async (request) => {
    const actor = requireStaff(request);
    const { jobId, delivery } = validated(() => ({
      jobId: assertString(request.data?.jobId, "jobId", { max: 160 }),
      delivery: validateDeliveryRequest({ recipient: request.data?.recipient, note: request.data?.note }, { field: "request", requireRecipient: true }),
    }));
    return emailResourceNow({ db: admin.firestore(), storage: admin.storage(), send: sendEmail, actor, jobId, request: delivery });
  }
);

const listResourceRecipients = onCall(
  { region: REGION, memory: "512MiB" },
  async (request) => {
    requireStaff(request);
    const studentId = validated(() => assertString(request.data?.studentId, "studentId", { max: 160 }));
    return listRecipients({ db: admin.firestore(), studentId });
  }
);

// RES-147. Corrects or removes an address saved for a student.
const editResourceRecipient = onCall(
  { region: REGION, memory: "512MiB" },
  async (request) => {
    const actor = requireStaff(request);
    const { studentId, edit } = validated(() => ({
      studentId: assertString(request.data?.studentId, "studentId", { max: 160 }),
      edit: validateContactEdit(request.data),
    }));
    return editStudentContact({ db: admin.firestore(), studentId, edit, actor });
  }
);

module.exports = { deliverResourceOnChange, editResourceRecipient, emailResource, listResourceRecipients, sweepResourceDeliveries };

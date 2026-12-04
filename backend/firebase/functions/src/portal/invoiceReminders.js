"use strict";

const { FieldValue } = require("firebase-admin/firestore");

const { invoiceName, writeAuditLog } = require("../shared/auditLog");
const { now } = require("../shared/timestamps");
const { assertArray, assertString, validateShape } = require("../shared/validation");
const { portalCallable } = require("./callable");
const { dayText, emailTo, money, plainEmail, pushTo } = require("./reach");

/**
 * Remind a family about an unpaid invoice now, from the portal (AWP-35).
 *
 * The daily schedule only reminds on set days (a week before, the due day,
 * then weekly while overdue), and only by push. This sends one on demand, by
 * push and by email, and writes on the invoice how many have gone out, so an
 * admin about to phone a family can see what the family has already been
 * told.
 *
 * Returns what reached each family. An invoice that reached nobody is not
 * counted as reminded.
 */
const OWING = new Set(["unpaid", "overdue"]);

function validateInvoiceReminders(input) {
  return validateShape(input || {}, {
    invoiceIds: (v) =>
      assertArray(v, "invoiceIds", {
        itemAssert: (item, field) => assertString(item, field, { max: 120 }),
        unique: true,
        min: 1,
        max: 60,
      }),
  });
}

function reminderWords(invoice, clock = () => new Date()) {
  const amount = money(invoice.amountDue);
  const due = invoice.dueDate && typeof invoice.dueDate.toDate === "function" ? invoice.dueDate.toDate() : null;
  const late = Boolean(due && due.getTime() < clock().getTime());
  const number = invoice.invoiceNumber !== undefined && invoice.invoiceNumber !== null ? ` ${invoice.invoiceNumber}` : "";
  const when = due ? (late ? `was due on ${dayText(due)}` : `is due on ${dayText(due)}`) : "is waiting to be paid";
  return {
    title: late ? "Invoice overdue" : "Invoice reminder",
    body: `Your invoice${amount ? ` for ${amount}` : ""} ${when}.`,
    subject: late ? `Your Tenacity invoice${number} is overdue` : `A reminder about your Tenacity invoice${number}`,
    paragraphs: [
      `This is a reminder that your invoice${number}${amount ? ` for ${amount}` : ""} ${when}.`,
      "You can pay it in the Tenacity app, under Invoices. If you have already paid, thank you, and please ignore this email.",
      "If anything about the invoice looks wrong, reply to this email or call us and we will sort it out.",
    ],
  };
}

async function remindOne({ invoiceId, actor, deps }) {
  const { db, messaging, sendEmail, clock, logger } = deps;
  const ref = db.collection("invoices").doc(invoiceId);
  const snap = await ref.get();
  if (!snap.exists) return { invoiceId, push: false, email: false, skipped: "not-found" };
  const invoice = snap.data() || {};
  if (!OWING.has(invoice.status)) return { invoiceId, push: false, email: false, skipped: "not-owing" };
  if (!invoice.parentId) return { invoiceId, push: false, email: false, skipped: "no-parent" };

  const parentSnap = await db.collection("users").doc(invoice.parentId).get();
  const parent = parentSnap.exists ? parentSnap.data() || {} : {};
  const words = reminderWords(invoice, clock);
  const stamp = (clock ? clock() : new Date()).toISOString();

  const push = await pushTo(
    {
      db,
      messaging,
      uid: invoice.parentId,
      role: "parent",
      title: words.title,
      body: words.body,
      data: { type: "invoice_reminder", invoiceId },
      source: "callable:adminSendInvoiceReminders",
      eventId: `adminInvoiceReminder:${invoiceId}:${stamp}`,
    },
    { logger, clock }
  );
  const address = parent.email || invoice.parentEmail || "";
  const email = await emailTo(
    sendEmail,
    address
      ? plainEmail({
          to: address,
          subject: words.subject,
          greeting: `Hi ${parent.firstName || invoice.parentName || "there"},`,
          paragraphs: words.paragraphs,
        })
      : null,
    logger
  );

  if (push || email) {
    await ref.update({
      remindersSent: FieldValue.increment(1),
      lastReminderAt: now(clock),
      lastReminderBy: actor.uid,
    });
    await writeAuditLog(
      db,
      {
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.claims?.role || actor.role || null,
        action: "invoice.remind",
        targetType: "invoice",
        targetId: invoiceId,
        targetName: invoiceName(invoice, invoiceId),
        payloadSummary: { push, email, parentId: invoice.parentId, parentName: invoice.parentName || null },
      },
      { logger, clock }
    );
  }
  return { invoiceId, push, email };
}

async function sendInvoiceRemindersImpl({ payload, actor, deps }) {
  if (!deps?.db) throw new TypeError("sendInvoiceRemindersImpl requires db");
  if (!actor?.uid) throw new TypeError("sendInvoiceRemindersImpl requires actor.uid");
  const results = [];
  // One at a time: each is a handful of reads, and a batch is a few dozen at most.
  for (const invoiceId of payload.invoiceIds) {
    results.push(await remindOne({ invoiceId, actor, deps }));
  }
  return {
    results,
    reminded: results.filter((r) => r.push || r.email).length,
    missed: results.filter((r) => !r.push && !r.email).length,
  };
}

const adminSendInvoiceReminders = portalCallable("adminSendInvoiceReminders", {
  validate: validateInvoiceReminders,
  run: sendInvoiceRemindersImpl,
  email: true,
});

module.exports = {
  adminSendInvoiceReminders,
  reminderWords,
  sendInvoiceRemindersImpl,
  validateInvoiceReminders,
};

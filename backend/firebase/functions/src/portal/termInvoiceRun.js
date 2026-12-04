"use strict";

const { HttpsError } = require("firebase-functions/v2/https");

const { allocateInvoiceNumber } = require("../invoices/createInvoice");
const { buildInvoiceDoc } = require("../invoices/invoiceFactory");
const { loadInvoiceParties } = require("../invoices/invoiceParties");
const { validateCreateInvoiceInput } = require("../invoices/invoiceSchemas");
const { writeAuditLog } = require("../shared/auditLog");
const { now } = require("../shared/timestamps");
const { assertArray, assertString, validateShape } = require("../shared/validation");
const { portalCallable } = require("./callable");

/**
 * The term invoice run (AWP-35): one invoice a family for a coming term, sent
 * in one go from the portal.
 *
 * The portal works out each family's lines and shows them to the admin, who
 * can untick a suggested discount, so what is sent here is what the admin
 * saw. This function's job is to make sending it safe:
 *
 *  - Each family's invoice has a fixed id, `term_{termId}_{parentId}`, so a
 *    run that is retried, double-clicked or resumed after a failure never
 *    invoices a family twice.
 *  - A family whose invoice fails is reported by name and the rest still go.
 *    The term is only marked as invoiced once every family has one.
 *  - A referral reward taken off an invoice is recorded as applied in the
 *    same step, so it cannot be given twice.
 *  - A family whose rewards cover the whole term gets a $0 invoice that is
 *    already paid, so the rewards are used and nobody chases them for it.
 *
 * Each invoice is an ordinary `invoices` document, so the existing triggers
 * notify the family in the app and create and email the Xero invoice.
 */
const termInvoiceId = (termId, parentId) => `term_${termId}_${parentId}`;

function validateTermInvoiceRun(input) {
  const src = input || {};
  const head = validateShape(src, {
    termId: (v) => assertString(v, "termId", { max: 120 }),
    dueDate: (v) => assertString(v, "dueDate", { max: 40 }),
  });
  if (!Array.isArray(src.invoices) || !src.invoices.length) {
    throw new HttpsError("invalid-argument", "invoices must list at least one family");
  }
  if (src.invoices.length > 400) throw new HttpsError("invalid-argument", "invoices must have at most 400 items");
  const invoices = src.invoices.map((item, i) => {
    const { referralIds, ...rest } = item || {};
    const invoice = validateCreateInvoiceInput({ ...rest, dueDate: head.dueDate });
    const rewards = referralIds === undefined ? [] : assertArray(referralIds, `invoices[${i}].referralIds`, {
      itemAssert: (v, field) => assertString(v, field, { max: 300 }),
      unique: true,
      max: 20,
    });
    return { invoice, referralIds: rewards };
  });
  if (new Set(invoices.map((x) => x.invoice.parentId)).size !== invoices.length) {
    throw new HttpsError("invalid-argument", "invoices must list each family once");
  }
  return { termId: head.termId, invoices };
}

async function runTermInvoicesImpl({ payload, actor, deps }) {
  const { db, clock, logger } = deps;
  if (!db) throw new TypeError("runTermInvoicesImpl requires db");
  if (!actor?.uid) throw new TypeError("runTermInvoicesImpl requires actor.uid");

  const { termId, invoices } = payload;
  const termRef = db.collection("terms").doc(termId);
  const termSnap = await termRef.get();
  if (!termSnap.exists) throw new HttpsError("not-found", "Term not found.");
  if (termSnap.data().invoicesGeneratedAt) {
    throw new HttpsError("failed-precondition", "This term's invoices have already been sent.");
  }
  const counterRef = db.collection("counters").doc("invoices");

  const created = [];
  const already = [];
  const failed = [];
  // One family at a time: each takes the next invoice number.
  for (const { invoice, referralIds } of invoices) {
    const ref = db.collection("invoices").doc(termInvoiceId(termId, invoice.parentId));
    try {
      await loadInvoiceParties(db, { parentId: invoice.parentId, studentIds: invoice.studentIds });
      const made = await db.runTransaction(async (txn) => {
        const existing = await txn.get(ref);
        if (existing.exists) return null;
        const rewardRefs = referralIds.map((id) => db.collection("referrals").doc(id));
        const rewardSnaps = await Promise.all(rewardRefs.map((r) => txn.get(r)));
        rewardSnaps.forEach((snap) => {
          const data = snap.exists ? snap.data() || {} : null;
          if (!data || data.referrerParentId !== invoice.parentId || data.status !== "successful" || data.rewardApplied === true) {
            throw new HttpsError("failed-precondition", "A referral reward on this invoice is not owed to this family.");
          }
        });
        const invoiceNumber = await allocateInvoiceNumber(txn, counterRef);
        const doc = buildInvoiceDoc(invoice, { actorUid: actor.uid, invoiceNumber, clock });
        // Rewards can cover a whole term. That invoice is still made, so the
        // rewards are used up and the family can see it, but nothing is owed.
        const settled = doc.amountDue === 0 ? { status: "paid", paidAt: now(clock), paymentMethod: "Referral reward" } : {};
        txn.set(ref, { ...doc, ...settled, termId, termRun: true });
        rewardRefs.forEach((r) =>
          txn.update(r, { rewardApplied: true, rewardAppliedAt: now(clock), updatedAt: now(clock), updatedBy: actor.uid })
        );
        return { invoiceNumber, amountDue: doc.amountDue };
      });
      if (made) created.push({ parentId: invoice.parentId, invoiceId: ref.id, ...made });
      else already.push({ parentId: invoice.parentId, invoiceId: ref.id });
    } catch (err) {
      logger?.error?.("[adminRunTermInvoices] family failed", { parentId: invoice.parentId, errorMessage: err?.message });
      failed.push({ parentId: invoice.parentId, parentName: invoice.parentName, message: err?.message || "Could not be sent" });
    }
  }

  const complete = failed.length === 0;
  if (complete) {
    await termRef.update({ invoicesGeneratedAt: now(clock), invoicesGeneratedBy: actor.uid });
  }
  await writeAuditLog(
    db,
    {
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.claims?.role || actor.role || null,
      action: "invoice.term_run",
      targetType: "term",
      targetId: termId,
      targetName: `Term ${termSnap.data().termNum ?? ""} ${termSnap.data().year ?? ""}`.trim() || termId,
      payloadSummary: {
        created: created.length,
        already: already.length,
        failed: failed.length,
        total: created.reduce((n, c) => n + c.amountDue, 0),
      },
    },
    { logger, clock }
  );
  return { termId, complete, created, already, failed };
}

const adminRunTermInvoices = portalCallable("adminRunTermInvoices", {
  validate: validateTermInvoiceRun,
  run: runTermInvoicesImpl,
  options: { timeoutSeconds: 540, memory: "512MiB" },
});

module.exports = { adminRunTermInvoices, runTermInvoicesImpl, termInvoiceId, validateTermInvoiceRun };

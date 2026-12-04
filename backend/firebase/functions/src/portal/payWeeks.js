"use strict";

const { HttpsError } = require("firebase-functions/v2/https");

const { writeAuditLog } = require("../shared/auditLog");
const { now } = require("../shared/timestamps");
const {
  assertArray,
  assertBoolean,
  assertNumber,
  assertString,
  validateShape,
} = require("../shared/validation");
const { portalCallable } = require("./callable");

/**
 * Recording that a week's wages have been paid (AWP-35).
 *
 * The portal works the week out from the roster: each tutor's hours and rate.
 * This keeps that as it stood on the day it was paid, in
 * `payWeeks/{weekStart}`, so a later roster change cannot rewrite what a tutor
 * was paid. It records the payment; it does not move money or send payslips.
 */
const WEEK = /^\d{4}-\d{2}-\d{2}$/;
const cents = (n) => Math.round(n * 100);

function validatePayWeek(input) {
  const src = input || {};
  const weekStart = assertString(src.weekStart, "weekStart", { max: 10 });
  const day = new Date(`${weekStart}T00:00:00Z`);
  if (!WEEK.test(weekStart) || Number.isNaN(day.getTime()) || day.getUTCDay() !== 1) {
    throw new HttpsError("invalid-argument", "weekStart must be the Monday of the week, as YYYY-MM-DD");
  }
  const paid = src.paid === undefined ? true : assertBoolean(src.paid, "paid");
  if (!paid) return { weekStart, paid, lines: [], total: 0 };
  const lines = assertArray(src.lines, "lines", {
    min: 1,
    max: 100,
    itemAssert: (item, field) =>
      validateShape(item || {}, {
        staffId: (v) => assertString(v, `${field}.staffId`, { max: 120 }),
        name: (v) => assertString(v, `${field}.name`, { max: 200 }),
        role: (v) => assertString(v, `${field}.role`, { max: 60 }),
        hours: (v) => assertNumber(v, `${field}.hours`, { min: 0, max: 100 }),
        rate: (v) => assertNumber(v, `${field}.rate`, { min: 0, max: 1000 }),
        amount: (v) => assertNumber(v, `${field}.amount`, { min: 0 }),
      }),
  });
  if (new Set(lines.map((l) => l.staffId)).size !== lines.length) {
    throw new HttpsError("invalid-argument", "lines must list each person once");
  }
  lines.forEach((l) => {
    if (cents(l.hours * l.rate) !== cents(l.amount)) {
      throw new HttpsError("invalid-argument", `${l.name}'s amount is not their hours times their rate`);
    }
  });
  const total = assertNumber(src.total, "total", { min: 0 });
  if (cents(lines.reduce((n, l) => n + l.amount, 0)) !== cents(total)) {
    throw new HttpsError("invalid-argument", "total is not the sum of the lines");
  }
  return { weekStart, paid, lines, total };
}

async function markPayWeekPaidImpl({ payload, actor, deps }) {
  const { db, clock, logger } = deps;
  if (!db) throw new TypeError("markPayWeekPaidImpl requires db");
  if (!actor?.uid) throw new TypeError("markPayWeekPaidImpl requires actor.uid");
  const { weekStart, paid, lines, total } = payload;
  const ref = db.collection("payWeeks").doc(weekStart);

  const outcome = await db.runTransaction(async (txn) => {
    const snap = await txn.get(ref);
    if (!paid) {
      if (!snap.exists) return { changed: false };
      txn.delete(ref);
      return { changed: true, before: snap.data() };
    }
    // Paying a week twice keeps the first record.
    if (snap.exists) return { changed: false };
    txn.set(ref, { weekStart, lines, total, paidAt: now(clock), paidBy: actor.uid, paidByEmail: actor.email || null });
    return { changed: true };
  });

  if (outcome.changed) {
    await writeAuditLog(
      db,
      {
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.claims?.role || actor.role || null,
        action: paid ? "pay.week_paid" : "pay.week_unpaid",
        targetType: "payWeek",
        targetId: weekStart,
        targetName: `Week of ${weekStart}`,
        payloadSummary: paid ? { people: lines.length, total } : { total: outcome.before?.total ?? null },
      },
      { logger, clock }
    );
  }
  return { weekStart, paid, changed: outcome.changed };
}

const adminMarkPayWeekPaid = portalCallable("adminMarkPayWeekPaid", {
  validate: validatePayWeek,
  run: markPayWeekPaidImpl,
});

module.exports = { adminMarkPayWeekPaid, markPayWeekPaidImpl, validatePayWeek };

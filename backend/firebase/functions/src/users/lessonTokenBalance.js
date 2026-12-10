"use strict";

const { DateTime } = require("luxon");
const { SYDNEY_TZ } = require("../../lib/class_schedule_dates");
const { displayName } = require("../shared/auditLog");

// Balances stored before annual expiry was introduced belong to 2026.
const LEGACY_BALANCE_YEAR = 2026;

function lessonTokenYear(date) {
  return DateTime.fromJSDate(date, { zone: SYDNEY_TZ }).year;
}

function storedLessonTokens(user) {
  return typeof user.lessonTokens === "number" ? user.lessonTokens : 0;
}

function availableLessonTokens(user, year) {
  const balanceYear = user.lessonTokensYear ?? LEGACY_BALANCE_YEAR;
  return balanceYear < year ? 0 : storedLessonTokens(user);
}

// Record expiry in the same transaction as the balance write. A credit or
// admin edit can be the first write of the year, ahead of the scheduled reset.
function recordLessonTokenExpiry({ db, transaction, uid, user, year, at }) {
  const expired = storedLessonTokens(user) - availableLessonTokens(user, year);
  if (expired <= 0) return 0;

  transaction.create(db.collection("adminAuditLogs").doc(), {
    actorUid: "system:lesson-token-expiry",
    actorEmail: null,
    actorRole: "system",
    action: "user.adjust_lesson_tokens",
    targetType: "user",
    targetId: uid,
    targetName: displayName(user, uid),
    createdAt: at,
    payloadSummary: { mode: "delta", value: -expired, reason: "annual_expiry", year },
    before: { lessonTokens: expired },
    after: { lessonTokens: 0 },
  });
  return expired;
}

module.exports = {
  availableLessonTokens,
  lessonTokenYear,
  recordLessonTokenExpiry,
};

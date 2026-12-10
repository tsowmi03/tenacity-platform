"use strict";

const { availableLessonTokens, lessonTokenYear } = require("../users/lessonTokenBalance");
const { writeAuditLog } = require("../shared/auditLog");
const { assertArray, assertString, validateShape } = require("../shared/validation");
const { portalCallable } = require("./callable");
const { pushTo, readDocs } = require("./reach");

/**
 * Remind families who are holding lesson tokens to use them (AWP-35).
 *
 * A push only, to parents who still have a token when it is sent. Returns who
 * was reached, so the portal's count is the count that went out.
 */
function validateTokenReminders(input) {
  return validateShape(input || {}, {
    parentIds: (v) =>
      assertArray(v, "parentIds", {
        itemAssert: (item, field) => assertString(item, field, { max: 120 }),
        unique: true,
        min: 1,
        max: 200,
      }),
  });
}

async function remindTokenHoldersImpl({ payload, actor, deps }) {
  const { db, messaging, clock, logger } = deps;
  if (!db) throw new TypeError("remindTokenHoldersImpl requires db");
  if (!actor?.uid) throw new TypeError("remindTokenHoldersImpl requires actor.uid");
  const parents = await readDocs(db, "users", payload.parentIds);
  const at = clock ? clock() : new Date();
  const year = lessonTokenYear(at);
  const stamp = at.toISOString();
  const results = [];
  for (const uid of payload.parentIds) {
    const parent = parents[uid];
    const tokens = parent?.role === "parent" ? availableLessonTokens(parent, year) : 0;
    if (tokens <= 0) {
      results.push({ uid, reminded: false, skipped: "no-tokens" });
      continue;
    }
    const reminded = await pushTo(
      {
        db,
        messaging,
        uid,
        role: "parent",
        title: tokens === 1 ? "You have a lesson token" : `You have ${tokens} lesson tokens`,
        body: `Use ${tokens === 1 ? "it" : "them"} to book an extra class in the app before 1 January (Sydney time).`,
        data: { type: "lesson_reminder" },
        source: "callable:adminRemindTokenHolders",
        eventId: `tokenReminder:${uid}:${stamp}`,
      },
      { logger, clock }
    );
    results.push({ uid, reminded });
  }
  const reminded = results.filter((r) => r.reminded).length;
  if (reminded) {
    await writeAuditLog(
      db,
      {
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.claims?.role || actor.role || null,
        action: "user.token_reminder",
        targetType: "user",
        targetId: results.find((r) => r.reminded).uid,
        targetName: `${reminded} ${reminded === 1 ? "family" : "families"}`,
        payloadSummary: { reminded, asked: payload.parentIds.length },
      },
      { logger, clock }
    );
  }
  return { results, reminded, missed: results.length - reminded };
}

const adminRemindTokenHolders = portalCallable("adminRemindTokenHolders", {
  validate: validateTokenReminders,
  run: remindTokenHoldersImpl,
});

module.exports = { adminRemindTokenHolders, remindTokenHoldersImpl, validateTokenReminders };

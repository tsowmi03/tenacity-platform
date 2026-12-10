"use strict";

const { getFirestore } = require("firebase-admin/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const logger = require("firebase-functions/logger");
const { SYDNEY_TZ } = require("../../lib/class_schedule_dates");
const { lessonTokenYear, recordLessonTokenExpiry } = require("./lessonTokenBalance");

const PAGE_SIZE = 100;

async function resetAnnualLessonTokensImpl({ db, at = new Date() }) {
  const year = lessonTokenYear(at);
  const balances = db.collection("users").where("lessonTokens", ">", 0);
  let accountsReset = 0;
  let tokensExpired = 0;
  let page = await balances.limit(PAGE_SIZE).get();

  while (!page.empty) {
    // Re-read each parent inside the transaction so a credit committed after
    // the query wins. The year field also makes scheduler retries safe.
    const expired = await Promise.all(page.docs.map(({ id, ref }) =>
      db.runTransaction(async (transaction) => {
        const user = (await transaction.get(ref)).data();
        if (user?.role !== "parent") return 0;
        const count = recordLessonTokenExpiry({ db, transaction, uid: id, user, year, at });
        if (count > 0) transaction.update(ref, { lessonTokens: 0, lessonTokensYear: year });
        return count;
      })
    ));
    accountsReset += expired.filter((count) => count > 0).length;
    tokensExpired += expired.reduce((total, count) => total + count, 0);

    if (page.size < PAGE_SIZE) break;
    page = await balances.startAfter(page.docs.at(-1)).limit(PAGE_SIZE).get();
  }

  return { year, accountsReset, tokensExpired };
}

const resetAnnualLessonTokens = onSchedule(
  {
    schedule: "0 0 1 1 *",
    timeZone: SYDNEY_TZ,
    retryCount: 5,
    maxRetrySeconds: 3600,
    timeoutSeconds: 540,
  },
  async () => {
    const result = await resetAnnualLessonTokensImpl({ db: getFirestore() });
    logger.info("Annual lesson token reset complete", result);
  }
);

module.exports = { resetAnnualLessonTokens, resetAnnualLessonTokensImpl };

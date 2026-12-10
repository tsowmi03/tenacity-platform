"use strict";

const { describe, it, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { getAdmin, clearCollection, clearCollectionGroup } = require("../helpers/emulator");
const { notifyStudentAbsence } = require("../../lib/notifications/attendance");
const { enrolOneOffStudentsImpl } = require("../../src/attendance/enrolOneOffStudents");
const { adjustLessonTokensImpl } = require("../../src/users/adjustLessonTokens");
const { resetAnnualLessonTokensImpl } = require("../../src/users/resetAnnualLessonTokens");

const BEFORE_MIDNIGHT = new Date("2026-12-31T12:59:59.999Z");
const MIDNIGHT = new Date("2026-12-31T13:00:00.000Z");
const NEXT_NEW_YEAR = new Date("2027-12-31T13:00:00.000Z");

describe("annual lesson token expiry (Firestore emulator)", () => {
  let db;
  const user = (uid) => db.collection("users").doc(uid);
  const balance = async (uid) => (await user(uid).get()).data().lessonTokens;
  const sweep = (at) => resetAnnualLessonTokensImpl({ db, at });

  before(() => {
    ({ db } = getAdmin());
  });

  beforeEach(async () => {
    await clearCollectionGroup(db, "attendance");
    await Promise.all(["users", "adminAuditLogs", "classes", "students"].map(
      (name) => clearCollection(db, name)
    ));
  });

  it("clears old parent balances at Sydney midnight and audit records each expiry once", async () => {
    await Promise.all([
      user("legacy").set({ role: "parent", lessonTokens: 3 }),
      user("prior").set({ role: "parent", lessonTokens: 4, lessonTokensYear: 2026 }),
      user("current").set({ role: "parent", lessonTokens: 2, lessonTokensYear: 2027 }),
      user("tutor").set({ role: "tutor", lessonTokens: 7 }),
    ]);

    assert.deepEqual(await sweep(BEFORE_MIDNIGHT), { year: 2026, accountsReset: 0, tokensExpired: 0 });
    assert.deepEqual(await sweep(MIDNIGHT), { year: 2027, accountsReset: 2, tokensExpired: 7 });
    assert.deepEqual(await sweep(MIDNIGHT), { year: 2027, accountsReset: 0, tokensExpired: 0 });
    assert.equal(await balance("legacy"), 0);
    assert.equal(await balance("prior"), 0);
    assert.equal(await balance("current"), 2);
    assert.equal(await balance("tutor"), 7);

    const audit = (await db.collection("adminAuditLogs").get()).docs.map((d) => d.data());
    assert.equal(audit.length, 2);
    const legacyAudit = audit.find(({ targetId }) => targetId === "legacy");
    assert.deepEqual(legacyAudit.before, { lessonTokens: 3 });
    assert.deepEqual(legacyAudit.after, { lessonTokens: 0 });
    assert.equal(legacyAudit.payloadSummary.reason, "annual_expiry");

    assert.deepEqual(await sweep(NEXT_NEW_YEAR), { year: 2028, accountsReset: 1, tokensExpired: 2 });
    assert.equal(await balance("current"), 0);
  });

  it("protects new-year absence credits and admin adjustments made before the sweep", async (t) => {
    const classRef = db.collection("classes").doc("class");
    const session = (id) => classRef.collection("attendance").doc(id);
    await Promise.all([
      user("parent").set({ role: "parent", lessonTokens: 3 }),
      user("adjusted").set({ role: "parent", lessonTokens: 2 }),
      db.collection("students").doc("student").set({ parents: ["parent"] }),
      classRef.set({ capacity: 5 }),
      session("missed").set({ attendance: ["student"], date: new Date("2027-01-08T05:00:00Z") }),
      session("makeup").set({ attendance: [] }),
    ]);

    const book = (now) => enrolOneOffStudentsImpl({
      db, classId: "class", attendanceDocId: "makeup", studentIds: ["student"],
      chargeTokensTo: "parent", now,
    });

    assert.deepEqual(await book(MIDNIGHT), {
      ok: false, reason: "insufficient_tokens", tokensAvailable: 0, tokensNeeded: 1,
    });
    assert.deepEqual((await session("makeup").get()).data().attendance, []);

    t.mock.timers.enable({ apis: ["Date"], now: MIDNIGHT });
    const absence = await notifyStudentAbsence.run({
      auth: { uid: "parent" },
      data: { classId: "class", attendanceDocId: "missed", studentId: "student", parentId: "parent" },
    });
    t.mock.timers.reset();
    assert.equal(absence.tokenAwarded, true);
    const adjustment = await adjustLessonTokensImpl({
      payload: { uid: "adjusted", mode: "delta", value: 2 },
      actor: { uid: "admin" },
      deps: { db, clock: () => MIDNIGHT },
    });
    assert.equal(adjustment.before, 0);
    assert.equal(adjustment.after, 2);

    assert.deepEqual(await sweep(MIDNIGHT), { year: 2027, accountsReset: 0, tokensExpired: 0 });
    assert.equal(await balance("parent"), 1);
    assert.equal(await balance("adjusted"), 2);
    assert.equal((await book(MIDNIGHT)).ok, true);
    assert.equal(await balance("parent"), 0);
  });

  it("continues through multiple pages as expired balances are removed from the query", async () => {
    const batch = db.batch();
    for (let i = 0; i < 101; i += 1) {
      batch.set(user(`parent-${i}`), { role: "parent", lessonTokens: 1 });
    }
    await batch.commit();

    assert.deepEqual(await sweep(MIDNIGHT), { year: 2027, accountsReset: 101, tokensExpired: 101 });
    assert.equal((await db.collection("users").where("lessonTokens", ">", 0).get()).empty, true);
  });
});

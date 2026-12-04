"use strict";

// AWP-35. The term invoice run: one invoice a family, never two.

const { describe, it, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const { runTermInvoicesImpl, validateTermInvoiceRun } = require("../../src/portal/termInvoiceRun");
const { getAdmin, clearCollection } = require("../helpers/emulator");

const actor = { uid: "admin-1", email: "admin@example.test", claims: { role: "admin" } };
const clock = () => new Date("2030-04-01T02:00:00Z");
const quiet = { warn() {}, error() {}, info() {} };

const family = (parentId, studentIds, extra = {}) => ({
  parentId,
  parentName: `${parentId} Parent`,
  parentEmail: `${parentId}@example.test`,
  studentIds,
  weeks: 10,
  amountDue: 700,
  lineItems: [{ description: "Ava: Tuesday 4:00pm", quantity: 10, unitAmount: 70, lineTotal: 700 }],
  ...extra,
});
const run = (db, invoices) =>
  runTermInvoicesImpl({
    payload: validateTermInvoiceRun({ termId: "2030-t2", dueDate: "2030-04-22T00:00:00.000Z", invoices }),
    actor,
    deps: { db, clock, logger: quiet },
  });

describe("term invoice run (firestore emulator)", () => {
  let db;

  before(() => {
    ({ db } = getAdmin());
  });

  beforeEach(async () => {
    await Promise.all(
      ["users", "students", "terms", "invoices", "referrals", "counters", "adminAuditLogs"].map((name) => clearCollection(db, name))
    );
    await db.collection("terms").doc("2030-t2").set({ termNum: 2, year: 2030, weeksNum: 10, invoicesGeneratedAt: null });
    await db.collection("users").doc("pia").set({ role: "parent", students: ["ava"] });
    await db.collection("users").doc("quin").set({ role: "parent", students: ["ben"] });
    await db.collection("students").doc("ava").set({ firstName: "Ava", parents: ["pia"] });
    await db.collection("students").doc("ben").set({ firstName: "Ben", parents: ["quin"] });
    await db.collection("counters").doc("invoices").set({ current: 40 });
  });

  it("makes one numbered invoice a family, files it under the term and marks the term as invoiced", async () => {
    const out = await run(db, [family("pia", ["ava"]), family("quin", ["ben"])]);
    assert.equal(out.complete, true);
    assert.deepEqual(out.created.map((c) => [c.parentId, c.invoiceId, c.invoiceNumber]), [
      ["pia", "term_2030-t2_pia", "41"],
      ["quin", "term_2030-t2_quin", "42"],
    ]);
    const inv = (await db.collection("invoices").doc("term_2030-t2_pia").get()).data();
    assert.equal(inv.status, "unpaid");
    assert.equal(inv.amountDue, 700);
    assert.equal(inv.termId, "2030-t2");
    assert.equal(inv.termRun, true);
    assert.equal(inv.dueDate.toDate().toISOString(), "2030-04-22T00:00:00.000Z");
    const term = (await db.collection("terms").doc("2030-t2").get()).data();
    assert.equal(term.invoicesGeneratedBy, "admin-1");
    assert.ok(term.invoicesGeneratedAt);
  });

  it("sends the rest when one family fails, names the one that failed, and finishes on a second go without doubling up", async () => {
    const first = await run(db, [family("pia", ["ava"]), family("quin", ["nobody"])]);
    assert.equal(first.complete, false);
    assert.deepEqual(first.created.map((c) => c.parentId), ["pia"]);
    assert.deepEqual(first.failed.map((f) => f.parentName), ["quin Parent"]);
    assert.equal((await db.collection("terms").doc("2030-t2").get()).data().invoicesGeneratedAt, null);

    const second = await run(db, [family("pia", ["ava"]), family("quin", ["ben"])]);
    assert.equal(second.complete, true);
    assert.deepEqual(second.already.map((c) => c.parentId), ["pia"]);
    assert.deepEqual(second.created.map((c) => c.parentId), ["quin"]);
    assert.equal((await db.collection("invoices").get()).size, 2);
    assert.equal((await db.collection("counters").doc("invoices").get()).data().current, 42);
  });

  it("refuses to run a term that has already been invoiced", async () => {
    await run(db, [family("pia", ["ava"])]);
    await assert.rejects(run(db, [family("quin", ["ben"])]), /already been sent/);
    assert.equal((await db.collection("invoices").get()).size, 1);
  });

  it("records a referral reward as applied when it comes off the invoice, and will not give one that is not owed", async () => {
    await db.collection("referrals").doc("r1").set({ referrerParentId: "pia", newParentId: "x", status: "successful", rewardApplied: false });
    await db.collection("referrals").doc("r2").set({ referrerParentId: "pia", newParentId: "y", status: "pending", rewardApplied: false });
    const withReward = (ids) => family("pia", ["ava"], {
      amountDue: 600,
      lineItems: [
        { description: "Ava: Tuesday 4:00pm", quantity: 10, unitAmount: 70, lineTotal: 700 },
        { description: "Referral reward", quantity: 1, unitAmount: -100, lineTotal: -100 },
      ],
      referralIds: ids,
    });
    const refused = await run(db, [withReward(["r2"])]);
    assert.match(refused.failed[0].message, /not owed/);
    assert.equal((await db.collection("invoices").get()).size, 0);

    const out = await run(db, [withReward(["r1"])]);
    assert.equal(out.complete, true);
    const reward = (await db.collection("referrals").doc("r1").get()).data();
    assert.equal(reward.rewardApplied, true);
    assert.equal(reward.updatedBy, "admin-1");
  });

  it("makes a $0 invoice that is already paid when rewards cover the whole term, and uses the rewards up", async () => {
    await Promise.all(["r1", "r2", "r3", "r4", "r5", "r6", "r7"].map((id) =>
      db.collection("referrals").doc(id).set({ referrerParentId: "pia", newParentId: id, status: "successful", rewardApplied: false })
    ));
    const ids = ["r1", "r2", "r3", "r4", "r5", "r6", "r7"];
    const out = await run(db, [family("pia", ["ava"], {
      amountDue: 0,
      lineItems: [
        { description: "Ava: Tuesday 4:00pm", quantity: 10, unitAmount: 70, lineTotal: 700 },
        { description: "Referral rewards (7)", quantity: 7, unitAmount: -100, lineTotal: -700 },
      ],
      referralIds: ids,
    }), family("quin", ["ben"])]);
    assert.equal(out.complete, true);
    const covered = (await db.collection("invoices").doc("term_2030-t2_pia").get()).data();
    assert.equal(covered.amountDue, 0);
    assert.equal(covered.status, "paid");
    assert.equal(covered.paymentMethod, "Referral reward");
    assert.ok(covered.paidAt);
    const rewards = await Promise.all(ids.map((id) => db.collection("referrals").doc(id).get()));
    assert.equal(rewards.every((r) => r.data().rewardApplied === true), true);
    assert.equal((await db.collection("invoices").doc("term_2030-t2_quin").get()).data().status, "unpaid");
  });

  it("will not take a run that lists a family twice or whose lines do not add up", async () => {
    assert.throws(() => validateTermInvoiceRun({ termId: "t", dueDate: "2030-04-22", invoices: [family("pia", ["ava"]), family("pia", ["ava"])] }), /each family once/);
    assert.throws(() => validateTermInvoiceRun({ termId: "t", dueDate: "2030-04-22", invoices: [] }), /at least one family/);
    const out = await run(db, [family("pia", ["ava"], { amountDue: 650 })]);
    assert.match(out.failed[0].message, /amountDue must match/);
  });
});

"use strict";
// RES-141. The delivery state machine against real Firestore transactions:
// dotted-path updates, the single claim, queries on delivery.status.
const { describe, it, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { getAdmin, clearCollection } = require("../helpers/emulator");
const { PDF_WAIT_MS, deliverOnComplete, emailResourceNow, listRecipients, noticeOnFailure, prepareDelivery, sweepDeliveries } = require("../../src/resources/delivery");

const FILES = { "resources/j1/booklet.pdf": Buffer.from("%PDF booklet"), "resources/j1/booklet.docx": Buffer.from("PK word") };
const storage = { bucket: () => ({ file: (path) => ({ download: async () => [FILES[path]] }) }) };
const ACTOR = { uid: "tutor1", email: "mia@tenacitytutoring.com", role: "tutor", claims: {} };

describe("resource delivery (firestore emulator)", () => {
  let db;
  let sent;
  const send = async (message) => { sent.push(message); };

  async function seedJob(overrides = {}) {
    const delivery = await prepareDelivery({ db, actor: ACTOR, studentId: "s1", studentData: (await db.collection("students").doc("s1").get()).data(),
      request: { recipient: { kind: "custom", email: "sam@example.com", name: "Sam" }, note: "Two pages a day.", notifyTutor: true } });
    await db.collection("resourceJobs").doc("j1").set({
      jobId: "j1", runId: "run1", status: "complete", createdBy: "tutor1", createdByName: "Mia Tran", studentId: "s1", studentName: "Sam Lee",
      subject: "maths", year: 10, resourceType: "mixed-review", completedAt: new Date(), generatedJson: JSON.stringify({ title: "Holiday Booklet" }),
      outputPath: "resources/j1/booklet.docx", previewPath: "resources/j1/booklet.pdf", visualCheck: { engine: "chromium" }, outputFileName: "Mixed Review - Sam Lee.docx", warnings: [],
      delivery, deliverySends: [], ...overrides,
    });
  }

  before(() => { ({ db } = getAdmin()); });
  beforeEach(async () => {
    sent = [];
    for (const name of ["resourceJobs", "users", "students", "resourceStudentContacts", "resourceEmailCounters"]) await clearCollection(db, name);
    await db.collection("users").doc("tutor1").set({ firstName: "Mia", lastName: "Tran", email: "mia@tenacitytutoring.com", role: "tutor" });
    await db.collection("users").doc("parent1").set({ firstName: "Dana", lastName: "Lee", email: "dana@example.com", role: "parent" });
    await db.collection("students").doc("s1").set({ firstName: "Sam", lastName: "Lee", parents: ["parent1"], primaryParentId: "parent1" });
  });

  it("claims once across concurrent triggers and records the send on the job", async () => {
    await seedJob();
    const deps = { db, storage, send, jobId: "j1" };
    const results = await Promise.all([deliverOnComplete(deps), deliverOnComplete(deps), deliverOnComplete(deps), deliverOnComplete(deps)]);
    assert.deepEqual(results.map((r) => r.outcome).sort(), ["sent", "skipped", "skipped", "skipped"]);
    assert.equal(sent.filter((m) => m.to?.email === "sam@example.com").length, 1);
    assert.equal(sent.filter((m) => m.to === "mia@tenacitytutoring.com").length, 1);
    const job = (await db.collection("resourceJobs").doc("j1").get()).data();
    assert.equal(job.delivery.status, "sent");
    assert.equal(job.delivery.recipient.email, "sam@example.com", "a dotted-path update keeps the rest of the block");
    assert.equal(job.delivery.note, "Two pages a day.");
    assert.ok(job.delivery.sentAt.toMillis() > 0);
    assert.deepEqual(job.deliverySends.map((s) => [s.to, s.result, s.file, s.automatic]), [["sam@example.com", "sent", "pdf", true]]);
  });

  it("offers the remembered address, the parents and the staff", async () => {
    await seedJob();
    const offered = await listRecipients({ db, studentId: "s1" });
    assert.deepEqual(offered.remembered, [{ email: "sam@example.com", name: "Sam" }]);
    assert.deepEqual(offered.parents.map((p) => p.email), ["dana@example.com"]);
    assert.deepEqual(offered.staff.map((p) => p.uid), ["tutor1"]);
  });

  it("notices a failure once, keeps the delivery owed, and sends by hand afterwards", async () => {
    await seedJob({ status: "failed", errorCode: "RESOURCE_RECOVERY_EXHAUSTED", error: "Too large." });
    const [first, second] = await Promise.all([noticeOnFailure({ db, send, jobId: "j1" }), noticeOnFailure({ db, send, jobId: "j1" })]);
    assert.deepEqual([first.outcome, second.outcome].sort(), ["failed", "skipped"]);
    assert.equal(sent.length, 1);
    await db.collection("resourceJobs").doc("j1").update({ status: "complete" });
    const result = await emailResourceNow({ db, storage, send, actor: ACTOR, jobId: "j1", request: { recipient: { kind: "parent", uid: "parent1" }, note: null } });
    assert.equal(result.to, "dana@example.com");
    const job = (await db.collection("resourceJobs").doc("j1").get()).data();
    assert.deepEqual(job.deliverySends.map((s) => [s.to, s.automatic]), [["dana@example.com", false]]);
    assert.deepEqual((await db.collection("resourceEmailCounters").doc("tutor1").get()).data().count, 1);
  });

  it("sweeps a finished job whose PDF never arrived, finding it by delivery.status", async () => {
    await seedJob({ previewPath: null, completedAt: new Date(Date.now() - PDF_WAIT_MS - 5000) });
    assert.deepEqual(await deliverOnComplete({ db, storage, send, jobId: "j1" }), { outcome: "skipped" });
    assert.deepEqual(await sweepDeliveries({ db, storage, send }), { delivered: 1, lost: 0 });
    assert.equal(sent[0].attachments[0].filename, "Mixed Review - Sam Lee.docx");
    assert.deepEqual(await sweepDeliveries({ db, storage, send }), { delivered: 0, lost: 0 });
  });
});

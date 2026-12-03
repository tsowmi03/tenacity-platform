"use strict";
// RES-141. Emailing a finished resource: to the student, a parent or a
// colleague, with a notice to the tutor who asked for it.
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  DAILY_SEND_LIMIT, MAX_ATTACHMENT_BYTES, PDF_WAIT_MS, SENDER_EMAIL, SENDING_STALE_MS,
  deliverOnComplete, deliveryActionFor, editStudentContact, emailResourceNow, listRecipients, noticeOnFailure,
  prepareDelivery, recipientMessage, sweepDeliveries, tutorNotice, validateContactEdit, validateDeliveryRequest,
} = require("../../src/resources/delivery");

// A small in-memory Firestore: documents, equality queries, transactions and
// dotted-path updates, which is all the delivery code uses.
function fakeDb(seed = {}) {
  const data = new Map(Object.entries(seed).map(([path, value]) => [path, structuredClone(value)]));
  const setPath = (target, path, value) => {
    const keys = path.split(".");
    let node = target;
    for (const key of keys.slice(0, -1)) node = node[key] = { ...(node[key] || {}) };
    node[keys.at(-1)] = value;
  };
  const getPath = (target, path) => path.split(".").reduce((node, key) => (node == null ? undefined : node[key]), target);
  const docRef = (collection, id) => {
    const path = `${collection}/${id}`;
    const ref = {
      id, path,
      get: async () => ({ id, ref, exists: data.has(path), data: () => (data.has(path) ? structuredClone(data.get(path)) : undefined) }),
      set: async (value) => { data.set(path, structuredClone(value)); },
      update: async (patch) => {
        if (!data.has(path)) throw new Error(`no document ${path}`);
        const next = structuredClone(data.get(path));
        for (const [key, value] of Object.entries(patch)) setPath(next, key, structuredClone(value));
        data.set(path, next);
      },
    };
    return ref;
  };
  const query = (collection, filters = [], max = Infinity) => ({
    where: (field, op, value) => query(collection, [...filters, { field, op, value }], max),
    limit: (n) => query(collection, filters, n),
    get: async () => {
      const docs = [];
      for (const [path, value] of data) {
        if (!path.startsWith(`${collection}/`)) continue;
        const ok = filters.every(({ field, op, value: wanted }) => (op === "in" ? wanted.includes(getPath(value, field)) : getPath(value, field) === wanted));
        if (ok) docs.push(await docRef(collection, path.slice(collection.length + 1)).get());
      }
      return { docs: docs.slice(0, max) };
    },
  });
  return {
    data,
    doc: (path) => data.get(path),
    collection: (name) => ({ doc: (id) => docRef(name, id), ...query(name) }),
    runTransaction: async (fn) => fn({ get: (ref) => ref.get(), update: (ref, patch) => ref.update(patch), set: (ref, value) => ref.set(value) }),
  };
}

function fakeStorage(files) {
  return { bucket: () => ({ file: (path) => ({ download: async () => {
    if (!(path in files)) throw Object.assign(new Error("missing"), { code: 404 });
    return [files[path]];
  } }) }) };
}

const NOW = new Date("2026-12-02T03:00:00Z");
const clock = () => NOW;
const PEOPLE = {
  "users/tutor1": { firstName: "Mia", lastName: "Tran", email: "mia@tenacitytutoring.com", role: "tutor" },
  "users/admin1": { firstName: "Tom", lastName: "Sowmi", email: "tom@tenacitytutoring.com", role: "admin" },
  "users/parent1": { firstName: "Dana", lastName: "Lee", email: "Dana.Lee@example.com", role: "parent" },
  "users/parent9": { firstName: "Other", lastName: "Parent", email: "other@example.com", role: "parent" },
  "students/s1": { firstName: "Sam", lastName: "Lee", parents: ["parent1"], primaryParentId: "parent1" },
};
const ACTOR = { uid: "tutor1", email: "mia@tenacitytutoring.com", role: "tutor", claims: {} };

function finishedJob(overrides = {}) {
  return {
    jobId: "j1", runId: "run1", status: "complete", createdBy: "tutor1", createdByName: "Mia Tran", studentId: "s1", studentName: "Sam Lee",
    subject: "maths", year: 10, resourceType: "mixed-review", completedAt: NOW,
    generatedJson: JSON.stringify({ title: "Year 10 Maths Holiday Revision Booklet" }),
    outputPath: "resources/j1/booklet.docx", previewPath: "resources/j1/booklet.pdf", visualCheck: { engine: "chromium" }, outputFileName: "Mixed Review - Sam Lee - Year 10 Maths.docx",
    warnings: [],
    delivery: { recipient: { kind: "custom", uid: null, email: "sam@example.com", name: "Sam" }, note: "Do two pages a day.", notifyTutor: true,
      tutorEmail: "mia@tenacitytutoring.com", status: "pending", attemptId: null, claimedAt: null, sentAt: null, error: null, failureNoticeRunId: null },
    deliverySends: [],
    ...overrides,
  };
}
const FILES = { "resources/j1/booklet.pdf": Buffer.from("%PDF-1.7 booklet"), "resources/j1/booklet.docx": Buffer.from("PK word") };

function outbox({ failFor = null } = {}) {
  const sent = [];
  const send = async (message) => {
    const to = typeof message.to === "string" ? message.to : message.to.email;
    if (failFor && to === failFor) throw new Error("550 mailbox unavailable: provider detail");
    sent.push({ ...message, toEmail: to });
  };
  return { sent, send };
}

describe("the delivery request (RES-141)", () => {
  it("is nothing at all when nothing is asked for, so older portals change nothing", () => {
    assert.equal(validateDeliveryRequest(undefined), null);
    assert.equal(validateDeliveryRequest(null), null);
    assert.equal(validateDeliveryRequest({}), null);
    assert.equal(validateDeliveryRequest({ notifyTutor: false, note: "ignored without a recipient" }), null);
  });

  it("takes a parent or staff member by uid and a typed address by email", () => {
    assert.deepEqual(validateDeliveryRequest({ recipient: { kind: "parent", uid: "parent1", email: "attacker@example.com" }, notifyTutor: true }),
      { recipient: { kind: "parent", uid: "parent1" }, note: null, notifyTutor: true });
    assert.deepEqual(validateDeliveryRequest({ recipient: { kind: "custom", email: "  Sam@Example.com ", name: " Sam " }, note: " Two pages a day. " }),
      { recipient: { kind: "custom", email: "sam@example.com", name: "Sam" }, note: "Two pages a day.", notifyTutor: false });
    assert.deepEqual(validateDeliveryRequest({ notifyTutor: true }), { recipient: null, note: null, notifyTutor: true });
  });

  it("refuses a bad address, an unknown kind, a missing uid and an overlong note", () => {
    for (const bad of [
      { recipient: { kind: "custom", email: "not-an-email" } },
      { recipient: { kind: "student", uid: "s1" } },
      { recipient: { kind: "parent" } },
      { recipient: { kind: "custom", email: "a@b.co" }, note: "x".repeat(601) },
      { recipient: "sam@example.com" },
      { notifyTutor: "yes" },
    ]) assert.throws(() => validateDeliveryRequest(bad), { name: "ValidationError" }, JSON.stringify(bad));
    assert.throws(() => validateDeliveryRequest({ note: "hello" }, { requireRecipient: true }), { name: "ValidationError" });
  });
});

describe("who a resource can go to (RES-141)", () => {
  it("resolves a parent of the student and a staff member from their records", async () => {
    const db = fakeDb(PEOPLE);
    const parent = await prepareDelivery({ db, request: { recipient: { kind: "parent", uid: "parent1" }, note: null, notifyTutor: true }, actor: ACTOR, studentId: "s1", studentData: PEOPLE["students/s1"], clock });
    assert.deepEqual(parent.recipient, { kind: "parent", uid: "parent1", email: "dana.lee@example.com", name: "Dana Lee" });
    assert.equal(parent.status, "pending");
    assert.equal(parent.tutorEmail, "mia@tenacitytutoring.com");
    const staff = await prepareDelivery({ db, request: { recipient: { kind: "staff", uid: "admin1" }, note: null, notifyTutor: false }, actor: ACTOR, studentId: "s1", studentData: PEOPLE["students/s1"], clock });
    assert.equal(staff.recipient.email, "tom@tenacitytutoring.com");
  });

  it("refuses another family's parent, and a parent passed off as staff", async () => {
    const db = fakeDb(PEOPLE);
    const base = { db, actor: ACTOR, studentId: "s1", studentData: PEOPLE["students/s1"], clock };
    await assert.rejects(prepareDelivery({ ...base, request: { recipient: { kind: "parent", uid: "parent9" }, notifyTutor: false } }), { code: "invalid-argument", message: /not linked to this student/ });
    await assert.rejects(prepareDelivery({ ...base, request: { recipient: { kind: "staff", uid: "parent9" }, notifyTutor: false } }), { code: "invalid-argument", message: /not a tutor or admin/ });
    await assert.rejects(prepareDelivery({ ...base, request: { recipient: { kind: "staff", uid: "nobody" }, notifyTutor: false } }), { code: "invalid-argument" });
  });

  it("remembers a typed address for the student and offers it next time, newest first", async () => {
    const db = fakeDb(PEOPLE);
    const base = { db, actor: ACTOR, studentId: "s1", studentData: PEOPLE["students/s1"], clock };
    await prepareDelivery({ ...base, request: { recipient: { kind: "custom", email: "sam@example.com", name: "Sam" }, notifyTutor: false } });
    await prepareDelivery({ ...base, request: { recipient: { kind: "custom", email: "nan@example.com", name: null }, notifyTutor: false } });
    await prepareDelivery({ ...base, request: { recipient: { kind: "custom", email: "sam@example.com", name: null }, notifyTutor: false } });
    const offered = await listRecipients({ db, studentId: "s1" });
    assert.deepEqual(offered.remembered, [{ email: "sam@example.com", name: "Sam" }, { email: "nan@example.com", name: null }]);
    assert.deepEqual(offered.parents, [{ uid: "parent1", name: "Dana Lee", email: "dana.lee@example.com", role: "parent" }]);
    assert.deepEqual(offered.staff.map((s) => s.name), ["Mia Tran", "Tom Sowmi"]);
    await assert.rejects(listRecipients({ db, studentId: "missing" }), { code: "not-found" });
  });

  it("keeps a recipient-less request as a notice to the tutor only", async () => {
    const db = fakeDb(PEOPLE);
    const block = await prepareDelivery({ db, request: { recipient: null, note: null, notifyTutor: true }, actor: ACTOR, studentId: "s1", studentData: PEOPLE["students/s1"], clock });
    assert.equal(block.recipient, null);
    assert.equal(block.notifyTutor, true);
    assert.equal(await prepareDelivery({ db, request: null, actor: ACTOR, studentId: "s1", studentData: {} }), null);
  });
});

describe("correcting a saved address (RES-147)", () => {
  const saved = (...contacts) => ({
    ...PEOPLE,
    "resourceStudentContacts/s1": { studentId: "s1", updatedAt: NOW, contacts: contacts.map(([email, name]) => ({ email, name, addedBy: "admin1", lastUsedAt: NOW })) },
  });
  const later = () => new Date("2026-12-03T03:00:00Z");
  const edit = (db, request) => editStudentContact({ db, studentId: "s1", edit: validateContactEdit(request), actor: ACTOR, clock: later });

  it("replaces a wrong address where it sits, instead of adding another", async () => {
    const db = fakeDb(saved(["right@example.com", "Sam"], ["zac@exmaple.com", "Zac"], ["nan@example.com", null]));
    const result = await edit(db, { action: "update", email: "zac@exmaple.com", newEmail: " Zac@Example.com ", name: "Zac Lee" });
    assert.deepEqual(result, { remembered: [{ email: "right@example.com", name: "Sam" }, { email: "zac@example.com", name: "Zac Lee" }, { email: "nan@example.com", name: null }], index: null });
    const stored = db.doc("resourceStudentContacts/s1");
    assert.deepEqual(stored.contacts[1], { email: "zac@example.com", name: "Zac Lee", addedBy: "admin1", lastUsedAt: NOW }, "who first typed it, and when it was last used, are kept");
    assert.deepEqual(stored.updatedAt, later());
    assert.deepEqual((await listRecipients({ db, studentId: "s1" })).remembered, result.remembered);
  });

  it("changes only the name, and clears a name left blank", async () => {
    const db = fakeDb(saved(["sam@example.com", "Smm"]));
    assert.deepEqual((await edit(db, { action: "update", email: "sam@example.com", newEmail: "sam@example.com", name: "Sam" })).remembered, [{ email: "sam@example.com", name: "Sam" }]);
    assert.deepEqual((await edit(db, { action: "update", email: "sam@example.com", newEmail: "sam@example.com", name: "  " })).remembered, [{ email: "sam@example.com", name: null }]);
  });

  it("makes one entry of two when an address is corrected to one already saved", async () => {
    const db = fakeDb(saved(["sam@example.com", "Sam"], ["smm@example.com", "Sam L"]));
    const result = await edit(db, { action: "update", email: "smm@example.com", newEmail: "sam@example.com", name: "Sam L" });
    assert.deepEqual(result.remembered, [{ email: "sam@example.com", name: "Sam L" }]);
  });

  it("removes an address, says where it was, and puts it back there on undo", async () => {
    const db = fakeDb(saved(["a@example.com", "A"], ["b@example.com", "B"], ["c@example.com", null]));
    const removed = await edit(db, { action: "remove", email: "b@example.com" });
    assert.deepEqual(removed, { remembered: [{ email: "a@example.com", name: "A" }, { email: "c@example.com", name: null }], index: 1 });
    const restored = await edit(db, { action: "restore", email: "b@example.com", name: "B", index: removed.index });
    assert.deepEqual(restored.remembered.map((c) => c.email), ["a@example.com", "b@example.com", "c@example.com"]);
    assert.deepEqual(db.doc("resourceStudentContacts/s1").contacts[1], { email: "b@example.com", name: "B", addedBy: "tutor1", lastUsedAt: later() });
  });

  it("removes the only address, and restores into an empty or shorter list", async () => {
    const db = fakeDb(saved(["a@example.com", "A"]));
    assert.deepEqual(await edit(db, { action: "remove", email: "a@example.com" }), { remembered: [], index: 0 });
    assert.deepEqual((await edit(db, { action: "restore", email: "z@example.com", index: 4 })).remembered, [{ email: "z@example.com", name: null }]);
    assert.deepEqual((await edit(db, { action: "restore", email: "y@example.com" })).remembered.map((c) => c.email), ["z@example.com", "y@example.com"]);
  });

  it("treats a removal or an undo that another tutor already made as done", async () => {
    const db = fakeDb(saved(["a@example.com", "A"]));
    const before = structuredClone(db.doc("resourceStudentContacts/s1"));
    assert.deepEqual(await edit(db, { action: "remove", email: "gone@example.com" }), { remembered: [{ email: "a@example.com", name: "A" }], index: null });
    assert.deepEqual(await edit(db, { action: "restore", email: "a@example.com", name: "Someone else", index: 0 }), { remembered: [{ email: "a@example.com", name: "A" }], index: null });
    assert.deepEqual(db.doc("resourceStudentContacts/s1"), before, "nothing is rewritten");
  });

  it("says so when the address being corrected is no longer saved, or the student is unknown", async () => {
    const db = fakeDb(saved(["a@example.com", "A"]));
    await assert.rejects(edit(db, { action: "update", email: "gone@example.com", newEmail: "new@example.com" }), { code: "not-found", message: /no longer saved/ });
    await assert.rejects(editStudentContact({ db, studentId: "missing", edit: validateContactEdit({ action: "remove", email: "a@example.com" }), actor: ACTOR }), { code: "not-found" });
    await assert.rejects(edit(fakeDb(PEOPLE), { action: "update", email: "a@example.com", newEmail: "b@example.com" }), { code: "not-found" });
  });

  it("refuses a request that is not one of the three edits, or not an address", () => {
    assert.throws(() => validateContactEdit(null), /must be an object/);
    assert.throws(() => validateContactEdit({ action: "add", email: "a@example.com" }), /action must be one of/);
    assert.throws(() => validateContactEdit({ action: "remove", email: "not-an-address" }), /valid email/);
    assert.throws(() => validateContactEdit({ action: "update", email: "a@example.com", newEmail: "nope" }), /newEmail must be a valid email/);
    assert.throws(() => validateContactEdit({ action: "update", email: "a@example.com", newEmail: "b@example.com", name: "x".repeat(81) }), /name/);
    for (const index of [-1, 5, 1.5, "x"]) assert.throws(() => validateContactEdit({ action: "restore", email: "a@example.com", index }), /index/);
    assert.deepEqual(validateContactEdit({ action: "restore", email: "A@Example.com", name: " ", index: 2 }), { action: "restore", email: "a@example.com", name: null, index: 2 });
    assert.deepEqual(validateContactEdit({ action: "remove", email: "a@example.com", name: "ignored", index: 9 }), { action: "remove", email: "a@example.com" });
  });
});

describe("the emails (RES-141)", () => {
  it("sends the booklet from the shared address in the tutor's name, with replies to the tutor", () => {
    const job = finishedJob();
    const message = recipientMessage({ job, recipient: job.delivery.recipient, note: "Do two pages a day.\n<b>Good luck</b>", senderName: "Mia Tran", replyTo: "mia@tenacitytutoring.com",
      attachment: { kind: "pdf", content: "QkFTRTY0", filename: "Booklet.pdf", type: "application/pdf" } });
    assert.deepEqual(message.to, { email: "sam@example.com", name: "Sam" });
    assert.deepEqual(message.from, { email: SENDER_EMAIL, name: "Mia Tran via Tenacity Tutoring" });
    assert.equal(message.replyTo, "mia@tenacitytutoring.com");
    assert.equal(message.subject, "Year 10 Maths Holiday Revision Booklet from Tenacity Tutoring");
    assert.match(message.text, /^Hi Sam,\n\nMia Tran from Tenacity Tutoring has sent you Year 10 Maths Holiday Revision Booklet \(Year 10 Maths\)\. It is attached to this email as a PDF\./);
    assert.match(message.text, /A note from Mia:\nDo two pages a day\./);
    assert.match(message.html, /&lt;b&gt;Good luck&lt;\/b&gt;/, "a tutor's note is never raw HTML");
    assert.deepEqual(message.attachments, [{ content: "QkFTRTY0", filename: "Booklet.pdf", type: "application/pdf", disposition: "attachment" }]);
  });

  it("greets plainly when it has no name, and names the resource type when it has no title", () => {
    const job = finishedJob({ generatedJson: null });
    const message = recipientMessage({ job, recipient: { kind: "custom", email: "x@example.com", name: null }, note: null, senderName: "Mia Tran", replyTo: null,
      attachment: { kind: "docx", content: "x", filename: "a.docx", type: "t" } });
    assert.equal(message.to, "x@example.com");
    assert.match(message.text, /^Hi,\n\nMia Tran from Tenacity Tutoring has sent you Mixed review \(Year 10 Maths\)\. It is attached to this email as a Word document\./);
    assert.doesNotMatch(message.text, /A note from|Reply to this email/);
    assert.equal(message.replyTo, undefined);
  });

  it("tells the tutor what happened, with the warnings when the booklet went out with some", () => {
    const job = finishedJob({ warnings: [{ code: "VISUAL_LAYOUT_FAULT", message: "Page 4, Question 5(c) has a diagram that may be too small to read." }] });
    const sent = tutorNotice({ job, kind: "sent", recipient: job.delivery.recipient });
    assert.equal(sent.to, "mia@tenacitytutoring.com");
    assert.equal(sent.subject, "Sent: Year 10 Maths Holiday Revision Booklet");
    assert.match(sent.text, /ready and has been emailed to Sam \(sam@example\.com\)\./);
    assert.match(sent.text, /finished with these warnings, and was sent as it is\..*\n- Page 4, Question 5\(c\) has a diagram/s);
    assert.match(sent.text, /https:\/\/resources\.tenacitytutoring\.com/);
    assert.doesNotMatch(tutorNotice({ job: finishedJob(), kind: "sent", recipient: job.delivery.recipient }).text, /warnings/);
    assert.equal(tutorNotice({ job: finishedJob(), kind: "ready" }).subject, "Ready: Year 10 Maths Holiday Revision Booklet");
    const failed = tutorNotice({ job: finishedJob({ status: "failed" }), kind: "failed", reason: "This request was too large to write in one go." });
    assert.equal(failed.subject, "Failed: Mixed review, Year 10 Maths");
    assert.match(failed.text, /could not be made\. This request was too large to write in one go\. Open the resource generator to retry it/);
    assert.match(tutorNotice({ job: finishedJob(), kind: "needs_input", reason: "Which topics should it cover?" }).subject, /^Needs your input: /);
  });
});

describe("sending when a resource finishes (RES-141)", () => {
  it("emails the PDF to the recipient, tells the tutor, and records the send", async () => {
    const db = fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob() });
    const mail = outbox();
    const result = await deliverOnComplete({ db, storage: fakeStorage(FILES), send: mail.send, jobId: "j1", clock });
    assert.deepEqual(result, { outcome: "sent", file: "pdf" });
    assert.deepEqual(mail.sent.map((m) => [m.toEmail, m.subject]), [
      ["sam@example.com", "Year 10 Maths Holiday Revision Booklet from Tenacity Tutoring"],
      ["mia@tenacitytutoring.com", "Sent: Year 10 Maths Holiday Revision Booklet"],
    ]);
    assert.equal(mail.sent[0].attachments[0].filename, "Mixed Review - Sam Lee - Year 10 Maths.pdf");
    assert.equal(Buffer.from(mail.sent[0].attachments[0].content, "base64").toString(), "%PDF-1.7 booklet");
    const job = db.doc("resourceJobs/j1");
    assert.equal(job.delivery.status, "sent");
    assert.deepEqual(job.deliverySends.map((s) => [s.to, s.result, s.file, s.automatic, s.byName]), [["sam@example.com", "sent", "pdf", true, "Mia Tran"]]);
  });

  it("sends a resource that finished with warnings, and lists them for the tutor", async () => {
    const db = fakeDb({ "resourceJobs/j1": finishedJob({ reviewStatus: "warnings", warnings: [{ code: "RESOURCE_CONTENT_WARNING", message: "Question 3: the answer does not match the working." }] }) });
    const mail = outbox();
    await deliverOnComplete({ db, storage: fakeStorage(FILES), send: mail.send, jobId: "j1", clock });
    assert.equal(mail.sent[0].toEmail, "sam@example.com", "warnings never hold the booklet back");
    assert.match(mail.sent[1].text, /- Question 3: the answer does not match the working\./);
    assert.doesNotMatch(mail.sent[0].text, /warning/i, "the recipient is not shown the warnings");
  });

  it("sends once however many times the trigger fires", async () => {
    const db = fakeDb({ "resourceJobs/j1": finishedJob() });
    const mail = outbox();
    const deps = { db, storage: fakeStorage(FILES), send: mail.send, jobId: "j1", clock };
    const results = await Promise.all([deliverOnComplete(deps), deliverOnComplete(deps), deliverOnComplete(deps)]);
    assert.deepEqual(results.map((r) => r.outcome).sort(), ["sent", "skipped", "skipped"]);
    assert.equal(mail.sent.filter((m) => m.toEmail === "sam@example.com").length, 1);
    assert.deepEqual(await deliverOnComplete(deps), { outcome: "skipped" });
  });

  it("keeps a manual send made while the automatic one was in flight", async () => {
    const db = fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob() });
    const mail = outbox();
    let manual = false;
    // Someone presses "Email this" while the automatic email is being sent.
    const send = async (message) => {
      if (!manual && message.to?.email === "sam@example.com") {
        manual = true;
        await emailResourceNow({ db, storage: fakeStorage(FILES), send: mail.send, actor: { uid: "admin1", email: "tom@tenacitytutoring.com", role: "admin", claims: {} },
          jobId: "j1", request: { recipient: { kind: "parent", uid: "parent1" }, note: null }, clock });
      }
      return mail.send(message);
    };
    assert.equal((await deliverOnComplete({ db, storage: fakeStorage(FILES), send, jobId: "j1", clock })).outcome, "sent");
    assert.deepEqual(db.doc("resourceJobs/j1").deliverySends.map((s) => [s.to, s.automatic, s.result]),
      [["dana.lee@example.com", false, "sent"], ["sam@example.com", true, "sent"]]);
    assert.equal(db.doc("resourceJobs/j1").delivery.status, "sent");
  });

  it("keeps a manual send made while an automatic one was failing", async () => {
    const db = fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob() });
    const mail = outbox();
    const send = async (message) => {
      if (message.to?.email !== "sam@example.com") return mail.send(message);
      await emailResourceNow({ db, storage: fakeStorage(FILES), send: mail.send, actor: ACTOR, jobId: "j1", request: { recipient: { kind: "parent", uid: "parent1" }, note: null }, clock });
      throw new Error("rejected");
    };
    assert.equal((await deliverOnComplete({ db, storage: fakeStorage(FILES), send, jobId: "j1", clock })).outcome, "failed");
    assert.deepEqual(db.doc("resourceJobs/j1").deliverySends.map((s) => [s.to, s.result]), [["dana.lee@example.com", "sent"], ["sam@example.com", "failed"]]);
  });

  it("sends the Word file when a finished job's PDF was made but never checked", async () => {
    const db = fakeDb({ "resourceJobs/j1": finishedJob({ visualCheck: null }) });
    const mail = outbox();
    assert.deepEqual(await deliverOnComplete({ db, storage: fakeStorage(FILES), send: mail.send, jobId: "j1", clock }), { outcome: "sent", file: "docx" });
    assert.equal(mail.sent[0].attachments[0].filename, "Mixed Review - Sam Lee - Year 10 Maths.docx");
  });

  it("only tells the tutor when no recipient was chosen, and stays silent when they opted out", async () => {
    const quiet = finishedJob(); quiet.delivery.recipient = null;
    const db = fakeDb({ "resourceJobs/j1": quiet });
    const mail = outbox();
    assert.deepEqual(await deliverOnComplete({ db, storage: fakeStorage(FILES), send: mail.send, jobId: "j1", clock }), { outcome: "notified" });
    assert.deepEqual(mail.sent.map((m) => [m.toEmail, m.subject]), [["mia@tenacitytutoring.com", "Ready: Year 10 Maths Holiday Revision Booklet"]]);
    assert.equal(db.doc("resourceJobs/j1").delivery.status, "notified");

    const silent = finishedJob(); silent.delivery.notifyTutor = false;
    const db2 = fakeDb({ "resourceJobs/j1": silent });
    const mail2 = outbox();
    await deliverOnComplete({ db: db2, storage: fakeStorage(FILES), send: mail2.send, jobId: "j1", clock });
    assert.deepEqual(mail2.sent.map((m) => m.toEmail), ["sam@example.com"]);
  });

  it("waits for the PDF, and leaves health checks, unfinished jobs and jobs with no request alone", async () => {
    const mail = outbox();
    for (const job of [
      finishedJob({ previewPath: null }),
      finishedJob({ healthCheck: true }),
      finishedJob({ status: "processing" }),
      finishedJob({ status: "cancelled" }),
      finishedJob({ delivery: undefined }),
    ]) {
      const db = fakeDb({ "resourceJobs/j1": job });
      assert.deepEqual(await deliverOnComplete({ db, storage: fakeStorage(FILES), send: mail.send, jobId: "j1", clock }), { outcome: "skipped" });
    }
    assert.deepEqual(await deliverOnComplete({ db: fakeDb(), storage: fakeStorage(FILES), send: mail.send, jobId: "gone", clock }), { outcome: "skipped" });
    assert.equal(mail.sent.length, 0);
  });

  it("records a refused email, tells the tutor in plain words, and never shows the provider's text", async () => {
    const db = fakeDb({ "resourceJobs/j1": finishedJob() });
    const mail = outbox({ failFor: "sam@example.com" });
    const result = await deliverOnComplete({ db, storage: fakeStorage(FILES), send: mail.send, jobId: "j1", clock });
    assert.equal(result.outcome, "failed");
    const job = db.doc("resourceJobs/j1");
    assert.equal(job.delivery.status, "failed");
    assert.equal(job.delivery.error, "The email service did not accept it.");
    assert.equal(job.deliverySends[0].result, "failed");
    assert.deepEqual(mail.sent.map((m) => m.subject), ["Not sent: Year 10 Maths Holiday Revision Booklet"]);
    assert.match(mail.sent[0].text, /could not be emailed to Sam \(sam@example\.com\)\. The email service did not accept it\. Open it in the resource generator and use Email this/);
    assert.ok(!JSON.stringify([job, mail.sent]).includes("550 mailbox"));
  });

  it("does not attach a file too large to email, and says so", async () => {
    const db = fakeDb({ "resourceJobs/j1": finishedJob() });
    const mail = outbox();
    const big = { ...FILES, "resources/j1/booklet.pdf": Buffer.alloc(MAX_ATTACHMENT_BYTES + 1) };
    const result = await deliverOnComplete({ db, storage: fakeStorage(big), send: mail.send, jobId: "j1", clock });
    assert.equal(result.outcome, "failed");
    assert.match(db.doc("resourceJobs/j1").delivery.error, /^The file is 20 MB, too large to email\. Download it and send it yourself\.$/);
    assert.deepEqual(mail.sent.map((m) => m.toEmail), ["mia@tenacitytutoring.com"]);
  });
});

describe("a failed job (RES-141)", () => {
  it("tells the tutor why, once for each run, and still sends after a Retry that finishes", async () => {
    const db = fakeDb({ "resourceJobs/j1": finishedJob({ status: "failed", errorCode: "RESOURCE_RECOVERY_EXHAUSTED", error: "This request was too large to write in one go.", previewPath: null, outputPath: null }) });
    const mail = outbox();
    const deps = { db, send: mail.send, jobId: "j1" };
    assert.deepEqual(await noticeOnFailure(deps), { outcome: "failed" });
    assert.deepEqual(await noticeOnFailure(deps), { outcome: "skipped" });
    assert.deepEqual(mail.sent.map((m) => [m.toEmail, m.subject]), [["mia@tenacitytutoring.com", "Failed: Mixed review, Year 10 Maths"]]);
    assert.equal(db.doc("resourceJobs/j1").delivery.status, "pending", "the booklet is still owed");

    // Retry: a new run fails again, then a third finishes.
    await db.collection("resourceJobs").doc("j1").update({ runId: "run2" });
    assert.deepEqual(await noticeOnFailure(deps), { outcome: "failed" });
    await db.collection("resourceJobs").doc("j1").update({ runId: "run3", status: "complete", previewPath: "resources/j1/booklet.pdf", outputPath: "resources/j1/booklet.docx" });
    assert.equal((await deliverOnComplete({ db, storage: fakeStorage(FILES), send: mail.send, jobId: "j1", clock })).outcome, "sent");
  });

  it("says a job needs an answer when the planner stopped to ask", async () => {
    const db = fakeDb({ "resourceJobs/j1": finishedJob({ status: "failed", errorCode: "RESOURCE_SCOPE_CLARIFICATION", error: "Which topics should this resource cover?" }) });
    const mail = outbox();
    assert.deepEqual(await noticeOnFailure({ db, send: mail.send, jobId: "j1" }), { outcome: "needs_input" });
    assert.match(mail.sent[0].subject, /^Needs your input: Mixed review, Year 10 Maths$/);
    assert.match(mail.sent[0].text, /needs an answer from you before it can be made\. Which topics should this resource cover\?/);
  });

  it("sends nothing for a tutor who opted out, a health check or a job with no request", async () => {
    const mail = outbox();
    const optedOut = finishedJob({ status: "failed" }); optedOut.delivery.notifyTutor = false;
    for (const job of [optedOut, finishedJob({ status: "failed", healthCheck: true }), finishedJob({ status: "failed", delivery: undefined }), finishedJob({ status: "cancelled" })]) {
      assert.deepEqual(await noticeOnFailure({ db: fakeDb({ "resourceJobs/j1": job }), send: mail.send, jobId: "j1" }), { outcome: "skipped" });
    }
    assert.equal(mail.sent.length, 0);
  });
});

describe("which job changes act (RES-141)", () => {
  it("delivers when a pending job is complete with its PDF, and notices a new failure", () => {
    const job = finishedJob();
    assert.equal(deliveryActionFor({ ...job, status: "processing" }, job), "deliver");
    assert.equal(deliveryActionFor({ ...job, previewPath: null }, job), "deliver", "the PDF arriving after completion");
    assert.equal(deliveryActionFor(job, { ...job, previewPath: null }), null);
    assert.equal(deliveryActionFor({ ...job, status: "processing" }, { ...job, status: "failed" }), "notice");
    assert.equal(deliveryActionFor({ ...job, status: "failed" }, { ...job, status: "failed" }), null, "a later write to a failed job");
    assert.equal(deliveryActionFor({ ...job, status: "processing" }, { ...job, status: "cancelled" }), null);
  });

  it("ignores every write to a job with no delivery, a settled one, or a health check", () => {
    const job = finishedJob();
    assert.equal(deliveryActionFor({}, { ...job, delivery: undefined }), null);
    assert.equal(deliveryActionFor({}, { ...job, healthCheck: true }), null);
    for (const status of ["sending", "sent", "notified", "failed"]) assert.equal(deliveryActionFor({}, { ...job, delivery: { ...job.delivery, status } }), null, status);
    const quiet = { ...job, status: "failed", delivery: { ...job.delivery, notifyTutor: false } };
    assert.equal(deliveryActionFor({ status: "processing" }, quiet), null);
    assert.equal(deliveryActionFor(undefined, undefined), null);
  });
});

describe("Email this, on a finished resource (RES-141)", () => {
  const request = { recipient: { kind: "parent", uid: "parent1" }, note: "For the holidays.", notifyTutor: false };

  it("lets any staff member send a finished resource, in their own name", async () => {
    const db = fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob({ delivery: undefined, deliverySends: undefined }) });
    const mail = outbox();
    const admin = { uid: "admin1", email: "tom@tenacitytutoring.com", role: "admin", claims: {} };
    const result = await emailResourceNow({ db, storage: fakeStorage(FILES), send: mail.send, actor: admin, jobId: "j1", request, clock });
    assert.deepEqual(result, { sent: true, to: "dana.lee@example.com", name: "Dana Lee", file: "pdf" });
    assert.equal(mail.sent.length, 1);
    assert.deepEqual(mail.sent[0].from, { email: SENDER_EMAIL, name: "Tom Sowmi via Tenacity Tutoring" });
    assert.equal(mail.sent[0].replyTo, "tom@tenacitytutoring.com");
    assert.match(mail.sent[0].text, /^Hi Dana,/);
    assert.deepEqual(db.doc("resourceJobs/j1").deliverySends.map((s) => [s.to, s.by, s.byName, s.result, s.automatic]), [["dana.lee@example.com", "admin1", "Tom Sowmi", "sent", false]]);
  });

  it("sends the Word file for an older resource, whose PDF is only an unchecked preview", async () => {
    for (const older of [{ previewPath: null }, { visualCheck: undefined }, { visualCheck: { engine: null } }]) {
      const db = fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob({ ...older, delivery: undefined }) });
      const mail = outbox();
      const result = await emailResourceNow({ db, storage: fakeStorage(FILES), send: mail.send, actor: ACTOR, jobId: "j1", request, clock });
      assert.equal(result.file, "docx", JSON.stringify(older));
      assert.equal(mail.sent[0].attachments[0].filename, "Mixed Review - Sam Lee - Year 10 Maths.docx");
      assert.match(mail.sent[0].text, /attached to this email as a Word document/);
    }
  });

  it("settles an automatic send that failed, and remembers a typed address", async () => {
    const failed = finishedJob(); failed.delivery.status = "failed"; failed.delivery.error = "The email service did not accept it.";
    const db = fakeDb({ ...PEOPLE, "resourceJobs/j1": failed });
    const mail = outbox();
    await emailResourceNow({ db, storage: fakeStorage(FILES), send: mail.send, actor: ACTOR, jobId: "j1", request: { recipient: { kind: "custom", email: "sam2@example.com", name: "Sam" }, note: null }, clock });
    assert.equal(db.doc("resourceJobs/j1").delivery.status, "sent");
    assert.equal(db.doc("resourceJobs/j1").delivery.error, null);
    assert.deepEqual((await listRecipients({ db, studentId: "s1" })).remembered, [{ email: "sam2@example.com", name: "Sam" }]);
  });

  it("refuses an unfinished or missing resource, a health check, and another family's parent", async () => {
    const mail = outbox();
    const base = { storage: fakeStorage(FILES), send: mail.send, actor: ACTOR, jobId: "j1", request, clock };
    await assert.rejects(emailResourceNow({ ...base, db: fakeDb(PEOPLE) }), { code: "not-found" });
    await assert.rejects(emailResourceNow({ ...base, db: fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob({ status: "processing" }) }) }), { code: "failed-precondition" });
    await assert.rejects(emailResourceNow({ ...base, db: fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob({ healthCheck: true }) }) }), { code: "failed-precondition" });
    await assert.rejects(emailResourceNow({ ...base, db: fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob() }), request: { recipient: { kind: "parent", uid: "parent9" }, note: null } }), { code: "invalid-argument" });
    assert.equal(mail.sent.length, 0);
  });

  it("reports a refused email to the sender and records it, without the provider's text", async () => {
    const db = fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob() });
    const mail = outbox({ failFor: "dana.lee@example.com" });
    await assert.rejects(emailResourceNow({ db, storage: fakeStorage(FILES), send: mail.send, actor: ACTOR, jobId: "j1", request, clock }),
      (err) => err.code === "unavailable" && err.message === "The email could not be sent. The email service did not accept it.");
    assert.deepEqual(db.doc("resourceJobs/j1").deliverySends.map((s) => s.result), ["failed"]);
  });

  it("stops at the daily limit for each sender, and starts again the next day", async () => {
    const db = fakeDb({ ...PEOPLE, "resourceJobs/j1": finishedJob(), "resourceEmailCounters/tutor1": { day: "2026-12-02", count: DAILY_SEND_LIMIT - 1 } });
    const mail = outbox();
    const base = { db, storage: fakeStorage(FILES), send: mail.send, actor: ACTOR, jobId: "j1", request };
    await emailResourceNow({ ...base, clock });
    await assert.rejects(emailResourceNow({ ...base, clock }), { code: "resource-exhausted", message: /emailed 30 resources today/ });
    assert.equal(mail.sent.length, 1);
    await emailResourceNow({ ...base, clock: () => new Date("2026-12-03T01:00:00Z") });
    assert.equal(mail.sent.length, 2);
  });
});

describe("the sweep (RES-141)", () => {
  it("sends the Word file when the PDF has not arrived 15 minutes after the job finished", async () => {
    const stale = finishedJob({ previewPath: null, completedAt: new Date(NOW.getTime() - PDF_WAIT_MS - 1000) });
    const fresh = finishedJob({ jobId: "j2", previewPath: null, completedAt: new Date(NOW.getTime() - 60_000) });
    const running = finishedJob({ jobId: "j3", status: "processing", previewPath: null, completedAt: null });
    const db = fakeDb({ "resourceJobs/j1": stale, "resourceJobs/j2": fresh, "resourceJobs/j3": running });
    const mail = outbox();
    const result = await sweepDeliveries({ db, storage: fakeStorage(FILES), send: mail.send, clock });
    assert.deepEqual(result, { delivered: 1, lost: 0 });
    assert.equal(mail.sent[0].attachments[0].filename, "Mixed Review - Sam Lee - Year 10 Maths.docx");
    assert.equal(db.doc("resourceJobs/j1").delivery.status, "sent");
    assert.equal(db.doc("resourceJobs/j2").delivery.status, "pending");
    assert.equal(db.doc("resourceJobs/j3").delivery.status, "pending");
  });

  it("still reaches a finished job behind any number of failed and cancelled ones", async () => {
    const seed = {};
    for (let i = 0; i < 70; i++) seed[`resourceJobs/a${String(i).padStart(3, "0")}`] = finishedJob({ jobId: `a${i}`, status: i % 2 ? "failed" : "cancelled", previewPath: null });
    seed["resourceJobs/z-last"] = finishedJob({ jobId: "z-last", previewPath: null, completedAt: new Date(NOW.getTime() - PDF_WAIT_MS - 1000) });
    const db = fakeDb(seed);
    const mail = outbox();
    assert.deepEqual(await sweepDeliveries({ db, storage: fakeStorage(FILES), send: mail.send, clock }), { delivered: 1, lost: 0 });
    assert.equal(db.doc("resourceJobs/z-last").delivery.status, "sent");
    assert.equal(db.doc("resourceJobs/a000").delivery.status, "pending", "a failed job's delivery is still owed after a Retry");
  });

  it("marks an interrupted send as not sent and tells the tutor, and never sends it again", async () => {
    const lost = finishedJob(); Object.assign(lost.delivery, { status: "sending", attemptId: "a1", claimedAt: new Date(NOW.getTime() - SENDING_STALE_MS - 1000) });
    const live = finishedJob({ jobId: "j2" }); Object.assign(live.delivery, { status: "sending", attemptId: "a2", claimedAt: new Date(NOW.getTime() - 5000) });
    const db = fakeDb({ "resourceJobs/j1": lost, "resourceJobs/j2": live });
    const mail = outbox();
    assert.deepEqual(await sweepDeliveries({ db, storage: fakeStorage(FILES), send: mail.send, clock }), { delivered: 0, lost: 1 });
    assert.equal(db.doc("resourceJobs/j1").delivery.status, "failed");
    assert.match(db.doc("resourceJobs/j1").delivery.error, /interrupted, so it may not have gone/);
    assert.equal(db.doc("resourceJobs/j2").delivery.status, "sending");
    assert.deepEqual(mail.sent.map((m) => [m.toEmail, m.subject]), [["mia@tenacitytutoring.com", "Not sent: Year 10 Maths Holiday Revision Booklet"]]);
  });
});

describe("submitting a job with a delivery (RES-141)", () => {
  const { validateSubmitResourceJobPayload, createResourceJobImpl } = require("../../src/resources");
  const submission = { studentId: "s1", subject: "maths", year: 10, resourceType: "mixed-review", answerMode: "worked", customPrompt: "Review algebra." };

  it("stores the resolved recipient on the job, and nothing on a job that did not ask", async () => {
    const db = fakeDb(PEOPLE);
    let made = 0;
    db.collection = ((original) => (name) => {
      const collection = original(name);
      return { ...collection, doc: (id) => collection.doc(id || `new${++made}`) };
    })(db.collection);
    const payload = validateSubmitResourceJobPayload({ ...submission, delivery: { recipient: { kind: "parent", uid: "parent1" }, note: "For the holidays.", notifyTutor: true } });
    const { jobId } = await createResourceJobImpl({ payload, actor: ACTOR, deps: { db } });
    const job = db.doc(`resourceJobs/${jobId}`);
    assert.deepEqual(job.delivery.recipient, { kind: "parent", uid: "parent1", email: "dana.lee@example.com", name: "Dana Lee" });
    assert.equal(job.delivery.status, "pending");
    assert.equal(job.delivery.note, "For the holidays.");
    assert.equal(job.delivery.tutorEmail, "mia@tenacitytutoring.com");
    assert.deepEqual(job.deliverySends, []);

    const plain = validateSubmitResourceJobPayload(submission);
    assert.ok(!("delivery" in plain));
    const second = await createResourceJobImpl({ payload: plain, actor: ACTOR, deps: { db } });
    assert.ok(!("delivery" in db.doc(`resourceJobs/${second.jobId}`)));
    assert.ok(!("deliverySends" in db.doc(`resourceJobs/${second.jobId}`)));
  });

  it("refuses the submission when the recipient cannot be used, before any job exists", async () => {
    const db = fakeDb(PEOPLE);
    assert.throws(() => validateSubmitResourceJobPayload({ ...submission, delivery: { recipient: { kind: "custom", email: "nope" } } }));
    const payload = validateSubmitResourceJobPayload({ ...submission, delivery: { recipient: { kind: "parent", uid: "parent9" } } });
    await assert.rejects(createResourceJobImpl({ payload, actor: ACTOR, deps: { db } }), { code: "invalid-argument" });
    assert.ok(![...db.data.keys()].some((key) => key.startsWith("resourceJobs/")));
  });
});

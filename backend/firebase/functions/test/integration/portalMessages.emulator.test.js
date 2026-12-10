"use strict";

// AWP-35. What the redesigned admin portal sends and records: each function
// must report only what really went out, and write only what really happened.

const { describe, it, before, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { Timestamp } = require("firebase-admin/firestore");

const { sendInvoiceRemindersImpl } = require("../../src/portal/invoiceReminders");
const { nudgeTutorFeedbackImpl } = require("../../src/portal/tutorFeedbackNudge");
const { adminJoinWaitlistImpl } = require("../../src/portal/adminJoinWaitlist");
const { markPayWeekPaidImpl } = require("../../src/portal/payWeeks");
const {
  notifySessionChangeImpl,
  notifyShiftCoverImpl,
} = require("../../src/portal/sessionNotices");
const { remindTokenHoldersImpl } = require("../../src/portal/tokenReminders");
const { getAdmin, clearCollection, clearCollectionGroup } = require("../helpers/emulator");

const actor = { uid: "admin-1", email: "admin@example.test", claims: { role: "admin" } };
const NOW = new Date("2030-03-12T02:00:00Z");
const clock = () => NOW;
const quiet = { warn() {}, error() {}, info() {} };

function fakeMessaging() {
  const sent = [];
  return {
    sent,
    sendEachForMulticast: async (message) => {
      sent.push(message);
      const responses = message.tokens.map(() => ({ success: true }));
      return { successCount: responses.length, failureCount: 0, responses };
    },
  };
}

function fakeEmail({ fail = false } = {}) {
  const sent = [];
  const send = async (message) => {
    if (fail) throw new Error("provider down");
    sent.push(message);
    return true;
  };
  send.sent = sent;
  return send;
}

describe("portal messages and records (firestore emulator)", () => {
  let db;
  let messaging;
  let sendEmail;
  const deps = () => ({ db, messaging, sendEmail, clock, logger: quiet });

  const user = (uid, data) => db.collection("users").doc(uid).set({ firstName: uid, lastName: "Test", ...data });
  const device = (uid, token = `token-${uid}`) =>
    db.collection("userTokens").doc(uid).collection("tokens").doc(token).set({ token });
  const student = (id, data) => db.collection("students").doc(id).set({ firstName: id, lastName: "Kid", ...data });
  const klass = (id, data) =>
    db.collection("classes").doc(id).set({
      type: "Year 9 Maths", day: "Tuesday", startTime: "16:00", endTime: "17:00",
      capacity: 4, enrolledStudents: [], tutors: [], ...data,
    });
  const audit = async () => (await db.collection("adminAuditLogs").get()).docs.map((d) => d.data().action).sort();

  before(() => {
    ({ db } = getAdmin());
  });

  beforeEach(async () => {
    messaging = fakeMessaging();
    sendEmail = fakeEmail();
    await Promise.all([
      clearCollection(db, "users"),
      clearCollection(db, "students"),
      clearCollection(db, "classes"),
      clearCollection(db, "invoices"),
      clearCollection(db, "waitlistEntries"),
      clearCollection(db, "payWeeks"),
      clearCollection(db, "notifications"),
      clearCollection(db, "adminAuditLogs"),
      clearCollectionGroup(db, "tokens"),
      clearCollectionGroup(db, "attendance"),
    ]);
  });

  describe("invoice reminders", () => {
    const invoice = (id, data) =>
      db.collection("invoices").doc(id).set({
        parentId: "pia", parentEmail: "pia@example.test", amountDue: 280, status: "unpaid",
        invoiceNumber: 41, dueDate: Timestamp.fromDate(new Date("2030-03-01T00:00:00Z")), ...data,
      });

    it("reminds by push and email, and counts it on the invoice", async () => {
      await user("pia", { role: "parent", email: "pia@example.test", firstName: "Pia" });
      await device("pia");
      await invoice("inv-1");
      const out = await sendInvoiceRemindersImpl({ payload: { invoiceIds: ["inv-1"] }, actor, deps: deps() });
      assert.deepEqual(out.results, [{ invoiceId: "inv-1", push: true, email: true }]);
      assert.equal(out.reminded, 1);
      assert.equal(messaging.sent[0].notification.title, "Invoice overdue");
      assert.deepEqual(messaging.sent[0].data, { type: "invoice_reminder", invoiceId: "inv-1" });
      assert.equal(sendEmail.sent[0].to, "pia@example.test");
      assert.match(sendEmail.sent[0].text, /Hi Pia,/);
      assert.match(sendEmail.sent[0].text, /\$280 was due on Friday 1 March/);
      const saved = (await db.collection("invoices").doc("inv-1").get()).data();
      assert.equal(saved.remindersSent, 1);
      assert.equal(saved.lastReminderBy, "admin-1");
      assert.equal(saved.lastReminderAt.toDate().toISOString(), NOW.toISOString());
      assert.deepEqual(await audit(), ["invoice.remind"]);
    });

    it("says a family with no device and a failed email was not reminded, and leaves the invoice alone", async () => {
      await user("pia", { role: "parent", email: "pia@example.test" });
      await invoice("inv-1");
      sendEmail = fakeEmail({ fail: true });
      const out = await sendInvoiceRemindersImpl({ payload: { invoiceIds: ["inv-1"] }, actor, deps: deps() });
      assert.deepEqual(out.results, [{ invoiceId: "inv-1", push: false, email: false }]);
      assert.equal(out.missed, 1);
      assert.equal((await db.collection("invoices").doc("inv-1").get()).data().remindersSent, undefined);
      assert.deepEqual(await audit(), []);
    });

    it("does not remind about a paid or missing invoice", async () => {
      await user("pia", { role: "parent", email: "pia@example.test" });
      await device("pia");
      await invoice("inv-paid", { status: "paid" });
      const out = await sendInvoiceRemindersImpl({ payload: { invoiceIds: ["inv-paid", "inv-gone"] }, actor, deps: deps() });
      assert.deepEqual(out.results.map((r) => r.skipped), ["not-owing", "not-found"]);
      assert.equal(messaging.sent.length, 0);
      assert.equal(sendEmail.sent.length, 0);
    });

    it("words an invoice that is not yet due as a reminder", async () => {
      await user("pia", { role: "parent", email: "pia@example.test" });
      await device("pia");
      await invoice("inv-1", { dueDate: Timestamp.fromDate(new Date("2030-03-20T00:00:00Z")) });
      await sendInvoiceRemindersImpl({ payload: { invoiceIds: ["inv-1"] }, actor, deps: deps() });
      assert.equal(messaging.sent[0].notification.title, "Invoice reminder");
      assert.match(messaging.sent[0].notification.body, /is due on Wednesday 20 March/);
    });
  });

  describe("tutor feedback reminders", () => {
    it("sends each tutor one message naming their students, and stamps only the students whose tutor was reached", async () => {
      await user("tina", { role: "tutor" });
      await user("omar", { role: "tutor" });
      await device("tina");
      await student("ava", { firstName: "Ava" });
      await student("ben", { firstName: "Ben" });
      await student("cal", { firstName: "Cal" });
      await klass("c1", { enrolledStudents: ["ava", "ben"], tutors: ["tina"] });
      await klass("c2", { enrolledStudents: ["cal"], tutors: ["omar"] });
      const out = await nudgeTutorFeedbackImpl({ payload: { studentIds: ["ava", "ben", "cal", "gone"] }, actor, deps: deps() });
      assert.equal(messaging.sent.length, 1);
      assert.match(messaging.sent[0].notification.body, /^Ava and Ben have had no feedback/);
      assert.deepEqual(out.results, [
        { studentId: "ava", found: true, reminded: true },
        { studentId: "ben", found: true, reminded: true },
        { studentId: "cal", found: true, reminded: false },
        { studentId: "gone", found: false, reminded: false },
      ]);
      assert.equal(out.tutorsReminded, 1);
      assert.ok((await db.collection("students").doc("ava").get()).data().feedbackNudgedAt);
      assert.equal((await db.collection("students").doc("cal").get()).data().feedbackNudgedAt, undefined);
    });
  });

  describe("an admin adds a student to a waitlist", () => {
    beforeEach(async () => {
      await user("pia", { role: "parent" });
      await device("pia");
      await student("ava", { firstName: "Ava", parents: ["pia"], primaryParentId: "pia" });
      await klass("c1", { waitlistCounter: 2, waitlistCount: 1 });
    });

    it("writes the same entry a parent would, takes the next position and tells the parent", async () => {
      const out = await adminJoinWaitlistImpl({
        payload: { classId: "c1", studentId: "ava", reason: "class_full", fromClassId: "c0", note: "Wants Tuesdays" },
        actor, deps: deps(),
      });
      assert.deepEqual(out, { entryId: "c1_ava", joined: true, position: 3, parentTold: true });
      const entry = (await db.collection("waitlistEntries").doc("c1_ava").get()).data();
      assert.equal(entry.parentId, "pia");
      assert.equal(entry.status, "active");
      assert.equal(entry.position, 3);
      assert.equal(entry.fromClassId, "c0");
      assert.equal(entry.note, "Wants Tuesdays");
      assert.equal(entry.addedByAdmin, "admin-1");
      assert.equal(entry.notificationAction, undefined);
      const cls = (await db.collection("classes").doc("c1").get()).data();
      assert.equal(cls.waitlistCounter, 3);
      assert.equal(cls.waitlistCount, 2);
      assert.match(messaging.sent[0].notification.body, /^Ava is on the waitlist for Year 9 Maths, Tuesday 4:00pm/);
      assert.deepEqual(await audit(), ["waitlist.add"]);
    });

    it("does nothing the second time", async () => {
      const payload = { classId: "c1", studentId: "ava", reason: "class_full" };
      await adminJoinWaitlistImpl({ payload, actor, deps: deps() });
      const again = await adminJoinWaitlistImpl({ payload, actor, deps: deps() });
      assert.deepEqual(again, { entryId: "c1_ava", joined: false, parentTold: false });
      assert.equal((await db.collection("classes").doc("c1").get()).data().waitlistCount, 2);
      assert.equal(messaging.sent.length, 1);
    });

    it("refuses a student already in the class, and one with no parent", async () => {
      await klass("c2", { enrolledStudents: ["ava"] });
      await assert.rejects(
        adminJoinWaitlistImpl({ payload: { classId: "c2", studentId: "ava", reason: "class_full" }, actor, deps: deps() }),
        /already in that class/
      );
      await student("solo", { parents: [] });
      await assert.rejects(
        adminJoinWaitlistImpl({ payload: { classId: "c1", studentId: "solo", reason: "class_full" }, actor, deps: deps() }),
        /no parent account/
      );
    });
  });

  describe("pay weeks", () => {
    const payload = {
      weekStart: "2030-03-11", paid: true, total: 190,
      lines: [
        { staffId: "tina", name: "Tina", role: "Head Tutor", hours: 2, rate: 70, amount: 140 },
        { staffId: "omar", name: "Omar", role: "Tutor", hours: 1, rate: 50, amount: 50 },
      ],
    };

    it("keeps the week as it stood when it was paid, and keeps the first record if paid twice", async () => {
      const first = await markPayWeekPaidImpl({ payload, actor, deps: deps() });
      assert.deepEqual(first, { weekStart: "2030-03-11", paid: true, changed: true });
      const again = await markPayWeekPaidImpl({ payload: { ...payload, total: 0, lines: [] }, actor, deps: deps() });
      assert.equal(again.changed, false);
      const saved = (await db.collection("payWeeks").doc("2030-03-11").get()).data();
      assert.equal(saved.total, 190);
      assert.equal(saved.lines.length, 2);
      assert.equal(saved.paidBy, "admin-1");
      assert.deepEqual(await audit(), ["pay.week_paid"]);
    });

    it("can be undone", async () => {
      await markPayWeekPaidImpl({ payload, actor, deps: deps() });
      const out = await markPayWeekPaidImpl({ payload: { weekStart: "2030-03-11", paid: false, lines: [], total: 0 }, actor, deps: deps() });
      assert.equal(out.changed, true);
      assert.equal((await db.collection("payWeeks").doc("2030-03-11").get()).exists, false);
      assert.deepEqual(await audit(), ["pay.week_paid", "pay.week_unpaid"]);
    });
  });

  describe("session notices", () => {
    beforeEach(async () => {
      await user("pia", { role: "parent", email: "pia@example.test", firstName: "Pia" });
      await user("quin", { role: "parent", email: "", firstName: "Quin" });
      await user("tina", { role: "tutor", firstName: "Tina" });
      await user("omar", { role: "tutor", firstName: "Omar" });
      await device("pia");
      await device("tina");
      await student("ava", { parents: ["pia"], primaryParentId: "pia" });
      await student("ben", { parents: ["pia"] });
      await student("cal", { parents: ["quin"] });
      await klass("c1", { enrolledStudents: ["ava", "ben", "cal"], tutors: ["tina", "omar"] });
      await db.collection("classes").doc("c1").collection("attendance").doc("w3").set({
        attendance: ["ava", "ben", "cal"], tutors: ["tina", "omar"], cancelled: true,
        date: Timestamp.fromDate(new Date("2030-03-12T05:00:00Z")),
      });
    });

    it("tells each family once and each tutor, and names who it could not reach", async () => {
      const out = await notifySessionChangeImpl({
        payload: { classId: "c1", attendanceId: "w3", kind: "cancelled", tokenGiven: true },
        actor, deps: deps(),
      });
      assert.deepEqual(out.families, [
        { uid: "pia", name: "Pia Test", push: true, email: true },
        { uid: "quin", name: "Quin Test", push: false, email: false },
      ]);
      assert.deepEqual(out.tutors, [
        { uid: "omar", name: "Omar Test", push: false },
        { uid: "tina", name: "Tina Test", push: true },
      ]);
      assert.deepEqual(out.missed, ["Quin Test", "Omar Test"]);
      assert.equal(messaging.sent.length, 2);
      const toFamily = messaging.sent.find((m) => m.tokens[0] === "token-pia");
      assert.equal(toFamily.notification.body, "Year 9 Maths, Tuesday 4:00pm on Tuesday 12 March is cancelled. A lesson token has been added to your account.");
      assert.equal(toFamily.data.type, "cancellation");
      assert.equal(sendEmail.sent.length, 1);
      assert.match(sendEmail.sent[0].subject, /^Class cancelled: Year 9 Maths/);
      assert.deepEqual(await audit(), ["attendance.cancel_notice"]);
    });

    it("does not promise a token that was not given", async () => {
      await notifySessionChangeImpl({ payload: { classId: "c1", attendanceId: "w3", kind: "cancelled", tokenGiven: false }, actor, deps: deps() });
      assert.doesNotMatch(messaging.sent[0].notification.body, /token/);
      assert.doesNotMatch(sendEmail.sent[0].text, /token/);
    });

    it("refuses to say a session is cancelled when it is on, or on when it is cancelled", async () => {
      await assert.rejects(
        notifySessionChangeImpl({ payload: { classId: "c1", attendanceId: "w3", kind: "restored", tokenGiven: false }, actor, deps: deps() }),
        /still cancelled/
      );
      await db.collection("classes").doc("c1").collection("attendance").doc("w3").update({ cancelled: false });
      await assert.rejects(
        notifySessionChangeImpl({ payload: { classId: "c1", attendanceId: "w3", kind: "cancelled", tokenGiven: false }, actor, deps: deps() }),
        /not cancelled/
      );
      const out = await notifySessionChangeImpl({ payload: { classId: "c1", attendanceId: "w3", kind: "restored", tokenGiven: false }, actor, deps: deps() });
      assert.equal(out.families[0].push, true);
      assert.match(messaging.sent[0].notification.title, /back on/);
    });

    it("tells both tutors about a cover, and says which one it missed", async () => {
      const out = await notifyShiftCoverImpl({ payload: { awayUid: "omar", coverUid: "tina", day: "Tuesday" }, actor, deps: deps() });
      assert.deepEqual(out, { coverTold: true, awayTold: false });
      assert.equal(messaging.sent[0].notification.body, "You are covering Omar's shifts on Tuesday. Check your classes in the app.");
    });
  });

  describe("token reminders", () => {
    it("reminds only parents who still hold a token and have a device", async () => {
      await user("pia", { role: "parent", lessonTokens: 2, lessonTokensYear: 2030 });
      await user("quin", { role: "parent", lessonTokens: 0 });
      await user("rae", { role: "parent", lessonTokens: 1, lessonTokensYear: 2030 });
      await user("expired", { role: "parent", lessonTokens: 3, lessonTokensYear: 2029 });
      await device("expired");
      await device("pia");
      await device("quin");
      const out = await remindTokenHoldersImpl({ payload: { parentIds: ["pia", "quin", "rae", "expired"] }, actor, deps: deps() });
      assert.deepEqual(out.results, [
        { uid: "pia", reminded: true },
        { uid: "quin", reminded: false, skipped: "no-tokens" },
        { uid: "rae", reminded: false },
        { uid: "expired", reminded: false, skipped: "no-tokens" },
      ]);
      assert.equal(out.reminded, 1);
      assert.equal(messaging.sent[0].notification.title, "You have 2 lesson tokens");
    });
  });
});

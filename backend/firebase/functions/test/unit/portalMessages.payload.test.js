"use strict";

// AWP-35. What the portal's send-and-record functions accept.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { validateInvoiceReminders } = require("../../src/portal/invoiceReminders");
const { validateFeedbackNudge } = require("../../src/portal/tutorFeedbackNudge");
const { validateAdminJoinWaitlist } = require("../../src/portal/adminJoinWaitlist");
const { validatePayWeek } = require("../../src/portal/payWeeks");
const { validateSessionChange, validateShiftCover } = require("../../src/portal/sessionNotices");
const { validateTokenReminders } = require("../../src/portal/tokenReminders");
const { plainEmail, classText, clockText, money } = require("../../src/portal/reach");

describe("portal payloads", () => {
  it("takes a list of ids, once each, and not an empty or oversized one", () => {
    assert.deepEqual(validateInvoiceReminders({ invoiceIds: ["a", "b"] }), { invoiceIds: ["a", "b"] });
    assert.throws(() => validateInvoiceReminders({ invoiceIds: [] }), /at least 1/);
    assert.throws(() => validateInvoiceReminders({ invoiceIds: ["a", "a"] }), /duplicates/);
    assert.throws(() => validateInvoiceReminders({ invoiceIds: Array.from({ length: 61 }, (_, i) => `i${i}`) }), /at most 60/);
    assert.throws(() => validateFeedbackNudge({}), /must be an array/);
    assert.throws(() => validateTokenReminders({ parentIds: [7] }), /parentIds\[0\]/);
  });

  it("defaults a waitlist reason to a full class and refuses one it does not know", () => {
    assert.equal(validateAdminJoinWaitlist({ classId: "c", studentId: "s" }).reason, "class_full");
    assert.equal(validateAdminJoinWaitlist({ classId: "c", studentId: "s", reason: "classNotOpen" }).reason, "class_not_open");
    assert.throws(() => validateAdminJoinWaitlist({ classId: "c", studentId: "s", reason: "bored" }), /class_full or class_not_open/);
    assert.throws(() => validateAdminJoinWaitlist({ studentId: "s" }), /classId/);
  });

  it("only takes a pay week that starts on a Monday and adds up", () => {
    const line = { staffId: "t", name: "Tina", role: "Tutor", hours: 1.5, rate: 50, amount: 75 };
    assert.equal(validatePayWeek({ weekStart: "2030-03-11", lines: [line], total: 75 }).paid, true);
    assert.throws(() => validatePayWeek({ weekStart: "2030-03-12", lines: [line], total: 75 }), /Monday/);
    assert.throws(() => validatePayWeek({ weekStart: "2030-03-11", lines: [{ ...line, amount: 80 }], total: 80 }), /hours times their rate/);
    assert.throws(() => validatePayWeek({ weekStart: "2030-03-11", lines: [line], total: 70 }), /sum of the lines/);
    assert.throws(() => validatePayWeek({ weekStart: "2030-03-11", lines: [line, line], total: 150 }), /each person once/);
    assert.deepEqual(validatePayWeek({ weekStart: "2030-03-11", paid: false }), { weekStart: "2030-03-11", paid: false, lines: [], total: 0 });
  });

  it("needs to know which session and what happened to it", () => {
    assert.deepEqual(validateSessionChange({ classId: "c", attendanceId: "w", kind: "cancelled" }), { classId: "c", attendanceId: "w", kind: "cancelled", tokenGiven: false });
    assert.throws(() => validateSessionChange({ classId: "c", attendanceId: "w", kind: "moved" }), /kind/);
    assert.throws(() => validateShiftCover({ awayUid: "a", coverUid: "b" }), /day/);
  });
});

describe("portal wording", () => {
  it("writes an email as plain paragraphs with nothing a name could inject", () => {
    const mail = plainEmail({ to: "p@example.test", subject: "Hello", greeting: "Hi <b>Pia</b>,", paragraphs: ["One & two."] });
    assert.equal(mail.text, "Hi <b>Pia</b>,\n\nOne & two.\n\nTenacity Tutoring");
    assert.match(mail.html, /Hi &lt;b&gt;Pia&lt;\/b&gt;,/);
    assert.match(mail.html, /One &amp; two\./);
    assert.equal(mail.from.email, "no-reply@tenacitytutoring.com");
  });

  it("names a class, a time and an amount the way the portal does", () => {
    assert.equal(classText({ type: "Year 9 Maths", day: "Tuesday", startTime: "16:00" }), "Year 9 Maths, Tuesday 4:00pm");
    assert.equal(classText(null), "your class");
    assert.equal(clockText("09:30"), "9:30am");
    assert.equal(clockText("12:00"), "12:00pm");
    assert.equal(money(280), "$280");
    assert.equal(money(62.5), "$62.50");
  });
});

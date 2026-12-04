"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
  ADMIN_ACTIONS,
  assertMayRecord,
  compactValue,
  validateAuditPayload,
} = require("../../src/audit/recordAuditEvent");

describe("recordAuditEvent portal actions", () => {
  it("accepts what an admin changes from the portal", () => {
    const payload = validateAuditPayload({
      action: "staff.time_off_add",
      targetType: "user",
      targetId: "tutor-1",
      targetName: "Tessa",
      payloadSummary: { day: "Monday 4 March" },
    });
    assert.equal(payload.action, "staff.time_off_add");
    assert.equal(validateAuditPayload({ action: "enrolment.note", targetType: "enrolment", targetId: "e1" }).targetType, "enrolment");
  });

  it("lets only an admin record a portal action", () => {
    for (const action of ADMIN_ACTIONS) {
      assert.doesNotThrow(() => assertMayRecord(action, { uid: "a", role: "admin" }));
      assert.throws(() => assertMayRecord(action, { uid: "p", role: "parent" }), /Only an admin/);
      assert.throws(() => assertMayRecord(action, { uid: "t", role: null }), /Only an admin/);
    }
  });

  it("still lets anyone signed in record what the app records", () => {
    assert.doesNotThrow(() => assertMayRecord("attendance.mark", { uid: "t", role: "tutor" }));
    assert.doesNotThrow(() => assertMayRecord("class.book_one_off", { uid: "p", role: "parent" }));
  });
});

describe("recordAuditEvent payload validation", () => {
  it("accepts allowlisted app audit events", () => {
    const payload = validateAuditPayload({
      action: "attendance.mark",
      targetType: "attendance",
      targetId: "att-1",
      targetName: "Maths · Monday · 4:00 PM",
      payloadSummary: { addedStudentIds: ["s1"] },
      requestId: "req-1",
    });

    assert.equal(payload.action, "attendance.mark");
    assert.equal(payload.targetType, "attendance");
    assert.deepEqual(payload.payloadSummary, { addedStudentIds: ["s1"] });
    assert.equal(payload.requestId, "req-1");
  });

  it("accepts announcement management events", () => {
    for (const action of [
      "announcement.update",
      "announcement.archive",
      "announcement.restore",
    ]) {
      const payload = validateAuditPayload({
        action,
        targetType: "announcement",
        targetId: "announcement-1",
      });
      assert.equal(payload.action, action);
    }
  });

  it("rejects unknown actions and targets", () => {
    assert.throws(
      () => validateAuditPayload({ action: "chat.message.send", targetType: "chat", targetId: "c1" }),
      /Unsupported audit action/
    );
    assert.throws(
      () => validateAuditPayload({ action: "attendance.mark", targetType: "chat", targetId: "c1" }),
      /Unsupported audit target type/
    );
  });

  it("keeps nested values compact", () => {
    const compacted = compactValue({
      text: "x".repeat(700),
      list: Array.from({ length: 50 }, (_, i) => i),
    });

    assert.equal(compacted.text.length, 500);
    assert.equal(compacted.list.length, 40);
  });
});

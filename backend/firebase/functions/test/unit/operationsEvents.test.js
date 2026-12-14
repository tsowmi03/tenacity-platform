"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { EVENTS, eventFromAuditEntry, eventUuid } = require("../../src/analytics/businessEvents");
const {
  attendanceEvents,
  invoiceCreated,
  invoiceOverdue,
  invoiceSent,
  invoiceSentByBackfill,
  notificationSent,
  waitlistEvents,
} = require("../../src/analytics/operationsEvents");
const {
  alongside,
  attendanceAnalytics,
  captureInvoiceSent,
  captureInvoicesOverdue,
  invoiceCreatedAnalytics,
  waitlistAnalytics,
} = require("../../src/analytics/operationsAnalytics");
const { sendToPostHog } = require("../../src/analytics/serverAnalytics");
const { auditLogEventImpl } = require("../../src/analytics/triggers");

const WHEN = new Date("2026-12-01T05:00:00Z");
const SESSION = new Date("2026-11-30T06:00:00Z");
const ts = (date) => ({ toDate: () => date });
const snap = (data) => ({ data: () => data });

// Personal details seeded into the source records. None may reach PostHog.
const PERSONAL = ["Avery", "Nguyen", "avery@example.com", "0400111222", "Bring your calculator"];

function assertNoPersonalData(events) {
  const sent = JSON.stringify(events);
  for (const value of PERSONAL) {
    assert.equal(sent.includes(value), false, `"${value}" must not be sent`);
  }
}

function fakeDb(students = {}) {
  const reads = [];
  return {
    reads,
    collection: () => ({
      doc: (id) => ({
        async get() {
          reads.push(id);
          return { exists: id in students, data: () => students[id] };
        },
      }),
    }),
  };
}

/** A `send` that records what it was given, like sendToPostHog would send. */
function recorder() {
  const batches = [];
  const send = async (batch) => {
    batches.push(batch);
    return { events: batch.events.length, people: 0 };
  };
  return { batches, send, events: () => batches.flatMap((b) => b.events) };
}

const silent = { warn() {}, info() {} };

describe("attendanceEvents", () => {
  const roll = (extra = {}) => ({
    date: ts(SESSION),
    termId: "2026_T4",
    weekNum: 8,
    attendance: ["s1", "s2"],
    studentNames: { s1: "Avery Nguyen" },
    ...extra,
  });
  const write = (before, after) =>
    attendanceEvents({ classId: "c1", attendanceId: "2026_T4_W8", before, after, eventTime: WHEN.toISOString() });

  it("records each new roll mark as attended or absent, dated at the session", () => {
    const drafts = write(roll(), roll({ marks: { s1: "here", s2: "away" } }));
    assert.deepEqual(drafts, [
      {
        event: "attendance_marked",
        studentId: "s1",
        timestamp: SESSION,
        uuid: eventUuid("attendance_marked:c1:2026_T4_W8:s1"),
        properties: {
          class_id: "c1",
          attendance_id: "2026_T4_W8",
          term_id: "2026_T4",
          week: 8,
          status: "attended",
          student_id: "s1",
          corrected: false,
        },
      },
      {
        event: "attendance_marked",
        studentId: "s2",
        timestamp: SESSION,
        uuid: eventUuid("attendance_marked:c1:2026_T4_W8:s2"),
        properties: {
          class_id: "c1",
          attendance_id: "2026_T4_W8",
          term_id: "2026_T4",
          week: 8,
          status: "absent",
          student_id: "s2",
          corrected: false,
        },
      },
    ]);
    assertNoPersonalData(drafts);
  });

  it("only reports marks that changed, and a correction replaces the first event", () => {
    const first = write(roll(), roll({ marks: { s1: "here" } }));
    const second = write(roll({ marks: { s1: "here" } }), roll({ marks: { s1: "here", s2: "here" } }));
    assert.deepEqual(second.map((d) => d.studentId), ["s2"]);

    const corrected = write(roll({ marks: { s1: "here" } }), roll({ marks: { s1: "away" } }));
    assert.equal(corrected.length, 1);
    assert.equal(corrected[0].properties.status, "absent");
    assert.equal(corrected[0].properties.corrected, true);
    // Same UUID and timestamp: PostHog keeps one event for the session.
    assert.equal(corrected[0].uuid, first[0].uuid);
    assert.equal(corrected[0].timestamp.getTime(), first[0].timestamp.getTime());
  });

  it("ignores writes that touch no mark, and marks it doesn't recognise", () => {
    assert.deepEqual(write(roll(), roll({ attendance: ["s1"] })), []);
    assert.deepEqual(write(roll(), roll({ marks: { s1: "late", s2: "constructor" } })), []);
    assert.deepEqual(write(roll(), null), []);
  });

  it("reads the week from either field name", () => {
    const [draft] = write(roll(), roll({ weekNum: undefined, weekNumber: 3, marks: { s1: "here" } }));
    assert.equal(draft.properties.week, 3);
  });

  it("records a cancelled session once per student on the roll", () => {
    const drafts = write(roll(), roll({ cancelled: true }));
    assert.deepEqual(drafts.map((d) => [d.event, d.studentId]), [
      ["session_cancelled", "s1"],
      ["session_cancelled", "s2"],
    ]);
    assert.deepEqual(drafts[0].properties, {
      class_id: "c1",
      attendance_id: "2026_T4_W8",
      term_id: "2026_T4",
      week: 8,
      student_id: "s1",
      session_date: SESSION.toISOString(),
      students_on_roll: 2,
    });
    assert.equal(drafts[0].timestamp.getTime(), WHEN.getTime());
    assertNoPersonalData(drafts);
  });

  it("doesn't repeat a cancellation on later writes, or report a restore", () => {
    assert.deepEqual(write(roll({ cancelled: true }), roll({ cancelled: true })), []);
    assert.deepEqual(write(roll({ cancelled: true }), roll({ cancelled: false })), []);
  });
});

describe("waitlistEvents", () => {
  const entry = (extra = {}) => ({
    classId: "c1",
    studentId: "s1",
    parentId: "p1",
    status: "active",
    reason: "class_full",
    position: 3,
    createdAt: ts(new Date("2026-11-21T05:00:00Z")),
    offeredAt: null,
    offerExpiresAt: null,
    studentName: "Avery Nguyen",
    note: "Bring your calculator",
    ...extra,
  });
  const write = (before, after, eventId = "evt-1") =>
    waitlistEvents({ entryId: "c1_s1", before, after, eventId, eventTime: WHEN.toISOString() });

  it("records a new entry as a booking the class couldn't take", () => {
    const events = write(null, entry());
    assert.deepEqual(events, [
      {
        event: "booking_blocked",
        distinctId: "p1",
        timestamp: WHEN,
        uuid: eventUuid("booking_blocked:c1_s1:evt-1"),
        properties: {
          waitlist_entry_id: "c1_s1",
          class_id: "c1",
          student_id: "s1",
          reason: "class_full",
          position: 3,
          previous_status: null,
          outcome: "waitlisted",
          rejoined: false,
        },
      },
    ]);
    assertNoPersonalData(events);
  });

  it("records a family rejoining after leaving the waitlist", () => {
    const [evt] = write(entry({ status: "cancelled" }), entry({ reason: "class_not_open" }));
    assert.equal(evt.event, EVENTS.BOOKING_BLOCKED);
    assert.equal(evt.properties.reason, "class_not_open");
    assert.equal(evt.properties.rejoined, true);
    assert.equal(evt.properties.previous_status, "cancelled");
  });

  it("records a place being offered, with when the offer runs out", () => {
    const expires = new Date("2026-12-03T05:00:00Z");
    const events = write(entry(), entry({ status: "offered", offerExpiresAt: ts(expires) }));
    assert.equal(events.length, 1);
    assert.equal(events[0].event, "waitlist_spot_offered");
    assert.equal(events[0].distinctId, "p1");
    assert.deepEqual(events[0].properties, {
      waitlist_entry_id: "c1_s1",
      class_id: "c1",
      student_id: "s1",
      reason: "class_full",
      position: 3,
      previous_status: "active",
      days_on_waitlist: 10,
      offer_expires_at: expires.toISOString(),
    });
    assertNoPersonalData(events);
  });

  it("records a place being taken, and whether it had been offered", () => {
    const [offered] = write(entry({ status: "offered" }), entry({ status: "promoted" }));
    assert.equal(offered.event, "waitlist_spot_taken");
    assert.equal(offered.properties.was_offered, true);
    assert.equal(offered.properties.previous_status, "offered");
    const [direct] = write(entry(), entry({ status: "promoted" }));
    assert.equal(direct.properties.was_offered, false);
  });

  it("records an offer marked expired", () => {
    const [evt] = write(entry({ status: "offered" }), entry({ status: "expired" }));
    assert.equal(evt.event, "waitlist_offer_expired");
    assert.equal(evt.properties.previous_status, "offered");
    assert.equal(evt.properties.days_on_waitlist, 10);
  });

  it("ignores other statuses and writes that don't change the status", () => {
    assert.deepEqual(write(entry(), entry({ position: 2 })), []);
    assert.deepEqual(write(entry({ status: "offered" }), entry({ status: "accepted" })), []);
    assert.deepEqual(write(entry(), entry({ status: "cancelled" })), []);
    // An offer withdrawn puts the entry back to active; nobody asked again.
    assert.deepEqual(write(entry({ status: "offered" }), entry()), []);
    assert.deepEqual(write(entry(), entry({ status: "constructor" })), []);
    assert.deepEqual(write(null, entry({ parentId: "" })), []);
  });

  it("gives a redelivered write the same event, and a later one a new event", () => {
    const again = write(entry(), entry({ status: "offered" }));
    assert.equal(write(entry(), entry({ status: "offered" }))[0].uuid, again[0].uuid);
    assert.notEqual(write(entry(), entry({ status: "offered" }), "evt-2")[0].uuid, again[0].uuid);
  });
});

describe("notificationSent", () => {
  const row = (extra = {}) => ({
    recipientId: "p1",
    recipientRole: "parent",
    type: "invoice_reminder",
    title: "Invoice overdue for Avery",
    body: "Bring your calculator",
    data: { type: "invoice_reminder", invoiceId: "i1", studentName: "Avery Nguyen" },
    source: "schedule:invoiceReminderScheduler",
    eventId: "invoiceReminder:i1:2026-12-01",
    createdAt: ts(WHEN),
    delivery: { tokenCount: 2, successCount: 1, failureCount: 1 },
    ...extra,
  });

  it("records who was pushed what kind of notification, and never its wording", () => {
    const evt = notificationSent({ notificationId: "n1", notification: row() });
    assert.deepEqual(evt, {
      event: "notification_sent",
      distinctId: "p1",
      timestamp: WHEN,
      uuid: eventUuid("notification_sent:n1"),
      properties: {
        notification_id: "n1",
        type: "invoice_reminder",
        recipient_role: "parent",
        sent_from: "schedule:invoiceReminderScheduler",
        device_count: 2,
        delivered_count: 1,
        failed_count: 1,
        delivered: true,
      },
    });
    assertNoPersonalData(evt);
  });

  it("says when no device took the push", () => {
    const evt = notificationSent({
      notificationId: "n1",
      notification: row({ delivery: { tokenCount: 1, successCount: 0, failureCount: 1 } }),
    });
    assert.equal(evt.properties.delivered, false);
    const unknown = notificationSent({ notificationId: "n1", notification: row({ delivery: undefined }) });
    assert.equal(unknown.properties.delivered, null);
  });

  it("skips a row with nobody to attribute it to", () => {
    assert.equal(notificationSent({ notificationId: "n1", notification: row({ recipientId: null }) }), null);
    assert.equal(notificationSent({ notificationId: "n1", notification: undefined }), null);
  });
});

describe("invoice events", () => {
  const due = new Date("2026-11-30T13:00:00Z");
  const invoice = (extra = {}) => ({
    parentId: "p1",
    parentName: "Avery Nguyen",
    parentEmail: "avery@example.com",
    studentIds: ["s1", "s2"],
    amountDue: 240,
    lineItems: [{ description: "Avery Nguyen, Maths", lineTotal: 240 }],
    status: "unpaid",
    dueDate: ts(due),
    createdAt: ts(WHEN),
    createdByAdminId: "a1",
    invoiceNumber: 1042,
    adminNotes: "Bring your calculator",
    ...extra,
  });
  const facts = {
    invoice_id: "i1",
    invoice_number: 1042,
    amount: 240,
    currency: "aud",
    student_count: 2,
    due_date: due.toISOString(),
  };

  it("records a new invoice against the family it bills", () => {
    const evt = invoiceCreated({ invoiceId: "i1", invoice: invoice() });
    assert.deepEqual(evt, {
      event: "invoice_created",
      distinctId: "p1",
      timestamp: WHEN,
      uuid: eventUuid("invoice_created:i1"),
      properties: { ...facts, status: "unpaid", line_item_count: 1, created_by: "admin" },
    });
    assertNoPersonalData(evt);
  });

  it("tells a one-off booking's paid invoice from one an admin raised", () => {
    const evt = invoiceCreated({
      invoiceId: "i2",
      invoice: invoice({ status: "paid", createdByAdminId: undefined, createdAt: undefined }),
      fallbackTime: WHEN.toISOString(),
    });
    assert.equal(evt.properties.status, "paid");
    assert.equal(evt.properties.created_by, "system");
    assert.equal(evt.timestamp.getTime(), WHEN.getTime());
    assert.equal(invoiceCreated({ invoiceId: "i3", invoice: invoice({ parentId: null }) }), null);
  });

  it("records an invoice emailed through Xero", () => {
    const evt = invoiceSent({ invoiceId: "i1", invoice: invoice(), sentAt: WHEN, sentBy: "invoice_created" });
    assert.deepEqual(evt, {
      event: "invoice_sent",
      distinctId: "p1",
      timestamp: WHEN,
      uuid: eventUuid("invoice_sent:i1:invoice_created"),
      properties: { ...facts, channel: "xero_email", sent_by: "invoice_created" },
    });
    assertNoPersonalData(evt);
  });

  it("records the recovery run's email once, when it stamps the invoice", () => {
    const emailed = invoice({ xeroBackfillEmailedAt: ts(WHEN) });
    const evt = invoiceSentByBackfill({ invoiceId: "i1", before: invoice(), after: emailed });
    assert.equal(evt.event, EVENTS.INVOICE_SENT);
    assert.equal(evt.properties.sent_by, "xero_backfill");
    assert.equal(evt.timestamp.getTime(), WHEN.getTime());
    assert.equal(invoiceSentByBackfill({ invoiceId: "i1", before: emailed, after: emailed }), null);
    assert.equal(invoiceSentByBackfill({ invoiceId: "i1", before: invoice(), after: invoice() }), null);
  });

  it("records an invoice going overdue, the same event if the day reruns", () => {
    const overdueOn = new Date("2026-12-01T13:00:00Z");
    const evt = invoiceOverdue({ invoiceId: "i1", invoice: invoice(), overdueOn });
    assert.deepEqual(evt, {
      event: "invoice_overdue",
      distinctId: "p1",
      timestamp: overdueOn,
      uuid: eventUuid(`invoice_overdue:i1:${due.toISOString()}`),
      properties: facts,
    });
    assertNoPersonalData(evt);
    assert.deepEqual(invoiceOverdue({ invoiceId: "i1", invoice: invoice(), overdueOn }), evt);
    assert.equal(invoiceOverdue({ invoiceId: "i1", invoice: invoice({ status: "paid" }), overdueOn }), null);
    assert.equal(invoiceOverdue({ invoiceId: "i1", invoice: invoice({ dueDate: null }), overdueOn }), null);
  });
});

describe("audit entries for deleted invoices and weekly updates", () => {
  const entry = (extra) => ({
    createdAt: ts(WHEN),
    actorUid: "a1",
    actorEmail: "avery@example.com",
    actorRole: "admin",
    ...extra,
  });

  it("maps the server's invoice delete to invoice_voided", () => {
    const draft = eventFromAuditEntry(
      entry({
        action: "invoice.delete",
        targetId: "i1",
        targetName: "Invoice 1042 for Avery Nguyen",
        before: {
          parentId: "p1",
          studentIds: ["s1"],
          status: "unpaid",
          amountDue: 240,
          invoiceNumber: 1042,
          xeroInvoiceId: "x1",
        },
        payloadSummary: { hardDeleted: true, warnings: ["Xero was not changed"] },
      }),
      "log1"
    );
    assert.equal(draft.event, "invoice_voided");
    assert.equal(draft.parentId, "p1");
    assert.equal(draft.uuid, eventUuid("audit:log1"));
    assert.deepEqual(draft.properties, {
      invoice_id: "i1",
      invoice_number: 1042,
      amount: 240,
      currency: "aud",
      status_before: "unpaid",
      student_count: 1,
      had_xero_invoice: true,
      by_role: "admin",
    });
    assertNoPersonalData(draft);
  });

  it("maps the app's invoice delete without passing on the parent's name", () => {
    const draft = eventFromAuditEntry(
      entry({
        action: "invoice.delete",
        targetId: "i1",
        payloadSummary: { parentId: "p1", parentName: "Avery Nguyen", amountDue: 120, status: "overdue" },
      }),
      "log2"
    );
    assert.equal(draft.parentId, "p1");
    assert.equal(draft.properties.amount, 120);
    assert.equal(draft.properties.status_before, "overdue");
    assert.equal(draft.properties.had_xero_invoice, false);
    assertNoPersonalData(draft);
    // The app sends nulls when it no longer holds the invoice: unknown, not $0.
    const unknown = eventFromAuditEntry(
      entry({ action: "invoice.delete", targetId: "i1", payloadSummary: { parentId: "p1", amountDue: null } }),
      "log2"
    );
    assert.equal(unknown.properties.amount, null);
  });

  it("maps a weekly update to one event with counts and no subject line", async () => {
    const blast = entry({
      action: "parentEmailBlast.send",
      targetId: "b1",
      targetName: "Bring your calculator",
      payloadSummary: {
        recipientCount: 80,
        successCount: 78,
        failureCount: 2,
        optedOutCount: 5,
        announcementIds: ["n1", "n2"],
        blockCount: 4,
      },
    });
    const draft = eventFromAuditEntry(blast, "log3");
    assert.equal(draft.event, "weekly_update_sent");
    assert.deepEqual(draft.properties, {
      blast_id: "b1",
      recipient_count: 80,
      success_count: 78,
      failure_count: 2,
      opted_out_count: 5,
      announcement_count: 2,
      block_count: 4,
      by_role: "admin",
    });
    assertNoPersonalData(draft);

    // Attributed to the admin who sent it: it belongs to no one family.
    const evt = await auditLogEventImpl({ entry: blast, logId: "log3", db: fakeDb() });
    assert.equal(evt.distinctId, "a1");
  });

  it("attributes a deleted invoice to its family", async () => {
    const evt = await auditLogEventImpl({
      entry: entry({ action: "invoice.delete", targetId: "i1", before: { parentId: "p1", amountDue: 1 } }),
      logId: "log4",
      db: fakeDb(),
    });
    assert.equal(evt.distinctId, "p1");
    const orphan = await auditLogEventImpl({
      entry: entry({ action: "invoice.delete", targetId: "i1", payloadSummary: {} }),
      logId: "log5",
      db: fakeDb(),
    });
    assert.equal(orphan, null);
  });
});

describe("operations analytics on existing triggers", () => {
  const attendanceWrite = (before, after) => ({
    id: "evt-1",
    time: WHEN.toISOString(),
    params: { classId: "c1", attendanceId: "2026_T4_W8" },
    data: { before: snap(before), after: snap(after) },
  });
  const roll = (extra = {}) => ({ date: ts(SESSION), termId: "2026_T4", weekNum: 8, attendance: ["s1", "s2", "s3"], ...extra });

  it("attributes each mark to the student's parent, reading each student once", async () => {
    const db = fakeDb({
      s1: { primaryParentId: "p1", firstName: "Avery", lastName: "Nguyen" },
      s2: { parents: ["p2"] },
    });
    const out = recorder();
    await attendanceAnalytics(
      attendanceWrite(roll(), roll({ cancelled: true, marks: { s1: "here", s2: "away", s3: "here" } })),
      { db, send: out.send, logger: silent }
    );
    assert.deepEqual(
      out.events().map((e) => [e.event, e.distinctId, e.properties.status || null]),
      [
        ["attendance_marked", "p1", "attended"],
        ["attendance_marked", "p2", "absent"],
        // s3 has no parent on file, so its events are dropped.
        ["session_cancelled", "p1", null],
        ["session_cancelled", "p2", null],
      ]
    );
    assert.deepEqual(db.reads, ["s1", "s2", "s3"]);
    assertNoPersonalData(out.batches);
  });

  it("sends nothing for an attendance write with no mark or cancellation", async () => {
    const db = fakeDb();
    const out = recorder();
    await attendanceAnalytics(attendanceWrite(roll(), roll({ attendance: ["s1"] })), { db, send: out.send, logger: silent });
    assert.equal(out.batches.length, 0);
    assert.equal(db.reads.length, 0);
  });

  it("sends waitlist events for a created entry and for an updated one", async () => {
    const entry = { classId: "c1", studentId: "s1", parentId: "p1", status: "active", reason: "class_full" };
    const out = recorder();
    const base = { id: "evt-1", time: WHEN.toISOString(), params: { waitlistEntryId: "c1_s1" } };
    await waitlistAnalytics({ ...base, data: snap(entry) }, { send: out.send, logger: silent });
    await waitlistAnalytics(
      { ...base, id: "evt-2", data: { before: snap(entry), after: snap({ ...entry, status: "offered" }) } },
      { send: out.send, logger: silent }
    );
    assert.deepEqual(out.events().map((e) => e.event), ["booking_blocked", "waitlist_spot_offered"]);
  });

  it("sends invoice_created, invoice_sent and one batch of invoice_overdue", async () => {
    const invoice = { parentId: "p1", amountDue: 50, status: "unpaid", createdAt: ts(WHEN), dueDate: ts(SESSION) };
    const out = recorder();
    const deps = { send: out.send, logger: silent };
    await invoiceCreatedAnalytics({ time: WHEN.toISOString(), params: { invoiceId: "i1" }, data: snap(invoice) }, deps);
    await captureInvoiceSent({ invoiceId: "i1", invoice, sentAt: WHEN }, deps);
    await captureInvoicesOverdue(
      [
        { invoiceId: "i1", invoice, overdueOn: WHEN },
        { invoiceId: "i2", invoice: { ...invoice, parentId: "p2" }, overdueOn: WHEN },
        { invoiceId: "i3", invoice: { ...invoice, status: "paid" }, overdueOn: WHEN },
      ],
      deps
    );
    assert.deepEqual(out.batches.map((b) => b.events.map((e) => e.event)), [
      ["invoice_created"],
      ["invoice_sent"],
      ["invoice_overdue", "invoice_overdue"],
    ]);
    await captureInvoicesOverdue([], deps);
    assert.equal(out.batches.length, 3);
  });

  it("never throws when the send fails, or when the event itself is malformed", async () => {
    const boom = async () => {
      throw new Error("posthog down");
    };
    const deps = { db: fakeDb({ s1: { primaryParentId: "p1" } }), send: boom, logger: silent };
    const invoice = { parentId: "p1", amountDue: 50, createdAt: ts(WHEN), dueDate: ts(SESSION) };
    await attendanceAnalytics(attendanceWrite(roll(), roll({ marks: { s1: "here" } })), deps);
    await waitlistAnalytics(
      { id: "e", time: WHEN.toISOString(), params: { waitlistEntryId: "w" }, data: snap({ parentId: "p1", status: "active" }) },
      deps
    );
    await invoiceCreatedAnalytics({ time: WHEN.toISOString(), params: { invoiceId: "i1" }, data: snap(invoice) }, deps);
    await captureInvoiceSent({ invoiceId: "i1", invoice }, deps);
    await captureInvoicesOverdue([{ invoiceId: "i1", invoice, overdueOn: WHEN }], deps);
    // No params, no data: the handler still resolves.
    await attendanceAnalytics({}, deps);
    await waitlistAnalytics({}, deps);
    await invoiceCreatedAnalytics({}, deps);
    await captureInvoicesOverdue(null, deps);
  });

  it("survives a PostHog client that throws on every event", async () => {
    const client = {
      capture() {
        throw new Error("boom");
      },
      async shutdown() {
        throw new Error("flush failed");
      },
    };
    const send = (batch, options) => sendToPostHog(batch, { ...options, createClient: () => client });
    const deps = { db: fakeDb({ s1: { primaryParentId: "p1" } }), send, logger: silent };
    const invoice = { parentId: "p1", amountDue: 50, createdAt: ts(WHEN), dueDate: ts(SESSION) };
    await attendanceAnalytics(attendanceWrite(roll(), roll({ cancelled: true, marks: { s1: "away" } })), deps);
    await waitlistAnalytics(
      {
        id: "e",
        time: WHEN.toISOString(),
        params: { waitlistEntryId: "w" },
        data: { before: snap({ parentId: "p1", status: "offered" }), after: snap({ parentId: "p1", status: "promoted" }) },
      },
      deps
    );
    await invoiceCreatedAnalytics({ time: WHEN.toISOString(), params: { invoiceId: "i1" }, data: snap(invoice) }, deps);
    await captureInvoiceSent({ invoiceId: "i1", invoice }, deps);
    await captureInvoicesOverdue([{ invoiceId: "i1", invoice, overdueOn: WHEN }], deps);
    const result = await sendToPostHog(
      { events: [notificationSent({ notificationId: "n1", notification: { recipientId: "p1", createdAt: ts(WHEN) } })] },
      { createClient: () => client, logger: silent }
    );
    assert.equal(result.events, 0);
  });
});

describe("alongside", () => {
  it("returns the trigger's own result and runs the analytics with the same event", async () => {
    const seen = [];
    const handler = alongside(
      async (event) => `done ${event.id}`,
      async (event) => seen.push(event.id),
      { logger: silent }
    );
    assert.equal(await handler({ id: "e1" }), "done e1");
    assert.deepEqual(seen, ["e1"]);
  });

  it("doesn't make the trigger's work wait for a slow PostHog", async () => {
    const order = [];
    let release;
    const slow = new Promise((resolve) => {
      release = resolve;
    });
    const handler = alongside(
      async () => {
        order.push("work done");
        release();
      },
      async () => {
        await slow;
        order.push("analytics done");
      },
      { logger: silent }
    );
    await handler({});
    assert.deepEqual(order, ["work done", "analytics done"]);
  });

  it("swallows an analytics failure, and still lets the trigger's own error through", async () => {
    const warnings = [];
    const logger = { warn: (message) => warnings.push(message) };
    const failing = () => {
      throw new Error("analytics bug");
    };
    assert.equal(await alongside(async () => "ok", failing, { logger })({}), "ok");
    assert.equal(warnings.length, 1);
    await assert.rejects(
      alongside(async () => {
        throw new Error("real failure");
      }, failing, { logger })({}),
      /real failure/
    );
  });
});

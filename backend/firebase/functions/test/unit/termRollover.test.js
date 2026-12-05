"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { DateTime } = require("luxon");

const { planTermRollover, rolloverTermsImpl } = require("../../src/terms/termRollover");

const syd = (iso) => DateTime.fromISO(iso, { zone: "Australia/Sydney" }).toJSDate();
const term = (id, status, start, end) => ({
  id,
  status,
  year: id.slice(0, 4),
  termNum: Number(id.slice(-1)),
  weeksNum: 2,
  startDate: syd(`${start}T00:00`),
  endDate: syd(`${end}T23:59:59.999`),
});

const calendar2026 = (t4Status) => [
  term("2026_T3", "inactive", "2026-07-20", "2026-09-25"),
  term("2026_T4", t4Status, "2026-10-12", "2026-12-04"),
];
const calendar2027 = () => [
  term("2027_T2", "upcoming", "2027-05-03", "2027-07-02"),
  term("2027_T1", "upcoming", "2027-02-01", "2027-04-09"),
];

describe("planTermRollover", () => {
  it("closes the term that ended yesterday and activates the next one", () => {
    const plan = planTermRollover(
      [...calendar2026("active"), ...calendar2027()],
      syd("2026-12-05T00:05")
    );
    assert.deepEqual(plan.close, ["2026_T4"]);
    assert.equal(plan.activate, "2027_T1");
  });

  it("activates a term added after the previous term already closed", () => {
    // 5 Dec 2026: 2026_T4 was closed that morning, 2027 added in the afternoon.
    const plan = planTermRollover(
      [...calendar2026("inactive"), ...calendar2027()],
      syd("2026-12-06T00:05")
    );
    assert.deepEqual(plan.close, []);
    assert.equal(plan.activate, "2027_T1");
  });

  it("does nothing while a term is running", () => {
    const plan = planTermRollover(
      [...calendar2026("active"), ...calendar2027()],
      syd("2026-11-20T00:05")
    );
    assert.deepEqual(plan, { close: [], activate: null, alreadyActive: ["2026_T4"] });
  });

  it("keeps a term open on its last day", () => {
    const plan = planTermRollover(calendar2026("active"), syd("2026-12-04T00:05"));
    assert.deepEqual(plan.close, []);
    assert.equal(plan.activate, null);
  });

  it("closes the term and activates nothing when no later term exists", () => {
    const plan = planTermRollover(calendar2026("active"), syd("2026-12-05T00:05"));
    assert.deepEqual(plan.close, ["2026_T4"]);
    assert.equal(plan.activate, null);
  });

  it("catches up on a term a missed run left active", () => {
    const plan = planTermRollover(
      [...calendar2026("active"), ...calendar2027()],
      syd("2026-12-09T00:05")
    );
    assert.deepEqual(plan.close, ["2026_T4"]);
    assert.equal(plan.activate, "2027_T1");
  });

  it("never picks a closed term, even one with future dates", () => {
    const terms = [
      term("2027_T1", "completed", "2027-02-01", "2027-04-09"),
      term("2027_T2", "upcoming", "2027-05-03", "2027-07-02"),
    ];
    const plan = planTermRollover(terms, syd("2026-12-06T00:05"));
    assert.equal(plan.activate, "2027_T2");
  });

  it("accepts Firestore Timestamps", () => {
    const ts = (d) => ({ toDate: () => d });
    const terms = calendar2027().map((t) => ({ ...t, startDate: ts(t.startDate), endDate: ts(t.endDate) }));
    assert.equal(planTermRollover(terms, syd("2026-12-06T00:05")).activate, "2027_T1");
  });
});

// Just enough Firestore for the rollover: collection/doc reads, update, batch set.
function fakeDb(seed) {
  const store = new Map(Object.entries(seed));
  const ref = (path) => ({
    id: path.split("/").pop(),
    path,
    get: async () => ({ id: path.split("/").pop(), exists: store.has(path), data: () => store.get(path) }),
    update: async (patch) => {
      if (!store.has(path)) throw new Error(`No document ${path}`);
      store.set(path, { ...store.get(path), ...patch });
    },
    collection: (name) => col(`${path}/${name}`),
  });
  const col = (path) => ({
    doc: (id) => ref(`${path}/${id}`),
    get: async () => ({
      docs: [...store.keys()]
        .filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes("/"))
        .map((k) => ({ id: k.split("/").pop(), ref: ref(k), data: () => store.get(k) })),
    }),
  });
  return {
    store,
    collection: col,
    batch: () => {
      const ops = [];
      return { set: (r, doc) => ops.push([r.path, doc]), commit: async () => ops.forEach(([p, d]) => store.set(p, d)) };
    },
  };
}

describe("rolloverTermsImpl", () => {
  it("activates the late-added term and fills in only missing attendance", async () => {
    const existing = { termId: "2027_T1", weekNum: 1, attendance: ["kept"], updatedBy: "admin" };
    const db = fakeDb({
      "terms/2026_T4": term("2026_T4", "inactive", "2026-10-12", "2026-12-04"),
      "terms/2027_T1": term("2027_T1", "upcoming", "2027-02-01", "2027-04-09"),
      "terms/2027_T2": term("2027_T2", "upcoming", "2027-05-03", "2027-07-02"),
      "classes/mon": { day: "Monday", startTime: "16:00", enrolledStudents: ["s1"], tutors: ["t1"] },
      "classes/thu": { day: "Thursday", startTime: "17:00", enrolledStudents: [], tutors: [] },
      "classes/mon/attendance/2027_T1_W1": existing,
    });
    const logger = { log() {}, error() {} };

    const result = await rolloverTermsImpl({
      deps: { db, logger, clock: () => syd("2026-12-06T00:05") },
    });

    assert.equal(result.activate, "2027_T1");
    assert.equal(db.store.get("terms/2027_T1").status, "active");
    assert.equal(db.store.get("terms/2027_T2").status, "upcoming");
    assert.equal(result.attendanceWritten, 3);
    assert.equal(result.attendanceSkipped, 1);
    assert.deepEqual(db.store.get("classes/mon/attendance/2027_T1_W1"), existing);

    const w2 = db.store.get("classes/mon/attendance/2027_T1_W2");
    assert.equal(w2.termId, "2027_T1");
    assert.equal(w2.weekNum, 2);
    assert.deepEqual(w2.attendance, ["s1"]);
    assert.equal(
      DateTime.fromJSDate(w2.date.toDate(), { zone: "Australia/Sydney" }).toISO({ suppressMilliseconds: true }),
      "2027-02-08T16:00:00+11:00"
    );
    assert.ok(db.store.has("classes/thu/attendance/2027_T1_W2"));
  });

  it("writes nothing while a term is active", async () => {
    const db = fakeDb({
      "terms/2026_T4": term("2026_T4", "active", "2026-10-12", "2026-12-04"),
      "terms/2027_T1": term("2027_T1", "upcoming", "2027-02-01", "2027-04-09"),
      "classes/mon": { day: "Monday", startTime: "16:00" },
    });
    const result = await rolloverTermsImpl({
      deps: { db, logger: { log() {}, error() {} }, clock: () => syd("2026-11-20T00:05") },
    });
    assert.equal(result.activate, null);
    assert.equal(db.store.get("terms/2027_T1").status, "upcoming");
    assert.equal([...db.store.keys()].filter((k) => k.includes("/attendance/")).length, 0);
  });
});

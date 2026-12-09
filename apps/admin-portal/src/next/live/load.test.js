// The activity log is read a page at a time. These hold the two promises it
// makes: going further back never skips an entry, and the log never has a
// hole in it after the latest entries are read again.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../backend/auditApi", () => ({ listRecentAuditLogs: vi.fn(), listAuditLogsBefore: vi.fn() }));

import { listAuditLogsBefore } from "../../backend/auditApi";
import { keepOlderAudit, olderAudit } from "./load";

const at = (n) => `2030-02-${String(n).padStart(2, "0")}T00:00:00.000Z`;
const row = (n) => ({ id: `e${n}`, createdAtIso: at(n) });

beforeEach(() => { vi.clearAllMocks(); });

describe("going further back in the activity log", () => {
  it("asks for what came before the oldest entry held, and drops the overlap", async () => {
    listAuditLogsBefore.mockResolvedValue([row(2), row(1)]);
    const out = await olderAudit([row(3), row(2)], 2);
    // A millisecond after the oldest entry, so one recorded in the same millisecond is not skipped.
    expect(listAuditLogsBefore.mock.calls[0][0].toISOString()).toBe("2030-02-02T00:00:00.001Z");
    expect(listAuditLogsBefore.mock.calls[0][1]).toBe(2);
    expect(out).toEqual({ rows: [row(1)], end: false });
  });

  it("knows when it has reached the first entry", async () => {
    listAuditLogsBefore.mockResolvedValue([row(1)]);
    expect(await olderAudit([row(2), row(1)], 2)).toEqual({ rows: [], end: true });
    expect(await olderAudit([], 2)).toEqual({ rows: [], end: true });
  });
});

describe("reading the latest entries again", () => {
  it("moves an entry pushed off the latest page into the older pages", () => {
    expect(keepOlderAudit([row(5), row(4), row(3)], [row(7), row(6), row(5)], [row(2), row(1)])).toEqual([row(4), row(3), row(2), row(1)]);
  });

  it("drops the older pages when so much happened that the two no longer meet", () => {
    expect(keepOlderAudit([row(5), row(4), row(3)], [row(9), row(8), row(7)], [row(2), row(1)])).toBeNull();
  });

  it("keeps nothing when no older page was asked for", () => {
    expect(keepOlderAudit([row(5)], [row(6), row(5)], [])).toEqual([]);
  });
});

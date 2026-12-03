import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./firestoreReads", () => ({
  listDocuments: vi.fn(async () => []),
  orderBy: vi.fn((field, direction) => ({ field, direction })),
  timestampToIso: vi.fn((value) => value || ""),
}));

vi.mock("./firestoreWrites", () => ({
  updateDocument: vi.fn(async () => ({})),
  serverTimestamp: vi.fn(() => "SERVER_TIMESTAMP"),
}));

import { listDocuments } from "./firestoreReads";
import { updateDocument } from "./firestoreWrites";
import {
  LEAD_STATUSES,
  leadSourceLabel,
  leadStatusLabel,
  listLeads,
  updateLead,
} from "./leadsApi";
import { normalizeLead } from "./schemas";

beforeEach(() => {
  listDocuments.mockClear();
  updateDocument.mockClear();
});

describe("leadsApi", () => {
  it("reads the leads collection newest first", async () => {
    await listLeads();
    expect(listDocuments.mock.calls[0][0]).toBe("leads");
    expect(listDocuments.mock.calls[0][1].constraints).toEqual([
      { field: "createdAt", direction: "desc" },
    ]);
  });

  it("offers the five stages from new to not going ahead", () => {
    expect(LEAD_STATUSES.map((status) => status.label)).toEqual([
      "New",
      "Called",
      "Trial booked",
      "Enrolled",
      "Not going ahead",
    ]);
    expect(leadStatusLabel("trial_booked")).toBe("Trial booked");
    expect(leadStatusLabel("something-else")).toBe("New");
  });

  it("writes only the status, the note and when it changed", async () => {
    await updateLead("lead-1", { status: "called", note: "  Left a voicemail.  " });
    expect(updateDocument).toHaveBeenCalledWith("leads", "lead-1", {
      status: "called",
      note: "Left a voicemail.",
      statusUpdatedAt: "SERVER_TIMESTAMP",
    });
  });

  it("refuses a status that is not one of the five", () => {
    expect(() => updateLead("lead-1", { status: "won", note: "" })).toThrow();
    expect(updateDocument).not.toHaveBeenCalled();
  });

  it("names where each lead came from", () => {
    expect(leadSourceLabel("enquiry")).toBe("Website enquiry");
    expect(leadSourceLabel("no_suitable_time")).toBe("No class time suited");
  });
});

describe("normalizeLead", () => {
  it("fills in what an older or partial lead is missing", () => {
    const lead = normalizeLead("lead-1", { name: " Pat Parent ", status: "won" });
    expect(lead).toMatchObject({
      id: "lead-1",
      name: "Pat Parent",
      status: "new",
      note: "",
      source: "enquiry",
      emailStatus: "pending",
      subjects: [],
      preferredDays: [],
    });
  });

  it("keeps the email result so a failed send can be shown", () => {
    expect(normalizeLead("lead-1", { emailStatus: "failed" }).emailStatus).toBe("failed");
  });
});

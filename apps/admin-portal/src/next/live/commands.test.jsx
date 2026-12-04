// What the portal tells an admin after a message goes out: who it reached,
// who it missed, and never "sent" when nothing was.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../backend/portalApi", () => ({
  sendInvoiceReminders: vi.fn(), remindTokenHolders: vi.fn(), nudgeTutorFeedback: vi.fn(), adminJoinWaitlist: vi.fn(),
  markPayWeekPaid: vi.fn(), notifySessionChange: vi.fn(), notifyShiftCover: vi.fn(), runTermInvoices: vi.fn(), listPayWeeks: vi.fn(),
}));
vi.mock("../../backend/weeklyUpdateApi", () => ({
  createWeeklyUpdate: vi.fn(), deleteWeeklyUpdate: vi.fn(), duplicateWeeklyUpdate: vi.fn(), previewWeeklyUpdate: vi.fn(),
  saveWeeklyUpdate: vi.fn(), sendWeeklyUpdate: vi.fn(), sendWeeklyUpdateTest: vi.fn(), listWeeklyUpdates: vi.fn(),
}));
vi.mock("../../backend/callable", async (orig) => ({ ...(await orig()), callFunction: vi.fn() }));
vi.mock("../../backend/firestoreWrites", async (orig) => ({ ...(await orig()), updateDocument: vi.fn(() => Promise.resolve()), serverTimestamp: () => "now" }));
vi.mock("../../backend/usersApi", async (orig) => ({ ...(await orig()), adjustLessonTokens: vi.fn(() => Promise.resolve()) }));

import { callFunction } from "../../backend/callable";
import * as api from "../../backend/portalApi";
import * as mail from "../../backend/weeklyUpdateApi";
import { termRunRows } from "../store.jsx";
import { setCalendar } from "./calendar";
import { CAN } from "./capabilities";
import { remotes } from "./commands";
import { shape } from "./shape";
import { IN_TERM, rawData } from "./testData";

const me = { uid: "admin-1", name: "Avery" };
function portal() {
  const s = shape({ ...rawData(), me, can: CAN }, IN_TERM);
  setCalendar(s, me);
  return s;
}
const run = (cmd, s) => cmd.remote({ s, raw: {}, me });

beforeEach(() => { vi.clearAllMocks(); });

describe("invoice reminders", () => {
  it("says how one reminder went out", async () => {
    const s = portal();
    api.sendInvoiceReminders.mockResolvedValue({ results: [{ invoiceId: "inv-late", push: false, email: true }] });
    expect((await run(remotes.remind(["inv-late"]), s)).msg).toBe("Reminder sent by email. They have no phone with the app");
  });

  it("fails by name when nobody could be reached", async () => {
    const s = portal();
    api.sendInvoiceReminders.mockResolvedValue({ results: [{ invoiceId: "inv-late", push: false, email: false }] });
    await expect(run(remotes.remind(["inv-late"]), s)).rejects.toThrow(/No reminder went out. The Quill family has no phone/);
  });
});

describe("cancelling a class", () => {
  it("names anyone the message could not reach", async () => {
    const s = portal();
    api.notifySessionChange.mockResolvedValue({ families: [{ uid: "parent-1", name: "Pia Parker", push: true, email: true }], tutors: [{ uid: "tutor-1", name: "Tessa", push: false }], missed: ["Tessa"] });
    const out = await run(remotes.cancelSession("class-mon"), s);
    expect(api.notifySessionChange).toHaveBeenCalledWith(expect.objectContaining({ classId: "class-mon", kind: "cancelled", tokenGiven: true }));
    expect(out.msg).toMatch(/1 family got a token\. 1 person was told\. Could not reach Tessa, so let them know/);
  });
});

describe("the term invoice run", () => {
  it("sends one invoice a family, priced as the page showed, with one due date for the run", async () => {
    const s = portal();
    api.runTermInvoices.mockResolvedValue({ complete: true, created: ["a", "b"], already: [], failed: [] });
    const out = await run(remotes.sendTermRun(), s);
    const sent = api.runTermInvoices.mock.calls[0][0];
    expect(sent.termId).toBe("2030_T2");
    expect(new Date(sent.dueDate).toISOString()).toBe("2030-04-28T14:00:00.000Z");
    expect(sent.invoices.map((i) => [i.parentId, i.amountDue])).toEqual([["parent-1", 1800], ["parent-2", 1300]]);
    expect(sent.invoices.every((i) => !("dueDate" in i) && i.weeks === 10 && Array.isArray(i.referralIds))).toBe(true);
    expect(out.msg).toBe("2 invoices sent for Term 2 2030");
  });

  it("still invoices a family whose referral rewards cover the whole term, for $0, so the rewards are used", async () => {
    const s = portal();
    const fam = termRunRows(s, 10).find((r) => r.f.id === "parent-2");
    for (let n = 0; n < fam.amount / 100; n += 1) s.referrals.push({ id: `reward-${n}`, by: "parent-2", status: "successful", reward: "owed" });
    const row = termRunRows(s, 10).find((r) => r.f.id === "parent-2");
    expect([row.amount, row.covered, row.send]).toEqual([0, true, true]);
    api.runTermInvoices.mockResolvedValue({ complete: true, created: ["a", "b"], already: [], failed: [] });
    await run(remotes.sendTermRun(), s);
    const sent = api.runTermInvoices.mock.calls[0][0].invoices.find((i) => i.parentId === "parent-2");
    expect(sent.amountDue).toBe(0);
    expect(sent.referralIds).toHaveLength(fam.amount / 100);
    expect(sent.lineItems.reduce((n, l) => n + l.lineTotal, 0)).toBe(0);
  });

  it("names the families it could not invoice, and says nobody is invoiced twice", async () => {
    const s = portal();
    api.runTermInvoices.mockResolvedValue({ complete: false, created: ["a"], already: [], failed: [{ parentId: "parent-2", parentName: "Quinn Quill", message: "Parent not found" }] });
    await expect(run(remotes.sendTermRun(), s)).rejects.toThrow(/1 invoice sent\. Quinn Quill could not be invoiced: Parent not found\. .*Nobody is invoiced twice/);
  });
});

describe("the pay week", () => {
  it("records each person's hours, rate and pay, and a total that adds up", async () => {
    const s = portal();
    api.markPayWeekPaid.mockResolvedValue({ changed: true });
    await run(remotes.payWeek("this"), s);
    const sent = api.markPayWeekPaid.mock.calls[0][0];
    expect(sent.weekStart).toBe("2030-02-18");
    expect(sent.total).toBe(sent.lines.reduce((n, l) => n + l.amount, 0));
    expect(sent.lines.every((l) => l.amount === l.hours * l.rate && l.hours > 0)).toBe(true);
  });
});

describe("emails to parents", () => {
  it("emails an announcement to parents as well, and says how many got it", async () => {
    callFunction.mockResolvedValue({ announcementId: "ann-9" });
    mail.createWeeklyUpdate.mockResolvedValue({ id: "blast-9" });
    mail.sendWeeklyUpdate.mockResolvedValue({ recipientCount: 3, successCount: 2, failureCount: 1 });
    const out = await run(remotes.announce({ title: "Closed Friday", body: "No classes.", audience: "Everyone", via: "App and email" }), portal());
    expect(mail.createWeeklyUpdate.mock.calls[0][0].blocks).toEqual([{ id: "b1", type: "announcement", announcementId: "ann-9", eyebrow: "" }]);
    expect(mail.sendWeeklyUpdate).toHaveBeenCalledWith("blast-9");
    expect(out.msg).toBe("Sent in the app, and emailed to 2 parents. 1 email could not be delivered");
  });

  it("never emails a message that is only for tutors", async () => {
    callFunction.mockResolvedValue({ announcementId: "ann-9" });
    await run(remotes.announce({ title: "Shift change", body: "See the roster.", audience: "Tutors", via: "App and email" }), portal());
    expect(mail.createWeeklyUpdate).not.toHaveBeenCalled();
  });

  it("saves the draft before sending, and fails when nobody was emailed", async () => {
    mail.saveWeeklyUpdate.mockResolvedValue();
    mail.sendWeeklyUpdate.mockResolvedValue({ recipientCount: 3, successCount: 0, failureCount: 3 });
    const draft = { id: "blast-2", subject: "Hello", blocks: [] };
    await expect(run(remotes.sendEmail(draft), portal())).rejects.toThrow(/could not be delivered: 0 of 3 parents emailed/);
    expect(mail.saveWeeklyUpdate).toHaveBeenCalledWith("blast-2", draft);
  });

  it("draws the preview from the saved draft", async () => {
    mail.previewWeeklyUpdate.mockResolvedValue({ html: "<p>Hello</p>" });
    const draft = { id: "blast-2", subject: "Hello", blocks: [] };
    expect(await run(remotes.previewEmail(draft), portal())).toEqual({ html: "<p>Hello</p>" });
    expect(mail.saveWeeklyUpdate).toHaveBeenCalledTimes(1);
    await run(remotes.previewEmail(draft, false), portal());
    expect(mail.saveWeeklyUpdate).toHaveBeenCalledTimes(1);
  });
});

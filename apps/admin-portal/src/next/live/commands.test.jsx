// What the portal tells an admin after a message goes out: who it reached,
// who it missed, and never "sent" when nothing was.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("../../backend/studentsApi", async (orig) => ({ ...(await orig()), linkStudentToParent: vi.fn(() => Promise.resolve()), unlinkStudentFromParent: vi.fn(() => Promise.resolve()) }));
vi.mock("../../backend/invoicesApi", async (orig) => ({ ...(await orig()), backfillXeroInvoices: vi.fn(), createInvoiceDraft: vi.fn(() => Promise.resolve()) }));

import { callFunction } from "../../backend/callable";
import { updateDocument } from "../../backend/firestoreWrites";
import { backfillXeroInvoices, createInvoiceDraft } from "../../backend/invoicesApi";
import { linkStudentToParent, unlinkStudentFromParent } from "../../backend/studentsApi";
import * as api from "../../backend/portalApi";
import * as mail from "../../backend/weeklyUpdateApi";
import { termRunRows } from "../store.jsx";
import { setCalendar } from "./calendar";
import { CAN } from "./capabilities";
import { remotes } from "./commands";
import { errorText } from "./LiveStore";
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

describe("accepting an enrolment", () => {
  it("says nothing extra when every week had room", async () => {
    const s = portal();
    callFunction.mockResolvedValue({ studentId: "new", sessionsSkipped: [], firstSessions: [{ classId: "class-mon", sessionId: "w1", date: "2030-02-18T05:00:00.000Z" }] });
    expect(await run(remotes.acceptEnrolment("enrol-1"), s)).toBeUndefined();
    expect(callFunction).toHaveBeenCalledWith("adminAcceptEnrolment", { enrolmentId: "enrol-1" });
  });

  it("names a week that was already full and the first lesson", async () => {
    const s = portal();
    callFunction.mockResolvedValue({
      studentId: "new",
      sessionsSkipped: [{ classId: "class-mon", sessionId: "w1", date: "2030-02-18T05:00:00.000Z" }],
      firstSessions: [{ classId: "class-mon", sessionId: "w2", date: "2030-02-25T05:00:00.000Z" }],
    });
    expect((await run(remotes.acceptEnrolment("enrol-1"), s)).msg)
      .toBe("Mia Maker accepted. Family emailed. Monday 4:00pm was already full on Mon 18 Feb, so Mia is not on that roll. First lesson: Mon 25 Feb.");
  });

  it("passes on the server's refusal of a full class", async () => {
    const s = portal();
    callFunction.mockRejectedValue(Object.assign(new Error("Monday 16:00 is full (6 of 6 places). Choose another class for this enrolment, then accept."), { code: "functions/failed-precondition" }));
    await expect(run(remotes.acceptEnrolment("enrol-1"), s)).rejects.toThrow(/is full \(6 of 6 places\)/);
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

describe("saving a class", () => {
  const thu = (s) => s.classes.find((c) => c.id === "class-thu");

  it("creates a class with exactly the times, seats, courses, price and minimum the admin set", async () => {
    const s = portal();
    callFunction.mockResolvedValue({ classId: "made-1" });
    await run(remotes.saveClass({ id: "tue-1900-x", day: "tue", startTime: "19:00", endTime: "21:00", cap: 10, tutors: ["tutor-1"], courses: ["stdmath11", "advmath11"], name: "Year 11 Maths", price: 120, min: 3 }), s);
    expect(callFunction).toHaveBeenCalledWith("adminCreateClass", { type: "advmath11", day: "Tuesday", startTime: "19:00", endTime: "21:00", capacity: 10, tutors: ["tutor-1"], generateAttendance: true });
    expect(updateDocument).toHaveBeenCalledWith("classes", "made-1", { name: "Year 11 Maths", courses: ["stdmath11", "advmath11"], price: 120, minStudentsToOpen: 3 });
  });

  it("makes a plain weekly class with nothing extra written", async () => {
    const s = portal();
    callFunction.mockResolvedValue({ classId: "made-2" });
    await run(remotes.saveClass({ id: "sat-0930-x", day: "sat", startTime: "09:30", endTime: "11:00", cap: 4, tutors: [], courses: [], name: "", price: null, min: null }), s);
    expect(callFunction).toHaveBeenCalledWith("adminCreateClass", expect.objectContaining({ type: "5-10", day: "Saturday", startTime: "09:30", endTime: "11:00" }));
    expect(updateDocument).not.toHaveBeenCalled();
  });

  it("sends only what changed when a class is edited, so future rolls are left alone", async () => {
    const s = portal();
    const c = thu(s);
    await run(remotes.saveClass({ ...c, endTime: "20:00", price: 110 }), s);
    expect(callFunction).toHaveBeenCalledWith("adminUpdateClass", { classId: "class-thu", endTime: "20:00" });
    expect(updateDocument).toHaveBeenCalledWith("classes", "class-thu", { price: 110 });
  });

  it("turns a senior class into a weekly one, and clears its price", async () => {
    const s = portal();
    const c = { ...thu(s), price: 90 };
    const priced = { ...s, classes: s.classes.map((x) => (x.id === c.id ? c : x)) };
    await run(remotes.saveClass({ ...c, courses: [], price: null }), priced);
    expect(callFunction).toHaveBeenCalledWith("adminUpdateClass", { classId: "class-thu", type: "5-10" });
    expect(updateDocument).toHaveBeenCalledWith("classes", "class-thu", { courses: [], price: null });
  });

  it("writes nothing when nothing changed", async () => {
    const s = portal();
    await run(remotes.saveClass({ ...thu(s) }), s);
    expect(callFunction).not.toHaveBeenCalled();
    expect(updateDocument).not.toHaveBeenCalled();
  });
});

describe("editing a class and its students together", () => {
  const mon = (s) => s.classes.find((c) => c.id === "class-mon");
  afterEach(() => { callFunction.mockReset(); });

  it("takes leavers out, then saves the seats, then enrols newcomers", async () => {
    const s = portal();
    callFunction.mockResolvedValue({});
    await run(remotes.editClass({ ...mon(s), cap: 2 }, { leave: [{ sid: "student-2", reason: "Cost" }], enrol: ["student-3"] }), s);
    expect(callFunction.mock.calls.map(([name]) => name)).toEqual(["unenrollStudentPermanent", "adminUpdateClass", "enrollStudentPermanent"]);
    expect(callFunction).toHaveBeenNthCalledWith(1, "unenrollStudentPermanent", { classId: "class-mon", studentId: "student-2" });
    expect(callFunction).toHaveBeenNthCalledWith(2, "adminUpdateClass", { classId: "class-mon", capacity: 2 });
    expect(callFunction).toHaveBeenNthCalledWith(3, "enrollStudentPermanent", { classId: "class-mon", studentId: "student-3" });
    expect(updateDocument).toHaveBeenCalledWith("students", "student-2", { leftClasses: expect.anything() });
  });

  it("says what went through when a later step fails", async () => {
    const s = portal();
    callFunction.mockImplementation((name) => (name === "enrollStudentPermanent" ? Promise.reject(new Error("That class has no remaining sessions from the week you chose.")) : Promise.resolve({})));
    await expect(run(remotes.editClass(mon(s), { leave: [{ sid: "student-2", reason: "Cost" }], enrol: ["student-3"] }), s))
      .rejects.toThrow("Sky removed and the class details saved. Uma could not be enrolled: That class has no remaining sessions from the week you chose. Try that part again");
  });

  it("keeps what went through when the connection drops part way", async () => {
    const s = portal();
    callFunction.mockImplementation((name) => (name === "enrollStudentPermanent" ? Promise.reject(new TypeError("Failed to fetch")) : Promise.resolve({})));
    const error = await run(remotes.editClass(mon(s), { leave: [{ sid: "student-2", reason: "Cost" }], enrol: ["student-3"] }), s).catch((e) => e);
    expect(errorText(error)).toBe("Sky removed and the class details saved. Uma could not be enrolled: the connection dropped. Try that part again.");
  });

  it("passes the backend's own error on when nothing went through", async () => {
    const s = portal();
    const denied = Object.assign(new Error("denied"), { code: "permission-denied" });
    callFunction.mockRejectedValue(denied);
    await expect(run(remotes.editClass(mon(s), { leave: [{ sid: "student-2", reason: "Cost" }], enrol: [] }), s)).rejects.toBe(denied);
  });
});

describe("a one-off lesson on an invoice", () => {
  const unit = () => createInvoiceDraft.mock.calls[0][0].lineItems[0].unitAmount ?? createInvoiceDraft.mock.calls[0][0].lineItems[0].unit;
  it("charges the class's own price when it has one", async () => {
    const s = portal();
    s.classes.find((c) => c.id === "class-mon").price = 85;
    const out = await run(remotes.addOneOff("class-mon", "student-1", "invoice"), s);
    expect(unit()).toBe(85);
    expect(out.msg).toMatch(/draft invoice for \$85/);
  });

  it("charges a senior class's standard, not the weekly rate", async () => {
    const s = portal();
    Object.assign(s.classes.find((c) => c.id === "class-mon"), { y11: true, type: "advmath11", courses: ["stdmath11", "advmath11"] });
    await run(remotes.addOneOff("class-mon", "student-1", "invoice"), s);
    expect(unit()).toBe(130);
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

describe("correcting a roll", () => {
  it("writes only the marks that changed, as the tutor app does, and records them", async () => {
    const s = portal();
    callFunction.mockResolvedValue({});
    const week1 = s.rolls["class-mon"].find((r) => r.week === 1);
    await run(remotes.fixRoll("class-mon", week1, { "student-1": true, "student-2": true }), s);
    // No booking list and no completion stamp: the tutor finished this roll, and nobody's seat changes.
    // Only the mark that changed, so another admin's correction to someone else stands.
    expect(updateDocument).toHaveBeenCalledWith("classes/class-mon/attendance", "2030_T1_W1", { "marks.student-2": "here", updatedAt: "now", updatedBy: "admin-1" });
    expect(callFunction).toHaveBeenCalledWith("recordAuditEvent", expect.objectContaining({ action: "attendance.mark", targetType: "attendance", targetId: "2030_T1_W1", before: { "student-2": "away" }, after: { "student-2": "here" }, payloadSummary: expect.objectContaining({ corrected: true, week: 1, changed: 1, here: 2, away: 0 }) }));
  });

  it("finishes a roll the tutor never marked, and leaves a finished one alone when nothing changed", async () => {
    const s = portal();
    callFunction.mockResolvedValue({});
    const [week3, week2] = s.rolls["class-mon"];
    await run(remotes.fixRoll("class-mon", week3, { "student-1": true }), s);
    expect(updateDocument.mock.calls[0][2]).toEqual({ "marks.student-1": "here", updatedAt: "now", updatedBy: "admin-1", rollCompletedAt: "now", rollCompletedBy: "admin-1" });
    updateDocument.mockClear();
    await run(remotes.fixRoll("class-mon", week2, { "student-1": true, "student-2": false }), s);
    expect(updateDocument).not.toHaveBeenCalled();
  });

  it("still saves the roll when the activity log can't be written", async () => {
    const s = portal();
    callFunction.mockRejectedValue(new Error("offline"));
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(run(remotes.fixRoll("class-mon", s.rolls["class-mon"][2], { "student-1": false, "student-2": false }), s)).resolves.toBeUndefined();
    expect(updateDocument).toHaveBeenCalledTimes(1);
    quiet.mockRestore();
  });
});

describe("linking a parent", () => {
  it("links the student to the family's parent account", async () => {
    await run(remotes.linkParent("student-4", "parent-3"), portal());
    expect(linkStudentToParent).toHaveBeenCalledWith("parent-3", "student-4");
  });

  it("unlinks a student from every parent account they are on, and says so when there is none", async () => {
    const raw = rawData();
    raw.students.find((x) => x.id === "student-1").parents = ["parent-1", "parent-3", "parent-gone"];
    await remotes.unlinkStudent("student-1").remote({ s: portal(), raw, me });
    expect(unlinkStudentFromParent.mock.calls).toEqual([["parent-1", "student-1"], ["parent-3", "student-1"]]);
    await expect(remotes.unlinkStudent("student-4").remote({ s: portal(), raw, me })).rejects.toThrow(/No parent is linked/);
  });
});

describe("sending invoices to Xero", () => {
  it("says why each invoice that didn't arrive was held back", async () => {
    backfillXeroInvoices.mockResolvedValue({ failed: 1, results: [
      { invoiceId: "inv-late", outcome: "failed", error: "Contact has no email address." },
      { invoiceId: "inv-open", outcome: "skipped", reason: "claimed" },
      { invoiceId: "inv-a", outcome: "skipped", reason: "already-synced" },
      { invoiceId: "inv-b", outcome: "created" },
    ] });
    const out = await run(remotes.xeroSync(["inv-late", "inv-open", "inv-a", "inv-b"]), portal());
    expect(out.failures).toEqual([{ id: "inv-late", why: "Contact has no email address" }, { id: "inv-open", why: "Another send is already running for it. Try again in a few minutes" }]);
    expect(out).toMatchObject({ tone: "error", msg: "2 of 4 could not be sent to Xero, and 2 were sent. The reason is beside each one." });
  });

  it("gives the reason straight away for a single invoice, and nothing extra when all arrive", async () => {
    backfillXeroInvoices.mockResolvedValue({ failed: 1, results: [{ invoiceId: "inv-late", outcome: "failed", error: "Contact has no email address." }] });
    expect((await run(remotes.xeroSync(["inv-late"]), portal())).msg).toBe("Not sent to Xero. Contact has no email address.");
    backfillXeroInvoices.mockResolvedValue({ failed: 0, results: [{ invoiceId: "inv-late", outcome: "created" }] });
    expect(await run(remotes.xeroSync(["inv-late"]), portal())).toBeUndefined();
  });
});

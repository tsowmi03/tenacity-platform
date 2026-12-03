import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({ user: { uid: "tutor-1" }, isAdmin: false }));

const api = vi.hoisted(() => ({
  cancelResourceJob: vi.fn(),
  deleteResourceJob: vi.fn(),
  downloadResourceJob: vi.fn(),
  downloadResourceUpload: vi.fn(),
  editResourceRecipient: vi.fn(),
  emailResource: vi.fn(),
  fetchResourceJobPreview: vi.fn(),
  listResourceRecipients: vi.fn(),
  listStudentResourceJobs: vi.fn(),
  resubmitResourceJob: vi.fn(),
  retryResourceJob: vi.fn(),
  submitResourceRevision: vi.fn(),
}));

vi.mock("../../AuthProvider", () => ({ useAuth: () => authState }));
vi.mock("../../backend/resourcesApi", () => api);

import { ToastProvider } from "../ToastProvider";
import ResourceQueuePanel from "./ResourceQueuePanel";
import { chosenRecipient, deliverySummary, isEmailAddress, recipientOptions } from "./resourceDelivery";

const RECIPIENTS = {
  remembered: [{ email: "ann@example.com", name: "Ann" }],
  parents: [{ uid: "parent-1", name: "Mei Chen", email: "mei@example.com", role: "parent" }],
  staff: [{ uid: "tutor-2", name: "Priya Shah", email: "priya@example.com", role: "tutor" }],
};

const completedJob = {
  id: "job-1", jobId: "job-1", lineageRootId: "job-1", createdBy: "someone-else", status: "complete",
  studentId: "student-1", studentName: "Ann Chen", resourceType: "mixed-review", subject: "maths", year: 8,
  outputPath: "resources/output/job-1/out.docx", previewPath: "resources/output/job-1/out.pdf", visualCheck: { engine: "chromium" },
  createdAtIso: "2026-12-01T01:00:00.000Z",
};

function renderHistory(historyJobs, props = {}) {
  return render(
    <ToastProvider>
      <ResourceQueuePanel historyJobs={historyJobs} historyLoading={false} jobs={[]} loading={false} {...props} />
    </ToastProvider>
  );
}

async function openEmail() {
  fireEvent.click(screen.getByRole("button", { name: /history/i }));
  fireEvent.click(await screen.findByRole("button", { name: "Email" }));
  const dialog = await screen.findByRole("dialog");
  await waitFor(() => expect(within(dialog).getByLabelText("Send to")).not.toBeDisabled());
  return dialog;
}

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.listResourceRecipients.mockResolvedValue(RECIPIENTS);
  api.emailResource.mockResolvedValue({ sent: true, to: "ann@example.com", name: "Ann", file: "pdf" });
});

afterEach(() => cleanup());

describe("Email this, on a finished resource (RES-141)", () => {
  it("offers the address used before first, and sends it with the note", async () => {
    renderHistory([completedJob]);
    const dialog = await openEmail();

    expect(api.listResourceRecipients).toHaveBeenCalledWith("student-1");
    expect(within(dialog).getByText(/Sends the PDF, answers included, from Tenacity Tutoring in your name/)).toBeInTheDocument();
    const choice = within(dialog).getByLabelText("Send to");
    expect(choice.value).toBe("remembered:ann@example.com");
    expect(within(choice).getByRole("group", { name: "Used before for this student" })).toBeInTheDocument();
    expect(within(choice).getByRole("option", { name: "Mei Chen (mei@example.com)" })).toBeInTheDocument();
    expect(within(choice).getByRole("option", { name: "Priya Shah (priya@example.com)" })).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/Add a note/), { target: { value: "  Two pages a day.  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));

    await waitFor(() => expect(api.emailResource).toHaveBeenCalledWith({
      jobId: "job-1",
      recipient: { kind: "custom", email: "ann@example.com", name: "Ann" },
      note: "Two pages a day.",
    }));
    expect(await screen.findByText("Sent to Ann (ann@example.com).")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("will not send while a saved address is being corrected, and Escape closes the edit, not the dialog (RES-147)", async () => {
    api.editResourceRecipient.mockResolvedValue({ remembered: [{ email: "ann.c@example.com", name: "Ann" }], index: null });
    renderHistory([completedJob]);
    const dialog = await openEmail();
    const send = within(dialog).getByRole("button", { name: "Send" });
    expect(send).not.toBeDisabled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Edit saved address" }));
    expect(send).toBeDisabled();
    fireEvent.keyDown(within(dialog).getByLabelText("Email address"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Email address")).not.toBeInTheDocument();
    expect(send).not.toBeDisabled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Edit saved address" }));
    fireEvent.change(within(dialog).getByLabelText("Email address"), { target: { value: "ann.c@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save address" }));
    await waitFor(() => expect(send).not.toBeDisabled());
    fireEvent.click(send);
    await waitFor(() => expect(api.emailResource).toHaveBeenCalledWith({ jobId: "job-1", recipient: { kind: "custom", email: "ann.c@example.com", name: "Ann" }, note: "" }));
  });

  it("sends a parent or a colleague by their id, never by an address from the page", async () => {
    renderHistory([completedJob]);
    const dialog = await openEmail();
    fireEvent.change(within(dialog).getByLabelText("Send to"), { target: { value: "parent:parent-1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(api.emailResource).toHaveBeenCalledWith({ jobId: "job-1", recipient: { kind: "parent", uid: "parent-1" }, note: "" }));
  });

  it("takes a typed address only once it is a full address", async () => {
    api.listResourceRecipients.mockResolvedValue({ remembered: [], parents: [], staff: [] });
    renderHistory([completedJob]);
    const dialog = await openEmail();

    const send = within(dialog).getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Email address"), { target: { value: "ann@" } });
    expect(within(dialog).getByText("Enter a full email address.")).toBeInTheDocument();
    expect(send).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText("Email address"), { target: { value: " Ann.Chen@Example.com " } });
    fireEvent.change(within(dialog).getByLabelText(/Their name/), { target: { value: "Ann" } });
    expect(within(dialog).getByText(/remembered for this student/)).toBeInTheDocument();
    fireEvent.click(send);
    await waitFor(() => expect(api.emailResource).toHaveBeenCalledWith({
      jobId: "job-1", recipient: { kind: "custom", email: "ann.chen@example.com", name: "Ann" }, note: "",
    }));
  });

  it("takes no recipient until the saved contacts have loaded, so the default cannot replace a typed address", async () => {
    let resolveContacts;
    api.listResourceRecipients.mockReturnValue(new Promise((resolve) => { resolveContacts = resolve; }));
    renderHistory([completedJob]);
    fireEvent.click(screen.getByRole("button", { name: /history/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Email" }));
    const dialog = await screen.findByRole("dialog");

    // While the contacts load, nothing can be typed or sent.
    expect(within(dialog).getByLabelText("Send to")).toBeDisabled();
    expect(within(dialog).getByLabelText("Email address")).toBeDisabled();
    expect(within(dialog).getByLabelText(/Their name/)).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Send" })).toBeDisabled();

    resolveContacts(RECIPIENTS);
    await waitFor(() => expect(within(dialog).getByLabelText("Send to")).not.toBeDisabled());
    expect(within(dialog).getByLabelText("Send to").value).toBe("remembered:ann@example.com");

    // Once the tutor chooses, a late default never overrides them.
    fireEvent.change(within(dialog).getByLabelText("Send to"), { target: { value: "other" } });
    fireEvent.change(within(dialog).getByLabelText("Email address"), { target: { value: "someone.else@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(api.emailResource).toHaveBeenCalledWith({
      jobId: "job-1", recipient: { kind: "custom", email: "someone.else@example.com" }, note: "",
    }));
  });

  it("still lets an address be typed when the saved contacts cannot be loaded", async () => {
    api.listResourceRecipients.mockRejectedValue(new Error("offline"));
    renderHistory([completedJob]);
    const dialog = await openEmail();
    expect(within(dialog).getByText(/Saved contacts couldn't be loaded/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Email address"), { target: { value: "ann@example.com" } });
    expect(within(dialog).getByRole("button", { name: "Send" })).not.toBeDisabled();
  });

  it("keeps the modal open and says why when the email cannot be sent", async () => {
    api.emailResource.mockRejectedValue(Object.assign(new Error("x"), { serverMessage: "The email could not be sent. The email service did not accept it." }));
    renderHistory([completedJob]);
    const dialog = await openEmail();
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    expect(await screen.findByText("The email could not be sent. The email service did not accept it.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("says Word file for an older resource, and lists what was already sent", async () => {
    renderHistory([{
      ...completedJob, visualCheck: null,
      deliverySends: [
        { to: "ann@example.com", name: "Ann", automatic: true, result: "sent", at: "2026-12-01T02:00:00.000Z" },
        { to: "mei@example.com", name: "Mei Chen", byName: "Priya Shah", automatic: false, result: "failed", error: "The email service did not accept it.", at: "2026-12-01T03:00:00.000Z" },
      ],
    }]);
    const dialog = await openEmail();
    expect(within(dialog).getByText(/Sends the Word file, answers included/)).toBeInTheDocument();
    const history = within(dialog).getByText("Already sent").parentElement;
    const lines = within(history).getAllByRole("listitem").map((li) => li.textContent);
    expect(lines[0]).toMatch(/^Not sent to Mei Chen \(mei@example\.com\).*by Priya Shah · The email service did not accept it\.$/);
    expect(lines[1]).toMatch(/^Sent to Ann \(ann@example\.com\).*when it finished$/);
  });

  it("offers Email on finished resources only, to any tutor", async () => {
    renderHistory([completedJob, { ...completedJob, id: "job-2", jobId: "job-2", lineageRootId: "job-2", status: "failed", error: "Too large." }]);
    fireEvent.click(screen.getByRole("button", { name: /history/i }));
    expect(await screen.findAllByRole("button", { name: "Email" })).toHaveLength(1);
  });
});

describe("what a job row says about its email (RES-141)", () => {
  const sam = { kind: "custom", email: "sam@example.com", name: "Sam" };

  it("shows the line on the row", async () => {
    renderHistory([{ ...completedJob, deliverySends: [{ to: "sam@example.com", name: "Sam", result: "sent", automatic: true, at: "2026-12-01T02:00:00.000Z" }] }]);
    fireEvent.click(screen.getByRole("button", { name: /history/i }));
    expect(await screen.findByText(/^Emailed to Sam \(sam@example\.com\) · /)).toBeInTheDocument();
  });

  it("says who it will go to while it generates, and that it went once it has", () => {
    const pending = { status: "pending", recipient: sam, notifyTutor: true };
    expect(deliverySummary({ status: "processing", delivery: pending })).toEqual({ tone: "info", text: "Will be emailed to Sam (sam@example.com) when it's ready" });
    expect(deliverySummary({ status: "complete", delivery: { ...pending, status: "sending" } }).text).toBe("Emailing to Sam (sam@example.com)…");
    expect(deliverySummary({ status: "processing", delivery: { status: "pending", recipient: null, notifyTutor: true } }).text).toBe("You'll get an email when it's ready");
    const sent = deliverySummary({ status: "complete", delivery: { status: "sent", recipient: sam }, deliverySends: [
      { to: "old@example.com", result: "sent", at: "2026-12-01T01:00:00.000Z" },
      { to: "sam@example.com", name: "Sam", result: "sent", at: "2026-12-01T02:00:00.000Z" },
    ] });
    expect(sent.tone).toBe("ok");
    expect(sent.text).toMatch(/^Emailed to Sam \(sam@example\.com\) · .* · 1 earlier$/);
  });

  it("says when an automatic email was not sent, until one sent by hand settles it", () => {
    const failed = { status: "complete", delivery: { status: "failed", recipient: sam, error: "The email service did not accept it." },
      deliverySends: [{ to: "sam@example.com", name: "Sam", result: "failed", at: "2026-12-01T02:00:00.000Z" }] };
    expect(deliverySummary(failed)).toEqual({ tone: "warn", text: "Not emailed to Sam (sam@example.com). The email service did not accept it. Use Email to send it." });
    const settled = { ...failed, delivery: { ...failed.delivery, status: "sent", error: null },
      deliverySends: [...failed.deliverySends, { to: "sam@example.com", name: "Sam", result: "sent", at: "2026-12-01T03:00:00.000Z" }] };
    expect(deliverySummary(settled).tone).toBe("ok");
  });

  it("says nothing for a job with no email, a failed job, or a tutor who opted out", () => {
    expect(deliverySummary({ status: "complete" })).toBeNull();
    expect(deliverySummary({ status: "failed", delivery: { status: "pending", recipient: sam, notifyTutor: true } })).toBeNull();
    expect(deliverySummary({ status: "processing", delivery: { status: "pending", recipient: null, notifyTutor: false } })).toBeNull();
    expect(deliverySummary({ status: "complete", delivery: { status: "notified", recipient: null, notifyTutor: true } })).toBeNull();
    expect(deliverySummary(null)).toBeNull();
  });

  it("reads a send's time from a Firestore timestamp", () => {
    const at = { toDate: () => new Date("2026-12-01T02:00:00.000Z") };
    expect(deliverySummary({ status: "complete", deliverySends: [{ to: "sam@example.com", result: "sent", at }] }).text).toMatch(/^Emailed to sam@example\.com · \S/);
  });
});

describe("choosing a recipient (RES-141)", () => {
  it("turns the server's list into options and a chosen option into a request", () => {
    const options = recipientOptions(RECIPIENTS);
    expect(options.parents).toEqual([{ value: "parent:parent-1", label: "Mei Chen (mei@example.com)", recipient: { kind: "parent", uid: "parent-1" } }]);
    expect(chosenRecipient({ choice: "staff:tutor-2", options })).toEqual({ kind: "staff", uid: "tutor-2" });
    expect(chosenRecipient({ choice: "remembered:ann@example.com", options })).toEqual({ kind: "custom", email: "ann@example.com", name: "Ann" });
    expect(chosenRecipient({ choice: "other", options, typedEmail: "x@y.co", typedName: " " })).toEqual({ kind: "custom", email: "x@y.co" });
    expect(chosenRecipient({ choice: "other", options, typedEmail: "nope" })).toBeNull();
    expect(chosenRecipient({ choice: "none", options })).toBeNull();
    expect(chosenRecipient({ choice: "parent:gone", options })).toBeNull();
    expect(recipientOptions(null)).toEqual({ remembered: [], parents: [], staff: [] });
  });

  it("knows an email address from a fragment", () => {
    expect(isEmailAddress("a@b.co")).toBe(true);
    for (const bad of ["", "a@b", "a b@c.co", "@b.co", `${"a".repeat(250)}@b.co`]) expect(isEmailAddress(bad)).toBe(false);
  });
});

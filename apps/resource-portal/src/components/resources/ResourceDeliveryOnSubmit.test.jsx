import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ listResourceRecipients: vi.fn(), uploadResourceReference: vi.fn() }));

vi.mock("../../AuthProvider", () => ({ useAuth: () => ({ user: { uid: "tutor-1" } }) }));
vi.mock("../../backend/resourcesApi", () => ({
  downloadResourceJob: vi.fn(),
  findSimilarResources: vi.fn(),
  listResourceRecipients: api.listResourceRecipients,
  resourceJobUploadedFiles: (job) => job.uploadedFiles || [],
  uploadResourceReference: api.uploadResourceReference,
}));

import { ToastProvider } from "../ToastProvider";
import ResourceJobBuilder from "./ResourceJobBuilder";
import { deliveryRequest, deliveryRequestFromJob, loadNotifyPreference } from "./resourceDelivery";

const STUDENTS = [
  { id: "student-1", displayName: "Mei Tanaka", grade: 8 },
  { id: "student-2", displayName: "Omar Aziz", grade: 9 },
];
const RECIPIENTS = {
  remembered: [{ email: "mei@example.com", name: "Mei" }],
  parents: [{ uid: "parent-1", name: "Yuki Tanaka", email: "yuki@example.com", role: "parent" }],
  staff: [{ uid: "tutor-2", name: "Priya Shah", email: "priya@example.com", role: "tutor" }],
};

function renderBuilder(props = {}) {
  const onSubmitJobs = vi.fn().mockResolvedValue({ ok: true });
  render(
    <ToastProvider>
      <ResourceJobBuilder onSubmitJobs={onSubmitJobs} students={STUDENTS} studentsLoading={false} {...props} />
    </ToastProvider>
  );
  return onSubmitJobs;
}

async function chooseStudent(name = "Mei Tanaka") {
  fireEvent.click(screen.getByRole("button", { name: "Search by name or year..." }));
  fireEvent.click(screen.getByText(name));
  fireEvent.click(screen.getByRole("button", { name: "Mixed Review" }));
  await waitFor(() => expect(screen.getByLabelText("Email the finished resource to")).not.toBeDisabled());
}

async function submittedRow(onSubmitJobs) {
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() => expect(onSubmitJobs).toHaveBeenCalledTimes(1));
  return onSubmitJobs.mock.calls[0][0][0];
}

beforeEach(() => {
  window.localStorage.clear();
  api.listResourceRecipients.mockReset();
  api.listResourceRecipients.mockResolvedValue(RECIPIENTS);
});
afterEach(() => cleanup());

describe("emailing a resource when it finishes, from the request form (RES-141)", () => {
  it("tells the tutor by default and emails no one else until they choose", async () => {
    const onSubmitJobs = renderBuilder();
    expect(screen.getByRole("switch", { name: "Email me when it's done" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText(/Choose a student to have the finished resource emailed/)).toBeInTheDocument();

    await chooseStudent();
    expect(api.listResourceRecipients).toHaveBeenCalledWith("student-1");
    // The address used before is offered, never preselected: an automatic
    // email is always a choice.
    expect(screen.getByLabelText("Email the finished resource to").value).toBe("none");
    expect(screen.queryByLabelText(/Add a note/)).not.toBeInTheDocument();

    const row = await submittedRow(onSubmitJobs);
    expect(row.notifyTutor).toBe(true);
    expect(row.deliveryRecipient).toBeNull();
    expect(deliveryRequest({ recipient: row.deliveryRecipient, note: row.deliveryNote, notifyTutor: row.notifyTutor })).toEqual({ notifyTutor: true });
  });

  it("submits the chosen parent by id, with the note", async () => {
    const onSubmitJobs = renderBuilder();
    await chooseStudent();
    fireEvent.change(screen.getByLabelText("Email the finished resource to"), { target: { value: "parent:parent-1" } });
    expect(screen.getByText(/Sent as soon as it finishes, answers included, even if it has warnings/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Add a note/), { target: { value: " For the holidays. " } });

    const row = await submittedRow(onSubmitJobs);
    expect(deliveryRequest({ recipient: row.deliveryRecipient, note: row.deliveryNote, notifyTutor: row.notifyTutor }))
      .toEqual({ recipient: { kind: "parent", uid: "parent-1" }, note: "For the holidays.", notifyTutor: true });
  });

  it("submits a typed address for the student", async () => {
    const onSubmitJobs = renderBuilder();
    await chooseStudent();
    fireEvent.change(screen.getByLabelText("Email the finished resource to"), { target: { value: "other" } });
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "Mei.T@Example.com" } });
    fireEvent.change(screen.getByLabelText(/Their name/), { target: { value: "Mei" } });
    const row = await submittedRow(onSubmitJobs);
    expect(row.deliveryRecipient).toEqual({ kind: "custom", email: "mei.t@example.com", name: "Mei" });
    expect(row.deliveryRecipientLabel).toBe("Mei (mei.t@example.com)");
  });

  it("will not stage or submit while a chosen address is blank or incomplete", async () => {
    const onSubmitJobs = renderBuilder();
    await chooseStudent();
    const submit = screen.getByRole("button", { name: "Submit" });
    const addAnother = screen.getByRole("button", { name: /Add another/ });
    expect(submit).not.toBeDisabled();

    // "Another email address" with nothing typed is not "No one".
    fireEvent.change(screen.getByLabelText("Email the finished resource to"), { target: { value: "other" } });
    expect(screen.getByText("Enter the address, or choose No one.")).toBeInTheDocument();
    expect(submit).toBeDisabled();
    expect(addAnother).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "mei@" } });
    expect(screen.getByText("Enter a full email address.")).toBeInTheDocument();
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    expect(onSubmitJobs).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "mei@example.com" } });
    expect(submit).not.toBeDisabled();

    // Choosing "No one" is a complete answer too.
    fireEvent.change(screen.getByLabelText("Email the finished resource to"), { target: { value: "none" } });
    expect(submit).not.toBeDisabled();
    const row = await submittedRow(onSubmitJobs);
    expect(row.deliveryRecipient).toBeNull();
  });

  it("holds back staged resources too while the one being written has an incomplete address", async () => {
    const onSubmitJobs = renderBuilder();
    await chooseStudent();
    fireEvent.click(screen.getByRole("button", { name: /Add another/ }));
    await chooseStudent("Omar Aziz");
    fireEvent.change(screen.getByLabelText("Email the finished resource to"), { target: { value: "other" } });
    const submit = screen.getByRole("button", { name: /^Submit/ });
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    expect(onSubmitJobs).not.toHaveBeenCalled();
  });

  it("drops the recipient when the student changes or is cleared, because it came from their contacts", async () => {
    const onSubmitJobs = renderBuilder();
    await chooseStudent();
    fireEvent.change(screen.getByLabelText("Email the finished resource to"), { target: { value: "parent:parent-1" } });
    expect(screen.getByLabelText(/Add a note/)).toBeInTheDocument();

    api.listResourceRecipients.mockResolvedValue({ remembered: [], parents: [], staff: RECIPIENTS.staff });
    fireEvent.click(screen.getByRole("button", { name: /Mei Tanaka/ }));
    fireEvent.click(screen.getByText("Omar Aziz"));
    await waitFor(() => expect(api.listResourceRecipients).toHaveBeenLastCalledWith("student-2"));
    await waitFor(() => expect(screen.getByLabelText("Email the finished resource to")).not.toBeDisabled());
    expect(screen.getByLabelText("Email the finished resource to").value).toBe("none");
    expect(screen.queryByLabelText(/Add a note/)).not.toBeInTheDocument();

    const row = await submittedRow(onSubmitJobs);
    expect(row.studentId).toBe("student-2");
    expect(row.deliveryRecipient).toBeNull();
  });

  it("remembers that a tutor turned their own notice off", async () => {
    const onSubmitJobs = renderBuilder();
    fireEvent.click(screen.getByRole("switch", { name: "Email me when it's done" }));
    expect(loadNotifyPreference()).toBe(false);
    await chooseStudent();
    const row = await submittedRow(onSubmitJobs);
    expect(row.notifyTutor).toBe(false);
    expect(deliveryRequest({ recipient: row.deliveryRecipient, note: row.deliveryNote, notifyTutor: row.notifyTutor })).toBeUndefined();

    // The next resource starts the same way.
    await waitFor(() => expect(screen.getByRole("switch", { name: "Email me when it's done" })).toHaveAttribute("aria-checked", "false"));
  });

  it("shows who a staged resource goes to, and keeps each staged row's own recipient", async () => {
    const onSubmitJobs = renderBuilder();
    await chooseStudent();
    fireEvent.change(screen.getByLabelText("Email the finished resource to"), { target: { value: "remembered:mei@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Add another/ }));
    expect(screen.getByText("Emailed to Mei (mei@example.com) when it's ready")).toBeInTheDocument();

    await chooseStudent("Omar Aziz");
    fireEvent.click(screen.getByRole("button", { name: /^Submit/ }));
    await waitFor(() => expect(onSubmitJobs).toHaveBeenCalledTimes(1));
    const [first, second] = onSubmitJobs.mock.calls[0][0];
    expect(first.deliveryRecipient).toEqual({ kind: "custom", email: "mei@example.com", name: "Mei" });
    expect(second.deliveryRecipient).toBeNull();
  });
});

describe("the delivery a submission carries (RES-141)", () => {
  it("is absent when nothing is asked for, and never carries a note without a recipient", () => {
    expect(deliveryRequest({})).toBeUndefined();
    expect(deliveryRequest({ note: "hello", notifyTutor: false })).toBeUndefined();
    expect(deliveryRequest({ note: "hello", notifyTutor: true })).toEqual({ notifyTutor: true });
    expect(deliveryRequest({ recipient: { kind: "staff", uid: "t2" }, note: "  " })).toEqual({ recipient: { kind: "staff", uid: "t2" }, notifyTutor: false });
  });

  it("continues to the same recipient after an answer, but not when a finished resource is generated again", () => {
    const job = { delivery: { status: "pending", notifyTutor: true, note: "Two pages a day.", recipient: { kind: "parent", uid: "parent-1", email: "yuki@example.com", name: "Yuki Tanaka" } } };
    expect(deliveryRequestFromJob(job, { keepRecipient: true })).toEqual({ recipient: { kind: "parent", uid: "parent-1" }, note: "Two pages a day.", notifyTutor: true });
    expect(deliveryRequestFromJob(job)).toEqual({ notifyTutor: true });
    const typed = { delivery: { notifyTutor: false, note: null, recipient: { kind: "custom", uid: null, email: "mei@example.com", name: "Mei" } } };
    expect(deliveryRequestFromJob(typed, { keepRecipient: true })).toEqual({ recipient: { kind: "custom", email: "mei@example.com", name: "Mei" }, notifyTutor: false });
    expect(deliveryRequestFromJob(typed)).toBeUndefined();
    expect(deliveryRequestFromJob({})).toBeUndefined();
  });
});

import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ editResourceRecipient: vi.fn(), listResourceRecipients: vi.fn() }));
vi.mock("../../backend/resourcesApi", () => api);

import RecipientPicker from "./RecipientPicker";

const SAVED = [{ email: "zac@example.com", name: "Zac" }, { email: "zac@exmaple.com", name: "Zac F" }];
const PARENTS = [{ uid: "parent-1", name: "Mei Chen", email: "mei@example.com", role: "parent" }];

async function renderPicker(props = {}) {
  const onChange = vi.fn();
  render(<RecipientPicker onChange={onChange} studentId="student-1" {...props} />);
  const choice = screen.getByLabelText("Send to");
  await waitFor(() => expect(choice).not.toBeDisabled());
  // What the form around the picker was last told: [recipient, label, incomplete].
  const told = () => onChange.mock.calls.at(-1);
  return { choice, told };
}

const button = (name) => screen.getByRole("button", { name });
const options = (choice) => [...choice.querySelectorAll("option")].map((option) => option.textContent);

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  api.listResourceRecipients.mockResolvedValue({ remembered: SAVED, parents: PARENTS, staff: [] });
});

afterEach(() => cleanup());

describe("correcting a saved address in the picker (RES-147)", () => {
  it("offers Edit and Remove for a saved address only", async () => {
    const { choice } = await renderPicker();
    expect(choice.value).toBe("remembered:zac@example.com");
    expect(screen.getByText("Saved for this student.")).toBeInTheDocument();
    expect(button("Edit saved address")).toHaveTextContent("Edit");
    expect(button("Remove saved address")).toHaveTextContent("Remove");

    for (const value of ["parent:parent-1", "other"]) {
      fireEvent.change(choice, { target: { value } });
      expect(screen.queryByRole("button", { name: "Edit saved address" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Remove saved address" })).not.toBeInTheDocument();
    }
    expect(screen.getByText(/You can edit or remove it later/)).toBeInTheDocument();
  });

  it("replaces a wrong address in place, and sends to no one while it is being corrected", async () => {
    api.editResourceRecipient.mockResolvedValue({ remembered: [SAVED[0], { email: "zac.f@example.com", name: "Zac Farr" }], index: null });
    const { choice, told } = await renderPicker();
    fireEvent.change(choice, { target: { value: "remembered:zac@exmaple.com" } });
    expect(told()[0]).toEqual({ kind: "custom", email: "zac@exmaple.com", name: "Zac F" });

    fireEvent.click(button("Edit saved address"));
    const email = screen.getByLabelText("Email address");
    expect(email).toHaveValue("zac@exmaple.com");
    expect(email).toHaveFocus();
    expect(screen.getByLabelText(/Their name/)).toHaveValue("Zac F");
    expect(choice).toBeDisabled();
    expect(told()).toEqual([null, "", true]);

    fireEvent.change(email, { target: { value: "zac.f@" } });
    expect(screen.getByText("Enter a full email address.")).toBeInTheDocument();
    expect(button("Save address")).toBeDisabled();

    fireEvent.change(email, { target: { value: " Zac.F@Example.com " } });
    fireEvent.change(screen.getByLabelText(/Their name/), { target: { value: " Zac Farr " } });
    fireEvent.click(button("Save address"));

    await waitFor(() => expect(screen.getByText("Address updated.")).toBeInTheDocument());
    expect(api.editResourceRecipient).toHaveBeenCalledWith({ studentId: "student-1", action: "update", email: "zac@exmaple.com", newEmail: "zac.f@example.com", name: "Zac Farr" });
    expect(choice.value).toBe("remembered:zac.f@example.com");
    expect(options(choice)).toEqual(["Zac (zac@example.com)", "Zac Farr (zac.f@example.com)", "Mei Chen (mei@example.com)", "Another email address…"]);
    expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();
    expect(told()).toEqual([{ kind: "custom", email: "zac.f@example.com", name: "Zac Farr" }, "Zac Farr (zac.f@example.com)", false]);
  });

  it("saves with Enter, and leaves the edit with Escape or Cancel without changing anything", async () => {
    api.editResourceRecipient.mockResolvedValue({ remembered: [{ email: "zac@example.com", name: "Zachary" }, SAVED[1]], index: null });
    const { choice, told } = await renderPicker();

    fireEvent.click(button("Edit saved address"));
    fireEvent.change(screen.getByLabelText(/Their name/), { target: { value: "Someone else" } });
    fireEvent.keyDown(screen.getByLabelText(/Their name/), { key: "Escape" });
    expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();

    fireEvent.click(button("Edit saved address"));
    expect(screen.getByLabelText(/Their name/)).toHaveValue("Zac");
    fireEvent.click(button("Cancel edit"));
    expect(told()[0]).toEqual({ kind: "custom", email: "zac@example.com", name: "Zac" });

    // Saving what is already there asks the server nothing.
    fireEvent.click(button("Edit saved address"));
    fireEvent.click(button("Save address"));
    expect(screen.queryByLabelText("Email address")).not.toBeInTheDocument();
    expect(api.editResourceRecipient).not.toHaveBeenCalled();

    fireEvent.click(button("Edit saved address"));
    fireEvent.change(screen.getByLabelText(/Their name/), { target: { value: "Zachary" } });
    // Enter is kept from the form around the picker: fireEvent returns false when it was.
    expect(fireEvent.keyDown(screen.getByLabelText(/Their name/), { key: "Enter" })).toBe(false);
    await waitFor(() => expect(choice).toHaveTextContent("Zachary (zac@example.com)"));
    expect(api.editResourceRecipient).toHaveBeenCalledWith({ studentId: "student-1", action: "update", email: "zac@example.com", newEmail: "zac@example.com", name: "Zachary" });
  });

  it("removes an address at once, and puts it back where it was on Undo", async () => {
    api.editResourceRecipient.mockResolvedValueOnce({ remembered: [SAVED[0]], index: 1 });
    const { choice, told } = await renderPicker();
    fireEvent.change(choice, { target: { value: "remembered:zac@exmaple.com" } });
    fireEvent.click(button("Remove saved address"));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Removed zac@exmaple.com."));
    expect(api.editResourceRecipient).toHaveBeenCalledWith({ studentId: "student-1", action: "remove", email: "zac@exmaple.com" });
    expect(options(choice)).not.toContain("Zac F (zac@exmaple.com)");
    // The address that is left is the one to use.
    expect(choice.value).toBe("remembered:zac@example.com");
    expect(told()[0]).toEqual({ kind: "custom", email: "zac@example.com", name: "Zac" });

    api.editResourceRecipient.mockResolvedValueOnce({ remembered: SAVED, index: null });
    fireEvent.click(button("Undo"));
    await waitFor(() => expect(choice.value).toBe("remembered:zac@exmaple.com"));
    expect(api.editResourceRecipient).toHaveBeenLastCalledWith({ studentId: "student-1", action: "restore", email: "zac@exmaple.com", name: "Zac F", index: 1 });
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("sends to no one while a removal or an undo is still on its way", async () => {
    let finish;
    api.editResourceRecipient.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const { choice, told } = await renderPicker();
    fireEvent.change(choice, { target: { value: "remembered:zac@exmaple.com" } });
    expect(told()[0]).toEqual({ kind: "custom", email: "zac@exmaple.com", name: "Zac F" });

    fireEvent.click(button("Remove saved address"));
    expect(told()).toEqual([null, "", true]);
    expect(choice).toBeDisabled();
    finish({ remembered: [SAVED[0]], index: 1 });
    await waitFor(() => expect(told()[0]).toEqual({ kind: "custom", email: "zac@example.com", name: "Zac" }));

    api.editResourceRecipient.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    fireEvent.click(button("Undo"));
    expect(told()).toEqual([null, "", true]);
    finish({ remembered: SAVED, index: null });
    await waitFor(() => expect(told()[0]).toEqual({ kind: "custom", email: "zac@exmaple.com", name: "Zac F" }));
  });

  it("goes back to typing when the last saved address is removed, or to No one where that is offered", async () => {
    api.listResourceRecipients.mockResolvedValue({ remembered: [SAVED[1]], parents: PARENTS, staff: [] });
    api.editResourceRecipient.mockResolvedValue({ remembered: [], index: 0 });
    const first = await renderPicker();
    fireEvent.click(button("Remove saved address"));
    await waitFor(() => expect(first.choice.value).toBe("other"));
    expect(screen.getByLabelText("Email address")).toHaveValue("");
    expect(first.told()).toEqual([null, "", true]);
    cleanup();

    const second = await renderPicker({ allowNone: true, label: "Send to" });
    expect(second.choice.value).toBe("none");
    fireEvent.change(second.choice, { target: { value: "remembered:zac@exmaple.com" } });
    fireEvent.click(button("Remove saved address"));
    await waitFor(() => expect(second.choice.value).toBe("none"));
    expect(second.told()).toEqual([null, "", false]);
    expect(button("Undo")).toBeInTheDocument();
  });

  it("forgets the Undo once the tutor moves on", async () => {
    api.editResourceRecipient.mockResolvedValue({ remembered: [SAVED[0]], index: 1 });
    const { choice } = await renderPicker();
    fireEvent.change(choice, { target: { value: "remembered:zac@exmaple.com" } });
    fireEvent.click(button("Remove saved address"));
    await waitFor(() => expect(button("Undo")).toBeInTheDocument());
    fireEvent.change(choice, { target: { value: "parent:parent-1" } });
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("says so when an edit does not go through, and keeps what the tutor was doing", async () => {
    api.editResourceRecipient.mockRejectedValue(Object.assign(new Error("boom"), { code: "internal" }));
    const { choice, told } = await renderPicker();

    fireEvent.click(button("Edit saved address"));
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "zac2@example.com" } });
    fireEvent.click(button("Save address"));
    await waitFor(() => expect(screen.getByText("The change couldn't be saved. Try again.")).toBeInTheDocument());
    expect(screen.getByLabelText("Email address")).toHaveValue("zac2@example.com");
    expect(told()).toEqual([null, "", true]);
    fireEvent.click(button("Cancel edit"));

    fireEvent.click(button("Remove saved address"));
    await waitFor(() => expect(screen.getByText("The address couldn't be removed. Try again.")).toBeInTheDocument());
    expect(choice.value).toBe("remembered:zac@example.com");
    expect(options(choice)).toContain("Zac (zac@example.com)");
  });

  it("keeps the Undo on offer when putting an address back fails", async () => {
    api.editResourceRecipient.mockResolvedValueOnce({ remembered: [SAVED[1]], index: 0 });
    await renderPicker();
    fireEvent.click(button("Remove saved address"));
    await waitFor(() => expect(button("Undo")).toBeInTheDocument());

    api.editResourceRecipient.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(button("Undo"));
    await waitFor(() => expect(screen.getByText("zac@example.com couldn't be put back. Try again.")).toBeInTheDocument());

    api.editResourceRecipient.mockResolvedValueOnce({ remembered: SAVED, index: null });
    fireEvent.click(button("Try again"));
    await waitFor(() => expect(screen.getByLabelText("Send to").value).toBe("remembered:zac@example.com"));
    expect(api.editResourceRecipient).toHaveBeenLastCalledWith({ studentId: "student-1", action: "restore", email: "zac@example.com", name: "Zac", index: 0 });
  });

  it("drops an address another tutor removed while it was being corrected", async () => {
    api.editResourceRecipient.mockRejectedValue(Object.assign(new Error("That address is no longer saved for this student."), { code: "not-found" }));
    const { choice } = await renderPicker();
    fireEvent.click(button("Edit saved address"));
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "zac2@example.com" } });
    fireEvent.click(button("Save address"));
    await waitFor(() => expect(screen.getByText("That address is no longer saved for this student.")).toBeInTheDocument());
    expect(options(choice)).toEqual(["Zac F (zac@exmaple.com)", "Mei Chen (mei@example.com)", "Another email address…"]);
    expect(choice.value).toBe("other");
  });

  it("locks the edit with the rest of the form", async () => {
    render(<RecipientPicker disabled onChange={() => {}} studentId="student-1" />);
    expect(await screen.findByRole("button", { name: "Edit saved address" })).toBeDisabled();
    expect(button("Remove saved address")).toBeDisabled();
  });
});

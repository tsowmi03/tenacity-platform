import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({
  user: { uid: "tutor-1" },
  isAdmin: false,
}));

const api = vi.hoisted(() => ({
  cancelResourceJob: vi.fn(),
  deleteResourceJob: vi.fn(),
  downloadResourceJob: vi.fn(),
  downloadResourceUpload: vi.fn(),
  listStudentResourceJobs: vi.fn(),
  retryResourceJob: vi.fn(),
  submitResourceRevision: vi.fn(),
}));

vi.mock("../../AuthProvider", () => ({
  useAuth: () => authState,
}));

vi.mock("../../backend/resourcesApi", () => ({
  cancelResourceJob: api.cancelResourceJob,
  deleteResourceJob: api.deleteResourceJob,
  downloadResourceJob: api.downloadResourceJob,
  downloadResourceUpload: api.downloadResourceUpload,
  listStudentResourceJobs: api.listStudentResourceJobs,
  retryResourceJob: api.retryResourceJob,
  submitResourceRevision: api.submitResourceRevision,
}));

import { ToastProvider } from "../ToastProvider";
import ResourceQueuePanel from "./ResourceQueuePanel";

function renderWithToast(ui) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

beforeEach(() => {
  authState.user = { uid: "tutor-1" };
  authState.isAdmin = false;
  Object.values(api).forEach((mock) => mock.mockReset());
});

afterEach(() => {
  cleanup();
});

describe("ResourceQueuePanel generation details", () => {
  it("shows the prompt, type, and attached files for an active job", () => {
    renderWithToast(
      <ResourceQueuePanel
        jobs={[
          {
            id: "job-1",
            jobId: "job-1",
            createdBy: "tutor-1",
            status: "processing",
            studentName: "Ann",
            resourceType: "worksheet",
            subject: "maths",
            year: 8,
            answerMode: "answers",
            customPrompt: "Focus on index laws, 10 questions.",
            uploadedFiles: [{ name: "term1-scope.pdf", path: "resources/uploads/tutor-1/x.pdf" }],
            createdByName: "Tutor One",
          },
        ]}
        loading={false}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "View generation details" }));

    expect(screen.getByText("Focus on index laws, 10 questions.")).toBeInTheDocument();
    expect(screen.getByText("Tutor One")).toBeInTheDocument();
    // Worksheet appears in both the row title and the modal Type row.
    expect(screen.getAllByText("Worksheet").length).toBeGreaterThan(1);

    // The attached file is a link that downloads it from storage.
    fireEvent.click(screen.getByText("term1-scope.pdf"));
    expect(api.downloadResourceUpload).toHaveBeenCalledWith({
      name: "term1-scope.pdf",
      path: "resources/uploads/tutor-1/x.pdf",
    });
  });

  // RES-131. A question whose diagram couldn't be made is replaced; the
  // details say which question, and why.
  it("lists the questions that were replaced, and why", () => {
    renderWithToast(
      <ResourceQueuePanel
        historyJobs={[
          {
            id: "job-3",
            jobId: "job-3",
            createdBy: "tutor-1",
            status: "complete",
            studentName: "Cy",
            resourceType: "worksheet",
            subject: "maths",
            year: 10,
            answerMode: "answers",
            customPrompt: "Tangents",
            uploadedFiles: [],
            replacedQuestions: [
              { label: "Question 4", with: "written", cause: "diagram", note: "Its diagram couldn't be made, so it was replaced with a new question on the same skill that doesn't need one." },
              { label: "Question 7", with: "textbook", cause: "diagram" },
            ],
          },
        ]}
        jobs={[]}
        loading={false}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /History/ }));
    fireEvent.click(screen.getByRole("button", { name: "View generation details" }));

    expect(screen.getByText("Questions replaced")).toBeInTheDocument();
    expect(screen.getByText(/Question 4: Its diagram couldn't be made, so it was replaced/)).toBeInTheDocument();
    expect(screen.getByText("Question 7: Replaced with a new question on the same skill.")).toBeInTheDocument();
    expect(screen.queryByText("Diagrams left out")).not.toBeInTheDocument();
  });

  it("opens details from history and notes when there is no prompt or files", () => {
    renderWithToast(
      <ResourceQueuePanel
        historyJobs={[
          {
            id: "job-2",
            jobId: "job-2",
            createdBy: "tutor-1",
            status: "complete",
            studentName: "Bob",
            resourceType: "annotation-task",
            subject: "english",
            year: 9,
            answerMode: "answers",
            customPrompt: "",
            uploadedFiles: [],
          },
        ]}
        jobs={[]}
        loading={false}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /History/ }));
    fireEvent.click(screen.getByRole("button", { name: "View generation details" }));

    expect(screen.getByText("No custom prompt provided")).toBeInTheDocument();
    expect(screen.getByText("No files attached")).toBeInTheDocument();
    expect(screen.getByText("Marking guide")).toBeInTheDocument(); // english answerMode label (none)
  });

  it("shows another tutor's reference name without offering a forbidden download", () => {
    renderWithToast(
      <ResourceQueuePanel
        historyJobs={[
          {
            id: "job-3",
            createdBy: "tutor-2",
            status: "complete",
            studentName: "Cara",
            resourceType: "worksheet",
            uploadedFiles: [
              { name: "private-reference.pdf", path: "resources/uploads/tutor-2/private.pdf" },
            ],
          },
        ]}
        jobs={[]}
        loading={false}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /History/ }));
    fireEvent.click(screen.getByRole("button", { name: "View generation details" }));

    const fileName = screen.getByText("private-reference.pdf");
    expect(fileName.closest("button")).toBeNull();
    expect(api.downloadResourceUpload).not.toHaveBeenCalled();
  });

  it("reports the retry and its reason without naming any model or provider", () => {
    renderWithToast(
      <ResourceQueuePanel
        historyJobs={[{
          id: "job-fallback",
          jobId: "job-fallback",
          createdBy: "tutor-1",
          status: "complete",
          studentName: "Dana",
          resourceType: "practice-paper",
          subject: "english",
          year: 10,
          modelChoice: "claude-opus-5",
          requestedModel: "claude-opus-5",
          effectiveModel: "gpt-5.6-sol",
          effectiveProvider: "openai",
          fallbackUsed: true,
          failover: {
            reasonCode: "provider_overloaded",
            safeReason: "The selected AI provider was temporarily unavailable.",
          },
          failoverQueuedAtIso: "2026-08-24T08:00:00.000Z",
          sourcePlanner: {
            effectiveModel: "gpt-5.6-terra",
            fallbackUsed: true,
            alternateWorkRequired: true,
          },
        }]}
        jobs={[]}
        loading={false}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /History/ }));
    expect(screen.getByText("Retried with backup")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View generation details" }));

    expect(screen.getByText("Retried on a backup provider")).toBeInTheDocument();
    expect(screen.getByText("The selected AI provider was temporarily unavailable.")).toBeInTheDocument();
    expect(screen.getByText("Backup curator used · Alternate work selected")).toBeInTheDocument();

    // No model or provider identity anywhere on the row or in the modal.
    expect(screen.queryByText(/Claude|Opus|GPT|Sol|Terra|OpenAI|Anthropic/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Requested model|Effective model|Effective provider/))
      .not.toBeInTheDocument();
  });
});

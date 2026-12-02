import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listResourceRecipients: vi.fn(() => Promise.resolve({ remembered: [], parents: [], staff: [] })),
  uploadResourceReference: vi.fn(),
}));

vi.mock("../../AuthProvider", () => ({
  useAuth: () => ({ user: { uid: "tutor-1" } }),
}));

vi.mock("../../backend/resourcesApi", () => ({
  downloadResourceJob: vi.fn(),
  findSimilarResources: vi.fn(),
  listResourceRecipients: api.listResourceRecipients,
  resourceJobUploadedFiles: (job) => job.uploadedFiles || [],
  uploadResourceReference: api.uploadResourceReference,
}));

import { ToastProvider } from "../ToastProvider";
import ResourceJobBuilder from "./ResourceJobBuilder";

function renderBuilder(props = {}) {
  return render(
    <ToastProvider>
      <ResourceJobBuilder
        onSubmitJobs={vi.fn()}
        students={[]}
        studentsLoading={false}
        {...props}
      />
    </ToastProvider>
  );
}

describe("resource answer options", () => {
  beforeEach(() => {
    api.uploadResourceReference.mockReset();
  });

  it("defaults question resources to no answers and offers three modes", () => {
    renderBuilder();

    fireEvent.click(screen.getByRole("button", { name: "Worksheet" }));

    const noAnswers = screen.getByRole("button", { name: "No answers" });
    expect(noAnswers).toHaveClass("active");
    expect(screen.getByRole("button", { name: "Answers only" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Answers with working out" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Answers with working out" }));
    expect(screen.getByRole("button", { name: "Answers with working out" })).toHaveClass("active");
    expect(screen.getByText("Includes final answers with step-by-step working.")).toBeInTheDocument();
  });

  // RES-60.
  // RES-71: textbook (question bank) diagrams are always tried first, so there
  // is no setting to offer.
  it("has no textbook questions setting", () => {
    renderBuilder();

    fireEvent.click(screen.getByRole("button", { name: "Worksheet" }));
    expect(screen.queryByRole("group", { name: "Textbook questions" })).not.toBeInTheDocument();
  });

  it("uses English-specific labels for answer guidance", () => {
    renderBuilder();

    fireEvent.click(screen.getByRole("button", { name: "English" }));
    fireEvent.click(screen.getByRole("button", { name: "Annotation Task" }));

    expect(screen.getByRole("button", { name: "No answers" })).toHaveClass("active");
    expect(screen.getByRole("button", { name: "Marking guide" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Model answers" })).toBeInTheDocument();
  });

  it("defaults marks on for practice papers and off for other question resources", () => {
    renderBuilder();

    fireEvent.click(screen.getByRole("button", { name: "Worksheet" }));
    expect(screen.getByRole("switch", { name: "Show marks beside questions" }))
      .toHaveAttribute("aria-checked", "false");

    fireEvent.click(screen.getByRole("button", { name: "Practice Paper" }));
    expect(screen.getByRole("switch", { name: "Show marks beside questions" }))
      .toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("button", { name: "Study Guide" }));
    expect(screen.queryByRole("switch", { name: "Show marks beside questions" }))
      .not.toBeInTheDocument();
  });

  it("submits the tutor's marks visibility choice with the job", async () => {
    const onSubmitJobs = vi.fn().mockResolvedValue({ ok: true });
    renderBuilder({
      onSubmitJobs,
      students: [{ id: "student-1", displayName: "Mei Tanaka", grade: 8 }],
    });

    fireEvent.click(screen.getByRole("button", { name: "Search by name or year..." }));
    fireEvent.click(screen.getByText("Mei Tanaka"));
    fireEvent.click(screen.getByRole("button", { name: "Worksheet" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show marks beside questions" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(onSubmitJobs).toHaveBeenCalledTimes(1));
    expect(onSubmitJobs.mock.calls[0][0][0].showMarks).toBe(true);
  });

  it("defaults to GPT, lets the tutor choose Claude, and submits that choice", async () => {
    const onSubmitJobs = vi.fn().mockResolvedValue({ ok: true });
    renderBuilder({
      onSubmitJobs,
      students: [{ id: "student-1", displayName: "Mei Tanaka", grade: 8 }],
    });

    // Collapsed, the disclosure names no model at all - that is the point of
    // RES-27. The selector is still reachable for a tutor who looks for it.
    const generationSettings = screen.getByText("Generation settings").closest("details");
    expect(generationSettings).not.toHaveAttribute("open");
    expect(generationSettings.querySelector("summary"))
      .not.toHaveTextContent(/GPT|Claude|Opus|Sol/);
    fireEvent.click(screen.getByText("Generation settings"));
    expect(generationSettings).toHaveAttribute("open");

    const gpt = screen.getByRole("button", { name: "GPT — Default" });
    const claude = screen.getByRole("button", { name: "Claude" });
    expect(gpt).toHaveAttribute("aria-pressed", "true");
    expect(gpt.closest(".rg-model-segments")).toHaveAttribute("data-selected", "first");

    fireEvent.click(screen.getByRole("button", { name: "Search by name or year..." }));
    fireEvent.click(screen.getByText("Mei Tanaka"));
    fireEvent.click(screen.getByRole("button", { name: "Worksheet" }));
    fireEvent.click(claude);
    expect(claude).toHaveAttribute("aria-pressed", "true");
    expect(claude.closest(".rg-model-segments")).toHaveAttribute("data-selected", "second");
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(onSubmitJobs).toHaveBeenCalledTimes(1));
    expect(onSubmitJobs.mock.calls[0][0][0].modelChoice).toBe("anthropic");
  });

  it("submits the default model without the tutor opening generation settings", async () => {
    const onSubmitJobs = vi.fn().mockResolvedValue({ ok: true });
    renderBuilder({
      onSubmitJobs,
      students: [{ id: "student-1", displayName: "Mei Tanaka", grade: 8 }],
    });

    fireEvent.click(screen.getByRole("button", { name: "Search by name or year..." }));
    fireEvent.click(screen.getByText("Mei Tanaka"));
    fireEvent.click(screen.getByRole("button", { name: "Worksheet" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(onSubmitJobs).toHaveBeenCalledTimes(1));
    expect(onSubmitJobs.mock.calls[0][0][0].modelChoice).toBe("openai");
  });

  it("marks the collapsed disclosure as changed once the tutor overrides the model", () => {
    renderBuilder({
      students: [{ id: "student-1", displayName: "Mei Tanaka", grade: 8 }],
    });

    const summary = screen.getByText("Generation settings").closest("summary");
    expect(summary).not.toHaveTextContent("Changed");

    fireEvent.click(screen.getByText("Generation settings"));
    fireEvent.click(screen.getByRole("button", { name: "Claude" }));

    expect(summary).toHaveTextContent("Changed");
  });

  it("preserves the requested model when editing a historical job", () => {
    renderBuilder({
      prefill: {
        resourceType: "worksheet",
        subject: "maths",
        year: 8,
        studentId: "student-1",
        studentName: "Mei Tanaka",
        requestedModel: "claude-opus-5",
      },
      students: [{ id: "student-1", displayName: "Mei Tanaka", grade: 8 }],
    });

    fireEvent.click(screen.getByText("Generation settings"));
    expect(screen.getByRole("button", { name: "Claude" }))
      .toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the chosen model on a staged job, unnamed, while the next draft resets to the default", () => {
    renderBuilder({
      students: [{ id: "student-1", displayName: "Mei Tanaka", grade: 8 }],
    });

    fireEvent.click(screen.getByRole("button", { name: "Search by name or year..." }));
    fireEvent.click(screen.getByText("Mei Tanaka"));
    fireEvent.click(screen.getByRole("button", { name: "Worksheet" }));
    fireEvent.click(screen.getByText("Generation settings"));
    fireEvent.click(screen.getByRole("button", { name: "Claude" }));
    fireEvent.click(screen.getByRole("button", { name: "Add another" }));

    // The staged row describes the resource, not the model behind it.
    expect(screen.getByText(/Year 8 Maths/)).toBeInTheDocument();
    expect(screen.queryByText(/Year 8 Maths · (GPT|Claude)/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "GPT — Default" }))
      .toHaveAttribute("aria-pressed", "true");
  });
});

describe("resource reference documents", () => {
  beforeEach(() => {
    api.uploadResourceReference.mockReset();
    api.uploadResourceReference.mockImplementation(({ file }) => ({
      task: { cancel: vi.fn() },
      promise: Promise.resolve({
        uploadedFilePath: `resources/uploads/tutor-1/${file.name}`,
        uploadedFileName: file.name,
      }),
    }));
  });

  it("uploads and lists multiple reference documents", async () => {
    const { container } = renderBuilder();
    const input = container.querySelector('input[type="file"]');
    const files = [
      new File(["paper"], "paper.pdf", { type: "application/pdf" }),
      new File(["scope"], "scope.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    ];

    expect(input).toHaveAttribute("multiple");
    fireEvent.change(input, { target: { files } });

    await waitFor(() => {
      expect(screen.getByText("2 reference documents")).toBeInTheDocument();
    });
    expect(screen.getByText("paper.pdf")).toBeInTheDocument();
    expect(screen.getByText("scope.docx")).toBeInTheDocument();
    expect(api.uploadResourceReference).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Remove paper.pdf" }));
    expect(screen.queryByText("paper.pdf")).not.toBeInTheDocument();
    expect(screen.getByText("1 reference document")).toBeInTheDocument();
  });

  it("accepts Markdown and plain-text reference documents", async () => {
    const { container } = renderBuilder();
    const input = container.querySelector('input[type="file"]');
    const files = [
      new File(["# Outcomes"], "outcomes.md", { type: "text/markdown" }),
      new File(["Tutor notes"], "notes.txt", { type: "text/plain" }),
    ];

    expect(input).toHaveAttribute("accept", expect.stringContaining(".md"));
    expect(input).toHaveAttribute("accept", expect.stringContaining(".txt"));
    fireEvent.change(input, { target: { files } });

    await waitFor(() => {
      expect(screen.getByText("2 reference documents")).toBeInTheDocument();
    });
    expect(screen.getByText("outcomes.md")).toBeInTheDocument();
    expect(screen.getByText("notes.txt")).toBeInTheDocument();
    expect(api.uploadResourceReference).toHaveBeenCalledTimes(2);
  });

  it("rejects unsupported reference document types", async () => {
    const { container } = renderBuilder();
    const file = new File(["binary"], "archive.zip", { type: "application/zip" });

    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [file] },
    });

    expect(
      await screen.findByText(/“archive\.zip” isn't supported\. Upload PDF, Word/)
    ).toBeInTheDocument();
    expect(api.uploadResourceReference).not.toHaveBeenCalled();
  });

  it("accepts images, including iPhone HEIC photos", async () => {
    const { container } = renderBuilder();
    const input = container.querySelector('input[type="file"]');
    for (const ext of [".heic", ".jpg", ".png", ".webp", ".gif", ".bmp", ".tiff", ".csv",
      ".pptx", ".ppt", ".ppsx", ".pps", ".doc", ".odt", ".rtf", ".xlsx", ".xls"]) {
      expect(input.getAttribute("accept").split(",")).toContain(ext);
    }
    fireEvent.change(input, {
      target: { files: [new File(["img"], "IMG_0042.HEIC", { type: "image/heic" })] },
    });
    await waitFor(() => {
      expect(screen.getByText("IMG_0042.HEIC")).toBeInTheDocument();
    });
  });

  it("refuses Office files over 30 MB, suggesting a PDF", async () => {
    const { container } = renderBuilder();
    const deck = new File(["x"], "Term 3.pptx", { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
    Object.defineProperty(deck, "size", { value: 31 * 1024 * 1024 });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [deck] } });
    expect(await screen.findByText(/“Term 3\.pptx” is over 30 MB\. Save it as a PDF/)).toBeInTheDocument();
    expect(api.uploadResourceReference).not.toHaveBeenCalled();
  });

  it("states the file limits and refuses files over 50 MB", async () => {
    const { container } = renderBuilder();
    expect(screen.getByText(/up to 5 files, 50 MB \(Office files 30 MB\) and 100 pages, slides or sheets each/)).toBeInTheDocument();
    const big = new File(["x"], "scans.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: 50 * 1024 * 1024 + 1 });
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [big] } });
    expect(await screen.findByText(/“scans\.pdf” is over 50 MB/)).toBeInTheDocument();
    expect(api.uploadResourceReference).not.toHaveBeenCalled();
  });

  it("submits all uploaded references with the staged job", async () => {
    const onSubmitJobs = vi.fn().mockResolvedValue({ ok: true });
    const { container } = renderBuilder({
      onSubmitJobs,
      students: [{ id: "student-1", displayName: "Mei Tanaka", grade: 8 }],
    });

    fireEvent.click(screen.getByRole("button", { name: "Search by name or year..." }));
    fireEvent.click(screen.getByText("Mei Tanaka"));
    fireEvent.click(screen.getByRole("button", { name: "Worksheet" }));

    const files = [
      new File(["paper"], "paper.pdf", { type: "application/pdf" }),
      new File(["scope"], "scope.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    ];
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files },
    });

    await waitFor(() => {
      expect(screen.getByText("2 reference documents")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => {
      expect(onSubmitJobs).toHaveBeenCalledTimes(1);
    });
    expect(onSubmitJobs.mock.calls[0][0][0].uploadedFiles).toEqual([
      {
        path: "resources/uploads/tutor-1/paper.pdf",
        name: "paper.pdf",
      },
      {
        path: "resources/uploads/tutor-1/scope.docx",
        name: "scope.docx",
      },
    ]);
  });

  it("rejects selections above the five-file limit", async () => {
    const { container } = renderBuilder();
    const files = Array.from({ length: 6 }, (_, index) =>
      new File([`file-${index}`], `file-${index}.pdf`, { type: "application/pdf" })
    );

    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files },
    });

    expect(await screen.findByText("Add up to 5 reference documents.")).toBeInTheDocument();
    expect(api.uploadResourceReference).not.toHaveBeenCalled();
  });
});

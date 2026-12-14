"use strict";

// RES-49, RES-128. The check of the printed pages: a plain scan for code and
// Claude's look at the layout. Fixes are applied, the document is rebuilt and
// the new pages are checked again. What survives becomes a tutor warning,
// except code the scan still finds, which holds the booklet back.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const { Document, Packer } = require("docx");

const {
  VISUAL_CHECK_STAGE_ID,
  findLayoutFaults,
  layoutWarnings,
  parseQuestionRef,
  planLayoutFixes,
  resolveQuestion,
} = require("../../src/resources/visualCheck");
const { responseLineCount } = require("../../src/resources/builder/shared");
const { layoutDiagramBlock, lineItems } = require("../../src/resources/builder/questionLayout");
const { runGenerationPipeline, runVisualCheck } = require("../../src/resources");

const fault = (kind, question = "", extra = {}) => ({ page: 3, kind, question, excerpt: "", description: "d", ...extra });

function paper() {
  return {
    title: "Year 8 Paper",
    subject: "maths",
    year: 8,
    questions: [
      { number: 1, stem: "Find the area.", marks: 2, diagram: { type: "source-image", image: Buffer.from("x"), width: 400, height: 300 } },
      { number: 2, stem: "Solve each equation.", marks: 4, parts: [
        { label: "a", stem: "3y = 18", marks: 1 },
        { label: "b", stem: "Sketch y = 2x.", marks: 3, diagram: { type: "number-plane" } },
      ] },
      { number: 3, stem: "Write \\frac{1}{2} as a decimal.", marks: 1 },
    ],
    answers: [{ questionNumber: 1, answer: "12" }],
  };
}

describe("question references", () => {
  it("reads the ways a page prints a question number", () => {
    assert.deepEqual(parseQuestionRef("7"), { number: 7, part: null });
    assert.deepEqual(parseQuestionRef("Q7"), { number: 7, part: null });
    assert.deepEqual(parseQuestionRef("Question 12"), { number: 12, part: null });
    assert.deepEqual(parseQuestionRef("7(b)"), { number: 7, part: "b" });
    assert.deepEqual(parseQuestionRef("7 b"), { number: 7, part: "b" });
    assert.deepEqual(parseQuestionRef("2(ii)"), { number: 2, part: "ii" });
    assert.equal(parseQuestionRef("the cover"), null);
  });

  it("finds a part, and refuses a number two questions share", () => {
    const resource = paper();
    assert.equal(resolveQuestion(resource, "2(b)").part, resource.questions[1].parts[1]);
    // A booklet's sub-topics restart their numbering.
    const booklet = { subTopics: [{ questions: [{ number: 1, stem: "a" }] }, { questions: [{ number: 1, stem: "b" }] }] };
    assert.equal(resolveQuestion(booklet, "1"), null);
    // Answer rows name questions but never are one.
    assert.equal(resolveQuestion(resource, "1").question, resource.questions[0]);
  });
});

describe("planLayoutFixes", () => {
  const plan = (resource, faults, subject = "maths") => planLayoutFixes({ resource, faults, subject, responseLineCount });

  it("prints a clipped or oversized diagram smaller, and a tiny one larger", () => {
    const resource = paper();
    const result = plan(resource, [fault("diagram_clipped", "1"), fault("diagram_too_small", "2(b)")]);
    assert.equal(result.applied.length, 2);
    assert.equal(resource.questions[0].diagram.printSize, "smaller");
    assert.equal(resource.questions[1].parts[1].diagram.printSize, "larger");
  });

  it("only resizes a diagram once", () => {
    const resource = paper();
    resource.questions[0].diagram.printSize = "smaller";
    const result = plan(resource, [fault("diagram_too_small", "1"), fault("diagram_clipped", "1")]);
    assert.equal(result.applied.length, 0);
    assert.equal(result.unresolved.length, 2);
  });

  it("starts the next question on a near-blank page by shrinking its diagram", () => {
    const resource = paper();
    assert.equal(plan(resource, [fault("blank_page", "1")]).applied.length, 1);
    assert.equal(resource.questions[0].diagram.printSize, "smaller");
    // No diagram to shrink: left for the tutor.
    assert.equal(plan(paper(), [fault("blank_page", "3")]).unresolved.length, 1);
  });

  it("adds or removes answer lines from what actually printed", () => {
    const resource = paper();
    assert.equal(responseLineCount(resource.questions[0]), 6);
    plan(resource, [fault("answer_space_short", "1"), fault("answer_space_excess", "2(a)")]);
    assert.equal(resource.questions[0].answerLines, 9);
    assert.equal(resource.questions[1].parts[0].answerLines, 2);
    assert.equal(responseLineCount(resource.questions[0]), 9, "the builder honours the adjustment");
  });

  it("swaps lines for blank space in maths only", () => {
    const resource = paper();
    plan(resource, [fault("answer_space_wrong_kind", "2(b)")]);
    assert.equal(resource.questions[1].parts[1].answerSpace, "blank");
    const english = { questions: [{ number: 1, stem: "Explain.", marks: 4 }] };
    assert.equal(plan(english, [fault("answer_space_wrong_kind", "1")], "english").unresolved.length, 1);
  });

  it("hands text printed as code to the rewrite, in every subject", () => {
    const result = plan(paper(), [fault("raw_markup", "3", { excerpt: "\\frac{1}{2}" })]);
    assert.deepEqual(result.markupFaults.map((found) => found.excerpt), ["\\frac{1}{2}"]);
    assert.equal(result.unresolved.length, 0);
    // English prints code too: a Markdown marker that was never made bold.
    assert.equal(plan(paper(), [fault("raw_markup", "3", { excerpt: "**bold**" })], "english").markupFaults.length, 1);
  });

  it("leaves faults with no fix, or no question it can place, to the tutor", () => {
    const result = plan(paper(), [fault("diagram_missing", "3"), fault("numbering"), fault("diagram_clipped", "9")]);
    assert.equal(result.applied.length, 0);
    assert.equal(result.unresolved.length, 3);
  });
});

describe("layoutWarnings", () => {
  it("names the page and question and says what to do", () => {
    const [warning] = layoutWarnings([fault("diagram_clipped", "7")]);
    assert.equal(warning.code, "VISUAL_LAYOUT_FAULT");
    assert.equal(warning.message, "Page 3, Question 7 has a diagram that is cut off. Resize it before printing.");
    const [raw] = layoutWarnings([fault("raw_markup", "", { page: 9, excerpt: "x^{2}" })]);
    assert.match(raw.message, /^Page 9 shows raw code where formatted maths or text should be\. Retype it before printing\. \(“x\^\{2\}”\)$/);
  });
});

describe("findLayoutFaults", () => {
  it("sends the PDF as a document and keeps only well-formed, distinct faults", async () => {
    const requests = [];
    const callAi = async (request) => {
      requests.push(request);
      return { parsed: { faults: [
        fault("diagram_clipped", "4"),
        fault("diagram_clipped", "4"),
        { page: 2, kind: "not_a_kind", question: "", excerpt: "", description: "" },
        // An answers table read as answer space: no question, dropped.
        fault("answer_space_excess", ""),
        fault("raw_markup", "", { page: 0, excerpt: "\\sqrt{2}" }),
      ] } };
    };
    const faults = await findLayoutFaults({ pdfBuffer: Buffer.from("%PDF-1.7"), job: { subject: "maths", year: 8 }, callAi, model: "claude-sonnet-5-5" });
    assert.equal(faults.length, 2);
    assert.equal(faults[1].page, null);
    const [request] = requests;
    assert.equal(request.stageId, VISUAL_CHECK_STAGE_ID);
    assert.equal(request.bestEffort, true);
    const [doc] = request.messages[0].content;
    assert.equal(doc.type, "document");
    assert.equal(doc.source.media_type, "application/pdf");
    assert.equal(Buffer.from(doc.source.data, "base64").toString(), "%PDF-1.7");
    assert.ok(request.responseSchema.properties.faults);
  });

  it("refuses to run without an Anthropic model", async () => {
    await assert.rejects(findLayoutFaults({ pdfBuffer: Buffer.from("%PDF"), callAi: async () => ({}), model: null }), /No Anthropic model/);
  });
});

// The widths of the images a block lays out, in EMU.
async function imageWidths(elements) {
  const buffer = await Packer.toBuffer(new Document({ sections: [{ children: elements }] }));
  const xml = await (await JSZip.loadAsync(buffer)).file("word/document.xml").async("string");
  return [...xml.matchAll(/<wp:extent cx="(\d+)"/g)].map((m) => Number(m[1]));
}

describe("printSize in the question layout", () => {
  const png = require("sharp")({ create: { width: 600, height: 400, channels: 3, background: "#fff" } }).png().toBuffer();
  const block = async (printSize) => layoutDiagramBlock({
    lead: [],
    follow: lineItems([], 400),
    diagram: { type: "source-image", image: await png, width: 600, height: 400, ...(printSize ? { printSize } : {}) },
    context: { label: "Q1" },
    alignBefore: 0,
  });

  it("prints smaller at two thirds and larger above the default", async () => {
    const [normal] = await imageWidths(await block(null));
    const [smaller] = await imageWidths(await block("smaller"));
    const [larger] = await imageWidths(await block("larger"));
    assert.ok(Math.abs(smaller / normal - 2 / 3) < 0.02, `${smaller} vs ${normal}`);
    assert.ok(larger > normal * 1.2, `${larger} vs ${normal}`);
  });
});

// RES-164. The page check's resize must survive the rebuild's validation:
// a drawn diagram was rejected for carrying printSize, and left out.
describe("printSize on drawn diagrams", () => {
  const { validateDiagram } = require("../../src/resources/builder/validation");
  const { fixtureDiagramEntries } = require("../../src/resources/diagramRegistry");
  const fixtures = fixtureDiagramEntries().filter((entry) => {
    try { validateDiagram(structuredClone(entry.fixture), "diagram"); return true; } catch { return false; }
  });

  it("is accepted on every diagram type", () => {
    assert.ok(fixtures.length > 20, `only ${fixtures.length} fixtures validate`);
    assert.ok(fixtures.some((entry) => entry.type === "coordinate-plane"));
    for (const entry of fixtures) {
      for (const printSize of ["smaller", "larger"]) {
        assert.doesNotThrow(() => validateDiagram({ ...structuredClone(entry.fixture), printSize }, "diagram"), `${entry.type} ${printSize}`);
      }
    }
  });

  it("still rejects another size and an unknown field", () => {
    const { fixture } = fixtures.find((entry) => entry.type === "coordinate-plane");
    assert.throws(() => validateDiagram({ ...structuredClone(fixture), printSize: "huge" }, "diagram"), /printSize must be one of/);
    assert.throws(() => validateDiagram({ ...structuredClone(fixture), printScale: 2 }, "diagram"), /printScale is not supported/);
  });

  it("prints a resized drawn diagram at the new size", async () => {
    const { fixture } = fixtures.find((entry) => entry.type === "coordinate-plane");
    const block = (printSize) => layoutDiagramBlock({
      lead: [], follow: lineItems([], 400), context: { label: "Q1" }, alignBefore: 0,
      diagram: { ...structuredClone(fixture), ...(printSize ? { printSize } : {}) },
    });
    const [normal] = await imageWidths(await block(null));
    const [smaller] = await imageWidths(await block("smaller"));
    assert.ok(smaller < normal * 0.75, `${smaller} vs ${normal}`);
  });
});

describe("runVisualCheck", () => {
  const job = { jobId: "job-1", subject: "maths", year: 8, resourceType: "worksheet" };
  const built = () => ({ buffer: Buffer.from("PK first"), warnings: [], resource: paper() });
  const converter = (log = []) => ({ async convert({ docxBuffer }) { log.push(docxBuffer.toString()); return Buffer.from(`%PDF of ${docxBuffer}`); } });

  it("skips without a converter, delivering the build unchanged", async () => {
    const original = built();
    const result = await runVisualCheck({ job, built: original, fileName: "a.docx", pdfConverter: null, callAi: async () => ({}), rebuild: async () => assert.fail("no rebuild") });
    assert.equal(result.built, original);
    assert.equal(result.pdf, null);
    assert.deepEqual(result.warnings, []);
  });

  it("delivers the first PDF as the preview when the layout is fine", async () => {
    const result = await runVisualCheck({ job, built: built(), fileName: "a.docx", pdfConverter: converter(),
      callAi: async () => ({ parsed: { faults: [] } }), rebuild: async () => assert.fail("no rebuild") });
    assert.equal(result.pdf.toString(), "%PDF of PK first");
    assert.equal(result.summary.outcome, "passed");
  });

  // RES-40. The layout pass reads the converted pages before the model does.
  const header = ["Year 8 Paper", "Maths"];
  const page = (number, ...lines) => [...header, `Mei | Tenacity Tutoring - Determination Meets Success. Page ${number}`, ...lines].join("\n");
  const longPage = (number, first) => page(number, first, ...Array.from({ length: 30 }, (_, i) => `Line ${i + 1}`));
  const pagesOf = (layouts) => async (pdf) => layouts[pdf.toString()];

  it("joins a section to a page left with a few lines, when that saves a page (RES-40)", async () => {
    const converted = [];
    let rebuiltFrom = null;
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(converted),
      callAi: async () => ({ parsed: { faults: [] } }),
      rebuild: async (resource) => { rebuiltFrom = resource; return { buffer: Buffer.from("PK joined"), warnings: [], resource }; },
      readPages: pagesOf({
        "%PDF of PK first": [longPage(1, "Stimulus booklet"), page(2, "the last two lines", "of the text."), longPage(3, "Section A")],
        "%PDF of PK joined": [longPage(1, "Stimulus booklet"), longPage(2, "the last two lines")],
      }),
    });
    assert.deepEqual(rebuiltFrom.layout, { joinBefore: ["Section A"] });
    assert.deepEqual(converted, ["PK first", "PK joined"]);
    assert.equal(result.built.buffer.toString(), "PK joined");
    assert.equal(result.pdf.toString(), "%PDF of PK joined", "the preview and the model's check use the joined pages");
    assert.equal(result.summary.outcome, "passed");
  });

  it("keeps the first build's warnings when a rebuild replaces it (RES-40)", async () => {
    const omitted = { code: "OPTIONAL_DIAGRAM_OMITTED", message: "Question 4's diagram could not be drawn and was left out." };
    const notation = { code: "MATH_NOTATION_FALLBACK", message: "Some maths is shown as plain text." };
    const first = () => ({ ...built(), warnings: [omitted, notation] });
    const layouts = pagesOf({
      "%PDF of PK first": [longPage(1, "Stimulus booklet"), page(2, "the last two lines"), longPage(3, "Section A")],
      "%PDF of PK joined": [longPage(1, "Stimulus booklet"), longPage(2, "the last two lines")],
    });
    // The layout pass changes no content: every earlier warning still holds.
    const joined = await runVisualCheck({
      job, built: first(), fileName: "a.docx", pdfConverter: converter(), callAi: async () => ({ parsed: { faults: [] } }),
      rebuild: async (resource) => ({ buffer: Buffer.from("PK joined"), warnings: [notation], resource }), readPages: layouts,
    });
    assert.deepEqual(joined.built.warnings, [omitted, notation]);

    // A visual fix changes the content, so the rebuild speaks for itself,
    // apart from the diagram it can no longer know was left out.
    const fixedUp = await runVisualCheck({
      job, built: first(), fileName: "a.docx", pdfConverter: converter(),
      callAi: async () => ({ parsed: { faults: [fault("diagram_clipped", "1")] } }),
      rebuild: async (resource) => ({ buffer: Buffer.from("PK second"), warnings: [], resource }),
      readPages: async () => [longPage(1, "Questions")],
    });
    assert.deepEqual(fixedUp.built.warnings, [omitted]);
  });

  it("keeps the first build when joining saves no page, or the layout pass fails (RES-40)", async () => {
    const original = built();
    const same = [longPage(1, "Questions"), page(2, "one line"), longPage(3, "Answers")];
    const noGain = await runVisualCheck({
      job, built: original, fileName: "a.docx", pdfConverter: converter(),
      callAi: async () => ({ parsed: { faults: [] } }),
      rebuild: async (resource) => ({ buffer: Buffer.from("PK joined"), warnings: [], resource }),
      readPages: pagesOf({ "%PDF of PK first": same, "%PDF of PK joined": same }),
    });
    assert.equal(noGain.built, original);
    assert.equal(noGain.pdf.toString(), "%PDF of PK first");

    const failed = await runVisualCheck({
      job, built: original, fileName: "a.docx", pdfConverter: converter(),
      callAi: async () => ({ parsed: { faults: [] } }),
      rebuild: async () => assert.fail("no rebuild"),
      readPages: async () => { throw new Error("unreadable PDF"); },
    });
    assert.equal(failed.built, original);
    assert.equal(failed.summary.outcome, "passed");
  });

  // The model's reply for each PDF it is shown, keyed by the PDF's bytes.
  const looks = (byPdf) => async (request) => {
    const pdf = Buffer.from(request.messages[0].content[0].source.data, "base64").toString();
    return { parsed: { faults: byPdf[pdf] || [] } };
  };

  it("fixes what it can, rebuilds, checks the new pages and warns about the rest", async () => {
    const converted = [];
    let rebuiltFrom = null;
    const missing = fault("diagram_missing", "3", { page: 5 });
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(converted),
      callAi: looks({ "%PDF of PK first": [fault("diagram_clipped", "1"), missing], "%PDF of PK second": [missing] }),
      rebuild: async (resource) => { rebuiltFrom = resource; return { buffer: Buffer.from("PK second"), warnings: [], resource }; },
    });
    assert.equal(rebuiltFrom.questions[0].diagram.printSize, "smaller");
    assert.deepEqual(converted, ["PK first", "PK second"]);
    assert.equal(result.pdf.toString(), "%PDF of PK second");
    assert.equal(result.built.buffer.toString(), "PK second");
    assert.deepEqual(result.warnings.map((w) => w.message), ["Page 5, Question 3 refers to a diagram that isn't shown. Add it or reword the question before printing."]);
    assert.deepEqual({ ...result.summary, durationMs: 0, kinds: undefined, found: undefined },
      { outcome: "warnings", faults: 2, fixed: 1, warned: 1, kinds: undefined, rounds: 1, engine: "libreoffice", looked: true, found: undefined, durationMs: 0 });
    // What the first check found stays on the job, for the daily print check.
    assert.deepEqual(result.summary.found, [
      { page: 3, kind: "diagram_clipped", question: "1" },
      { page: 5, kind: "diagram_missing", question: "3" },
    ]);
  });

  it("does not count a fault fixed until the rebuilt pages no longer show it", async () => {
    // The fix was applied, but the model still sees the diagram cut off.
    const clipped = fault("diagram_clipped", "1");
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(),
      callAi: looks({ "%PDF of PK first": [clipped], "%PDF of PK second": [clipped] }),
      rebuild: async (resource) => ({ buffer: Buffer.from("PK second"), warnings: [], resource }),
    });
    assert.equal(result.summary.fixed, 0);
    assert.equal(result.summary.warned, 1);
    assert.equal(result.summary.rounds, 1);
    assert.match(result.warnings[0].message, /cut off/);
  });

  it("rewrites text the model saw printed as code, and passes once the new pages are clean", async () => {
    const sent = [];
    let rebuiltStem = null;
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(),
      callAi: looks({ "%PDF of PK first": [fault("raw_markup", "3", { excerpt: "\\frac{1}{2}" })] }),
      repairPrint: async ({ resource, faults, round }) => { sent.push({ round, excerpts: faults.map((f) => f.excerpt) }); resource.questions[2].stem = "Write one half as a decimal."; return 1; },
      rebuild: async (resource) => { rebuiltStem = resource.questions[2].stem; return { buffer: Buffer.from("PK fixed"), warnings: [], resource }; },
    });
    assert.deepEqual(sent, [{ round: 1, excerpts: ["\\frac{1}{2}"] }]);
    assert.equal(rebuiltStem, "Write one half as a decimal.");
    assert.equal(result.summary.outcome, "fixed");
    assert.equal(result.summary.fixed, 1);
    assert.equal(result.summary.warned, 0);
    assert.deepEqual(result.warnings, []);
  });

  it("warns about code only the model reported when the rewrite changes nothing", async () => {
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(),
      callAi: async () => ({ parsed: { faults: [fault("raw_markup", "3", { excerpt: "\\frac{1}{2}" })] } }),
      repairPrint: async () => 0,
      rebuild: async () => assert.fail("nothing to rebuild"),
    });
    assert.equal(result.summary.outcome, "warnings");
    assert.equal(result.summary.warned, 1);
    assert.match(result.warnings[0].message, /raw code/);
  });

  // RES-128. The plain scan reads the pages' text. Code it finds is a fact,
  // not an opinion, so it is the one fault that can hold a booklet back.
  const leaked = "3. Write \\frac{1}{2} as a decimal.";
  const clean = "3. Write one half as a decimal.";

  it("repairs code the plain scan finds, with no model looking, and delivers the clean rebuild", async () => {
    const sent = [];
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(), callAi: null,
      readPages: pagesOf({ "%PDF of PK first": [leaked], "%PDF of PK fixed": [clean] }),
      repairPrint: async ({ resource, faults }) => { sent.push(...faults); resource.questions[2].stem = clean; return 1; },
      rebuild: async (resource) => ({ buffer: Buffer.from("PK fixed"), warnings: [], resource }),
    });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].confirmed, true);
    assert.equal(sent[0].page, 1);
    assert.equal(sent[0].question, "3");
    assert.match(sent[0].excerpt, /\\frac\{1\}\{2\}/);
    assert.equal(result.pdf.toString(), "%PDF of PK fixed");
    assert.deepEqual({ outcome: result.summary.outcome, fixed: result.summary.fixed, warned: result.summary.warned, rounds: result.summary.rounds, looked: result.summary.looked },
      { outcome: "fixed", fixed: 1, warned: 0, rounds: 1, looked: false });
  });

  it("reports code once when the scan and the model both find it", async () => {
    const sent = [];
    await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(),
      readPages: pagesOf({ "%PDF of PK first": [leaked], "%PDF of PK fixed": [clean] }),
      callAi: looks({ "%PDF of PK first": [fault("raw_markup", "3", { page: 1, excerpt: "\\frac{1}{2}" })] }),
      repairPrint: async ({ resource, faults }) => { sent.push(...faults); resource.questions[2].stem = clean; return 1; },
      rebuild: async (resource) => ({ buffer: Buffer.from("PK fixed"), warnings: [], resource }),
    });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].confirmed, true);
  });

  it("holds the booklet back when code is still printed after three repair rounds", async () => {
    const converted = [];
    let builds = 0;
    await assert.rejects(runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(converted), callAi: null,
      // Every print of every rebuild still shows the code.
      readPages: async () => [leaked],
      repairPrint: async ({ resource, round }) => { resource.questions[2].stem = `attempt ${round}`; return 1; },
      rebuild: async (resource) => { builds += 1; return { buffer: Buffer.from(`PK round ${builds}`), warnings: [], resource }; },
    }), (err) => {
      assert.equal(err.code, "RESOURCE_PRINT_CHECK_FAILED");
      assert.equal(err.resourceControl, true);
      assert.match(err.message, /held back: page 1, Question 3 “.*frac/);
      assert.match(err.message, /Press Retry/);
      assert.equal(err.printSummary.outcome, "held_back");
      assert.equal(err.printSummary.rounds, 3);
      return true;
    });
    assert.deepEqual(converted, ["PK first", "PK round 1", "PK round 2", "PK round 3"]);
  });

  it("holds the booklet back when the scan finds code and nothing can rewrite it", async () => {
    await assert.rejects(runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(), callAi: null,
      readPages: async () => [leaked], rebuild: async () => assert.fail("nothing to rebuild"),
    }), { code: "RESOURCE_PRINT_CHECK_FAILED" });
  });

  it("does not treat a verified source text's own characters as a leak", async () => {
    const original = built();
    original.resource.stimulus = [{ label: "Text 1", title: "A Poem", body: "He wrote **never** in the margin.", verbatim: true }];
    const result = await runVisualCheck({
      job: { ...job, subject: "english" }, built: original, fileName: "a.docx", pdfConverter: converter(), callAi: null,
      readPages: async () => ["Text 1: A Poem\nHe wrote **never** in the margin."],
      repairPrint: async () => assert.fail("a quotation is never rewritten"),
      rebuild: async () => assert.fail("no rebuild"),
    });
    assert.equal(result.summary.outcome, "passed");
    assert.deepEqual(result.warnings, []);
  });

  it("never holds back a draft: it is delivered with its faults listed", async () => {
    const result = await runVisualCheck({
      job, built: built(), fileName: "a.docx", pdfConverter: converter(), callAi: null, draft: true,
      readPages: async () => [leaked],
      repairPrint: async () => assert.fail("a draft makes no further model call"),
      rebuild: async () => assert.fail("no rebuild"),
    });
    assert.equal(result.summary.outcome, "warnings");
    assert.match(result.warnings[0].message, /^Page 1, Question 3 shows raw code/);
  });

  it("stops the job when no PDF can be made, keeping the content for Retry", async () => {
    await assert.rejects(runVisualCheck({
      job, built: built(), fileName: "a.docx", callAi: null, rebuild: async () => assert.fail("no rebuild"),
      pdfConverter: { async convert() { throw new Error("503"); } },
    }), (err) => {
      assert.equal(err.code, "RESOURCE_PRINT_UNAVAILABLE");
      assert.equal(err.resourceControl, true);
      assert.match(err.message, /Press Retry/);
      return true;
    });
  });

  it("keeps the first build when the rebuild fails, and warns about every fault", async () => {
    const original = built();
    const result = await runVisualCheck({
      job, built: original, fileName: "a.docx", pdfConverter: converter(),
      callAi: async () => ({ parsed: { faults: [fault("answer_space_short", "1")] } }),
      rebuild: async () => { throw new Error("build broke"); },
    });
    assert.equal(result.built, original);
    assert.equal(result.pdf.toString(), "%PDF of PK first");
    assert.equal(result.warnings.length, 1);
  });

  it("delivers on the plain scan alone when the model call fails", async () => {
    const result = await runVisualCheck({ job, built: built(), fileName: "a.docx", pdfConverter: converter(),
      readPages: async () => [clean],
      callAi: async () => { throw new Error("overloaded"); }, rebuild: async () => assert.fail("no rebuild") });
    assert.equal(result.pdf.toString(), "%PDF of PK first");
    assert.deepEqual(result.warnings, []);
    assert.equal(result.summary.outcome, "passed");
    assert.equal(result.summary.looked, false);
  });

  it("lets a cancellation through", async () => {
    const cancelled = Object.assign(new Error("cancelled"), { resourceControl: true });
    await assert.rejects(runVisualCheck({ job, built: built(), fileName: "a.docx", pdfConverter: converter(),
      callAi: async () => { throw cancelled; }, rebuild: async () => null }), /cancelled/);
  });
});

describe("visual check in the generation pipeline", () => {
  const worksheet = {
    title: "Linear Equations Worksheet", subject: "maths", year: 8, topic: "Solving linear equations", totalMarks: 2,
    questions: [{ number: 1, stem: "Solve 2x + 3 = 11.", marks: 2, parts: null }],
    answers: [{ questionNumber: 1, partLabel: null, answer: "x = 4" }],
  };
  function storage() {
    const saved = [];
    return { saved, bucket: () => ({ file: (path) => ({ async save(buffer) { saved.push({ path, buffer }); }, async download() { return [Buffer.from("")]; } }) }) };
  }

  it("stores the checked PDF as the preview and adds the warnings to the job", async () => {
    const store = storage();
    const converted = [];
    let looked = 0;
    const result = await runGenerationPipeline({
      jobId: "job-1", attemptId: "attempt-1", createdBy: "tutor-1", studentName: "Mei Tanaka", subject: "maths", year: 8,
      resourceType: "worksheet", model: "claude-sonnet-4-6", customPrompt: "",
    }, {
      storage: store, anthropicApiKey: "test-key", clock: () => new Date("2026-11-19T00:00:00Z"),
      pdfConverter: { async convert({ docxBuffer }) { converted.push(docxBuffer.length); return Buffer.from("%PDF-1.7 checked"); } },
      callAi: async (request) => {
        if (request.stageId !== VISUAL_CHECK_STAGE_ID) return { parsed: worksheet, raw: JSON.stringify(worksheet) };
        looked += 1;
        // The second look, at the rebuilt pages, no longer sees the short space.
        return { parsed: { faults: [...(looked === 1 ? [fault("answer_space_short", "1", { page: 2 })] : []), fault("numbering", "", { page: 2 })] } };
      },
    });
    assert.equal(looked, 2, "the rebuilt pages were looked at again");
    assert.equal(converted.length, 2, "converted before and after the fix");
    assert.equal(result.previewPath, result.outputPath.replace(/\.docx$/, ".pdf"));
    assert.deepEqual(store.saved.map((s) => s.path), [result.outputPath, result.previewPath]);
    assert.equal(JSON.parse(result.generatedJson).questions[0].answerLines, 9);
    assert.ok(result.warnings.some((w) => w.code === "VISUAL_LAYOUT_FAULT" && /numbering/.test(w.message)));
    assert.equal(result.visualCheck.fixed, 1);
  });

  // RES-128. Real PDFs here, read by the same code as in production, so the
  // plain scan is tested on what it actually reads.
  function pdfOf(...lines) {
    const PDFDocument = require("pdfkit");
    return new Promise((resolve) => {
      const doc = new PDFDocument();
      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      for (const line of lines) doc.text(line);
      doc.end();
    });
  }
  const pipelineJob = { jobId: "job-1", attemptId: "attempt-1", createdBy: "tutor-1", studentName: "Mei Tanaka", subject: "maths", year: 8,
    resourceType: "worksheet", model: "claude-sonnet-4-6", customPrompt: "" };
  const isRewrite = (request) => /^Print repair round/.test(request.userMessage || "");

  it("rewrites text the scan finds printed as code, and delivers the clean rebuild", async () => {
    const store = storage();
    const prints = [await pdfOf("1. Solve 2x + 3 = 11 and \\frac{x}{2} = 4."), await pdfOf("1. Solve 2x + 3 = 11.")];
    const rewrites = [];
    const result = await runGenerationPipeline(pipelineJob, {
      storage: store, anthropicApiKey: "test-key", clock: () => new Date("2026-11-30T00:00:00Z"),
      pdfConverter: { async convert() { return prints.shift(); } },
      callAi: async (request) => {
        if (request.stageId === VISUAL_CHECK_STAGE_ID) return { parsed: { faults: [] } };
        if (isRewrite(request)) { rewrites.push(request.userMessage); return { parsed: { fixes: [{ index: 1, text: "Solve 2x + 3 = 11, then halve x." }] } }; }
        return { parsed: worksheet, raw: JSON.stringify(worksheet) };
      },
    });
    assert.equal(rewrites.length, 1);
    assert.match(rewrites[0], /page 1, Question 1 printed “.*\\frac\{x\}\{2\}/);
    assert.equal(JSON.parse(result.generatedJson).questions[0].stem, "Solve 2x + 3 = 11, then halve x.");
    assert.equal(result.visualCheck.outcome, "fixed");
    assert.equal(result.visualCheck.rounds, 1);
    assert.deepEqual(result.visualCheck.found.map((found) => ({ kind: found.kind, scan: found.scan, page: found.page })), [{ kind: "raw_markup", scan: true, page: 1 }]);
    assert.deepEqual(result.warnings.filter((w) => w.code === "VISUAL_LAYOUT_FAULT"), []);
    // The PDF stored is the last one printed: the one that passed.
    assert.equal(store.saved.find((s) => s.path === result.previewPath).buffer.length > 0, true);
  });

  it("holds the booklet back, with nothing stored, when the pages still print code", async () => {
    const store = storage();
    const leaking = await pdfOf("1. Solve \\frac{x}{2} = 4.");
    let rewrites = 0;
    await assert.rejects(runGenerationPipeline(pipelineJob, {
      storage: store, anthropicApiKey: "test-key", clock: () => new Date("2026-11-30T00:00:00Z"),
      pdfConverter: { async convert() { return leaking; } },
      callAi: async (request) => {
        if (request.stageId === VISUAL_CHECK_STAGE_ID) return { parsed: { faults: [] } };
        if (isRewrite(request)) { rewrites += 1; return { parsed: { fixes: [{ index: 1, text: `Solve 2x + 3 = 11, try ${rewrites}.` }] } }; }
        return { parsed: worksheet, raw: JSON.stringify(worksheet) };
      },
    }), (err) => {
      assert.equal(err.code, "RESOURCE_PRINT_CHECK_FAILED");
      assert.match(err.message, /held back: page 1, Question 1 “.*frac/);
      assert.equal(err.printSummary.outcome, "held_back");
      return true;
    });
    assert.equal(rewrites, 3);
    assert.deepEqual(store.saved, [], "no document or PDF is stored for a booklet that is held back");
  });
});

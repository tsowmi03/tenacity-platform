"use strict";

// RES-128. The print path: the booklet laid out as a web page with MathJax
// maths, the plain scan of its pages, and the second reader for expressions
// the builder's own parser cannot read.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const JSZip = require("jszip");
const { xml2js } = require("xml-js");

const { buildResourceDocx } = require("../../src/resources/builder");
const { docxToHtml, PrintUnsupportedError } = require("../../src/resources/print/docxToHtml");
const { ommlToMathml } = require("../../src/resources/print/ommlToMathml");
const { MathTypesetError, latexTypesets, typesetLatex, typesetMathml } = require("../../src/resources/print/mathTypeset");
const { mathPictures, pictureDepth, pictureDescription } = require("../../src/resources/print/mathPicture");
const { ENGINES, contentsPages, printResourcePdf } = require("../../src/resources/print/printPdf");
const { scanRawMarkup } = require("../../src/resources/print/rawScan");
const { createPdfPreviewConverter } = require("../../src/resources/pdfPreview");
const { fieldsForPrintFaults, printCheckError, repairPrintFaults } = require("../../src/resources/mathRepair");
const { parseQuestionRef, resolveQuestion } = require("../../src/resources/visualCheck");

const question = (number, stem, extra = {}) => ({ number, stem, marks: 2, type: "calculation", options: null, parts: null, ...extra });

function worksheet(questions, answers = []) {
  return {
    title: "Year 10 Differentiation", subject: "maths", year: 10, topic: "Differentiation", totalMarks: 10,
    questions, answers,
  };
}

async function build(resource, options = {}) {
  const mathIssues = [];
  const buffer = await buildResourceDocx("worksheet", resource, { studentName: "Mei Tanaka", subject: "maths", year: 10, answerMode: "none", mathIssues, ...options });
  return { buffer, mathIssues };
}

const omml = (xml) => xml2js(`<m:oMath>${xml}</m:oMath>`, { compact: false, captureSpacesBetweenElements: true }).elements[0];
const run = (text, plain = false) => `<m:r>${plain ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ""}<m:t xml:space="preserve">${text}</m:t></m:r>`;

describe("Word equation to MathML", () => {
  it("gives each number, letter and operator its own token", () => {
    const { mathml } = ommlToMathml(omml(run("y = 3x + 12.5")));
    assert.match(mathml, /<mi>y<\/mi><mo>=<\/mo><mn>3<\/mn><mi>x<\/mi><mo>\+<\/mo><mn>12\.5<\/mn>/);
  });

  it("copies fractions, scripts and roots as the same shapes", () => {
    const { mathml } = ommlToMathml(omml(
      `<m:f><m:num>${run("dy")}</m:num><m:den>${run("dx")}</m:den></m:f>` +
      `<m:sSup><m:e>${run("x")}</m:e><m:sup>${run("2")}</m:sup></m:sSup>` +
      `<m:sSub><m:e>${run("a")}</m:e><m:sub>${run("n")}</m:sub></m:sSub>` +
      `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${run("x")}</m:e></m:rad>` +
      `<m:rad><m:deg>${run("3")}</m:deg><m:e>${run("x")}</m:e></m:rad>`
    ));
    assert.match(mathml, /<mfrac><mrow><mi>d<\/mi><mi>y<\/mi><\/mrow><mrow><mi>d<\/mi><mi>x<\/mi><\/mrow><\/mfrac>/);
    assert.match(mathml, /<msup><mrow><mi>x<\/mi><\/mrow><mrow><mn>2<\/mn><\/mrow><\/msup>/);
    assert.match(mathml, /<msub><mrow><mi>a<\/mi><\/mrow><mrow><mi>n<\/mi><\/mrow><\/msub>/);
    assert.match(mathml, /<msqrt><mi>x<\/mi><\/msqrt>/);
    assert.match(mathml, /<mroot><mrow><mi>x<\/mi><\/mrow><mrow><mn>3<\/mn><\/mrow><\/mroot>/);
  });

  it("raises a prime against the letter before it, so f′(x) is not f/(x)", () => {
    const { mathml } = ommlToMathml(omml(run("f'(x)")));
    assert.match(mathml, /<msup><mrow><mi>f<\/mi><\/mrow><mo>′<\/mo><\/msup>/);
  });

  it("sets function names and words upright and keeps variables italic", () => {
    const { mathml } = ommlToMathml(omml(run("sin", true) + run(" x = 60 ") + run("cm", true)));
    assert.match(mathml, /<mi>sin<\/mi><mo>&#x2061;<\/mo><mi>x<\/mi>/);
    assert.match(mathml, /<mtext>cm<\/mtext>/);
  });

  it("grows brackets around a fraction and leaves ordinary brackets alone", () => {
    const { mathml } = ommlToMathml(omml(`${run("(")}<m:f><m:num>${run("2")}</m:num><m:den>${run("3")}</m:den></m:f>${run(") + f(x)")}`));
    assert.match(mathml, /<mrow><mo fence="true" stretchy="true">\(<\/mo><mfrac>/);
    assert.match(mathml, /<mi>f<\/mi><mo stretchy="false">\(<\/mo><mi>x<\/mi><mo stretchy="false">\)<\/mo>/);
  });

  it("draws one bar over a run of barred letters, and keeps a lone bar as an accent", () => {
    const { mathml } = ommlToMathml(omml(run("A\u0304B\u0304 = x\u0304")));
    assert.match(mathml, /<mover><mrow><mi>A<\/mi><mi>B<\/mi><\/mrow><mo stretchy="true">¯<\/mo><\/mover><mo>=<\/mo><mover accent="true"><mi>x<\/mi>/);
    typesetMathml(mathml);
  });

  it("drops the invisible stand-in operand that opens a cut piece", () => {
    const { mathml } = ommlToMathml(omml(run("\u2060= (x + 1)")));
    assert.doesNotMatch(mathml, /\u2060/);
    // An empty identifier stands in for the left side, so the operator after
    // it is spaced on both sides: "+ 5", not "+5".
    assert.match(mathml, /<mstyle displaystyle="true"><mi\/><mo>=<\/mo>/);
    const width = (source) => typesetMathml(ommlToMathml(omml(run(source))).mathml).widthEx;
    assert.ok(width("\u2060+ 5") > width("+ 5") + 0.5);
  });

  it("reports the size, colour and weight the builder gave the equation", () => {
    const styled = '<m:r><w:rPr xmlns:w="w"><w:b/><w:color w:val="1B3A6B"/><w:sz w:val="28"/></w:rPr><m:t>x</m:t></m:r>';
    assert.deepEqual(ommlToMathml(omml(styled)).style, { bold: true, color: "1B3A6B", sizeHalfPoints: 28 });
  });

  it("refuses an element it does not know, rather than guessing", () => {
    assert.throws(() => ommlToMathml(omml("<m:nary><m:e/></m:nary>")), PrintUnsupportedError);
  });
});

describe("the maths typesetter", () => {
  it("draws MathML as a vector picture sized in ex, with its depth below the line", () => {
    const { mathml } = ommlToMathml(omml(`<m:f><m:num>${run("1")}</m:num><m:den>${run("2")}</m:den></m:f>`));
    const typeset = typesetMathml(mathml);
    assert.match(typeset.svg, /^<svg[^>]+viewBox=/);
    assert.ok(typeset.widthEx > 0 && typeset.heightEx > 0 && typeset.depthEx > 0);
    // Self-contained: no shared glyph cache to go missing when lifted out.
    assert.doesNotMatch(typeset.svg, /<use /);
  });

  it("reads LaTeX the builder's parser does not know", () => {
    for (const source of ["\\overline{AB} \\parallel \\overline{CD}", "\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}", "\\vec{a} \\cdot \\vec{b}"]) {
      assert.equal(latexTypesets(source), true, source);
    }
  });

  it("fails a broken or unknown expression instead of drawing an error box", () => {
    assert.throws(() => typesetLatex("\\frac{a}{b"), MathTypesetError);
    assert.throws(() => typesetLatex("\\notacommand{x}"), MathTypesetError);
    assert.throws(() => typesetLatex("   "), MathTypesetError);
    assert.equal(latexTypesets("x^{2"), false);
  });
});

describe("the plain scan for code on the printed pages", () => {
  const found = (...lines) => scanRawMarkup([lines.join("\n")]);

  it("finds each kind of code that should never reach a page", () => {
    for (const [line, rule] of [
      ["11. Find \\frac{dy}{dx} when x = 2.", "latex_command"],
      ["Then \\( x = 3 \\) exactly.", "latex_command"],
      ["Simplify x^{2} + 3x.", "caret"],
      ["Write 10^-3 as a decimal.", "caret"],
      ["The term a_{n} is the nth term.", "subscript"],
      ["Red total: $22 + 21 + 27 = 70$", "dollar_maths"],
      ["So $$x = 4$$ is the answer.", "dollar_maths"],
      ["This is **important** to know.", "markdown"],
      ["x = -p +/- sqrt(k)", "fallback_text"],
      ["Let y ¿(2x + 1)(x − 4).", "placeholder"],
      ["Check: 20 students.</br>", "html"],
    ]) {
      const faults = found(line);
      assert.ok(faults.some((fault) => fault.rule === rule), `${rule}: ${line} -> ${JSON.stringify(faults.map((f) => f.rule))}`);
      assert.ok(faults.every((fault) => fault.kind === "raw_markup" && fault.confirmed === true && fault.page === 1));
    }
  });

  it("leaves ordinary text alone", () => {
    for (const line of [
      "Tom has $15 and Sam has $20.",
      "Tickets cost $5-$10, or $12 to $15 at the door.",
      "Complete: 3 + ____ = 10 and __________ is the answer.",
      "The set {1, 2, 3} has three elements.",
      "Source: https://en.wikisource.org/wiki/The_Man_from_Snowy_River_and_other_verses",
      "See en.wikisource.org/wiki/Clancy_of_the_Overflow for the poem.",
      "Find the area of a 3 m × 4 m room, to 2 d.p.",
      "f′(x) = 2x and x² − 5x + 6 = 0",
      "It costs $4.50/kg (about $0.45 per 100 g).",
      "Is 3 < 5? Is 7 > 2? Use < or > to compare.",
      "Read the file notes_draft and the list item_a.",
    ]) {
      assert.deepEqual(found(line), [], line);
    }
  });

  it("names the page, the question above the line and the words around the code", () => {
    const faults = scanRawMarkup(["1. Fine here.", ["14. Let f(x) = 3x.", "Then find \\frac{dy}{dx} at the point x = 2 on the curve."].join("\n")]);
    assert.equal(faults.length, 1);
    assert.equal(faults[0].page, 2);
    assert.equal(faults[0].question, "14");
    assert.match(faults[0].excerpt, /find \\frac\{dy\}\{dx\} at the/);
  });

  it("reads the question from an answer row too, and reports a repeated leak once", () => {
    const faults = found("Q15(b)\tx^{2} − 1 and again x^{2} − 1");
    assert.equal(faults[0].question, "15(b)");
    assert.equal(new Set(faults.map((fault) => fault.excerpt)).size, faults.length);
  });
});

describe("the print page", () => {
  it("lays the booklet out as a web page with every equation drawn by the typesetter", async () => {
    const { buffer, mathIssues } = await build(worksheet([
      question(1, "Find \\frac{dy}{dx} if y = x^{7}.", { marks: 1 }),
      question(2, "Expand and simplify y = (2x^{2} - 3x + 1)(x^{2} + 2x - 4), then find \\frac{dy}{dx}.", { marks: 3 }),
    ]), { showMarks: true });
    assert.deepEqual(mathIssues, []);
    const page = await docxToHtml(buffer);
    const equations = (page.html.match(/<span class="eq"/g) || []).length;
    assert.equal(equations, page.stats.equations);
    assert.ok(equations >= 4, `${equations} equations`);
    assert.equal((page.html.match(/<svg/g) || []).length, equations);
    // Nothing of Word's own equation markup, and no code, reaches the page.
    assert.doesNotMatch(page.html, /<m:|\\frac|\^\{|¿/);
    // The page sets its own paper and footer; the header repeats per page.
    assert.match(page.html, /@page\{size:595\.3pt 841\.9pt;/);
    assert.match(page.html, /@bottom-right \{content:"Page " counter\(page\)/);
    assert.match(page.html, /@bottom-left \{content:"Mei Tanaka \| Tenacity Tutoring/);
    assert.match(page.html, /<table class="page"><thead>/);
    // The mark sits against the right edge of the question's last line.
    assert.match(page.html, /<span class="rt">.*\[3(?:&nbsp;|\u00A0| )marks\]/);
    // A question is kept on one page with its answer lines.
    assert.match(page.html, /<div class="keep">/);
  });

  it("is the same page for the same document, so a retry prints the same booklet", async () => {
    const { buffer } = await build(worksheet([question(1, "Solve x^{2} - 5x + 6 = 0.")]));
    assert.equal((await docxToHtml(buffer)).html, (await docxToHtml(buffer)).html);
  });

  it("writes the contents page numbers into the space set aside for them", async () => {
    const { buffer } = await build(worksheet([question(1, "Solve x + 1 = 2.")]));
    const page = await docxToHtml(buffer);
    // A short worksheet has no contents list: filling changes nothing.
    assert.equal(page.tocEntries.length, 0);
    assert.equal(page.fill([]), page.html);
  });

  async function withDocumentXml(buffer, change) {
    const zip = await JSZip.loadAsync(buffer);
    zip.file("word/document.xml", change(await zip.file("word/document.xml").async("string")));
    return zip.generateAsync({ type: "nodebuffer" });
  }

  it("refuses a construct it was not written for, so nothing prints wrongly unnoticed", async () => {
    const { buffer } = await build(worksheet([question(1, "Solve x + 1 = 2.")]));
    const landscape = await withDocumentXml(buffer, (xml) => xml.replace('w:orient="portrait"', 'w:orient="landscape"'));
    await assert.rejects(docxToHtml(landscape), PrintUnsupportedError);
    const textBox = await withDocumentXml(buffer, (xml) => xml.replace("<w:sectPr", "<w:p><w:r><w:pict/></w:r></w:p><w:sectPr"));
    await assert.rejects(docxToHtml(textBox), (err) => err.code === "PRINT_UNSUPPORTED" && /w:pict/.test(err.message));
  });
});

describe("printing a booklet", () => {
  const docx = Buffer.from("PK docx");
  async function realDocx() {
    return (await build(worksheet([question(1, "Solve x^{2} = 9.")]))).buffer;
  }

  it("prints through Chromium, from the web page", async () => {
    const calls = [];
    const converter = {
      async convertHtml({ html }) { calls.push(["html", html.length]); return Buffer.from("%PDF chromium"); },
      async convert() { calls.push(["docx"]); return Buffer.from("%PDF libreoffice"); },
    };
    const printed = await printResourcePdf({ docxBuffer: await realDocx(), fileName: "a.docx", converter });
    assert.equal(printed.engine, ENGINES.CHROMIUM);
    assert.equal(printed.pdf.toString(), "%PDF chromium");
    assert.equal(printed.fallbackReason, null);
    assert.deepEqual(calls.map((call) => call[0]), ["html"]);
  });

  it("tries Chromium twice, then prints through LibreOffice and says why", async () => {
    let attempts = 0;
    const fallbacks = [];
    const converter = {
      async convertHtml() { attempts += 1; throw new Error("PDF converter responded 503"); },
      async convert() { return Buffer.from("%PDF libreoffice"); },
    };
    const printed = await printResourcePdf({ docxBuffer: await realDocx(), fileName: "a.docx", converter, onFallback: (info) => fallbacks.push(info) });
    assert.equal(attempts, 2);
    assert.equal(printed.engine, ENGINES.LIBREOFFICE);
    assert.equal(printed.fallbackReason, "PRINT_CHROMIUM_FAILED");
    assert.equal(fallbacks[0].reason, "PRINT_CHROMIUM_FAILED");
    assert.equal(printed.pdf.toString(), "%PDF libreoffice");
  });

  it("prints a document the page typesetter cannot handle through LibreOffice", async () => {
    const converter = { async convertHtml() { assert.fail("no page was made"); }, async convert() { return Buffer.from("%PDF libreoffice"); } };
    const printed = await printResourcePdf({ docxBuffer: docx, fileName: "a.docx", converter });
    assert.equal(printed.engine, ENGINES.LIBREOFFICE);
    assert.ok(printed.fallbackReason);
  });

  it("uses LibreOffice outright when that engine is chosen, or the converter has no Chromium route", async () => {
    const converter = { async convertHtml() { assert.fail("not asked for"); }, async convert() { return Buffer.from("%PDF libreoffice"); } };
    assert.equal((await printResourcePdf({ docxBuffer: docx, fileName: "a.docx", converter, engine: ENGINES.LIBREOFFICE })).fallbackReason, null);
    assert.equal((await printResourcePdf({ docxBuffer: docx, fileName: "a.docx", converter: { convert: converter.convert } })).engine, ENGINES.LIBREOFFICE);
  });

  it("throws when neither path can make a PDF", async () => {
    const converter = { async convertHtml() { throw new Error("down"); }, async convert() { throw new Error("down too"); } };
    await assert.rejects(printResourcePdf({ docxBuffer: await realDocx(), fileName: "a.docx", converter }), /down too/);
  });

  it("finds the page each contents entry starts on, after the contents list itself", () => {
    const entries = [{ title: "Indices: zero and negative powers" }, { title: "Surds" }, { title: "Quick Reference" }];
    const pages = [
      "Year 9 study guide\nContents\nIndices: zero and negative powers\nSurds\nQuick Reference",
      "Year 9 study guide\nIndices: zero and negative powers\nA zero power gives 1.",
      "Year 9 study guide\nMore on indices.\nSurds\nA surd is irrational.",
      "Year 9 study guide\nQuick Reference",
    ];
    assert.deepEqual(contentsPages(pages, entries), [2, 3, 4]);
    // Read again after the numbers were written in: the rows now end in them.
    const numbered = [pages[0].replace("powers\nSurds\nQuick Reference", "powers 2\nSurds 3\nQuick Reference 4"), ...pages.slice(1)];
    assert.deepEqual(contentsPages(numbered, entries), [2, 3, 4]);
  });

  it("prints the contents without numbers when a heading cannot be found", () => {
    assert.equal(contentsPages(["Contents\nSurds", "Something else"], [{ title: "Surds" }]), null);
    assert.equal(contentsPages(["anything"], []), null);
  });

  it("posts the page to the converter's Chromium route and fails on a broken page", async () => {
    const requests = [];
    const converter = createPdfPreviewConverter({
      url: "https://converter.example/",
      getAuthHeader: async () => "Bearer token",
      fetchImpl: async (url, init) => {
        requests.push({ url, init });
        return { ok: true, arrayBuffer: async () => Buffer.from("%PDF-1.7") };
      },
    });
    const pdf = await converter.convertHtml({ html: "<!doctype html><p>Hi</p>" });
    assert.equal(pdf.toString(), "%PDF-1.7");
    assert.equal(requests[0].url, "https://converter.example/forms/chromium/convert/html");
    assert.equal(requests[0].init.headers.Authorization, "Bearer token");
    const form = requests[0].init.body;
    assert.equal(form.get("files").name, "index.html");
    assert.equal(form.get("preferCssPageSize"), "true");
    assert.equal(form.get("printBackground"), "true");
    assert.equal(form.get("failOnConsoleExceptions"), "true");
    await assert.rejects(converter.convertHtml({ html: "  " }), TypeError);
    assert.equal(converter.printEngine, "chromium");
    assert.equal(createPdfPreviewConverter({ url: "https://c.example", printEngine: "libreoffice" }).printEngine, "libreoffice");
  });
});

describe("dollar signs", () => {
  async function shown(stem) {
    const { buffer, mathIssues } = await build(worksheet([question(1, stem)]));
    const xml = await (await JSZip.loadAsync(buffer)).file("word/document.xml").async("string");
    const paragraph = xml.match(/<w:p>(?:(?!<\/w:p>).)*1\. (?:(?!<\/w:p>).)*<\/w:p>/)[0];
    return { text: paragraph.replace(/<m:oMath>/g, "«").replace(/<\/m:oMath>/g, "»").replace(/<[^>]+>/g, "").replace(/\u2060/g, ""), mathIssues };
  }

  it("reads a pair as maths delimiters when the closing sign hugs what it closes", async () => {
    for (const stem of ["Red total: $ 22 + 21 + 27 = 70$ students.", "The answer is $8$ exactly.", "Both are $60$ cm and $216$ cm."]) {
      const { text, mathIssues } = await shown(stem);
      assert.doesNotMatch(text, /\$/, `${stem} -> ${text}`);
      assert.deepEqual(mathIssues, []);
    }
  });

  it("keeps money as money", async () => {
    for (const stem of ["Tom has $15 and Sam has $20.", "Tickets cost $5-$10 each.", "Pay $12 to $15 at the door.", "It costs $4.50/kg."]) {
      const { text, mathIssues } = await shown(stem);
      assert.equal((text.match(/\$/g) || []).length, (stem.match(/\$/g) || []).length, `${stem} -> ${text}`);
      assert.deepEqual(mathIssues, []);
    }
  });

  it("reports a dollar sign left closing an expression, for the rewrite", async () => {
    // Money written inside delimiters: which signs are money cannot be told.
    const { mathIssues } = await shown("The edging costs $$8$ per metre.");
    assert.equal(mathIssues.length, 1);
    assert.match(mathIssues[0].source, /\$/);
  });
});

describe("the second reader", () => {
  it("typesets what the builder's parser cannot read and places it as a picture", async () => {
    const stem = "Show that \\overline{AB} \\parallel \\overline{CD} in the diagram.";
    const { buffer, mathIssues } = await build(worksheet([question(1, stem)]));
    const zip = await JSZip.loadAsync(buffer);
    const xml = await zip.file("word/document.xml").async("string");
    if (!/tenacity-eq depth=/.test(xml)) {
      // The parser read it after all: nothing for the second reader to do.
      assert.deepEqual(mathIssues, []);
      return;
    }
    assert.deepEqual(mathIssues, [], "the picture replaces the issue");
    assert.ok(Object.keys(zip.files).some((name) => /word\/media\/.*\.svg$/.test(name)), "a vector original is embedded");
    const page = await docxToHtml(buffer);
    assert.match(page.html, /<img src="data:image\/svg\+xml;base64,[^"]+" style="[^"]*vertical-align:-?[\d.]+pt/);
  });

  it("makes a picture only for what MathJax can read", async () => {
    const pictures = await mathPictures([
      { key: "good", sources: ["\\frac{a}{b", "\\sum_{i=1}^{n} i"] },
      { key: "bad", sources: ["\\frac{a}{b", "x^{2"] },
    ]);
    assert.deepEqual([...pictures.keys()], ["good"]);
    const picture = pictures.get("good");
    assert.ok(picture.width > 0 && picture.height > 0 && picture.depth > 0);
    assert.equal(picture.png.subarray(1, 4).toString(), "PNG");
    assert.match(picture.svg.toString(), /^<svg[^>]+width="[\d.]+em"/);
    assert.equal(pictureDepth(pictureDescription(picture)), Math.round(picture.depth * 1000) / 1000);
    assert.equal(pictureDepth("Tenacity logo"), null);
  });
});

describe("rewriting text that printed as code", () => {
  const paper = () => ({
    questions: [
      question(11, "Expand and simplify y = (2x^{2} - 3x + 1), then find \\frac{dy}{dx}.", { diagramBrief: "none", difficulty: "hard", answerSpace: "lines", section: "Section C" }),
      question(12, "Check: 20 students.</br>"),
    ],
    answers: [
      { questionNumber: 11, partLabel: null, answer: "\\frac{dy}{dx} = 4x - 3", workingOut: "Expand first." },
      { questionNumber: 12, partLabel: null, answer: "20" },
    ],
  });
  const tools = { resolveQuestion, parseQuestionRef };
  const paths = (fields) => fields.map((field) => field.path.join("."));

  it("finds the field from the printed characters when they are in the source", () => {
    const fields = fieldsForPrintFaults(paper(), [{ page: 9, kind: "raw_markup", question: "", excerpt: "Check: \tstudents.</br>" }], tools);
    assert.deepEqual(paths(fields), ["questions.1.stem"]);
  });

  it("falls back to the question's printed text and its answer, never its settings", () => {
    // What the page showed is not in the source at all (the "¿" case).
    const fields = fieldsForPrintFaults(paper(), [{ page: 4, kind: "raw_markup", question: "11", excerpt: "y ¿(2 x2− 3 x + 1)" }], tools);
    assert.deepEqual(paths(fields), ["questions.0.stem", "questions.0.section", "answers.0.answer", "answers.0.workingOut"]);
  });

  // A passage fetched from its source prints word for word. Its characters
  // are the author's: never rewritten, and never a leak.
  const sourced = () => ({
    ...paper(),
    passageVerbatim: true,
    passageText: "¿Qué hora es? she asked, and nobody answered.",
    stimulus: [
      { label: "Text 1", title: "An Old Poem", body: "He wrote **never** in the margin.", verbatim: true },
      { label: "Text 2", title: "Tenacity Original", body: "A draft with **bold** left in." },
    ],
  });

  it("never offers verified source text for a rewrite", () => {
    const { printedFromSourceText } = require("../../src/resources/mathRepair");
    const quoted = { page: 2, kind: "raw_markup", question: "", excerpt: "¿Qué hora es? she asked" };
    assert.deepEqual(fieldsForPrintFaults(sourced(), [quoted], tools), []);
    assert.equal(printedFromSourceText(sourced(), quoted), true);
    assert.equal(printedFromSourceText(sourced(), { excerpt: "wrote **never** in the" }), true);
    // A text the model wrote is not protected, and neither is a question.
    const drafted = { page: 3, kind: "raw_markup", question: "", excerpt: "draft with **bold** left" };
    assert.equal(printedFromSourceText(sourced(), drafted), false);
    assert.deepEqual(paths(fieldsForPrintFaults(sourced(), [drafted], tools)), ["stimulus.1.body"]);
    assert.equal(printedFromSourceText(sourced(), { excerpt: "Check: \tstudents.</br>" }), false);
    // The same characters in a question as well are a leak there.
    const both = sourced();
    both.questions[1].stem = "Explain why he wrote **never** in the margin.";
    assert.equal(printedFromSourceText(both, { excerpt: "wrote **never** in the" }), false);
  });

  it("finds nothing for a fault it cannot place", () => {
    assert.deepEqual(fieldsForPrintFaults(paper(), [{ page: 2, kind: "raw_markup", question: "", excerpt: "zz¿zz" }], tools), []);
  });

  it("applies a plausible rewrite and ignores one that drops the words", async () => {
    const resource = paper();
    const requests = [];
    const changed = await repairPrintFaults({
      resource, round: 2, attempt: 1, model: "claude-sonnet-5", ...tools,
      faults: [{ page: 9, kind: "raw_markup", question: "12", excerpt: "students.</br>", description: "A tag is printed." }],
      callAi: async (request) => { requests.push(request); return { parsed: { fixes: [{ index: 1, text: "Check: 20 students." }] } }; },
    });
    assert.equal(changed, 1);
    assert.equal(resource.questions[1].stem, "Check: 20 students.");
    assert.match(requests[0].userMessage, /^Print repair round 2, attempt 1\./);
    assert.match(requests[0].userMessage, /page 9, Question 12 printed “students\.<\/br>” \(A tag is printed\.\)/);
    assert.match(requests[0].systemPrompt, /never \$\.\.\.\$/);

    const untouched = paper();
    assert.equal(await repairPrintFaults({
      resource: untouched, round: 1, attempt: 1, model: "m", ...tools,
      faults: [{ page: 9, kind: "raw_markup", question: "12", excerpt: "students.</br>" }],
      callAi: async () => ({ parsed: { fixes: [{ index: 1, text: "20" }] } }),
    }), 0);
    assert.equal(untouched.questions[1].stem, "Check: 20 students.</br>");
  });

  it("makes no model call when no field can be found", async () => {
    assert.equal(await repairPrintFaults({ resource: paper(), round: 1, attempt: 1, model: "m", ...tools,
      faults: [{ page: 1, kind: "raw_markup", question: "", excerpt: "qq¿qq" }], callAi: async () => assert.fail("no call") }), 0);
  });

  it("names the pages and what they showed when a booklet is held back", () => {
    const err = printCheckError([{ page: 4, question: "11", excerpt: "y ¿(2x + 1)" }, { page: 6, question: "", excerpt: "\\frac{a}{b}" }]);
    assert.equal(err.code, "RESOURCE_PRINT_CHECK_FAILED");
    assert.equal(err.resourceControl, true);
    assert.match(err.message, /held back: page 4, Question 11 “y ¿\(2x \+ 1\)”; page 6 “\\frac\{a\}\{b\}”\. Press Retry/);
    assert.equal(err.printFaults.length, 2);
  });
});

// Every line of the RES-31 maths corpus (all NSW Stage 3 to 5 topics), set as
// questions and taken through the print page. The corpus test checks the Word
// equations; this checks what is printed from them.
describe("the maths corpus prints cleanly", () => {
  const corpus = require("../fixtures/mathRenderingCorpus");
  const BATCH = 40;
  const visibleText = (html) => html
    .slice(html.indexOf("<body>"))
    .replace(/<svg[\s\S]*?<\/svg>/g, " ")
    .replace(/<img[^>]*>/g, " ")
    .replace(/<\/(?:p|tr|div)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

  for (let start = 0; start < corpus.length; start += BATCH) {
    const lines = corpus.slice(start, start + BATCH);
    it(`lines ${start + 1} to ${start + lines.length}`, async () => {
      const { buffer, mathIssues } = await build(worksheet(lines.map(([, source], index) => question(index + 1, source))));
      assert.deepEqual(mathIssues, []);
      const page = await docxToHtml(buffer);
      assert.ok(page.stats.equations > 0);
      assert.deepEqual(scanRawMarkup([visibleText(page.html)]).map((fault) => `${fault.rule}: ${fault.excerpt}`), []);
    });
  }
});

describe("the plain scan in an English resource", () => {
  it("reads maths notation only where maths is typeset: an English text keeps its own characters", () => {
    const prose = [
      "Open C:\\Users\\mei\\notes and press the ^ key (shift^6 on most keyboards).",
      "She wrote a_b on the board and paid $5 for it, $ and all$.",
      "He was a f**king liar, the review said.** Conditions apply.",
    ].join("\n");
    assert.deepEqual(scanRawMarkup([prose], { maths: false }), []);
    assert.ok(scanRawMarkup([prose]).length >= 2);
  });

  it("still finds markup that is never anybody's prose", () => {
    const leaks = scanRawMarkup(["This is **important** to know.\nThe end.</br>"], { maths: false });
    assert.deepEqual(leaks.map((fault) => fault.rule), ["markdown", "html"]);
  });
});

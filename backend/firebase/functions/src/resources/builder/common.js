"use strict";

const {
  BorderStyle,
  Document,
  LeaderType,
  Packer,
  Paragraph,
  SectionType,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
} = require("docx");

const { BRAND, PAGE } = require("./branding");
const { estimateTextHeight, layoutDiagramBlock, lineItems, textItem } = require("./questionLayout");
const { makeImageContent, makePassageGroups } = require("./passage");
const {
  blankSpaceParts,
  cleanText,
  formatSubject,
  finishPageBreaks,
  makeAnswerRow,
  makeContentsHeading,
  makeFooter,
  makeHeader,
  makeListItem,
  makePageBreak,
  makePartParagraph,
  makeQuestionParagraph,
  makeBlankSpace,
  makeResponseLines,
  makeSectionHeading,
  makeShadedBox,
  makeShadedRows,
  makeSubHeading,
  makeTableOfContents,
  makeWorkingLines,
  paragraph,
  parseListMarker,
  responseLineCount,
  textRun,
} = require("./shared");

const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" };
const blackBorder = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const noBorder = { style: BorderStyle.NONE, size: 0, color: BRAND.WHITE };
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
const blackBorders = { top: blackBorder, bottom: blackBorder, left: blackBorder, right: blackBorder };

function asArray(value) {
  return Array.isArray(value) ? value.filter((item) => item !== null && item !== undefined) : [];
}

function compact(values) {
  return values.filter((value) => value !== null && value !== undefined && value !== "");
}

function isEnglishSubject(subject) {
  return cleanText(subject).toLowerCase() === "english";
}

function splitParagraphs(value) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split(/\n+/)
    .map((line) => cleanText(line))
    .filter(Boolean);
}

// Heading 1 and 2 are what the contents list is built from. They carry an
// outline level because LibreOffice, which makes the PDF preview, rebuilds the
// list from outline levels alone: without one it found no headings and printed
// an empty Contents page (RES-124). Word reads the style names and was fine.
// Their look comes from each heading paragraph, so the styles set none.
function docStyles() {
  const contentsEntry = (level) => ({
    id: `TOC${level}`,
    name: `toc ${level}`,
    basedOn: "Normal",
    next: "Normal",
    quickFormat: true,
    run: { font: BRAND.FONT, size: BRAND.FONT_SIZE_BODY, color: "000000" },
    paragraph: {
      spacing: { after: 80 },
      indent: level === 2 ? { left: 360 } : undefined,
      tabStops: [{ type: TabStopType.RIGHT, position: PAGE.CONTENT_WIDTH, leader: LeaderType.DOT }],
    },
  });
  return {
    default: {
      document: {
        run: { font: BRAND.FONT, size: BRAND.FONT_SIZE_BODY },
      },
      heading1: { paragraph: { outlineLevel: 0 } },
      heading2: { paragraph: { outlineLevel: 1 } },
    },
    paragraphStyles: [contentsEntry(1), contentsEntry(2)],
  };
}

function pageProperties(type = SectionType.CONTINUOUS) {
  return {
    type,
    page: {
      size: { width: PAGE.WIDTH, height: PAGE.HEIGHT },
      margin: {
        top: PAGE.MARGIN_TOP,
        bottom: PAGE.MARGIN_BOTTOM,
        left: PAGE.MARGIN_LEFT,
        right: PAGE.MARGIN_RIGHT,
      },
    },
  };
}

async function packDocument({
  title,
  subject,
  year,
  topic,
  studentName,
  children,
  updateFields = false,
}) {
  const doc = new Document({
    features: updateFields ? { updateFields: true } : undefined,
    styles: docStyles(),
    sections: [
      {
        properties: pageProperties(),
        headers: {
          default: makeHeader(title, formatSubject(subject), year, topic),
        },
        footers: {
          default: makeFooter(cleanText(studentName)),
        },
        children: finishPageBreaks(children),
      },
    ],
  });

  return Packer.toBuffer(doc);
}

function makeNameDateLine(studentName) {
  return new Paragraph({
    spacing: { after: 160 },
    children: [
      textRun(`Name: ${cleanText(studentName) || "________________________"}`),
      new TextRun({ text: "        ", font: BRAND.FONT, size: BRAND.FONT_SIZE_BODY }),
      textRun("Date: ____________________"),
    ],
  });
}

function makeDetailLine(parts) {
  const details = compact(parts).map(cleanText);
  if (!details.length) return new Paragraph({ spacing: { after: 220 } });
  return paragraph(details.join(" | "), {
    color: "555555",
    size: BRAND.FONT_SIZE_SMALL,
    spacing: { after: 240 },
  });
}

function makeCell(children, width, opts = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    columnSpan: opts.columnSpan,
    verticalAlign: opts.verticalAlign || VerticalAlign.CENTER,
    margins: opts.margins || { top: 90, bottom: 90, left: 120, right: 120 },
    shading: opts.fill ? { fill: opts.fill, type: ShadingType.CLEAR } : undefined,
    borders: opts.borders || {
      top: thinBorder,
      bottom: thinBorder,
      left: thinBorder,
      right: thinBorder,
    },
    children,
  });
}

function makeTable(headers, rows, opts = {}) {
  const widths = opts.widths || headers.map(() => Math.floor(PAGE.CONTENT_WIDTH / headers.length));
  const plain = opts.plain === true;
  const tableRows = [
    // RES-92: the header row repeats at the top of every page the table runs onto.
    makeTableHeaderRow(headers, widths, plain),
  ];
  return finishTable(tableRows, headers, rows, widths, plain);
}

function makeTableHeaderRow(headers, widths, plain = false) {
  return new TableRow({
      cantSplit: true,
      tableHeader: true,
      children: headers.map((header, index) =>
        plain
          ? makeCell(
              [paragraph(header, {
                bold: true,
                color: "000000",
                keepLines: true,
                keepNext: true,
                spacing: { after: 0 },
              })],
              widths[index],
              { borders: blackBorders }
            )
          : makeCell(
              [paragraph(header, {
                bold: true,
                color: BRAND.WHITE,
                keepLines: true,
                keepNext: true,
                spacing: { after: 0 },
              })],
              widths[index],
              { fill: "000000" }
            )
      ),
    });
}

function cellParagraphs(value) {
  const parts = splitParagraphs(value);
  return parts.length
    ? parts.map((part) => (parseListMarker(part)
        ? makeListItem(part, { spacing: { after: 60 } })
        : paragraph(part, { spacing: { after: 60 } })))
    : [paragraph("", { spacing: { after: 0 } })];
}

function makeDataRow(row, headers, widths, plain = false) {
  return new TableRow({
    cantSplit: true,
    children: headers.map((_, index) => (plain
      ? makeCell(cellParagraphs(row[index]), widths[index], { borders: blackBorders })
      : makeCell(cellParagraphs(row[index]), widths[index]))),
  });
}

function finishTable(tableRows, headers, rows, widths, plain = false) {
  for (const row of rows) {
    tableRows.push(row instanceof TableRow ? row : makeDataRow(row, headers, widths, plain));
  }
  return new Table({
    width: { size: PAGE.CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    rows: tableRows,
  });
}

// RES-92. How many lines a cell's text takes at a column width, roughly
// (Calibri 11pt is about 105 twips a character). Only used to tell a long row
// from a short one.
function estimatedLines(value, width) {
  const perLine = Math.max(8, Math.floor((width - 240) / 105));
  return splitParagraphs(value).reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / perLine)), 0);
}

const LONG_GUIDE_ROW_LINES = 26;
const STACKED_CHUNK_LINES = 16;

// RES-92. A marking-guide row whose answer or criteria run long (an
// extended-response plan beside its criteria) was one row taller than a page:
// it jumped to a new page, then spilled over several more with no question
// number or headings on the continued pages. Such a question is laid out
// full width instead: the suggested response, then the marking criteria, in
// rows of a few lines each. Every row keeps its question number in the first
// column ("Q9", then "Q9 cont."), and the header row repeats on each page.
function stackedGuideRows(label, sections, widths, { lead = "" } = {}) {
  const spanWidth = widths.slice(1).reduce((sum, width) => sum + width, 0);
  const rows = [];
  for (const { heading, text } of sections) {
    const parts = splitParagraphs(text);
    if (!parts.length) continue;
    let chunk = [];
    let lines = 0;
    let first = true;
    const flush = () => {
      if (!chunk.length) return;
      const children = [
        ...(!rows.length && lead ? [paragraph(lead, { italics: true, color: "555555", spacing: { after: 60 } })] : []),
        ...(first && heading ? [paragraph(heading, { bold: true, color: BRAND.NAVY, spacing: { after: 60 } })] : []),
        ...chunk.map((part) => (parseListMarker(part)
          ? makeListItem(part, { spacing: { after: 60 } })
          : paragraph(part, { spacing: { after: 60 } }))),
      ];
      const tooTall = lines > STACKED_CHUNK_LINES * 2;
      rows.push(new TableRow({
        // A single paragraph taller than this is allowed to break.
        cantSplit: !tooTall,
        children: [
          makeCell([paragraph(rows.length ? `${label} cont.` : label, { bold: !rows.length, color: rows.length ? "555555" : undefined, spacing: { after: 0 } })], widths[0], { verticalAlign: VerticalAlign.TOP }),
          makeCell(children, spanWidth, { columnSpan: widths.length - 1, verticalAlign: VerticalAlign.TOP }),
        ],
      }));
      chunk = [];
      lines = 0;
      first = false;
    };
    for (const part of parts) {
      const partLines = estimatedLines(part, spanWidth);
      if (chunk.length && lines + partLines > STACKED_CHUNK_LINES) flush();
      chunk.push(part);
      lines += partLines;
    }
    flush();
  }
  return rows;
}

function isPipeTableLine(line) {
  const value = String(line || "").trim();
  return value.includes("|") && value.split("|").length >= 3;
}

function splitPipeRow(line) {
  return String(line || "")
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    // \| is a literal bar inside a cell, as in GitHub tables.
    .split(/(?<!\\)\|/)
    .map((cellText) => cellText.replace(/\\\|/g, "|"));
}

// `columns` comes from the separator row. A row with more cells than that
// usually has an absolute value in it (| x | |x| |): bars that hug their
// content are |x| and |−3|, not column breaks.
function parsePipeCells(line, columns) {
  let cells = splitPipeRow(line);
  if (columns && cells.length > columns) {
    const shielded = String(line).replace(/\|(?=[^\s|])([^|\n]{1,20}?)(?<=[^\s|])\|/g, "\uE002$1\uE002");
    const retry = splitPipeRow(shielded).map((cellText) => cellText.replace(/\uE002/g, "|"));
    if (retry.length === columns) cells = retry;
  }
  return cells.map((cellText) => cleanText(cellText));
}

function isMarkdownSeparator(cells) {
  return cells.length > 1 && cells.every((cellText) => /^:?-{3,}:?$/.test(cellText.replace(/\s+/g, "")));
}

function splitMarkdownTableBlocks(value) {
  const lines = String(value || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const blocks = [];
  let textLines = [];

  function flushText() {
    const text = textLines.join("\n");
    if (cleanText(text)) blocks.push({ type: "text", text });
    textLines = [];
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const nextLine = lines[index + 1];
    if (isPipeTableLine(line) && isPipeTableLine(nextLine)) {
      const separator = parsePipeCells(nextLine);
      const headers = parsePipeCells(line, separator.length);
      if (isMarkdownSeparator(separator)) {
        flushText();
        const rows = [];
        index += 2;
        while (index < lines.length && isPipeTableLine(lines[index])) {
          const row = parsePipeCells(lines[index], separator.length);
          if (row.length) rows.push(row);
          index += 1;
        }
        index -= 1;
        blocks.push({ type: "table", headers, rows });
        continue;
      }
    }
    textLines.push(line);
  }
  flushText();
  return blocks.length ? blocks : [{ type: "text", text: value }];
}

// Splits `text` into lines the way makeParagraphs does, but only the first
// line goes through `firstParagraph` (which carries the question number or
// part label). Any lines after it — including "- foo" dot points the model
// wrote below an intro sentence — still get parseListMarker treatment instead
// of collapsing into that first, non-list-aware paragraph.
function renderLeadParagraph(text, firstParagraph, opts = {}) {
  const [firstLine, ...restLines] = splitParagraphs(text);
  return [
    firstParagraph(firstLine || ""),
    ...restLines.map((line) => (parseListMarker(line) ? makeListItem(line, opts) : paragraph(line, opts))),
  ];
}

function renderStemBlocks(blocks, firstParagraph, opts = {}) {
  const elements = [];
  let usedFirstParagraph = false;
  for (const block of blocks) {
    if (block.type === "table") {
      elements.push(makeTable(block.headers, block.rows, {
        widths: block.headers.map(() => Math.floor(PAGE.CONTENT_WIDTH / block.headers.length)),
        plain: true,
      }));
      continue;
    }
    if (!usedFirstParagraph) {
      elements.push(...renderLeadParagraph(block.text, firstParagraph, opts));
      usedFirstParagraph = true;
      continue;
    }
    elements.push(...makeParagraphs(block.text, opts));
  }
  if (!usedFirstParagraph) elements.unshift(firstParagraph(""));
  return elements;
}

// `layout.tabPosition` moves the marks to the end of a narrower text column
// when the question sits beside its diagram.
function renderQuestionStem(number, stem, marks, opts = {}, layout = {}) {
  return renderStemBlocks(
    splitMarkdownTableBlocks(stem),
    (text) => makeQuestionParagraph(number, text, marks, layout),
    opts
  );
}

function renderPartStem(label, stem, marks, opts = {}, layout = {}) {
  return renderStemBlocks(
    splitMarkdownTableBlocks(stem),
    (text) => makePartParagraph(label, text, marks, layout),
    { indent: { left: 360 }, spacing: { after: 80 }, ...opts }
  );
}

function makeBulletList(items, opts = {}) {
  // makeListItem strips any marker the item already carries, so a value like
  // "- Use evidence" or "1. Use evidence" renders as a single clean bullet
  // rather than "- - Use evidence".
  return asArray(items).map((item) => makeListItem(item, opts));
}

function makeParagraphs(value, opts = {}) {
  // Render markdown-style list lines embedded in prose as proper bullets so
  // they match makeBulletList output instead of leaving a literal marker in a
  // flat, un-indented paragraph.
  return splitParagraphs(value).map((part) =>
    parseListMarker(part) ? makeListItem(part, opts) : paragraph(part, opts)
  );
}

function hasParts(question) {
  return Array.isArray(question?.parts) && question.parts.length > 0;
}

function questionStem(question) {
  return question?.stem || question?.text || question?.instruction || "";
}

function answerLabel(answer) {
  const number = answer?.questionNumber ?? answer?.taskNumber ?? answer?.number ?? "";
  const partLabel = cleanText(answer?.partLabel).replace(/[()]/g, "");
  return partLabel ? `Q${number}(${partLabel})` : `Q${number}`;
}

// RES-90. The model sometimes letters its own options ("A. Fear"), and the
// builder letters them again, which printed "A. A. Fear". Strip a leading
// label only when it is the letter this position gets, so an option that
// starts with a word ("A dog barks") or a different letter is left alone.
function optionText(option, index) {
  const text = String(option ?? "");
  const expected = String.fromCharCode(65 + index);
  const match = text.match(/^\s*\(?([A-Za-z])(?:[.):]|\s+[-–])(?:\s+|$)/);
  if (!match || match[1].toUpperCase() !== expected) return text;
  return text.slice(match[0].length);
}

function multipleChoiceOptions(question, { keepNext = true } = {}) {
  const options = asArray(question?.options);
  return options.map((option, index) => {
    const label = String.fromCharCode(65 + index);
    return paragraph(`${label}. ${optionText(option, index)}`, {
      indent: { left: 360 },
      keepNext,
      spacing: { after: 60 },
    });
  });
}

// Layout items for one question or part. Every text paragraph carries
// keepNext, and so do the first two answer lines, so a question's text, its
// diagram and the start of its working space always share a page.
const MARKS_CHARS = 10; // "[3 marks]" after the stem
const RULED_LINE_HEIGHT = 400; // twips, matches makeRuledLines

function stemItems(stem, marks, render, { before, after, indent }) {
  const hasTable = splitMarkdownTableBlocks(stem).some((block) => block.type === "table");
  return [textItem({
    hasTable,
    render,
    estimate: (width) => estimateTextHeight(stem, width, {
      before,
      after,
      indent,
      extraChars: 4 + (marks ? MARKS_CHARS : 0),
    }),
  })];
}

function optionItems(question) {
  return asArray(question?.options).map((option, index) => textItem({
    render: (width, flow) => [multipleChoiceOptions(question, { keepNext: !flow?.loose })[index]],
    estimate: (width) => estimateTextHeight(optionText(option, index), width, { after: 60, indent: 360, extraChars: 3 }),
  }));
}

// English always gets ruled writing lines. A maths question or part gets
// dotted working lines unless it says its answer goes on the page (graphing,
// constructions, completing a table), when it gets blank space (RES-20). A part
// that does not say inherits its question's choice.
function answerSpaceMaker(item, opts, parent) {
  if (opts.responseLines) return makeResponseLines;
  const space = item?.answerSpace || parent?.answerSpace;
  return space === "blank" ? makeBlankSpace : makeWorkingLines;
}

function answerLineItems(question, makeLines) {
  const count = responseLineCount(question);
  const items = lineItems(makeLines(count, { keepFirst: 2 }), RULED_LINE_HEIGHT, makeLines(count));
  if (makeLines === makeBlankSpace && items.length) {
    // Blank space is a firm block and a flexible remainder, not one paragraph
    // per line, so each part states its own height.
    const { firm, rest } = blankSpaceParts(count);
    [firm, rest].forEach((lines, index) => {
      if (items[index]) items[index].estimate = () => lines * RULED_LINE_HEIGHT;
    });
  }
  return items;
}

/**
 * RES-134. An error while one question is being set out names that question,
 * so the build can replace or leave out that question instead of failing. A
 * diagram that will not draw already has its own handling and keeps it.
 */
async function renderQuestion(question, opts = {}) {
  try {
    return await renderQuestionChecked(question, opts);
  } catch (err) {
    if (err && typeof err === "object" && !err.question && !err.diagramSpec && question && typeof question === "object") {
      const number = question.number ?? opts.number;
      if (Number.isInteger(number) && number > 0) err.questionLabel = `Question ${number}`;
      try { Object.defineProperty(err, "question", { value: question, enumerable: false, configurable: true }); } catch { /* a frozen error is left as it is */ }
    }
    throw err;
  }
}

async function renderQuestionChecked(question, opts = {}) {
  const elements = [];
  const number = question?.number ?? opts.number ?? "";
  const parts = hasParts(question) ? question.parts : [];
  // Mark allocations always stay in the data because they determine response
  // space. Rendering them is an independent tutor-controlled option.
  const showMarks = opts.showMarks === true;

  // RES-152. The label stays on the page of the question it names: a
  // diagnostic's "Sub-topic: …" was left alone at the foot of a page five
  // times in the 10 Dec 2026 benchmark (m02, e02).
  const preLabel = opts.preLabel ? opts.preLabel(question) : "";
  if (preLabel) {
    elements.push(paragraph(preLabel, {
      italics: true,
      color: "666666",
      size: BRAND.FONT_SIZE_SMALL,
      keepNext: true,
      spacing: { before: 160, after: 20 },
    }));
  }

  const stem = questionStem(question);
  const stemMarks = parts.length || !showMarks ? null : question?.marks;
  const questionLead = [
    ...stemItems(stem, stemMarks, (width, flow) => renderQuestionStem(number, stem, stemMarks, { keepNext: !flow?.loose }, { tabPosition: width, keepNext: !flow?.loose }), {
      before: 220,
      after: 100,
      indent: 0,
    }),
    ...optionItems(question),
  ];

  // A part's own items: its stem and options (the lead its diagram belongs
  // to) and its answer lines.
  const partBlocks = parts.map((part) => {
    const partText = questionStem(part);
    const partMarks = showMarks ? part.marks : null;
    return {
      part,
      lead: [
        ...stemItems(partText, partMarks, (width, flow) => renderPartStem(part.label, partText, partMarks, { keepNext: !flow?.loose }, { tabPosition: width, keepNext: !flow?.loose }), {
          before: 100,
          after: 80,
          indent: 360,
        }),
        ...optionItems(part),
      ],
      lines: answerLineItems(part, answerSpaceMaker(part, opts, question)),
    };
  });

  // Group into blocks: the question's diagram is laid out with every part up
  // to the first part that has a diagram of its own, which then starts a
  // block of its own, and so on.
  const blocks = [{
    lead: questionLead,
    follow: parts.length ? [] : answerLineItems(question, answerSpaceMaker(question, opts)),
    diagram: question?.diagram,
    context: { label: `Q${number}`, required: question?.diagramRequired !== false },
    alignBefore: 220,
  }];
  for (const { part, lead, lines } of partBlocks) {
    if (part.diagram) {
      blocks.push({
        lead,
        follow: lines,
        diagram: part.diagram,
        context: {
          label: `Q${number}${part.label ? `(${part.label})` : ""}`,
          required: part.diagramRequired !== false,
        },
        alignBefore: 100,
      });
    } else {
      blocks[blocks.length - 1].follow.push(...lead, ...lines);
    }
  }

  for (const block of blocks) {
    elements.push(...(await layoutDiagramBlock(block)));
  }
  return elements;
}

async function renderQuestionList(questions, opts = {}) {
  const elements = [];
  for (const question of asArray(questions)) {
    elements.push(...(await renderQuestion(question, opts)));
  }
  return elements;
}

// Render verified source entries without imposing a section heading or a page
// break. Topic booklets use this beside a sub-topic; the front-matter renderer
// below wraps the same blocks as a conventional Stimulus booklet.
function renderStimulusItems(stimulus) {
  const children = [];
  stimulus.forEach((entry, index) => {
    const content = entry?.kind === "image"
      ? makeImageContent({
          label: entry.label || `Image ${index + 1}`,
          title: entry.title,
          creator: entry.creator,
          date: entry.date,
          licence: entry.licence,
          source: entry.source,
          image: entry.image,
        })
      : makePassageGroups({
          label: entry.label || `Text ${index + 1}`,
          title: entry.title,
          author: entry.author,
          source: entry.source,
          licence: entry.licence,
          body: entry.body,
          verbatim: entry.verbatim === true,
        });
    // An image whose bytes did not survive renders nothing; skip its slot
    // entirely rather than leaving an empty panel in the booklet.
    if (!content.length) return;
    // Only reading texts get the shaded panel. An image is already a bounded
    // block on the page, so boxing it just spends colour on a border the eye
    // does not need — and a tinted ground behind a poster or photograph
    // competes with the image itself.
    if (entry?.kind === "image") {
      children.push(...content);
    } else {
      // One row per paragraph or stanza, so a long text breaks across pages
      // instead of moving whole (RES-92).
      children.push(makeShadedRows(content, BRAND.LIGHT_GREY));
    }
    if (index < stimulus.length - 1) children.push(makeSpacer(200));
  });
  return children;
}

// Render an English resource's reading stimulus as a "Stimulus booklet": each
// text in its own shaded box, block-aware (prose paragraph breaks and poem
// stanza/line breaks preserved) rather than crammed into a question stem as one
// run-on block. Returns [] when there is no stimulus or the subject is not
// English, so any English builder can call it unconditionally near the top.
function renderStimulusBooklet(resource, subject, opts = {}) {
  const stimulus = asArray(resource?.stimulus);
  if (!isEnglishSubject(subject) || !stimulus.length) return [];

  // Said in plain words for what the booklet holds ("texts and image"), not
  // "text(s) and image(s)" (RES-99).
  const images = stimulus.filter((entry) => entry?.kind === "image").length;
  const texts = stimulus.length - images;
  const material = [
    texts ? (texts === 1 ? "text" : "texts") : null,
    images ? (images === 1 ? "image" : "images") : null,
  ].filter(Boolean).join(" and ");
  const children = [
    opts.includeInTableOfContents
      ? makeContentsHeading("Stimulus booklet", { section: true })
      : makeSectionHeading("Stimulus booklet"),
    paragraph(
      `Examine the following ${material} carefully. You may annotate this stimulus booklet during reading time.`,
      // Held to the first text, whose opening row never splits (RES-92), and
      // set a little below the heading band rather than against it.
      { italics: true, color: "555555", keepNext: true, spacing: { before: 120, after: 160 } }
    ),
    ...renderStimulusItems(stimulus),
  ];
  // The questions start a new page unless the texts end a few lines into one.
  children.push(makePageBreak({ joinable: true }));
  return children;
}

// `includeWorking` is false for "Answers only": the tutor asked for the final
// answer and nothing else, so any working the row carries is not printed.
function makeAnswerTable(answers = [], opts = {}) {
  const includeWorking = opts.includeWorking !== false;
  const rows = [
    makeAnswerRow(opts.firstHeader || "Q#", opts.secondHeader || "Answer", {
      header: true,
      bold: true,
      color: BRAND.WHITE,
      fill: BRAND.NAVY,
      numberWidth: opts.numberWidth || 1400,
    }),
  ];

  for (const answer of asArray(answers)) {
    const parts = [answer?.answer || answer?.suggestedResponse || ""];
    if (includeWorking && answer?.workingOut) parts.push(`Working:\n${answer.workingOut}`);
    if (answer?.note) parts.push(`Note: ${answer.note}`);
    rows.push(makeAnswerRow(answerLabel(answer), parts.filter(Boolean).join("\n"), opts));
  }

  if (rows.length === 1) {
    rows.push(makeAnswerRow("-", "No answers supplied.", opts));
  }

  const numberWidth = opts.numberWidth || 1400;
  return new Table({
    width: { size: PAGE.CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: [numberWidth, PAGE.CONTENT_WIDTH - numberWidth],
    layout: TableLayoutType.FIXED,
    rows,
  });
}

function makeSectionedAnswerTable(answers = [], sectionBy, opts = {}) {
  const children = [];
  const groups = new Map();
  for (const answer of asArray(answers)) {
    const key = sectionBy(answer) || "Answers";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(answer);
  }

  for (const [group, rows] of groups.entries()) {
    children.push(makeSubHeading(group));
    children.push(makeAnswerTable(rows, opts));
    children.push(new Paragraph({ spacing: { after: 140 } }));
  }
  return children;
}

// `includeResponse` is false in Marking guide mode: the tutor asked for criteria
// only, so the Suggested Response column is not drawn at all — even if the
// model sent one, or the row predates the mode being enforced.
function makeMarkingGuide(tasks = [], answers = [], opts = {}) {
  const includeResponse = opts.includeResponse !== false;
  const answerByTask = new Map(asArray(answers).map((answer) => [Number(answer.taskNumber), answer]));
  const rows = [];
  for (const task of asArray(tasks)) {
    const answer = answerByTask.get(Number(task.number)) || {};
    const criteria = asArray(answer.markingCriteria).join("\n");
    rows.push(includeResponse
      ? [`Task ${task.number}`, answer.suggestedResponse || "", criteria]
      : [`Task ${task.number}`, criteria]);
  }
  return includeResponse
    ? makeTable(["Task", "Suggested Response", "Marking Criteria"], rows, {
        widths: [1200, 3800, PAGE.CONTENT_WIDTH - 5000],
      })
    : makeTable(["Task", "Marking Criteria"], rows, {
        widths: [1200, PAGE.CONTENT_WIDTH - 1200],
      });
}

function guideContext(row) {
  return row?.subTopic || row?.subTopicTitle || row?.section || row?.topic || row?.focus || "";
}

function guideCriteria(row) {
  const criteria = row?.markingCriteria || row?.criteria || row?.successCriteria || row?.note || "";
  return Array.isArray(criteria) ? criteria.join("\n") : criteria;
}

function guideResponse(row) {
  return row?.suggestedResponse || row?.sampleResponse || row?.response || row?.answer || "";
}

function makeQuestionMarkingGuide(guidance = [], opts = {}) {
  const rows = asArray(guidance);
  const includeResponse = opts.includeResponse !== false;
  const includeContext = opts.includeContext ?? rows.some((row) => guideContext(row));
  const headers = [
    "Q#",
    ...(includeContext ? [opts.contextHeader || "Focus"] : []),
    ...(includeResponse ? ["Suggested Response"] : []),
    "Marking Criteria",
  ];
  const fixedWidths = [900, ...(includeContext ? [1800] : []), ...(includeResponse ? [includeContext ? 3300 : 4000] : [])];
  const widths = [...fixedWidths, PAGE.CONTENT_WIDTH - fixedWidths.reduce((sum, width) => sum + width, 0)];
  const tableRows = rows.flatMap((row) => {
    const cells = [
      answerLabel(row),
      ...(includeContext ? [guideContext(row)] : []),
      ...(includeResponse ? [guideResponse(row)] : []),
      guideCriteria(row),
    ];
    const tallest = Math.max(...cells.slice(1).map((value, i) => estimatedLines(value, widths[i + 1])));
    if (tallest <= LONG_GUIDE_ROW_LINES) return [cells];
    return stackedGuideRows(cells[0], [
      ...(includeResponse ? [{ heading: "Suggested response", text: guideResponse(row) }] : []),
      { heading: "Marking criteria", text: guideCriteria(row) },
    ], widths, { lead: includeContext && guideContext(row) ? `${opts.contextHeader || "Focus"}: ${guideContext(row)}` : "" });
  });

  if (!tableRows.length) {
    const empty = headers.map(() => "");
    empty[0] = "-";
    empty[1] = "No marking guide supplied.";
    tableRows.push(empty);
  }

  return makeTable(headers, tableRows, { widths });
}

function makeSectionedMarkingGuide(guidance = [], sectionBy, opts = {}) {
  const children = [];
  const groups = new Map();
  for (const row of asArray(guidance)) {
    const key = sectionBy(row) || guideContext(row) || "Marking Guide";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  if (!groups.size) return [makeQuestionMarkingGuide([], opts)];

  for (const [group, rows] of groups.entries()) {
    children.push(makeSubHeading(group));
    children.push(makeQuestionMarkingGuide(rows, { ...opts, includeContext: false }));
    children.push(new Paragraph({ spacing: { after: 140 } }));
  }
  return children;
}

function makeKeyValueTable(pairs) {
  return makeTable(
    ["Field", "Details"],
    compact(pairs).map(([key, value]) => [key, Array.isArray(value) ? value.join("\n") : value]),
    { widths: [2200, PAGE.CONTENT_WIDTH - 2200] }
  );
}

function makeSpacer(after = 120) {
  return new Paragraph({ spacing: { after } });
}

module.exports = {
  asArray,
  compact,
  isEnglishSubject,
  makeAnswerTable,
  makeBulletList,
  makeContentsHeading,
  makeDetailLine,
  makeKeyValueTable,
  makeMarkingGuide,
  makeNameDateLine,
  makePageBreak,
  makeParagraphs,
  makeQuestionMarkingGuide,
  makeResponseLines,
  makeSectionedAnswerTable,
  makeSectionedMarkingGuide,
  makeSpacer,
  makeTable,
  makeTableOfContents,
  makeWorkingLines,
  packDocument,
  renderLeadParagraph,
  renderPartStem,
  renderQuestion,
  renderQuestionList,
  renderQuestionStem,
  renderStimulusBooklet,
  renderStimulusItems,
  splitParagraphs,
  makeSectionHeading,
  makeShadedBox,
  makeShadedRows,
  makeSubHeading,
  optionText,
};

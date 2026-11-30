"use strict";

// RES-128. The printed booklet is laid out as a web page and turned into a PDF
// by Chromium. The page is made from the .docx the builder already produced,
// so there is one description of a booklet and both files come from it: the
// tutor's editable Word copy, and this page, which is what gets printed.
//
// The builder writes a small, fixed set of Word constructs (paragraphs with
// spacing, borders, indents and two kinds of tab; runs; fixed-layout tables;
// inline pictures; equations; one header and footer). Each is mapped to CSS
// here. Anything outside that set throws PrintUnsupportedError and the
// booklet is printed through LibreOffice instead, so a new construct can
// never print wrongly without anyone knowing.
//
// Maths never goes through Word's or LibreOffice's equation rendering: each
// equation is typeset by MathJax and placed as a vector drawing.

const { PrintUnsupportedError, ommlToMathml } = require("./ommlToMathml");
const { typesetMathml } = require("./mathTypeset");
const { pictureDepth } = require("./mathPicture");

const PT = (twips) => Number(twips) / 20;
const round = (value) => Math.round(value * 100) / 100;
const pt = (value) => `${round(value)}pt`;

const escapeHtml = (value) => String(value)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const kids = (node, name) => (node?.elements || []).filter((child) => child.type === "element" && (!name || child.name === name));
const kid = (node, name) => kids(node, name)[0] || null;
const attr = (node, name) => node?.attributes?.[name];
const on = (node) => Boolean(node) && !["0", "false", "off"].includes(String(attr(node, "w:val") ?? "true"));
const textOf = (node) => (node?.elements || []).map((part) => (part.type === "text" ? part.text : textOf(part))).join("");
// What a reader sees: run and equation text, never a field's instruction.
const visibleText = (node) => (node?.elements || []).map((part) => {
  if (part.type !== "element") return "";
  if (part.name === "w:t" || part.name === "m:t") return textOf(part);
  if (part.name === "w:instrText") return "";
  return visibleText(part);
}).join("");

const BORDER_STYLES = { single: "solid", dotted: "dotted", dashed: "dashed", double: "double", thick: "solid" };

/** CSS for one Word border element, or null when it draws nothing. */
function borderCss(node) {
  if (!node) return null;
  const style = attr(node, "w:val");
  if (!style || style === "none" || style === "nil") return null;
  const css = BORDER_STYLES[style];
  if (!css) throw new PrintUnsupportedError(`Border style ${style} is not supported by the print typesetter`);
  const width = Math.max(0.25, Number(attr(node, "w:sz") || 4) / 8);
  const colour = attr(node, "w:color");
  return {
    css: `${pt(width)} ${css} ${/^[0-9A-Fa-f]{6}$/.test(colour || "") ? `#${colour}` : "#000"}`,
    width,
    space: Number(attr(node, "w:space") || 0),
  };
}

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml" };

class Converter {
  constructor({ zip, relationships, styles }) {
    this.zip = zip;
    this.relationships = relationships;
    this.styles = styles;
    this.mathCache = new Map();
    this.imageCache = new Map();
    this.stats = { paragraphs: 0, tables: 0, equations: 0, images: 0 };
    this.headings = [];
  }

  // ---- runs -------------------------------------------------------------

  runCss(props, base = {}, paragraphSize = 22) {
    const css = [];
    const size = Number(attr(kid(props, "w:sz"), "w:val")) || base.size || 22;
    if (size !== paragraphSize) css.push(`font-size:${pt(size / 2)}`);
    if (on(kid(props, "w:b")) || base.bold) css.push("font-weight:700");
    if (on(kid(props, "w:i"))) css.push("font-style:italic");
    const colour = attr(kid(props, "w:color"), "w:val") || base.color;
    if (/^[0-9A-Fa-f]{6}$/.test(colour || "") && colour !== "000000") css.push(`color:#${colour}`);
    const vertical = attr(kid(props, "w:vertAlign"), "w:val");
    if (vertical === "superscript") css.push("vertical-align:super", "font-size:0.7em", "line-height:0");
    if (vertical === "subscript") css.push("vertical-align:sub", "font-size:0.7em", "line-height:0");
    if (kid(props, "w:u") && attr(kid(props, "w:u"), "w:val") !== "none") css.push("text-decoration:underline");
    return css.join(";");
  }

  async image(drawing, relationships) {
    const inline = kid(drawing, "wp:inline");
    if (!inline) throw new PrintUnsupportedError("Only inline pictures are supported by the print typesetter");
    const extent = kid(inline, "wp:extent");
    const width = Number(attr(extent, "cx")) / 12700;
    const height = Number(attr(extent, "cy")) / 12700;
    const blip = this.find(inline, "a:blip");
    // A vector original, when the picture has one (an equation set by the
    // second reader), prints sharper than its PNG stand-in.
    const vector = this.find(blip, "asvg:svgBlip");
    const target = relationships[attr(vector, "r:embed")] || relationships[attr(blip, "r:embed")];
    if (!target || !(width > 0) || !(height > 0)) throw new PrintUnsupportedError("A picture has no file or size");
    if (!this.imageCache.has(target)) {
      const file = this.zip.file(`word/${target.replace(/^\/?(word\/)?/, "")}`);
      if (!file) throw new PrintUnsupportedError(`Picture ${target} is missing from the document`);
      const type = MIME[(/\.([a-z0-9]+)$/i.exec(target) || [])[1]?.toLowerCase()];
      if (!type) throw new PrintUnsupportedError(`Picture type of ${target} is not supported`);
      this.imageCache.set(target, `data:${type};base64,${(await file.async("nodebuffer")).toString("base64")}`);
    }
    this.stats.images += 1;
    // An equation picture hangs below the baseline by its recorded depth.
    const depth = pictureDepth(attr(kid(inline, "wp:docPr"), "descr"));
    const drop = depth === null ? "" : `;vertical-align:${pt(-depth * (height / Math.max(0.001, this.pictureEm(inline, depth))))}`;
    return `<img src="${this.imageCache.get(target)}" style="width:${pt(width)};height:${pt(height)}${drop}" alt="">`;
  }

  // An equation picture's alt text gives its depth in em; its height in em
  // is not recorded, so depth is applied as a share of the picture's height
  // by the caller. This returns that height in em, read from the SVG.
  pictureEm(inline) {
    const blip = this.find(inline, "a:blip");
    const vector = this.find(blip, "asvg:svgBlip");
    const target = vector ? this.relationships[attr(vector, "r:embed")] : null;
    const data = target ? this.imageCache.get(target) : null;
    if (!data) return 1;
    const svg = Buffer.from(data.slice(data.indexOf(",") + 1), "base64").toString("utf8");
    const height = /height="([\d.]+)em"/.exec(svg);
    return height ? Number(height[1]) : 1;
  }

  find(node, name) {
    for (const child of kids(node)) {
      if (child.name === name) return child;
      const deeper = this.find(child, name);
      if (deeper) return deeper;
    }
    return null;
  }

  equation(oMath, { display = false, paragraphSize = 22 } = {}) {
    const { mathml, style } = ommlToMathml(oMath, { display });
    const key = `${display ? "d" : "i"}|${mathml}`;
    if (!this.mathCache.has(key)) this.mathCache.set(key, typesetMathml(mathml, { display }).svg);
    this.stats.equations += 1;
    const css = [];
    if ((style.sizeHalfPoints || 22) !== paragraphSize) css.push(`font-size:${pt((style.sizeHalfPoints || 22) / 2)}`);
    if (style.color && style.color !== "000000") css.push(`color:#${style.color}`);
    return `<span class="eq"${css.length ? ` style="${css.join(";")}"` : ""}>${this.mathCache.get(key)}</span>`;
  }

  /**
   * The inline content of a paragraph as HTML pieces. A tab splits the line:
   * `tabs` holds the index in `parts` where each tab fell.
   */
  async inline(paragraph, relationships, base) {
    // A line is as tall as its largest text, so the paragraph takes the size
    // of its largest run and only the other runs state their own.
    const sizes = this.collect(paragraph, "w:sz").map((node) => Number(attr(node, "w:val"))).filter((size) => size > 0);
    const paragraphSize = sizes.length ? Math.max(...sizes) : base.size || 22;
    const parts = [];
    const tabs = [];
    let field = null; // inside a complex field (PAGE, TOC): its instruction text
    let pageField = false;
    let pageBreak = false;
    const pushText = (text, css) => {
      const segments = String(text).split("\t");
      segments.forEach((segment, index) => {
        if (index) tabs.push(parts.length);
        if (segment) parts.push(css ? `<span style="${css}">${escapeHtml(segment)}</span>` : escapeHtml(segment));
      });
    };
    const walk = async (nodes) => {
      for (const node of nodes) {
        if (node.name === "w:r") {
          const css = this.runCss(kid(node, "w:rPr"), base, paragraphSize);
          for (const part of kids(node)) {
            if (part.name === "w:rPr") continue;
            if (part.name === "w:fldChar") {
              const type = attr(part, "w:fldCharType");
              if (type === "begin") field = "";
              else if (type === "end") {
                if (/^\s*PAGE\b/.test(field || "")) pageField = true;
                field = null;
              }
              continue;
            }
            if (part.name === "w:instrText") { if (field !== null) field += textOf(part); continue; }
            // A field's cached result is skipped: PAGE is drawn by the page
            // itself, and the contents list is rebuilt from its entries.
            if (part.name === "w:t") { pushText(textOf(part), css); continue; }
            if (part.name === "w:tab" || part.name === "w:ptab") { tabs.push(parts.length); continue; }
            if (part.name === "w:br") {
              if (attr(part, "w:type") === "page") pageBreak = true;
              else parts.push("<br>");
              continue;
            }
            if (part.name === "w:drawing") { parts.push(await this.image(part, relationships)); continue; }
            if (part.name === "w:lastRenderedPageBreak" || part.name === "w:noBreakHyphen") continue;
            throw new PrintUnsupportedError(`Run element ${part.name} is not supported by the print typesetter`);
          }
        } else if (node.name === "m:oMath") {
          parts.push(this.equation(node, { paragraphSize }));
        } else if (node.name === "m:oMathPara") {
          for (const inner of kids(node, "m:oMath")) parts.push(this.equation(inner, { display: true, paragraphSize }));
        } else if (node.name === "w:hyperlink" || node.name === "w:sdt" || node.name === "w:sdtContent" || node.name === "w:smartTag") {
          await walk(kids(node));
        } else if (["w:pPr", "w:bookmarkStart", "w:bookmarkEnd", "w:proofErr", "w:sdtPr", "w:sdtEndPr"].includes(node.name)) {
          continue;
        } else {
          throw new PrintUnsupportedError(`Paragraph element ${node.name} is not supported by the print typesetter`);
        }
      }
    };
    await walk(kids(paragraph));
    return { parts, tabs, pageField, pageBreak, paragraphSize };
  }

  // ---- blocks -----------------------------------------------------------

  async paragraph(node, relationships) {
    this.stats.paragraphs += 1;
    const props = kid(node, "w:pPr");
    const styleId = attr(kid(props, "w:pStyle"), "w:val");
    const base = styleId ? this.styles[styleId] || {} : {};
    const spacing = kid(props, "w:spacing");
    const indent = kid(props, "w:ind");
    const borders = kid(props, "w:pBdr");
    const tabStops = kids(kid(props, "w:tabs"), "w:tab").map((tab) => ({ kind: attr(tab, "w:val"), pos: PT(attr(tab, "w:pos")) }));
    const { parts, tabs, pageBreak, pageField, paragraphSize } = await this.inline(node, relationships, base);
    // A page number can only be drawn in the page's margin (the footer).
    if (pageField) throw new PrintUnsupportedError("A page number outside the footer is not supported by the print typesetter");

    const left = PT(attr(indent, "w:left") || 0);
    const right = PT(attr(indent, "w:right") || 0);
    const hanging = PT(attr(indent, "w:hanging") || 0);
    const firstLine = PT(attr(indent, "w:firstLine") || 0);
    const lineRule = attr(spacing, "w:lineRule");
    const line = attr(spacing, "w:line");
    if (line && lineRule !== "exact" && lineRule !== "atLeast" && Number(line) !== 240) {
      throw new PrintUnsupportedError("Proportional line spacing is not supported by the print typesetter");
    }

    let inner = parts.join("");
    if (tabs.length) {
      const stop = tabStops[0];
      if (tabs.length > 1 || !stop) throw new PrintUnsupportedError("A paragraph has a tab the print typesetter cannot place");
      const before = parts.slice(0, tabs[0]).join("");
      const after = parts.slice(tabs[0]).join("");
      if (stop.kind === "right") {
        // Word sets what follows the tab against the right edge of the last
        // line. A float placed after the text does the same.
        inner = `${before}<span class="rt">${after}</span>`;
      } else if (stop.kind === "left") {
        // A marker ("1.", "•") in the hanging indent, text starting at the tab.
        const width = Math.max(0, stop.pos - (left - hanging));
        inner = `<span class="mk" style="min-width:${pt(width)}">${before}</span>${after}`;
      } else {
        throw new PrintUnsupportedError(`Tab kind ${stop.kind} is not supported by the print typesetter`);
      }
    }

    const border = {
      top: borderCss(kid(borders, "w:top")),
      bottom: borderCss(kid(borders, "w:bottom")),
      left: borderCss(kid(borders, "w:left")),
      right: borderCss(kid(borders, "w:right")),
    };
    const fill = attr(kid(props, "w:shd"), "w:fill");
    const block = {
      kind: "p",
      inner: inner || "\u200B",
      before: PT(attr(spacing, "w:before") || 0),
      after: PT(attr(spacing, "w:after") || 0),
      keepNext: on(kid(props, "w:keepNext")),
      keepLines: on(kid(props, "w:keepLines")),
      pageBreakBefore: on(kid(props, "w:pageBreakBefore")),
      pageBreakAfter: pageBreak,
      border,
      borderKey: Object.values(border).some(Boolean)
        ? JSON.stringify([border.top?.css, border.bottom?.css, border.left?.css, border.right?.css, left, right, fill || ""])
        : "",
      css: [],
      heading: /^Heading([1-6])$/.exec(styleId || "") ? Number(/^Heading([1-6])$/.exec(styleId)[1]) : 0,
      text: visibleText(node).replace(/\s+/g, " ").trim(),
      empty: !inner,
      left,
      right,
      fill: /^[0-9A-Fa-f]{6}$/.test(fill || "") ? fill : null,
    };
    const align = attr(kid(props, "w:jc"), "w:val");
    if (align === "center" || align === "right") block.css.push(`text-align:${align}`);
    else if (align === "both") block.css.push("text-align:justify");
    if (hanging) block.css.push(`text-indent:${pt(-hanging)}`);
    else if (firstLine) block.css.push(`text-indent:${pt(firstLine)}`);
    if (line && (lineRule === "exact" || lineRule === "atLeast")) {
      block.css.push(`line-height:${pt(PT(line))}`);
      block.css.push(`min-height:${pt(PT(line))}`);
    }
    if (paragraphSize !== 22) block.css.push(`font-size:${pt(paragraphSize / 2)}`);
    return block;
  }

  async table(node, relationships) {
    this.stats.tables += 1;
    const props = kid(node, "w:tblPr");
    if (kid(props, "w:tblpPr")) throw new PrintUnsupportedError("Floating tables are not supported by the print typesetter");
    const grid = kids(kid(node, "w:tblGrid"), "w:gridCol").map((col) => PT(attr(col, "w:w")));
    const width = grid.reduce((sum, col) => sum + col, 0) || PT(attr(kid(props, "w:tblW"), "w:w") || 0);
    const head = [];
    const body = [];
    for (const row of kids(node, "w:tr")) {
      const rowProps = kid(row, "w:trPr");
      const cells = [];
      for (const cell of kids(row, "w:tc")) {
        const cellProps = kid(cell, "w:tcPr");
        if (kid(cellProps, "w:vMerge")) throw new PrintUnsupportedError("Vertically merged cells are not supported by the print typesetter");
        const css = [];
        const borders = kid(cellProps, "w:tcBorders");
        for (const side of ["top", "bottom", "left", "right"]) {
          const border = borderCss(kid(borders, `w:${side}`));
          css.push(`border-${side}:${border ? border.css : "none"}`);
        }
        const margins = kid(cellProps, "w:tcMar");
        const pad = (side, fallback) => {
          const value = kid(margins, `w:${side}`);
          return pt(value ? PT(attr(value, "w:w") || 0) : fallback);
        };
        css.push(`padding:${pad("top", 0)} ${pad("right", 5.4)} ${pad("bottom", 0)} ${pad("left", 5.4)}`);
        const fill = attr(kid(cellProps, "w:shd"), "w:fill");
        if (/^[0-9A-Fa-f]{6}$/.test(fill || "")) css.push(`background:#${fill}`);
        const vertical = attr(kid(cellProps, "w:vAlign"), "w:val");
        css.push(`vertical-align:${vertical === "center" ? "middle" : vertical === "bottom" ? "bottom" : "top"}`);
        const span = Number(attr(kid(cellProps, "w:gridSpan"), "w:val") || 1);
        const blocks = await this.blocks(kids(cell), relationships);
        cells.push(`<td${span > 1 ? ` colspan="${span}"` : ""} style="${css.join(";")}">${this.render(blocks)}</td>`);
      }
      const html = `<tr${on(kid(rowProps, "w:cantSplit")) ? ' class="ns"' : ""}>${cells.join("")}</tr>`;
      // Header rows repeat at the top of each page, and only lead a table.
      if (on(kid(rowProps, "w:tblHeader")) && !body.length) head.push(html);
      else body.push(html);
    }
    const cols = grid.map((col) => `<col style="width:${pt(col)}">`).join("");
    return {
      kind: "table",
      html: `<table class="t" style="width:${pt(width)}"><colgroup>${cols}</colgroup>${head.length ? `<thead>${head.join("")}</thead>` : ""}<tbody>${body.join("")}</tbody></table>`,
      before: 0,
      after: 0,
      rows: head.length + body.length,
    };
  }

  /** The static entries of a contents list (Word fills in its page numbers on opening). */
  async contents(node, relationships) {
    const entries = [];
    for (const paragraph of kids(kid(node, "w:sdtContent"), "w:p")) {
      const block = await this.paragraph(paragraph, relationships);
      if (!block.text) continue;
      entries.push({ title: block.text, inner: block.inner, level: block.left > 0 ? 2 : 1 });
    }
    return { kind: "toc", entries, before: 0, after: 0 };
  }

  async blocks(nodes, relationships) {
    const out = [];
    for (const node of nodes) {
      if (node.name === "w:p") out.push(await this.paragraph(node, relationships));
      else if (node.name === "w:tbl") out.push(await this.table(node, relationships));
      else if (node.name === "w:sdt") {
        const isContents = /TOC\s/.test(textOf({ elements: this.collect(node, "w:instrText") }));
        if (isContents) out.push(await this.contents(node, relationships));
        else out.push(...await this.blocks(kids(kid(node, "w:sdtContent")), relationships));
      } else if (["w:sectPr", "w:tcPr", "w:bookmarkStart", "w:bookmarkEnd"].includes(node.name)) continue;
      else throw new PrintUnsupportedError(`Document element ${node.name} is not supported by the print typesetter`);
    }
    return out;
  }

  collect(node, name, into = []) {
    for (const child of kids(node)) {
      if (child.name === name) into.push(child);
      this.collect(child, name, into);
    }
    return into;
  }

  // ---- rendering --------------------------------------------------------

  /**
   * Blocks to HTML. Three things Word does between paragraphs are settled
   * here rather than per paragraph:
   *  - space after one paragraph and before the next add up (CSS margins
   *    would collapse to the larger);
   *  - neighbours with the same border are one box, with no line between;
   *  - "keep with next" chains stay on one page.
   */
  render(blocks) {
    // "Keep with next" chains, and runs of paragraphs sharing one border,
    // are wrapped so the page cannot break inside them.
    const sameBox = (a, b) => Boolean(a && b && a.kind === "p" && b.kind === "p" && a.borderKey && a.borderKey === b.borderKey && !b.pageBreakBefore);
    const opens = new Map(); // index -> { reserve }
    const closes = new Set();
    for (let index = 0; index < blocks.length; index += 1) {
      let end = index;
      while (end + 1 < blocks.length && blocks[end].kind === "p" && (blocks[end].keepNext || sameBox(blocks[end], blocks[end + 1])) && !blocks[end + 1].pageBreakBefore) end += 1;
      if (end === index) continue;
      // A heading kept with a table stays with the table's first rows, as in
      // Word, not with the whole table: room for those rows is reserved after
      // the heading, and the table itself is free to run on to the next page.
      let reserve = 0;
      if (blocks[end].kind === "table") { end -= 1; reserve = KEEP_WITH_TABLE; }
      if (end > index || reserve) {
        opens.set(index, { reserve });
        closes.add(end);
      }
      index = Math.max(index, end);
    }

    const html = [];
    let previous = null;
    blocks.forEach((block, index) => {
      const next = blocks[index + 1] || null;
      const gap = (previous ? previous.after : 0) + block.before;
      const merged = sameBox(previous, block);
      const mergesNext = sameBox(block, next);
      const group = opens.get(index);
      if (group) {
        html.push(`<div class="keep${block.pageBreakBefore ? " pb" : ""}"${group.reserve ? ` style="padding-bottom:${pt(group.reserve)};margin-bottom:${pt(-group.reserve)}"` : ""}>`);
      }

      if (block.kind === "table") {
        html.push(gap ? `<div style="margin-top:${pt(gap)}">${block.html}</div>` : block.html);
      } else if (block.kind === "toc") {
        html.push(`<div class="toc"${gap ? ` style="margin-top:${pt(gap)}"` : ""}>${block.entries.map((entry, entryIndex) => (
          `<div class="toc-row${entry.level === 2 ? " toc-2" : ""}"><span>${entry.inner}</span><i></i><b data-toc-page="${entryIndex}"></b></div>`
        )).join("")}</div>`);
        this.tocEntries = block.entries;
      } else {
        const css = [...block.css];
        const { border } = block;
        const sides = {
          top: merged ? null : border.top,
          bottom: mergesNext ? null : border.bottom,
          left: border.left,
          right: border.right,
        };
        for (const [side, value] of Object.entries(sides)) {
          if (!value) continue;
          css.push(`border-${side}:${value.css}`, `padding-${side}:${pt(value.space)}`);
        }
        // Word draws a side border outside the text column, in the margin.
        const outdentLeft = sides.left ? sides.left.width + sides.left.space : 0;
        const outdentRight = sides.right ? sides.right.width + sides.right.space : 0;
        if (block.left - outdentLeft) css.push(`margin-left:${pt(block.left - outdentLeft)}`);
        if (block.right - outdentRight) css.push(`margin-right:${pt(block.right - outdentRight)}`);
        // Inside one bordered box the space between paragraphs is part of the
        // box, so the side borders and shading run through it.
        if (gap) css.push(`${merged ? "padding" : "margin"}-top:${pt(gap)}`);
        if (block.fill) css.push(`background:#${block.fill}`);
        if (block.keepLines) css.push("break-inside:avoid");
        if (block.pageBreakBefore && !group) css.push("break-before:page");
        if (block.pageBreakAfter) css.push("break-after:page");
        const id = block.heading ? ` id="h${this.headings.push({ level: block.heading, title: block.text })}"` : "";
        html.push(`<p${id}${css.length ? ` style="${css.join(";")}"` : ""}>${block.inner}</p>`);
      }
      if (closes.has(index)) html.push("</div>");
      previous = block;
    });
    if (previous?.after) html.push(`<div style="height:${pt(previous.after)}"></div>`);
    return html.join("");
  }
}

function parseXml(xml) {
  const { xml2js } = require("xml-js");
  return xml2js(xml, { compact: false, captureSpacesBetweenElements: true });
}

async function readRelationships(zip, part) {
  const file = zip.file(`word/_rels/${part}.rels`);
  if (!file) return {};
  const root = parseXml(await file.async("string"));
  const map = {};
  for (const rel of kids(kid(root, "Relationships"), "Relationship")) map[attr(rel, "Id")] = attr(rel, "Target");
  return map;
}

function readStyles(root) {
  const styles = {};
  for (const style of kids(kid(root, "w:styles"), "w:style")) {
    const props = kid(style, "w:rPr");
    styles[attr(style, "w:styleId")] = {
      size: Number(attr(kid(props, "w:sz"), "w:val")) || null,
      color: attr(kid(props, "w:color"), "w:val") || null,
      bold: on(kid(props, "w:b")),
    };
  }
  return styles;
}

const cssString = (value) => `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]+/g, " ")}"`;

/** The footer as @page margin boxes: text on the left, "Page N" on the right. */
async function footerCss(converter, footerRoot, relationships) {
  const paragraphs = kids(kid(footerRoot, "w:ftr"), "w:p");
  if (!paragraphs.length) return "";
  if (paragraphs.length > 1 || kids(kid(footerRoot, "w:ftr"), "w:tbl").length) {
    throw new PrintUnsupportedError("The footer has more than one line, which the print typesetter cannot place");
  }
  const paragraph = paragraphs[0];
  const { tabs } = await converter.inline(paragraph, relationships, {});
  const pieces = { left: [], right: [] };
  let side = "left";
  let field = null;
  let size = 22;
  for (const run of kids(paragraph, "w:r")) {
    size = Number(attr(kid(kid(run, "w:rPr"), "w:sz"), "w:val")) || size;
    for (const part of kids(run)) {
      if (part.name === "w:ptab" || part.name === "w:tab") side = "right";
      else if (part.name === "w:t") {
        const [before, ...after] = textOf(part).split("\t");
        if (before) pieces[side].push(cssString(before));
        if (after.length) { side = "right"; if (after.join("")) pieces[side].push(cssString(after.join(""))); }
      } else if (part.name === "w:fldChar") {
        const type = attr(part, "w:fldCharType");
        if (type === "begin") field = "";
        else if (type === "end") { if (/^\s*PAGE\b/.test(field || "")) pieces[side].push("counter(page)"); field = null; }
      } else if (part.name === "w:instrText" && field !== null) field += textOf(part);
    }
  }
  if (tabs.length > 1) throw new PrintUnsupportedError("The footer has more than one tab");
  const rule = borderCss(kid(kid(kid(paragraph, "w:pPr"), "w:pBdr"), "w:top"));
  const box = (content, extra) => `{content:${content.length ? content.join(" ") : '""'};font:${pt(size / 2)} Carlito,Calibri,Arial,sans-serif;color:#000;vertical-align:top;white-space:nowrap;margin-top:${pt(FOOTER_DROP)};${rule ? `border-top:${rule.css};padding-top:${pt(rule.space)};` : ""}${extra}}`;
  return `@bottom-left ${box(pieces.left, `text-align:left;width:78%;margin-left:${pt(HANG)};`)} @bottom-right ${box(pieces.right, `text-align:right;width:22%;margin-right:${pt(HANG)};`)}`;
}

// How far below the body the footer's rule sits. Word's footer is 708 twips
// from the page bottom inside a 1440-twip margin; one 10pt line and its rule
// put the top of the footer this far down.
const FOOTER_DROP = 20;

// Space kept under a heading for the header row and first row of the table
// it introduces.
const KEEP_WITH_TABLE = 60;

// A paragraph's side border hangs outside the text column, and Chromium
// clips anything left of the page's content box. So the page margins give up
// this much on each side and the content is padded back in by the same.
const HANG = 14;

const BASE_CSS = `
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:11pt Carlito,Calibri,Arial,sans-serif;color:#000;line-height:1.2207;overflow-wrap:break-word}
p{margin:0;white-space:pre-wrap;display:flow-root;orphans:2;widows:2}
table.page{width:100%;border-collapse:collapse;table-layout:fixed}
table.page>thead>tr>td,table.page>tbody>tr>td{padding:0 ${HANG}pt;vertical-align:top}
table.t{border-collapse:collapse;table-layout:fixed}
table.t td{overflow-wrap:anywhere}
tr.ns{break-inside:avoid}
.keep{break-inside:avoid}
.pb{break-before:page}
.rt{float:right;margin-left:12pt}
.mk{display:inline-block;text-indent:0}
img{max-width:100%;vertical-align:baseline}
.eq{white-space:nowrap}
.eq svg{max-width:100%;overflow:visible}
.toc-row{display:flex;align-items:baseline;margin:0 0 4pt}
.toc-row.toc-2{margin-left:18pt}
.toc-row i{flex:1;border-bottom:0.75pt dotted #888;margin:0 4pt;transform:translateY(-3pt)}
.toc-row b{font-weight:400;min-width:14pt;text-align:right}
`;

/**
 * Convert a built resource .docx to a print page.
 * Returns { html, stats, headings, tocEntries, fill(pages) } where `fill`
 * returns the same page with contents page numbers written in.
 */
async function docxToHtml(docxBuffer) {
  if (!Buffer.isBuffer(docxBuffer) || !docxBuffer.length) throw new TypeError("docxToHtml requires a .docx buffer");
  const JSZip = require("jszip");
  const zip = await JSZip.loadAsync(docxBuffer);
  const read = async (name) => {
    const file = zip.file(name);
    return file ? file.async("string") : null;
  };
  const documentXml = await read("word/document.xml");
  if (!documentXml) throw new PrintUnsupportedError("The document has no body");
  const root = parseXml(documentXml);
  const body = kid(kid(root, "w:document"), "w:body");
  const sections = kids(body, "w:sectPr");
  if (sections.length !== 1 || new Converter({}).collect(body, "w:sectPr").length !== 1) {
    throw new PrintUnsupportedError("Only single-section documents are supported by the print typesetter");
  }
  const section = sections[0];
  const pageSize = kid(section, "w:pgSz");
  const margins = kid(section, "w:pgMar");
  if (attr(pageSize, "w:orient") === "landscape") throw new PrintUnsupportedError("Landscape pages are not supported by the print typesetter");
  if (kid(section, "w:cols") && Number(attr(kid(section, "w:cols"), "w:num") || 1) > 1) throw new PrintUnsupportedError("Columns are not supported by the print typesetter");

  const relationships = await readRelationships(zip, "document.xml");
  const stylesXml = await read("word/styles.xml");
  const converter = new Converter({ zip, relationships, styles: stylesXml ? readStyles(parseXml(stylesXml)) : {} });

  const partFor = async (reference) => {
    const target = relationships[attr(reference, "r:id")];
    if (!target) return null;
    const name = target.replace(/^\/?(word\/)?/, "");
    const xml = await read(`word/${name}`);
    return xml ? { root: parseXml(xml), relationships: await readRelationships(zip, name) } : null;
  };
  const pick = (name) => kids(section, name).find((ref) => (attr(ref, "w:type") || "default") === "default") || null;
  if (kid(section, "w:titlePg")) throw new PrintUnsupportedError("A different first-page header is not supported by the print typesetter");
  const header = pick("w:headerReference") ? await partFor(pick("w:headerReference")) : null;
  const footer = pick("w:footerReference") ? await partFor(pick("w:footerReference")) : null;

  const headerHtml = header ? converter.render(await converter.blocks(kids(kid(header.root, "w:hdr")), header.relationships)) : "";
  // Headings in the header are not sections of the booklet.
  converter.headings = [];
  const bodyHtml = converter.render(await converter.blocks(kids(body), relationships));
  const footerRules = footer ? await footerCss(converter, footer.root, footer.relationships) : "";

  const width = PT(attr(pageSize, "w:w"));
  const height = PT(attr(pageSize, "w:h"));
  const top = PT(attr(margins, "w:top"));
  const headerTop = Math.min(top, PT(attr(margins, "w:header") || 708));
  const page = `@page{size:${pt(width)} ${pt(height)};margin:${pt(header ? headerTop : top)} ${pt(PT(attr(margins, "w:right")) - HANG)} ${pt(PT(attr(margins, "w:bottom")))} ${pt(PT(attr(margins, "w:left")) - HANG)};${footerRules}}`;
  // The body starts at the top margin, or under the header when that is taller.
  const headerCell = header ? `<thead><tr><td><div style="min-height:${pt(top - headerTop)}">${headerHtml}</div></td></tr></thead>` : "";
  const assemble = (content) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tenacity resource</title><style>${page}${BASE_CSS}</style></head><body><table class="page">${headerCell}<tbody><tr><td>${content}</td></tr></tbody></table></body></html>`;

  const tocEntries = converter.tocEntries || [];
  return {
    html: assemble(bodyHtml),
    stats: converter.stats,
    headings: converter.headings,
    tocEntries,
    /** The page with each contents entry's page number written in (`pages[i]` for entry i). */
    fill(pages) {
      const filled = bodyHtml.replace(/<b data-toc-page="(\d+)"><\/b>/g, (match, index) => {
        const page = pages[Number(index)];
        return Number.isInteger(page) ? `<b data-toc-page="${index}">${page}</b>` : match;
      });
      return assemble(filled);
    },
  };
}

module.exports = { PrintUnsupportedError, docxToHtml };

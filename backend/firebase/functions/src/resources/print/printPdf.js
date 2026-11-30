"use strict";

// RES-128. The booklet a tutor prints.
//
// The built .docx is laid out as a web page (docxToHtml.js), with every
// equation typeset by MathJax, and Chromium turns that page into the PDF.
// That PDF is the one the checks read and the one the tutor downloads, so
// what was checked is what gets printed.
//
// When the page typesetter meets something it does not handle, or Chromium
// fails, the same .docx goes through LibreOffice instead. That path has the
// faults this one was built to remove, so every use of it is reported and the
// checks that follow read its output just the same.

const { docxToHtml } = require("./docxToHtml");

const ENGINES = Object.freeze({ CHROMIUM: "chromium", LIBREOFFICE: "libreoffice" });

const squash = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();

/**
 * The page each contents entry's section starts on, or null when any entry
 * cannot be placed (the contents then prints without page numbers, as the
 * Word copy shows it before Word fills them in).
 *
 * Every title is printed twice, in order: once in the contents list and once
 * as its heading. So the headings are the titles found, in order, after the
 * contents list itself.
 */
function contentsPages(pageTexts, entries) {
  if (!entries.length) return null;
  const lines = [];
  pageTexts.forEach((text, pageIndex) => {
    for (const line of String(text || "").split(/\r?\n/)) {
      const key = squash(line);
      if (key) lines.push({ key, page: pageIndex + 1 });
    }
  });
  const titles = entries.map((entry) => squash(entry.title));
  // A contents row prints as "Title" or, once numbered, "Title 12".
  const matches = (line, title) => line.key === title || (line.key.startsWith(title) && /^\d{1,3}$/.test(line.key.slice(title.length)));
  let cursor = 0;
  // Walk past the contents list.
  for (const title of titles) {
    const at = lines.findIndex((line, index) => index >= cursor && matches(line, title));
    if (at < 0) return null;
    cursor = at + 1;
  }
  const pages = [];
  for (const title of titles) {
    const at = lines.findIndex((line, index) => index >= cursor && line.key === title);
    if (at < 0) return null;
    pages.push(lines[at].page);
    cursor = at + 1;
  }
  return pages;
}

/**
 * Print a built resource. Returns { pdf, engine, fallbackReason, stats }.
 *
 * `converter` is the Gotenberg client (pdfPreview.js). `engine` picks the
 * print path: "chromium" (default) or "libreoffice". `readPages` returns the
 * text of each page of a PDF and is only needed for a contents list.
 * Throws only when no path could produce a PDF.
 */
async function printResourcePdf({ docxBuffer, fileName, converter, engine = ENGINES.CHROMIUM, readPages = null, onFallback = null }) {
  if (!converter) throw new TypeError("printResourcePdf requires a converter");
  const viaLibreOffice = async (fallbackReason = null, detail = null) => {
    if (fallbackReason && typeof onFallback === "function") onFallback({ reason: fallbackReason, detail });
    const pdf = await converter.convert({ docxBuffer, fileName });
    return { pdf, engine: ENGINES.LIBREOFFICE, fallbackReason, stats: null };
  };
  if (engine !== ENGINES.CHROMIUM || typeof converter.convertHtml !== "function") return viaLibreOffice();

  let page;
  try {
    page = await docxToHtml(docxBuffer);
  } catch (err) {
    return viaLibreOffice(err?.code || "PRINT_PAGE_FAILED", err?.message || String(err));
  }
  let pdf;
  try {
    pdf = await converter.convertHtml({ html: page.html });
  } catch (first) {
    // One more try: the service scales from zero and a first request can
    // meet a cold start or a recycled instance.
    try {
      pdf = await converter.convertHtml({ html: page.html });
    } catch (err) {
      return viaLibreOffice("PRINT_CHROMIUM_FAILED", err?.message || first?.message || String(err));
    }
  }

  let contentsNumbered = false;
  if (page.tocEntries.length && typeof readPages === "function") {
    try {
      const pages = contentsPages(await readPages(pdf), page.tocEntries);
      if (pages) {
        // The numbers fill space the first pass already set aside, so the
        // pages fall exactly where they were counted.
        pdf = await converter.convertHtml({ html: page.fill(pages) });
        contentsNumbered = true;
      }
    } catch {
      // The first pass stands: a contents list without page numbers.
    }
  }
  return { pdf, engine: ENGINES.CHROMIUM, fallbackReason: null, stats: { ...page.stats, contentsNumbered } };
}

module.exports = { ENGINES, contentsPages, printResourcePdf };

"use strict";

// PDF conversion through an external Gotenberg service. Since RES-128 the PDF
// is the booklet tutors print: it is typeset as a web page by the service's
// Chromium (convertHtml, see print/printPdf.js). The LibreOffice route
// (convert) stays as the fallback for a booklet the page typesetter cannot
// handle, and converts tutors' reference files (RES-122).
//
// The converter URL comes from the RESOURCE_PDF_PREVIEW_URL function param;
// an empty value disables previews entirely (createPdfPreviewConverter
// returns null). When the service is a private Cloud Run instance, requests
// are authenticated with an ID token minted for the converter's URL.

const DOCX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const DEFAULT_TIMEOUT_MS = 60000;
// A long booklet with hundreds of equations is a few megabytes of page.
const HTML_TIMEOUT_MS = 120000;

// Mint an Authorization header for a private Cloud Run converter. Only
// attempted when running on GCP (K_SERVICE is set); local converters (e.g.
// `docker run gotenberg/gotenberg`) are called unauthenticated.
async function defaultAuthHeader(audience) {
  if (!process.env.K_SERVICE) return null;
  try {
    const { GoogleAuth } = require("google-auth-library");
    const client = await new GoogleAuth().getIdTokenClient(audience);
    const headers = await client.getRequestHeaders();
    // google-auth-library v9 returns a plain object, v10 a Headers instance.
    return typeof headers.get === "function"
      ? headers.get("Authorization")
      : headers.Authorization || null;
  } catch {
    return null;
  }
}

function createPdfPreviewConverter({
  url,
  printEngine = "chromium",
  fetchImpl = fetch,
  getAuthHeader = defaultAuthHeader,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const baseUrl = String(url || "").trim().replace(/\/+$/, "");
  if (!baseUrl) return null;

  // One POST to the converter. Returns the PDF, or throws with the status.
  async function post(route, form, limitMs = timeoutMs) {
    const headers = {};
    const authHeader = await getAuthHeader(baseUrl);
    if (authHeader) headers.Authorization = authHeader;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), limitMs);
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${route}`, {
        method: "POST",
        body: form,
        headers,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw Object.assign(new Error(
        `PDF converter responded ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`
      ), { status: response.status });
    }
    const pdf = Buffer.from(await response.arrayBuffer());
    if (!pdf.length) throw new Error("PDF converter returned an empty document");
    return pdf;
  }

  return {
    // Which path prints a booklet (print/printPdf.js).
    printEngine: printEngine === "libreoffice" ? "libreoffice" : "chromium",
    // `docxBuffer` is a built resource. `buffer` is any other file LibreOffice
    // opens (RES-122 reference files): its name keeps its own extension, which
    // is how Gotenberg picks the import filter.
    async convert({ docxBuffer, buffer, fileName, singlePageSheets = false }) {
      const input = docxBuffer || buffer;
      if (!Buffer.isBuffer(input) || !input.length) {
        throw new TypeError("convert requires a non-empty buffer");
      }

      const form = new FormData();
      if (docxBuffer) {
        form.append(
          "files",
          new Blob([docxBuffer], { type: DOCX_CONTENT_TYPE }),
          fileName && /\.docx$/i.test(fileName) ? fileName : "resource.docx"
        );
      } else {
        const extension = (/\.[a-z0-9]{1,5}$/i.exec(String(fileName || "")) || [""])[0].toLowerCase();
        if (!extension) throw new TypeError("convert needs a file name with an extension");
        form.append("files", new Blob([buffer]), `reference${extension}`);
      }
      if (singlePageSheets) form.append("singlePageSheets", "true");
      return post("/forms/libreoffice/convert", form);
    },

    // RES-128. A self-contained web page (pictures and maths inline) printed
    // by the converter's Chromium: the booklet's print path. The page sets its
    // own paper size, margins and footer in CSS.
    async convertHtml({ html, timeoutMs: limitMs = HTML_TIMEOUT_MS }) {
      if (typeof html !== "string" || !html.trim()) throw new TypeError("convertHtml requires a page");
      const form = new FormData();
      form.append("files", new Blob([html], { type: "text/html" }), "index.html");
      form.append("preferCssPageSize", "true");
      form.append("printBackground", "true");
      // Refuse to print a page that failed to load or threw: a half-drawn
      // page must fail here, where the LibreOffice path can take over.
      form.append("failOnResourceLoadingFailed", "true");
      form.append("failOnConsoleExceptions", "true");
      return post("/forms/chromium/convert/html", form, limitMs);
    },
  };
}

module.exports = { createPdfPreviewConverter };

"use strict";

/*
 * Prints the canary booklet through a PDF converter and scans its pages
 * (RES-128): the same check `checkResourcePrintHealth` runs every day, for
 * running by hand before moving the converter to a new version, or after
 * changing how booklets are typeset. Read-only: it sends a made-up booklet to
 * the converter and writes two PDFs to the output folder.
 *
 * Usage:
 *   node scripts/checkPrintCanary.js --url=https://resource-pdf-converter-….run.app [--out=/tmp/print-canary]
 *
 * The converter is private. The caller's identity token is used
 * (`gcloud auth print-identity-token`), so the account needs run.invoker on
 * the service; pass --no-auth for a local Gotenberg.
 */

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFileSync } = require("node:child_process");

const { buildResourceDocx } = require("../src/resources/builder");
const { pdfPageTexts } = require("../src/resources/layoutPass");
const { createPdfPreviewConverter } = require("../src/resources/pdfPreview");
const { canaryResource, checkCanary } = require("../src/resources/print/printHealth");
const { printResourcePdf } = require("../src/resources/print/printPdf");

function parseArgs(argv) {
  const args = { url: "", out: path.join(os.tmpdir(), "print-canary"), auth: true };
  for (const raw of argv.slice(2)) {
    if (raw === "--no-auth") args.auth = false;
    else if (raw.startsWith("--url=")) args.url = raw.slice(6).trim();
    else if (raw.startsWith("--out=")) args.out = raw.slice(6).trim();
    else throw new Error(`Unknown argument: ${raw}`);
  }
  if (!args.url) throw new Error("--url is required.");
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  const token = args.auth ? execFileSync("gcloud", ["auth", "print-identity-token"], { encoding: "utf8" }).trim() : null;
  const pdfConverter = createPdfPreviewConverter({ url: args.url, getAuthHeader: async () => (token ? `Bearer ${token}` : null) });
  const result = await checkCanary({ pdfConverter, readPages: pdfPageTexts, buildDocx: buildResourceDocx });

  fs.mkdirSync(args.out, { recursive: true });
  const docx = await buildResourceDocx("worksheet", canaryResource(), { studentName: "Print Check", subject: "maths", year: 10, answerMode: "worked", showMarks: true });
  for (const engine of ["chromium", "libreoffice"]) {
    try {
      const printed = await printResourcePdf({ docxBuffer: docx, fileName: "canary.docx", converter: pdfConverter, engine, readPages: pdfPageTexts });
      fs.writeFileSync(path.join(args.out, `canary-${engine}.pdf`), printed.pdf);
    } catch (err) {
      console.error(`Could not save the ${engine} canary: ${err?.message || err}`);
    }
  }

  console.log(JSON.stringify(result.detail, null, 2));
  if (result.problems.length) {
    console.log(`\n${result.problems.length} problem(s):`);
    for (const problem of result.problems) console.log(`- ${problem}`);
  } else {
    console.log("\nThe canary printed cleanly through both paths.");
  }
  console.log(`PDFs: ${args.out}`);
  return result.problems.length;
}

if (require.main === module) {
  main().then((problems) => { process.exitCode = problems ? 1 : 0; }).catch((err) => {
    console.error(err?.message || err);
    process.exitCode = 1;
  });
}

module.exports = { parseArgs };

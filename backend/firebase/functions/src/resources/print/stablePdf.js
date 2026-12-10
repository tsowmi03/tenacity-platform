"use strict";

// RES-161. The same booklet printed twice gave two different files: the
// printer stamps each PDF with the second it was made, and the LibreOffice
// path adds a random document ID. Nothing a reader sees differs.
//
// A job is carried across several workers, and each one prints the booklet
// again. A model call made on the first print (the page check's look) is saved
// under the bytes it was sent, so a second print that differed by one
// timestamp was never recognised: the look ran again in every worker, the
// repaired booklet behind it was never reached, and no page repair was ever
// delivered in production (every job to 10 Dec 2026 records 0 repair rounds).
//
// So the stamps are set to the job's own time. Every rewrite keeps its length,
// which keeps each object where the file's index says it is.

const { createHash } = require("node:crypto");

const pad = (value, length = 2) => String(value).padStart(length, "0");

function stamps(date) {
  const at = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date(Date.UTC(2000, 0, 1));
  const day = `${pad(at.getUTCFullYear(), 4)}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}`;
  const time = `${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}${pad(at.getUTCSeconds())}`;
  return {
    info: `${day}${time}`,
    xmp: `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4, 6)}`,
  };
}

const INFO_DATE = /(\/(?:CreationDate|ModDate)\s*\(D:)(\d{14})/g;
const XMP_DATE = /(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?=(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?<\/(?:xmp:(?:CreateDate|ModifyDate|MetadataDate)|rdf:li)>)/g;
const FILE_ID = /(\/ID\s*\[\s*<)([0-9A-Fa-f]+)(>\s*<)([0-9A-Fa-f]+)(>\s*\])/g;
const CHECKSUM = /(\/DocChecksum\s*\/)([0-9A-Fa-f]+)/g;

/**
 * The same PDF with its timestamps set to `date` and its document ID taken
 * from its content, so one booklet always prints to one file. Returns the
 * buffer it was given when it is not a PDF.
 */
function stablePdf(pdf, { date = null } = {}) {
  if (!Buffer.isBuffer(pdf) || pdf.subarray(0, 5).toString("latin1") !== "%PDF-") return pdf;
  const { info, xmp } = stamps(date);
  // latin1 maps each byte to one character and back.
  let text = pdf.toString("latin1")
    .replace(INFO_DATE, (_, lead) => `${lead}${info}`)
    .replace(XMP_DATE, () => xmp)
    .replace(FILE_ID, (_, a, first, b, second, c) => `${a}${"0".repeat(first.length)}${b}${"0".repeat(second.length)}${c}`)
    .replace(CHECKSUM, (_, lead, sum) => `${lead}${"0".repeat(sum.length)}`);
  const digest = createHash("sha256").update(text, "latin1").digest("hex").toUpperCase();
  const fill = (length) => digest.repeat(Math.ceil(length / digest.length)).slice(0, length);
  text = text
    .replace(FILE_ID, (_, a, first, b, second, c) => `${a}${fill(first.length)}${b}${fill(second.length)}${c}`)
    .replace(CHECKSUM, (_, lead, sum) => `${lead}${fill(sum.length)}`);
  const out = Buffer.from(text, "latin1");
  // A rewrite that moved anything would corrupt the file: keep the original.
  return out.length === pdf.length ? out : pdf;
}

module.exports = { stablePdf };

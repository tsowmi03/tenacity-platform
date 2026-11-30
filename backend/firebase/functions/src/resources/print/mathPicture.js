"use strict";

// RES-128. The second reader, and the last rung of the repair ladder.
//
// An expression the builder's own maths parser cannot read is given to
// MathJax's full LaTeX parser. When MathJax reads it, the expression is
// typeset and placed in the document as a picture (vector, with a PNG for
// older copies of Word), so it prints correctly everywhere instead of being
// shown as plain text. Only an expression neither parser can read goes back
// to the model for a rewrite.

const { typesetLatex } = require("./mathTypeset");

const DESCRIPTION_PREFIX = "tenacity-eq";
// MathJax draws in thousandths of an em.
const UNITS_PER_EM = 1000;
// A PNG this many times the printed size stays sharp on paper.
const PNG_SCALE = 6;

function viewBox(svg) {
  const match = /viewBox="(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+)"/.exec(svg);
  if (!match) return null;
  const [, , y, width, height] = match.map(Number);
  return { width: width / UNITS_PER_EM, height: height / UNITS_PER_EM, depth: (y + height) / UNITS_PER_EM };
}

/** The first of `sources` MathJax can typeset, as { svg, em sizes }, or null. */
function typesetFirst(sources) {
  for (const source of sources) {
    if (!source || !String(source).trim()) continue;
    try {
      const { svg } = typesetLatex(`\\displaystyle ${source}`);
      const box = viewBox(svg);
      if (box && box.width > 0 && box.height > 0) return { svg, ...box };
    } catch {
      // Try the next form.
    }
  }
  return null;
}

/**
 * A picture for each expression MathJax can read. `expressions` is
 * [{ key, sources: [latex, …] }]; returns Map(key → picture), where a
 * picture is { svg: Buffer, png: Buffer, width, height, depth } in em.
 */
async function mathPictures(expressions) {
  const pictures = new Map();
  let sharp = null;
  for (const { key, sources } of expressions) {
    if (pictures.has(key)) continue;
    const typeset = typesetFirst(sources);
    if (!typeset) continue;
    // Standing alone, the drawing needs real sizes and a real colour.
    const svg = typeset.svg
      .replace(/ style="[^"]*"/, "")
      .replace(/width="[\d.]+ex"/, `width="${typeset.width}em"`)
      .replace(/height="[\d.]+ex"/, `height="${typeset.height}em"`)
      .replace(/currentColor/g, "#000000");
    try {
      sharp = sharp || require("sharp");
      const pixelsPerEm = 11 * (96 / 72) * PNG_SCALE;
      const png = await sharp(Buffer.from(svg.replace(/width="[\d.]+em"/, `width="${Math.ceil(typeset.width * pixelsPerEm)}"`).replace(/height="[\d.]+em"/, `height="${Math.ceil(typeset.height * pixelsPerEm)}"`)))
        .png()
        .toBuffer();
      pictures.set(key, { svg: Buffer.from(svg), png, width: typeset.width, height: typeset.height, depth: typeset.depth });
    } catch {
      // Without a PNG the picture cannot go into the Word copy.
    }
  }
  return pictures;
}

/** Alt text carrying how far the picture hangs below the baseline, in em. */
function pictureDescription(picture) {
  return `${DESCRIPTION_PREFIX} depth=${Math.round(picture.depth * 1000) / 1000}`;
}

/** The depth (em) from a picture's alt text, or null when it is not an equation picture. */
function pictureDepth(description) {
  const match = new RegExp(`^${DESCRIPTION_PREFIX} depth=(-?[\\d.]+)$`).exec(String(description || ""));
  return match ? Number(match[1]) : null;
}

module.exports = { mathPictures, pictureDepth, pictureDescription };

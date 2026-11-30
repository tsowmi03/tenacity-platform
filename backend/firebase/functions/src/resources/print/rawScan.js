"use strict";

// RES-128. A plain scan of the printed pages for code that should never be
// there: LaTeX commands, carets, subscript braces, dollar-wrapped maths,
// Markdown markers, and the "¿" LibreOffice draws for a missing operand.
//
// No model is involved, so it cannot be talked out of a fault or miss one it
// was not shown. In the Chromium print path every equation is a drawing, so
// the pages' text holds only words: any of these marks in it is a leak, and
// the characters found are the characters in the resource's source, which is
// how the repair finds the field to rewrite.

const MAX_FAULTS = 20;
const EXCERPT_CHARS = 90;

// A link or file path may hold underscores, carets and backslashes legitimately.
const LINK = /(?:https?:\/\/|www\.)\S+|\S+\.(?:org|com|net|edu|gov|au)(?:\/\S*)?/gi;

// `maths: true` rules read notation, and apply only where the builder typesets
// maths. In an English resource a backslash, a caret or a pair of dollar signs
// is part of somebody's prose, printed as written, and nobody's leak.
const RULES = [
  // \frac, \sqrt, \times, \text … and the delimiters \( \) \[ \].
  { name: "latex_command", maths: true, pattern: /\\(?:[A-Za-z]{2,}|[()[\]])/g },
  // x^2, x^{2}, 10^-3.
  { name: "caret", maths: true, pattern: /[A-Za-z0-9)\]}]\s?\^\s?[{(A-Za-z0-9+\-−]/g },
  // x_{1}, a_n. A run of underscores is a blank to fill in, not a subscript.
  { name: "subscript", maths: true, pattern: /[A-Za-z0-9)\]}]_\{|(?<![A-Za-z_])[A-Za-z]_[A-Za-z0-9](?![A-Za-z_])/g },
  // $x + 3$: a pair hugging its content, closed straight after it. Money is
  // never closed by a second $ ("$5 and $10" has a space before the second).
  { name: "dollar_maths", maths: true, pattern: /(?<![\\$\w])\$\s?(?=\S)[^$\n]{1,80}?(?<=[^\s$])\$(?![\d$])/g, accept: (match) => !/^\$[\d.,]+\s*(?:[-–—]|to|and|or)\s*\$?$/i.test(match) },
  { name: "dollar_maths", maths: true, pattern: /\$\$[^$\n]{1,120}\$\$/g },
  // **bold** that was never made bold. Only a whole pair: two asterisks on
  // their own can be a footnote mark, or a word somebody starred out.
  { name: "markdown", pattern: /(?<![\w*])\*\*[^*\s](?:[^*\n]{0,80}[^*\s])?\*\*(?![\w*])/g },
  // The readable fallback of an expression nothing could typeset.
  { name: "fallback_text", maths: true, pattern: /\b(?:frac|sqrt|cbrt)\s?\(/g },
  // LibreOffice's placeholder for the missing side of an operator.
  { name: "placeholder", pattern: /¿/g },
  { name: "html", pattern: /<\/?(?:sup|sub|b|i|br|em|strong|span)\s*\/?>|&(?:nbsp|amp|lt|gt|times|minus);/gi },
];

/** The words around a match, as the excerpt a tutor (and the repair) is shown. */
function excerptAround(line, index, length) {
  let start = index;
  let end = index + length;
  // Out to the neighbouring words, so a lone "^" comes with what it sits in.
  for (let words = 0; start > 0 && words < 3; start -= 1) if (/\s/.test(line[start - 1]) && !/\s/.test(line[start] || "")) words += 1;
  for (let words = 0; end < line.length && words < 3; end += 1) if (/\s/.test(line[end]) && !/\s/.test(line[end - 1] || "")) words += 1;
  const text = line.slice(Math.max(0, start), end).trim();
  return text.length > EXCERPT_CHARS ? `${text.slice(0, EXCERPT_CHARS).trim()}…` : text;
}

/** The question a line belongs to: the last "12." or "Q12" printed at or above it on the page. */
function questionAbove(lines, lineIndex) {
  for (let index = lineIndex; index >= 0; index -= 1) {
    const match = /^(?:Q(?:uestion)?\s*)?(\d{1,3})(?:\s*\(([a-z])\))?[.):]?(?:\s|$)/i.exec(lines[index].trim());
    if (match && (/^Q/i.test(lines[index].trim()) || /^\d{1,3}\./.test(lines[index].trim()))) return match[2] ? `${match[1]}(${match[2]})` : match[1];
  }
  return "";
}

/**
 * Raw markup found in the text of each page. `pageTexts[i]` is page i + 1.
 * Returns faults shaped like the visual check's: { page, kind, question,
 * excerpt, description, rule, confirmed: true }. `maths: false` (an English
 * resource) leaves out the rules that read maths notation.
 */
function scanRawMarkup(pageTexts, { maths = true } = {}) {
  const faults = [];
  const seen = new Set();
  (pageTexts || []).forEach((text, pageIndex) => {
    const lines = String(text || "").split(/\r?\n/);
    lines.forEach((line, lineIndex) => {
      // Links are blanked to the same length, so positions still line up.
      const masked = line.replace(LINK, (link) => " ".repeat(link.length));
      for (const rule of RULES) {
        if (rule.maths && !maths) continue;
        rule.pattern.lastIndex = 0;
        for (const match of masked.matchAll(rule.pattern)) {
          if (rule.accept && !rule.accept(match[0])) continue;
          const excerpt = excerptAround(line, match.index, match[0].length);
          const key = `${pageIndex}|${excerpt}`;
          if (!excerpt || seen.has(key)) continue;
          seen.add(key);
          faults.push({
            page: pageIndex + 1,
            kind: "raw_markup",
            question: questionAbove(lines, lineIndex),
            excerpt,
            description: "Code is printed where formatted maths or text should be.",
            rule: rule.name,
            confirmed: true,
          });
        }
      }
    });
  });
  return faults.slice(0, MAX_FAULTS);
}

module.exports = { scanRawMarkup };

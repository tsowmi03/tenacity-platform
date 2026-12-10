"use strict";

// RES-114. Notes about how a resource was made (an answer check that didn't
// agree, a source that turned out to be a different text, "the request")
// must never reach the student's copy. The prompt forbids them; this is the
// deterministic backstop run on every resource before it is built: any
// sentence that matches is removed, and what was removed is reported so the
// pipeline can log it.
//
// The patterns are deliberately narrow, phrases a student-facing sentence has
// no reason to contain, so ordinary teaching text is never touched.

const NOTE_PATTERNS = Object.freeze([
  /\bnot confirmed:/i,
  /\bcheck (?:it |this )?before (?:use|printing|you print)\b/i,
  /\b(?:two )?independent solves?\b/i,
  /\bthe book'?s answer\b/i,
  /\bthe supplied (?:poem|text|extract|passage|story|source|document|stimulus)\b/i,
  /\bis a different (?:text|poem|story|extract|work)\b/i,
  /\b(?:this|the) (?:scaffold|resource|worksheet|booklet|paper|guide) follows the request(?:ed)?\b/i,
  /\bthe (?:requested|tutor'?s?) (?:essay|text|poem|instructions|request)\b/i,
  /\b(?:the )?question bank\b/i,
  /\bthe generator\b/i,
]);

// Verified public-domain texts and images are printed exactly as sourced, and
// diagram specs aren't prose: none of them is scanned.
const SKIP_KEYS = new Set(["diagram", "diagrams", "figure", "figures", "image", "images", "imageBase64", "svg", "spec"]);

function isVerbatimSource(node) {
  return Boolean(node && typeof node === "object" && (node.sourceUrl || node.verbatim === true));
}

function hasNote(text) {
  return NOTE_PATTERNS.some((pattern) => pattern.test(text));
}

// Sentence ends: a full stop, question or exclamation mark followed by space
// and a capital, quote or digit, or a line break. Decimal points don't split.
function splitSentences(text) {
  return String(text).split(/(?<=[.!?])\s+(?=["'(A-Z0-9])|\n+/);
}

/** The text with every note sentence removed, and the sentences removed. */
function stripNoteSentences(text) {
  if (!hasNote(text)) return { text, removed: [] };
  const kept = [];
  const removed = [];
  for (const sentence of splitSentences(text)) {
    if (hasNote(sentence)) removed.push(sentence.trim());
    else kept.push(sentence);
  }
  // Keep line structure where the original had it (worked solutions).
  const joiner = /\n/.test(text) ? "\n" : " ";
  return { text: kept.join(joiner).trim(), removed };
}

/**
 * Rewrites every student-facing string in the resource, in place, with
 * `rewrite(text) -> { text, removed: [] }`. Array items left empty are
 * dropped. Returns what was removed, as [{ path, sentence }].
 */
function rewriteStrings(resource, rewrite) {
  const removed = [];
  const visit = (node, path) => {
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        const value = node[i];
        if (typeof value === "string") {
          const out = rewrite(value);
          if (!out.removed.length) continue;
          out.removed.forEach((sentence) => removed.push({ path: `${path}[${i}]`, sentence }));
          if (out.text) node[i] = out.text; else node.splice(i, 1);
        } else {
          visit(value, `${path}[${i}]`);
        }
      }
      return;
    }
    if (!node || typeof node !== "object" || isVerbatimSource(node)) return;
    for (const [key, value] of Object.entries(node)) {
      if (SKIP_KEYS.has(key)) continue;
      const here = path ? `${path}.${key}` : key;
      if (typeof value === "string") {
        const out = rewrite(value);
        if (!out.removed.length) continue;
        out.removed.forEach((sentence) => removed.push({ path: here, sentence }));
        node[key] = out.text;
      } else {
        visit(value, here);
      }
    }
  };
  visit(resource, "");
  return removed;
}

/** Removes note sentences from every student-facing string in the resource. */
function stripPipelineNotes(resource) {
  return rewriteStrings(resource, stripNoteSentences);
}

// RES-151. A resource asked for without marks printed them anyway, inside the
// text the model wrote: "(1 mark)" after each step of a worked solution and
// "Marks: 1 gradient, 1 y-intercept…" under it (10 Dec 2026 benchmark, m03 and
// m07). The builders already leave the marks column out; this takes the same
// marks out of the wording.
const MARK_TAG = /[ \t]*[([]\s*\d+(?:\.5)?\s*marks?(?:\s+each)?\s*[)\]]/gi;
const MARKS_LINE = /^\s*marks?\s*:/i;
// "Marks: 40, 50, 60, 70, 80." is the data of a statistics question, not a
// note on how a question is marked: a run of three or more numbers.
const NUMBER_LIST = /\d+(?:\.\d+)?(?:\s*(?:,|;|\band\b)\s*\d+(?:\.\d+)?){2,}/i;

// RES-160. A marking criterion starts with its marks ("1 mark: a thesis
// that…", "- 2 marks: identifies a technique"). With marks off, the Year 5
// benchmark worksheet printed them down the whole guide (11 Dec 2026).
const MARKS_PREFIX = /^(\s*(?:[-•*]\s+)?)\d+(?:\.5)?\s*marks?\s*:\s*(?=\S)/i;

// "Each part is worth (2 marks)" is a sentence about marks, not a tag on one.
const MARK_TAG_IS_OBJECT = /\b(?:worth|of|for|is|are|total|totals|totalling)\s*$/i;

/** The text without its mark annotations, and the annotations removed. */
function stripMarkTags(text) {
  const source = String(text);
  if (!/marks?/i.test(source)) return { text: source, removed: [] };
  const removed = [];
  const lines = [];
  for (const whole of source.split("\n")) {
    // What earns the marks stays; the marks it earns go, and it starts with a capital.
    const line = MARKS_PREFIX.test(whole) && !NUMBER_LIST.test(whole)
      ? whole.replace(MARKS_PREFIX, (prefix, lead) => { removed.push(prefix.slice(lead.length).trim()); return lead; }).replace(/^(\s*(?:[-•*]\s+)?)(\p{Ll})/u, (_all, lead, first) => `${lead}${first.toUpperCase()}`)
      : whole;
    if (line !== whole && !/marks?/i.test(line)) { lines.push(line); continue; }
    // A line or closing sentence that only lists how the marks are shared out.
    const sentences = splitSentences(line).filter((sentence) => {
      if (!MARKS_LINE.test(sentence) || NUMBER_LIST.test(sentence)) return true;
      removed.push(sentence.trim());
      return false;
    });
    const before = sentences.join(" ");
    const after = before.replace(MARK_TAG, (tag, offset) => {
      if (MARK_TAG_IS_OBJECT.test(before.slice(0, offset))) return tag;
      removed.push(tag.trim());
      return "";
    });
    if (after === line) { lines.push(line); continue; }
    // "…through them (1 mark)." and "…x = 2. (1 mark)" both end on one full stop.
    const tidy = after.replace(/[ \t]+([.,;:!?])/g, "$1").replace(/([.!?])\1+/g, "$1").replace(/[ \t]{2,}/g, " ").trimEnd();
    if (tidy.trim()) lines.push(tidy);
  }
  if (!removed.length) return { text: source, removed: [] };
  return { text: lines.join("\n").trim(), removed };
}

/**
 * Takes mark annotations out of every student-facing string, in place, for a
 * resource whose marks are not shown. Returns what was removed.
 */
function stripMarkAnnotations(resource) {
  return rewriteStrings(resource, stripMarkTags);
}

module.exports = { NOTE_PATTERNS, hasNote, stripMarkAnnotations, stripMarkTags, stripNoteSentences, stripPipelineNotes };

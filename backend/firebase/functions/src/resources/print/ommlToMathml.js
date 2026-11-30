"use strict";

// RES-128. Turns a Word equation (OMML, as the builder writes it) into MathML
// for the print typesetter. Both are trees of the same shapes (fraction,
// script, radical, bracket, table), so this is a structural copy plus one real
// job: a Word run holds a string ("− 3x + 1"), and MathML wants each number,
// letter and operator as its own token so it can space them.
//
// Only what the builder emits is handled (shared.js ommlChildren). Anything
// else throws PrintUnsupportedError, and that booklet is printed through the
// LibreOffice path instead of guessing.

class PrintUnsupportedError extends Error {
  constructor(message) {
    super(message);
    this.name = "PrintUnsupportedError";
    this.code = "PRINT_UNSUPPORTED";
  }
}

const FUNCTION_NAMES = new Set(["arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "sin", "cos", "tan",
  "cot", "sec", "csc", "log", "ln", "exp", "lim", "max", "min", "det", "gcd", "deg", "Pr"]);

// Symbols that sit in an expression like a letter or number, with no operator
// spacing around them (TeX's "ordinary" class).
// Fractions are set full size in a line of text, as the Word copy sets them:
// a student has to read and write on these.
const ORDINARY_SYMBOLS = new Set([..."∞∅°%∠△∡□ℝℕℤℚℂℓ…⋯∁∀∃∂∇"]);
const FENCES = new Set([..."()[]{}|⌊⌋⌈⌉⟨⟩‖"]);
const TIGHT_PUNCTUATION = new Set([".", "!", "?"]);

const SUPERSCRIPT_CHARS = {
  "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
  "⁺": "+", "⁻": "−", "⁽": "(", "⁾": ")", "ⁿ": "n", "ⁱ": "i",
  "ᵃ": "a", "ᵇ": "b", "ᶜ": "c", "ᵈ": "d", "ᵉ": "e", "ᶠ": "f", "ᵍ": "g", "ʰ": "h", "ʲ": "j", "ᵏ": "k",
  "ˡ": "l", "ᵐ": "m", "ᵒ": "o", "ᵖ": "p", "ʳ": "r", "ˢ": "s", "ᵗ": "t", "ᵘ": "u", "ᵛ": "v", "ʷ": "w",
  "ˣ": "x", "ʸ": "y", "ᶻ": "z",
};
const SUBSCRIPT_CHARS = {
  "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
  "₊": "+", "₋": "−", "₍": "(", "₎": ")", "ₙ": "n", "ᵢ": "i", "ₐ": "a", "ₑ": "e", "ₒ": "o", "ₓ": "x",
  "ₖ": "k", "ₘ": "m", "ₚ": "p", "ₛ": "s", "ₜ": "t", "ⱼ": "j", "ᵣ": "r",
};
// Combining marks the builder uses for accents, as the accent drawn over the letter.
const COMBINING_OVER = { "̄": "¯", "̅": "¯", "̇": "˙", "̈": "¨", "̂": "^", "̃": "~", "⃗": "→", "́": "´", "̀": "`", "̌": "ˇ", "̆": "˘" };
const COMBINING_STRIKE = new Set(["̶", "̸", "̵"]);

const escapeXml = (value) => String(value)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const children = (node, name) => (node?.elements || []).filter((child) => child.type === "element" && (!name || child.name === name));
const child = (node, name) => children(node, name)[0] || null;
const attr = (node, name) => node?.attributes?.[name];
const textOf = (node) => (node?.elements || []).map((part) => (part.type === "text" ? part.text : textOf(part))).join("");

const isLetter = (ch) => /\p{L}/u.test(ch);
const isUpperGreek = (ch) => /[Α-Ω]/.test(ch);

function scriptRun(text, table) {
  const chars = [...text].map((ch) => table[ch]);
  return tokens(chars.join(""), {});
}

/** MathML tokens for one italic (variable-style) run of text. */
function tokens(text, style) {
  const out = [];
  const chars = [...text];
  const variant = (base) => {
    if (style.bold) return base === "normal" ? ' mathvariant="bold"' : ' mathvariant="bold-italic"';
    return base === "normal" ? ' mathvariant="normal"' : "";
  };
  for (let index = 0; index < chars.length; index += 1) {
    const ch = chars[index];
    // The invisible stand-in operand that opens a cut piece ("= 2x + 1").
    // An empty identifier in its place makes the operator after it a binary
    // one, so it is spaced on both sides like the rest of the expression. (An
    // empty row would not: MathML ignores it when deciding an operator's form.)
    if (ch === "\u2060") { if (!out.length) out.push("<mi/>"); continue; }
    if (ch === "\u200B" || ch === "\uFEFF") continue;
    if (/\s/.test(ch)) {
      // Two or more spaces are a deliberate gap (between the columns of a
      // stacked equation). One space is only how the source was typed.
      let run = 1;
      while (/\s/.test(chars[index + run] || "")) run += 1;
      if (run >= 2) out.push('<mspace width="1em"/>');
      index += run - 1;
      continue;
    }
    if (/\d/.test(ch)) {
      let number = ch;
      while (index + 1 < chars.length) {
        const next = chars[index + 1];
        const after = chars[index + 2] || "";
        if (/\d/.test(next)) number += next;
        else if (next === "." && /\d/.test(after)) number += next;
        // 10 000: NSW writes thousands with a space.
        else if (/[   ]/.test(next) && /^\d{3}(?!\d)/.test(chars.slice(index + 2, index + 6).join("")) && /\d{1,3}$/.test(number) && !number.includes(".")) number += " ";
        else break;
        index += 1;
      }
      out.push(`<mn${style.bold ? ' mathvariant="bold"' : ""}>${escapeXml(number)}</mn>`);
      continue;
    }
    if (SUPERSCRIPT_CHARS[ch] || SUBSCRIPT_CHARS[ch]) {
      const table = SUPERSCRIPT_CHARS[ch] ? SUPERSCRIPT_CHARS : SUBSCRIPT_CHARS;
      let run = ch;
      while (table[chars[index + 1]]) { run += chars[index + 1]; index += 1; }
      // Raised or lowered against what came before it, as the character is.
      const base = out.length ? out.pop() : "<mrow/>";
      const tag = table === SUPERSCRIPT_CHARS ? "msup" : "msub";
      out.push(`<${tag}><mrow>${base}</mrow><mrow>${scriptRun(run, table).join("")}</mrow></${tag}>`);
      continue;
    }
    if (isLetter(ch)) {
      let token = `<mi${variant(isUpperGreek(ch) ? "normal" : "italic")}>${escapeXml(ch)}</mi>`;
      while (COMBINING_OVER[chars[index + 1]] || COMBINING_STRIKE.has(chars[index + 1])) {
        const mark = chars[index + 1];
        token = COMBINING_OVER[mark]
          ? `<mover accent="true">${token}<mo stretchy="false">${escapeXml(COMBINING_OVER[mark])}</mo></mover>`
          : `<menclose notation="horizontalstrike">${token}</menclose>`;
        index += 1;
      }
      out.push(token);
      continue;
    }
    if (COMBINING_OVER[ch] || COMBINING_STRIKE.has(ch)) {
      // A mark with nothing before it in this run: over the previous token.
      const base = out.length ? out.pop() : "<mrow/>";
      out.push(COMBINING_OVER[ch]
        ? `<mover accent="true"><mrow>${base}</mrow><mo stretchy="false">${escapeXml(COMBINING_OVER[ch])}</mo></mover>`
        : `<menclose notation="horizontalstrike">${base}</menclose>`);
      continue;
    }
    if (ch === "'" || ch === "’" || ch === "′" || ch === "″" || ch === "‴") {
      // A prime is raised against what it follows: f′(x), not f/(x).
      let primes = ch === "″" ? "′′" : ch === "‴" ? "′′′" : "′";
      while (["'", "’", "′"].includes(chars[index + 1])) { primes += "′"; index += 1; }
      const base = out.length ? out.pop() : "<mrow/>";
      out.push(`<msup><mrow>${base}</mrow><mo>${primes}</mo></msup>`);
      continue;
    }
    if (ORDINARY_SYMBOLS.has(ch)) { out.push(`<mi${variant("normal")}>${escapeXml(ch)}</mi>`); continue; }
    if (FENCES.has(ch)) { out.push(`<mo stretchy="false">${escapeXml(ch)}</mo>`); continue; }
    if (TIGHT_PUNCTUATION.has(ch)) { out.push(`<mo lspace="0" rspace="0">${escapeXml(ch)}</mo>`); continue; }
    // Two-character relations typed in ASCII.
    const pair = ch + (chars[index + 1] || "");
    const asRelation = { "<=": "≤", ">=": "≥", "!=": "≠", "->": "→", "=>": "⇒" }[pair];
    if (asRelation) { out.push(`<mo>${asRelation}</mo>`); index += 1; continue; }
    out.push(`<mo>${escapeXml(ch === "-" ? "−" : ch === "*" ? "×" : ch)}</mo>`);
  }
  return out;
}

/** Tokens for an upright run: a function name, a word or unit, or closing punctuation. */
function plainTokens(text, style) {
  const trimmed = text.trim();
  if (!trimmed) return /\s{2,}/.test(text) ? ['<mspace width="1em"/>'] : [];
  if (FUNCTION_NAMES.has(trimmed)) return [`<mi${style.bold ? ' mathvariant="bold"' : ""}>${escapeXml(trimmed)}</mi>`, "<mo>&#x2061;</mo>"];
  // Numbers and symbols set upright still need their own spacing.
  if (!/\p{L}/u.test(trimmed)) return tokens(text, style);
  // Leading and trailing spaces are part of the word's spacing ("x cm").
  const kept = text.replace(/^\s+/, " ").replace(/\s+$/, " ");
  return [`<mtext${style.bold ? ' mathvariant="bold"' : ""}>${escapeXml(kept)}</mtext>`];
}

function runStyle(run) {
  const props = child(run, "w:rPr");
  const size = Number(attr(child(props, "w:sz"), "w:val"));
  const color = attr(child(props, "w:color"), "w:val");
  return {
    bold: Boolean(child(props, "w:b")),
    color: /^[0-9A-Fa-f]{6}$/.test(color || "") ? color.toUpperCase() : null,
    sizeHalfPoints: Number.isFinite(size) && size > 0 ? size : null,
  };
}

function isPlainRun(run) {
  const style = attr(child(child(run, "m:rPr"), "m:sty"), "m:val");
  return style === "p" || style === "b";
}

const row = (parts) => `<mrow>${parts.join("")}</mrow>`;

const OPEN_FENCE = { '<mo stretchy="false">(</mo>': ")", '<mo stretchy="false">[</mo>': "]" };
const fenceToken = (ch) => `<mo stretchy="false">${ch}</mo>`;
// What makes a bracket worth growing: something taller than a line of text.
const TALL = /<(?:mfrac|mtable|msqrt|mroot|munderover)\b/;

/**
 * Brackets grow to fit a fraction inside them. A bracket is written as plain
 * text in the Word equation, so each matching pair on one level is found
 * here and, when it holds something tall, set as a stretchy pair around just
 * that content. Unmatched and ordinary brackets stay as they are.
 */
function stretchFences(tokens) {
  const out = [];
  const open = []; // indexes into `out` of unclosed opening brackets
  for (const token of tokens) {
    const last = open[open.length - 1];
    if (OPEN_FENCE[token]) {
      open.push(out.length);
      out.push(token);
    } else if (last !== undefined && token === fenceToken(OPEN_FENCE[out[last]])) {
      open.pop();
      const inner = out.splice(last + 1);
      const opener = out.pop();
      const content = inner.join("");
      if (TALL.test(content)) {
        const ch = (fence) => fence.replace(/<[^>]+>/g, "");
        out.push(`<mrow><mo fence="true" stretchy="true">${ch(opener)}</mo>${content}<mo fence="true" stretchy="true">${ch(token)}</mo></mrow>`);
      } else {
        out.push(opener, ...inner, token);
      }
    } else {
      out.push(token);
    }
  }
  return out;
}

const BARRED = /^<mover accent="true">(<mi[^>]*>[^<]<\/mi>)<mo stretchy="false">¯<\/mo><\/mover>$/;

/**
 * One bar over a run of letters. The builder writes an overline as a bar on
 * each letter (A̅B̅ for the interval AB); side by side those print as separate
 * dashes, so neighbours are gathered under a single bar.
 */
function joinBars(tokens) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length > 1) out.push(`<mover><mrow>${run.join("")}</mrow><mo stretchy="true">¯</mo></mover>`);
    else if (run.length === 1) out.push(`<mover accent="true">${run[0]}<mo stretchy="false">¯</mo></mover>`);
    run = [];
  };
  for (const token of tokens) {
    const match = BARRED.exec(token);
    if (match) run.push(match[1]);
    else { flush(); out.push(token); }
  }
  flush();
  return out;
}

function convertChildren(node, context) {
  return joinBars(stretchFences(children(node).flatMap((part) => convertElement(part, context))));
}

function slot(node, name, context) {
  const holder = child(node, name);
  return row(holder ? convertChildren(holder, context) : []);
}

function convertElement(node, context) {
  switch (node.name) {
    case "m:r": {
      const style = runStyle(node);
      if (!context.style) context.style = style;
      const text = children(node, "m:t").map(textOf).join("");
      return isPlainRun(node) ? plainTokens(text, style) : tokens(text, style);
    }
    case "m:f":
      return [`<mfrac>${slot(node, "m:num", context)}${slot(node, "m:den", context)}</mfrac>`];
    case "m:sSup":
      return [`<msup>${slot(node, "m:e", context)}${slot(node, "m:sup", context)}</msup>`];
    case "m:sSub":
      return [`<msub>${slot(node, "m:e", context)}${slot(node, "m:sub", context)}</msub>`];
    case "m:sSubSup":
      return [`<msubsup>${slot(node, "m:e", context)}${slot(node, "m:sub", context)}${slot(node, "m:sup", context)}</msubsup>`];
    case "m:sPre": {
      const pre = (name) => (children(child(node, name)).length ? slot(node, name, context) : "<none/>");
      return [`<mmultiscripts>${slot(node, "m:e", context)}<mprescripts/>${pre("m:sub")}${pre("m:sup")}</mmultiscripts>`];
    }
    case "m:rad": {
      const hidden = attr(child(child(node, "m:radPr"), "m:degHide"), "m:val");
      const degree = child(node, "m:deg");
      const hasDegree = degree && children(degree).length && hidden !== "1" && hidden !== "true" && hidden !== "on";
      return hasDegree
        ? [`<mroot>${slot(node, "m:e", context)}${slot(node, "m:deg", context)}</mroot>`]
        : [`<msqrt>${convertChildren(child(node, "m:e") || {}, context).join("")}</msqrt>`];
    }
    case "m:d": {
      const props = child(node, "m:dPr");
      const begin = child(props, "m:begChr");
      const end = child(props, "m:endChr");
      const open = begin ? attr(begin, "m:val") ?? "" : "(";
      const close = end ? attr(end, "m:val") ?? "" : ")";
      const fence = (ch) => (ch ? `<mo fence="true" stretchy="true">${escapeXml(ch)}</mo>` : "");
      const inner = children(node, "m:e").map((holder) => row(convertChildren(holder, context))).join("<mo>,</mo>");
      return [row([fence(open), inner, fence(close)])];
    }
    case "m:eqArr": {
      const rows = children(node, "m:e").map((holder) => `<mtr><mtd>${convertChildren(holder, context).join("")}</mtd></mtr>`);
      return [`<mtable columnalign="left" displaystyle="true" rowspacing="0.35em">${rows.join("")}</mtable>`];
    }
    case "m:m": {
      const rows = children(node, "m:mr").map((mr) => `<mtr>${children(mr, "m:e").map((holder) => `<mtd>${convertChildren(holder, context).join("")}</mtd>`).join("")}</mtr>`);
      return [`<mtable rowspacing="0.35em" columnspacing="1em">${rows.join("")}</mtable>`];
    }
    // Property holders carry no content of their own.
    case "m:rPr": case "m:ctrlPr": case "w:rPr":
      return [];
    default:
      throw new PrintUnsupportedError(`Equation element ${node.name} is not supported by the print typesetter`);
  }
}

/**
 * MathML for one <m:oMath> element (an xml-js element node).
 * Returns { mathml, style } where style is the size, colour and weight the
 * builder gave the equation's runs (those of its paragraph).
 */
function ommlToMathml(oMath, { display = false } = {}) {
  const context = { style: null };
  const body = convertChildren(oMath, context).join("");
  return {
    mathml: `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ""}><mstyle displaystyle="true">${body}</mstyle></math>`,
    style: context.style || { bold: false, color: null, sizeHalfPoints: null },
  };
}

module.exports = { PrintUnsupportedError, ommlToMathml };

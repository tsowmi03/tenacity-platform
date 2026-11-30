"use strict";

/**
 * Near-miss diagram specifications, put right before they are validated
 * (RES-129).
 *
 * The models keep writing a formula graph in forms the plotter does not take:
 * `{ "type": "custom", "expression": "x*sqrt(x)" }` for
 * `{ "type": "expression", "expr": "x*sqrt(x)" }`, a formula with "2x" or "√x"
 * in it, or a curve's equation hung on a point as its label. Each used to cost
 * a repair call, and on 30 November 2026 a booklet failed because the repair
 * swapped one of these mistakes for another until its attempts ran out.
 *
 * Nothing here changes what a diagram shows. A field is renamed, a formula is
 * rewritten in the plotter's own syntax, or a label is moved to the curve it
 * names. Anything this module does not recognise is left exactly as it was,
 * for validation and the repair pass to deal with.
 */

const FUNCTION_TYPES = new Set([
  "linear", "quadratic", "cubic", "polynomial", "hyperbola", "exponential",
  "logarithmic", "sqrt", "abs", "expression", "circle",
]);

const TYPE_ALIASES = Object.freeze({
  line: "linear",
  straight: "linear",
  parabola: "quadratic",
  reciprocal: "hyperbola",
  exp: "exponential",
  log: "logarithmic",
  logarithm: "logarithmic",
  root: "sqrt",
  "square-root": "sqrt",
  squareroot: "sqrt",
  absolute: "abs",
  "absolute-value": "abs",
});

/** Names the models use for the formula of an expression graph. */
const EXPR_ALIASES = ["expression", "formula", "equation", "rule", "fn", "function", "f"];

/** The same whitelist the plotter evaluates against (diagramGenerator.js). */
const ALLOWED_IDENTS = new Set([
  "x", "sin", "cos", "tan", "asin", "acos", "atan", "atan2",
  "sinh", "cosh", "tanh", "log", "ln", "log10", "log2",
  "exp", "sqrt", "cbrt", "abs", "min", "max", "pow", "floor", "ceil", "round",
  "pi", "e", "PI", "E",
]);

/** A point label longer than this is a sentence or an equation, not a name. */
const MAX_POINT_LABEL = 16;

const MATH_NAMES = ["sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh",
  "log", "ln", "log10", "log2", "exp", "sqrt", "cbrt", "abs", "min", "max", "pow", "floor", "ceil", "round"];
const MATH_VALUES = MATH_NAMES.map((name) => (name === "ln" ? Math.log : Math[name]));

/**
 * True when the plotter can evaluate the formula as written. The formula is
 * run once: "(x - 1)(x + 2)" and "x(x + 1)" are valid JavaScript (a call) and
 * fail only when called, and "-x^2" is not valid JavaScript at all.
 */
function plottable(expr) {
  const text = String(expr || "").replace(/\^/g, "**");
  if (!text.trim() || !/^[0-9x+\-*/().,\s a-zA-Z_]+$/.test(text)) return false;
  const idents = text.match(/[a-zA-Z_][a-zA-Z_0-9]*/g) || [];
  if (idents.some((id) => !ALLOWED_IDENTS.has(id))) return false;
  try {
    // Only whitelisted names and arithmetic reach this point.
    // eslint-disable-next-line no-new-func
    const fn = new Function("x", ...MATH_NAMES, "pi", "PI", "e", "E", `return ${text};`);
    return typeof fn(1.37, ...MATH_VALUES, Math.PI, Math.PI, Math.E, Math.E) === "number";
  } catch {
    return false;
  }
}

/** `\frac{a}{b}` and `\sqrt{a}` with balanced braces, innermost first. */
function unwrapLatex(text) {
  let out = text;
  for (let i = 0; i < 20; i += 1) {
    const next = out
      .replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1)/($2))")
      .replace(/\\sqrt\s*\[3\]\s*\{([^{}]*)\}/g, "cbrt($1)")
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, "sqrt($1)");
    if (next === out) break;
    out = next;
  }
  return out;
}

/**
 * A formula as a tutor or a model would write it, in the plotter's syntax:
 * "y = 2x√x + 12/√x" becomes "2*x*sqrt(x) + 12/sqrt(x)". Returns the input
 * unchanged when it already plots, or when the rewrite still would not.
 */
function normaliseExpr(expr) {
  const original = String(expr ?? "");
  if (plottable(original)) return original;

  let text = original
    .replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, "")
    // A domain note after the formula ("…, x > 0") belongs in the label.
    .replace(/\s*[,;]\s*(?:for\s+)?x\s*(?:>|<|≥|≤|>=|<=|!=|≠).*$/i, "")
    .replace(/[−‒–—]/g, "-")
    .replace(/[×·⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/\\left|\\right|\\,|\\!|\\ /g, "")
    .replace(/\\(?:cdot|times)\b/g, "*")
    .replace(/\\div\b/g, "/")
    .replace(/\\pi\b/g, "pi")
    .replace(/\\ln\b/g, "ln")
    .replace(/\\(sin|cos|tan|log|exp)\b/g, "$1");
  text = unwrapLatex(text)
    .replace(/[{]/g, "(")
    .replace(/[}]/g, ")")
    // √(x + 1), then √x and √12.
    .replace(/√\s*\(/g, "sqrt(")
    .replace(/√\s*([a-zA-Z]|\d+(?:\.\d+)?)/g, "sqrt($1)")
    .replace(/\|([^|]+)\|/g, "abs($1)")
    .replace(/\*\*/g, "^")
    // Implied multiplication: 2x, 2(x + 1), (x + 1)(x - 2), (x + 1)x, x(x + 1), x sqrt(x).
    .replace(/(?<![a-zA-Z_\d.])(\d+(?:\.\d+)?)\s*(?=[a-zA-Z(])/g, "$1*")
    .replace(/\)\s*(?=[a-zA-Z(\d])/g, ")*")
    .replace(/\bx\s*(?=\()/g, "x*")
    .replace(/\bx\s+(?=[a-zA-Z\d])/g, "x*")
    .replace(/\bx(?=(?:sqrt|sin|cos|tan|ln|log|exp|abs)\b)/g, "x*")
    // "-x^2" means -(x^2), which JavaScript refuses to guess: say so. The
    // whole power is bracketed, so "1/-x^2" stays 1/(-(x^2)) rather than
    // becoming (1/-1)*x^2 (Codex review on #416).
    .replace(/(^|[(+\-*/,^])\s*-\s*((?:[a-zA-Z_][a-zA-Z_0-9]*|\d+(?:\.\d+)?)\s*\^\s*(?:\([^()]*\)|-?\s*(?:[a-zA-Z_][a-zA-Z_0-9]*(?:\([^()]*\))?|\d+(?:\.\d+)?)))/g, "$1(-1*($2))")
    .replace(/\s+/g, " ")
    .trim();

  return plottable(text) ? text : original;
}

const isText = (value) => typeof value === "string" && value.trim().length > 0;

/** "y = x√x + 12/√x, x > 0", "f(x) = …": an equation, not a point's name. */
function isEquationLabel(label) {
  const text = String(label ?? "").trim();
  if (!text) return false;
  if (/^\(\s*[^()]*,[^()]*\)$/.test(text)) return false; // coordinates
  if (/^[a-zA-Z]\s*=\s*-?[\d.]+$/.test(text)) return false; // "x = 4"
  return /^(?:y|f\s*\(\s*x\s*\)|g\s*\(\s*x\s*\))\s*=/.test(text) || (text.includes("=") && text.length > MAX_POINT_LABEL);
}

function normaliseFunction(fn, fixes, path) {
  if (!fn || typeof fn !== "object" || Array.isArray(fn)) return;

  const alias = EXPR_ALIASES.find((key) => isText(fn[key]));
  const type = typeof fn.type === "string" ? fn.type.trim().toLowerCase() : "";

  if (type && type !== fn.type && FUNCTION_TYPES.has(type)) {
    fn.type = type;
    fixes.push(`${path}.type lower-cased`);
  }
  if (!FUNCTION_TYPES.has(fn.type) && TYPE_ALIASES[type]) {
    fn.type = TYPE_ALIASES[type];
    fixes.push(`${path}.type "${type}" read as "${fn.type}"`);
  }

  // A formula under any name, with a type the plotter does not know (or none):
  // an expression graph.
  if (!FUNCTION_TYPES.has(fn.type) && (alias || isText(fn.expr))) {
    fixes.push(`${path}.type "${fn.type ?? ""}" read as "expression"`);
    fn.type = "expression";
  }

  if (fn.type === "expression" && !isText(fn.expr) && alias) {
    fn.expr = fn[alias];
    fixes.push(`${path}.${alias} moved to expr`);
  }
  // The alias is never a field the plotter takes; left in place it fails
  // validation whatever the type.
  for (const key of EXPR_ALIASES) {
    if (key in fn) {
      delete fn[key];
      if (key !== alias) fixes.push(`${path}.${key} removed`);
    }
  }

  if (fn.type === "expression" && isText(fn.expr)) {
    const rewritten = normaliseExpr(fn.expr);
    if (rewritten !== fn.expr) {
      fixes.push(`${path}.expr rewritten for the plotter`);
      fn.expr = rewritten;
    }
  }
}

/**
 * A curve's equation written as a point's label has nowhere to go: the label
 * is far too long to sit beside a point. It moves to the curve when exactly one
 * curve has no label of its own, and the point is dropped: a point that marks
 * a place the question names carries that name ("P", "(4, 14)"), so one whose
 * only label is the curve's equation existed to hold the label.
 */
function normalisePoints(spec, fixes, path) {
  if (!Array.isArray(spec.points)) return;
  const functions = Array.isArray(spec.functions) ? spec.functions.filter((fn) => fn && typeof fn === "object") : [];
  const kept = [];
  spec.points.forEach((point, index) => {
    if (!point || typeof point !== "object" || !isText(point.label) || !isEquationLabel(point.label)) {
      kept.push(point);
      return;
    }
    const label = point.label.trim();
    const already = functions.some((fn) => String(fn.label ?? "").trim() === label);
    const unlabelled = functions.filter((fn) => !isText(fn.label));
    if (!already && unlabelled.length === 1) unlabelled[0].label = label;
    fixes.push(`${path}.points[${index}] carried an equation as its label; the label belongs to the curve`);
  });
  if (kept.length !== spec.points.length) {
    if (kept.length) spec.points = kept;
    else delete spec.points;
  }
}

const pair = (end) => {
  if (Array.isArray(end) && end.length === 2 && end.every(Number.isFinite)) return end;
  if (end && typeof end === "object" && Number.isFinite(end.x) && Number.isFinite(end.y)) return [end.x, end.y];
  return null;
};

/** Fewest unlabelled points that can be read as a dotted guide. */
const MIN_GUIDE_DOTS = 5;

/**
 * True when unlabelled points on one line are a dotted guide, not points the
 * graph is meant to show: at least five, evenly spaced, close together (gaps
 * of at most an eighth of the axis), and running to a named point or an axis.
 * Three roots of y = x^3 - x on the x-axis are none of those, and are kept
 * (Codex review on #416).
 */
function looksLikeGuide(dots, along, across, value, spec) {
  if (dots.length < MIN_GUIDE_DOTS) return false;
  const at = dots.map((point) => point[across]).sort((a, b) => a - b);
  const gaps = at.slice(1).map((v, i) => v - at[i]);
  const gap = gaps[0];
  if (!(gap > 0) || gaps.some((g) => Math.abs(g - gap) > gap * 0.05)) return false;
  const min = Number.isFinite(spec[`min${across.toUpperCase()}`]) ? spec[`min${across.toUpperCase()}`] : -5;
  const max = Number.isFinite(spec[`max${across.toUpperCase()}`]) ? spec[`max${across.toUpperCase()}`] : 5;
  if (gap > (max - min) / 8) return false;
  const named = spec.points.filter((point) => point && isText(point.label) && point[along] === value).map((point) => point[across]);
  const reaches = (end) => Math.abs(end) <= gap * 1.05 || named.some((v) => Math.abs(v - end) <= gap * 1.05);
  return reaches(at[0]) || reaches(at[at.length - 1]);
}

/**
 * Dashed guides. The plotter had no way to draw one, so a guide from a point
 * down to the axis arrived as a column of unlabelled points and printed as a
 * column of dots. Unlabelled points that look like a dotted line (see
 * looksLikeGuide) become one guide, running the length of every point on that
 * line; and a guide written as "segments", or with its ends as { x, y }, is
 * read as one.
 */
function normaliseGuides(spec, fixes, path) {
  for (const alias of ["segments", "dashedLines", "guideLines"]) {
    if (!Array.isArray(spec[alias])) continue;
    if (!Array.isArray(spec.guides)) spec.guides = spec[alias];
    delete spec[alias];
    fixes.push(`${path}.${alias} read as guides`);
  }
  if (Array.isArray(spec.guides)) {
    spec.guides = spec.guides.map((guide, index) => {
      if (!guide || typeof guide !== "object") return guide;
      const from = pair(guide.from ?? (Number.isFinite(guide.x1) ? [guide.x1, guide.y1] : null));
      const to = pair(guide.to ?? (Number.isFinite(guide.x2) ? [guide.x2, guide.y2] : null));
      if (!from || !to) return guide;
      const tidy = { from, to };
      if (JSON.stringify(tidy) !== JSON.stringify(guide)) fixes.push(`${path}.guides[${index}] ends written as [x, y]`);
      return tidy;
    });
  }

  if (!Array.isArray(spec.points)) return;
  const bare = (point) => point && typeof point === "object" && Number.isFinite(point.x) && Number.isFinite(point.y) && !isText(point.label);
  for (const [along, across] of [["x", "y"], ["y", "x"]]) {
    const lines = new Map();
    for (const point of spec.points.filter(bare)) {
      if (!lines.has(point[along])) lines.set(point[along], []);
      lines.get(point[along]).push(point);
    }
    for (const [value, dots] of lines) {
      if (!looksLikeGuide(dots, along, across, value, spec)) continue;
      // Every point on the line, named or not, marks how far the guide runs.
      const onLine = spec.points.filter((point) => point && Number.isFinite(point[across]) && point[along] === value).map((point) => point[across]);
      const [low, high] = [Math.min(...onLine), Math.max(...onLine)];
      const end = (at) => (along === "x" ? [value, at] : [at, value]);
      spec.guides = [...(Array.isArray(spec.guides) ? spec.guides : []), { from: end(low), to: end(high) }];
      spec.points = spec.points.filter((point) => !dots.includes(point));
      fixes.push(`${path}.points: ${dots.length} unlabelled points in a line drawn as one dashed guide`);
    }
  }
  if (!spec.points.length) delete spec.points;
}

/**
 * Put a diagram specification's known near-misses right, in place.
 * Returns what was changed, for the log; an empty list means nothing was.
 */
function normaliseDiagramSpec(spec, path = "diagram") {
  const fixes = [];
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return fixes;
  if (spec.type !== "function-plot") return fixes;
  if (Array.isArray(spec.functions)) {
    spec.functions.forEach((fn, index) => normaliseFunction(fn, fixes, `${path}.functions[${index}]`));
  }
  normalisePoints(spec, fixes, path);
  normaliseGuides(spec, fixes, path);
  return fixes;
}

module.exports = {
  isEquationLabel,
  normaliseDiagramSpec,
  normaliseExpr,
  plottable,
};

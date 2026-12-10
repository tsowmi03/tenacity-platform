"use strict";

// RES-115. A question that asks the student to sketch, draw or plot a graph
// must give them somewhere empty to do it. The RES-113 baseline printed
// "Sketch the graph of y = 2/5x − 3" beside a textbook crop of that exact
// graph, with its rise/run steps and a second point marked. Before a resource
// is built, the diagram on such a question becomes a blank number plane: the
// same axes for a drawn graph, a grid that fits the graph for a textbook crop.

// "Graph" only as an instruction at the start of a sentence ("Graph y = 2x"),
// so "The graph shows…" or "Use the graph to…" never counts.
const SKETCH_VERBS = /\b(?:sketch|draw|plot)\b|(?:^|[.!?]\s+)graph\b/i;
// What makes it a graph rather than a geometric construction ("Draw the
// perpendicular bisector of line AB" is not one): graph words, an equation,
// or coordinates. Codex review on #374.
const GRAPH_WORDS = /\b(?:graph|number plane|cartesian plane|axes|grid|parabola|hyperbola|exponential)\b/i;
const EQUATION = /\b[xy]\s*=|=\s*0\b|\by\s*-\s*\d|\b\d*x\s*[+-]\s*\d*y\b/i;
const COORDINATES = /\(\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*\)/;
// The question works from what the diagram already shows: keep it.
const USES_DIAGRAM = /\b(?:shown|given|marked|labelled|in the diagram|on the diagram|from the (?:graph|diagram)|of the graph|reflect\w*|translat\w*|transform\w*|shift\w*|dilat\w*|rotat\w*|enlarg\w*)\b/i;
const GRAPH_DIAGRAMS = new Set(["function-plot", "coordinate-plane", "source-image"]);
const DEFAULT_RANGE = Object.freeze({ minX: -6, maxX: 6, minY: -6, maxY: 6 });

/** Whether a question's text asks the student to produce a graph themselves. */
function asksForSketch(text) {
  const t = String(text || "");
  return SKETCH_VERBS.test(t) && (GRAPH_WORDS.test(t) || EQUATION.test(t) || COORDINATES.test(t));
}

/**
 * Whether the question needs what the diagram already shows: it says so
 * ("shown", "given", a transformation of a graph), or it names a labelled
 * point or graph the diagram carries ("through the points A and B").
 */
function usesDiagramContent(text, diagram) {
  const t = String(text || "");
  if (USES_DIAGRAM.test(t)) return true;
  const labels = [...(diagram.points || []), ...(diagram.functions || [])]
    .map((item) => String(item?.label || "").trim())
    .filter(Boolean);
  return labels.some((label) => {
    const name = label.match(/^[A-Z]\b/)?.[0] || label; // "A(2, 3)" names A
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // "Plot A(1, 2)" gives the point in words: the diagram showing it is the
    // answer, not a given.
    if (new RegExp(`(^|[^A-Za-z])${escaped}\\s*\\(\\s*-?\\d`).test(t)) return false;
    return new RegExp(`(^|[^A-Za-z])${escaped}([^A-Za-z]|$)`).test(t);
  });
}

// RES-150. The standard grid is the smallest a blank plane is ever given. The
// 10 Dec 2026 benchmark printed it under "Sketch y = x² − 2x − 8", whose
// turning point (1, −9) is off it, so the grid now grows to hold the
// question's own key points: coordinates in the question, its answer and
// working, a stated domain, and the equation where it can be evaluated.
const MAX_COORDINATE = 200;
const NUMBER = "-?\\d+(?:\\.\\d+)?(?:/\\d+(?:\\.\\d+)?)?";
const POINT = new RegExp(`\\(\\s*(${NUMBER})\\s*,\\s*(${NUMBER})\\s*\\)`, "g");
const DOMAIN = new RegExp(`(${NUMBER})\\s*(?:<=|<)\\s*x\\s*(?:<=|<)\\s*(${NUMBER})`, "g");

/** Maths text with LaTeX and typographic marks reduced to plain ASCII. */
function plainMaths(text) {
  let t = String(text || "")
    .replace(/[−–—]/g, "-")
    .replace(/\\(?:left|right|,|;|!|displaystyle)/g, "")
    .replace(/\\(?:leq?|leqslant)\b|≤/g, "<=")
    .replace(/\\(?:times|cdot)\b|[×⋅·]/g, "*")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/\$/g, " ");
  // \frac{a}{b}, innermost first so a nested fraction still reduces.
  for (let i = 0; i < 4 && /\\[dt]?frac/.test(t); i++) t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1)/($2))");
  // A fraction of two plain numbers reads as one number: (5/2, 0).
  t = t.replace(/\(\((-?\d+(?:\.\d+)?)\)\/\((\d+(?:\.\d+)?)\)\)/g, "$1/$2");
  return t.replace(/\^\s*\{([^{}]*)\}/g, "^($1)").replace(/[{}]/g, " ");
}

function numberFrom(text) {
  const [top, bottom] = String(text).split("/");
  const value = bottom === undefined ? Number(top) : Number(top) / Number(bottom);
  return Number.isFinite(value) && Math.abs(value) <= MAX_COORDINATE ? value : null;
}

/**
 * A function of x from the start of `source`, or null. Polynomials only: a
 * number, x, + − × ÷, brackets and whole-number powers, with x never under a
 * division or in a power, so the value is finite wherever it is sampled.
 * Reading stops at the first thing that is not maths ("… on the number plane").
 */
function polynomialFrom(source) {
  const tokens = [];
  const text = String(source || "");
  for (let i = 0; i < text.length;) {
    const rest = text.slice(i);
    const space = rest.match(/^\s+/);
    if (space) { i += space[0].length; continue; }
    const number = rest.match(/^\d+(?:\.\d+)?/);
    if (number) { tokens.push({ n: Number(number[0]) }); i += number[0].length; continue; }
    if (/^x(?![a-z])/i.test(rest)) { tokens.push("x"); i += 1; continue; }
    if ("+-*/^()".includes(rest[0])) { tokens.push(rest[0]); i += 1; continue; }
    break;
  }
  // A sentence's own closing words can leave an operator or bracket behind.
  while (tokens.length && typeof tokens[tokens.length - 1] === "string" && "+-*/^(".includes(tokens[tokens.length - 1])) tokens.pop();
  if (!tokens.includes("x")) return null;
  let at = 0;
  const startsValue = (token) => token === "x" || token === "(" || (token && typeof token === "object");
  const fail = () => { throw new Error("not a polynomial"); };
  const primary = () => {
    const token = tokens[at++];
    if (token === "x") return { usesX: true, f: (x) => x };
    if (token && typeof token === "object") return { usesX: false, f: () => token.n };
    if (token === "(") { const inner = sum(); if (tokens[at++] !== ")") fail(); return inner; }
    return fail();
  };
  const power = () => {
    const base = primary();
    if (tokens[at] !== "^") return base;
    at++;
    const exponent = primary();
    const n = exponent.usesX ? NaN : exponent.f(0);
    if (!Number.isInteger(n) || n < 0 || n > 6) fail();
    return { usesX: base.usesX, f: (x) => base.f(x) ** n };
  };
  const unary = () => {
    if (tokens[at] === "-") { at++; const value = unary(); return { usesX: value.usesX, f: (x) => -value.f(x) }; }
    if (tokens[at] === "+") { at++; return unary(); }
    return power();
  };
  const product = () => {
    let left = unary();
    for (;;) {
      const token = tokens[at];
      if (token === "*") { at++; const right = unary(); const l = left; left = { usesX: l.usesX || right.usesX, f: (x) => l.f(x) * right.f(x) }; }
      else if (token === "/") {
        at++;
        const right = unary();
        if (right.usesX || right.f(0) === 0) fail();
        const l = left;
        left = { usesX: l.usesX, f: (x) => l.f(x) / right.f(0) };
      } else if (startsValue(token)) { const right = power(); const l = left; left = { usesX: l.usesX || right.usesX, f: (x) => l.f(x) * right.f(x) }; } // 2x, 3(x − 1)
      else return left;
    }
  };
  function sum() {
    let left = product();
    while (tokens[at] === "+" || tokens[at] === "-") {
      const minus = tokens[at++] === "-";
      const right = product();
      const l = left;
      left = { usesX: l.usesX || right.usesX, f: (x) => (minus ? l.f(x) - right.f(x) : l.f(x) + right.f(x)) };
    }
    return left;
  }
  try {
    const parsed = sum();
    return at === tokens.length && parsed.usesX ? parsed.f : null;
  } catch {
    return null;
  }
}

/** Every "y = …" in the text that reads as a polynomial in x. */
function equationsIn(text) {
  const found = [];
  for (const match of text.matchAll(/(?:^|[^a-z])y\s*=\s*/gi)) {
    const f = polynomialFrom(text.slice(match.index + match[0].length));
    if (f) found.push(f);
  }
  return found;
}

function niceBound(value, span, up) {
  const unit = span > 100 ? 10 : span > 40 ? 5 : span > 16 ? 2 : 1;
  return (up ? Math.ceil(value / unit) : Math.floor(value / unit)) * unit;
}

/**
 * The number plane a sketch needs, read from the question's own texts: the
 * first is the question, any others its answer and working. Null when the
 * texts name nothing to fit, so the caller keeps the standard grid.
 */
function sketchRangeFor(texts) {
  const [question, ...others] = (Array.isArray(texts) ? texts : [texts]).map(plainMaths);
  const xs = [];
  const ys = [];
  for (const text of [question, ...others]) {
    for (const match of text.matchAll(POINT)) {
      const x = numberFrom(match[1]);
      const y = numberFrom(match[2]);
      if (x === null || y === null) continue;
      xs.push(x);
      ys.push(y);
    }
  }
  // A stated domain is where the graph must be drawn; without one, the span
  // of the key points is where a turning point between two intercepts lies.
  let sampleFrom = xs.length ? Math.min(...xs) : null;
  let sampleTo = xs.length ? Math.max(...xs) : null;
  for (const match of question.matchAll(DOMAIN)) {
    const from = numberFrom(match[1]);
    const to = numberFrom(match[2]);
    if (from === null || to === null || from >= to) continue;
    xs.push(from, to);
    sampleFrom = sampleFrom === null ? from : Math.min(sampleFrom, from);
    sampleTo = sampleTo === null ? to : Math.max(sampleTo, to);
  }
  if (sampleFrom !== null && sampleTo > sampleFrom) {
    for (const f of equationsIn(question)) {
      for (let i = 0; i <= 48; i++) {
        const y = f(sampleFrom + (sampleTo - sampleFrom) * i / 48);
        if (Number.isFinite(y) && Math.abs(y) <= MAX_COORDINATE) ys.push(y);
      }
    }
  }
  if (!xs.length && !ys.length) return null;
  const bounds = (values, min, max) => {
    if (!values.length) return [min, max];
    const low = Math.min(...values);
    const high = Math.max(...values);
    const margin = Math.max(1, (high - low) * 0.05);
    const span = Math.max(max, high + margin) - Math.min(min, low - margin);
    return [Math.min(min, niceBound(low - margin, span, false)), Math.max(max, niceBound(high + margin, span, true))];
  };
  const [minX, maxX] = bounds(xs, DEFAULT_RANGE.minX, DEFAULT_RANGE.maxX);
  const [minY, maxY] = bounds(ys, DEFAULT_RANGE.minY, DEFAULT_RANGE.maxY);
  return { minX, maxX, minY, maxY };
}

function validRange(range) {
  return Boolean(range) && ["minX", "maxX", "minY", "maxY"].every((key) => Number.isFinite(range[key])) && range.minX < range.maxX && range.minY < range.maxY;
}

function blankPlaneFor(diagram, text) {
  if (diagram.type === "source-image") {
    // A bank crop carries the range worked out when its answer was known
    // (questionBankFill); an older one has only the question to go on.
    const range = validRange(diagram.sketchRange) ? diagram.sketchRange : sketchRangeFor([text]);
    const { minX, maxX, minY, maxY } = range || DEFAULT_RANGE;
    return { type: "coordinate-plane", minX, maxX, minY, maxY, points: [] };
  }
  const range = {};
  for (const key of ["minX", "maxX", "minY", "maxY"]) range[key] = Number.isFinite(diagram[key]) ? diagram[key] : DEFAULT_RANGE[key];
  return { type: "coordinate-plane", ...range, points: [] };
}

function hasContent(diagram) {
  if (diagram.type === "source-image") return true;
  return (diagram.functions?.length || 0) + (diagram.points?.length || 0) > 0;
}

/**
 * Blanks the graph on every question or part that asks for a sketch, in
 * place. A part's own text decides for that part; a question's text decides
 * for the question's diagram. Returns where it happened, as paths.
 */
function blankSketchDiagrams(resource) {
  const changed = [];
  const visit = (node, path, inherited) => {
    if (Array.isArray(node)) { node.forEach((item, i) => visit(item, `${path}[${i}]`, inherited)); return; }
    if (!node || typeof node !== "object") return;
    const own = node.stem ?? node.question ?? node.prompt ?? null;
    const text = typeof own === "string" ? own : inherited;
    const diagram = node.diagram;
    if (diagram && typeof diagram === "object" && GRAPH_DIAGRAMS.has(diagram.type) && hasContent(diagram) && asksForSketch(text) && !usesDiagramContent(text, diagram)) {
      node.diagram = blankPlaneFor(diagram, text);
      changed.push({ path: path || "resource", from: diagram.type });
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "diagram" || key === "stimulus") continue;
      if (value && typeof value === "object") visit(value, path ? `${path}.${key}` : key, typeof own === "string" ? own : inherited);
    }
  };
  visit(resource, "", null);
  return changed;
}

module.exports = { asksForSketch, blankSketchDiagrams, sketchRangeFor, usesDiagramContent };

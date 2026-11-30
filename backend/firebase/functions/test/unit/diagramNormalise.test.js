"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { isEquationLabel, normaliseDiagramSpec, normaliseExpr, plottable } = require("../../src/resources/diagramNormalise");
const { validateDiagram } = require("../../src/resources/builder/validation");
const { DIAGRAM_REGISTRY } = require("../../src/resources/diagramRegistry");

const plot = (functions, extra = {}) => ({ type: "function-plot", minX: 0, maxX: 8, minY: 0, maxY: 32, functions, ...extra });

// RES-129. A formula graph written in a form the plotter does not take failed
// validation, and the repair that followed failed a booklet.
describe("formula graphs: near-miss fields", () => {
  it("reads the specification that failed on 30 November 2026", () => {
    const spec = plot([
      { type: "custom", expression: "x*sqrt(x)+12/sqrt(x)", label: "y = x√x + 12/√x, x > 0" },
      { type: "linear", m: 2.25, b: 5, label: "tangent" },
    ], { points: [{ x: 4, y: 14, label: "P" }, { x: 4, y: 0, label: "4" }] });
    assert.throws(() => validateDiagram(structuredClone(spec), "diagram"), /expression is not supported for custom diagrams/);

    const fixes = normaliseDiagramSpec(spec);
    assert.equal(fixes.length, 2);
    assert.deepEqual(spec.functions[0], { type: "expression", expr: "x*sqrt(x)+12/sqrt(x)", label: "y = x√x + 12/√x, x > 0" });
    assert.deepEqual(spec.functions[1], { type: "linear", m: 2.25, b: 5, label: "tangent" });
    validateDiagram(spec, "diagram");
  });

  it("takes a formula under any of the names the models use for it", () => {
    for (const key of ["expression", "formula", "equation", "rule", "fn", "function", "f"]) {
      const spec = plot([{ type: "formula", [key]: "x^2 - 4" }]);
      normaliseDiagramSpec(spec);
      assert.deepEqual(spec.functions[0], { type: "expression", expr: "x^2 - 4" }, key);
    }
  });

  it("reads a missing or unknown type as an expression when there is a formula", () => {
    const spec = plot([{ expr: "sin(x)" }, { type: "trig", expr: "cos(x)" }, { type: "Expression", expr: "tan(x)" }]);
    normaliseDiagramSpec(spec);
    assert.deepEqual(spec.functions.map((fn) => fn.type), ["expression", "expression", "expression"]);
  });

  it("knows the everyday names for the built-in curves", () => {
    const spec = plot([{ type: "line", m: 2, b: 1 }, { type: "parabola", a: 1, b: 0, c: -4 }, { type: "reciprocal", a: 1 }, { type: "absolute", a: 1 }]);
    normaliseDiagramSpec(spec);
    assert.deepEqual(spec.functions.map((fn) => fn.type), ["linear", "quadratic", "hyperbola", "abs"]);
    validateDiagram(spec, "diagram");
  });

  it("removes a stray formula beside a built-in curve rather than failing on it", () => {
    const spec = plot([{ type: "linear", m: 2, b: 1, expression: "2x + 1", label: "y = 2x + 1" }]);
    normaliseDiagramSpec(spec);
    assert.deepEqual(spec.functions[0], { type: "linear", m: 2, b: 1, label: "y = 2x + 1" });
  });

  it("changes nothing in a specification that is already right, or of another type", () => {
    const fixture = structuredClone(DIAGRAM_REGISTRY["function-plot"].fixture);
    assert.deepEqual(normaliseDiagramSpec(fixture), []);
    assert.deepEqual(fixture, DIAGRAM_REGISTRY["function-plot"].fixture);

    const rectangle = { type: "rectangle", dimensions: { width: 4, height: 3 }, expression: "kept" };
    assert.deepEqual(normaliseDiagramSpec(rectangle), []);
    assert.equal(rectangle.expression, "kept");
    for (const odd of [null, undefined, "text", [], 4]) assert.deepEqual(normaliseDiagramSpec(odd), []);
  });

  it("leaves what it does not recognise for validation and the repair pass", () => {
    const spec = plot([{ type: "mystery", a: 1 }]);
    assert.deepEqual(normaliseDiagramSpec(spec), []);
    assert.throws(() => validateDiagram(spec, "diagram"), /functions\[0\]\.type/);
  });
});

describe("formula graphs: the formula itself", () => {
  const cases = [
    ["x*sqrt(x)+12/sqrt(x)", "x*sqrt(x)+12/sqrt(x)"],
    ["y = x√x + 12/√x, x > 0", "x*sqrt(x) + 12/sqrt(x)"],
    ["2x^2 - 3x + 1", "2*x^2 - 3*x + 1"],
    ["(x - 1)(x^2 + 2)", "(x - 1)*(x^2 + 2)"],
    ["x(x+1)", "x*(x+1)"],
    ["\\frac{12}{\\sqrt{x}} + x\\sqrt{x}", "((12)/(sqrt(x))) + x*sqrt(x)"],
    ["x^{3/2} + 12x^{-1/2}", "x^(3/2) + 12*x^(-1/2)"],
    ["3sin(2x)", "3*sin(2*x)"],
    ["2e^(-x)", "2*e^(-x)"],
    ["1/x²", "1/x^2"],
    ["f(x) = |x - 2|", "abs(x - 2)"],
    ["-x^2 + 4x - 3", "(-1*(x^2)) + 4*x - 3"],
    ["1/-x^2", "1/(-1*(x^2))"],
    ["2*-x^(1/2)", "2*(-1*(x^(1/2)))"],
    ["log10(x)", "log10(x)"],
    ["4 − x²", "4 - x^2"],
  ];

  it("rewrites everyday and LaTeX notation in the plotter's syntax", () => {
    for (const [written, expected] of cases) {
      assert.equal(normaliseExpr(written), expected, written);
      assert.equal(plottable(expected), true, expected);
    }
  });

  it("gives the same values as the formula it was written from", () => {
    const evaluate = (expr, x) => new Function("x", "sqrt", "abs", "sin", "e", "log10", `return ${expr.replace(/\^/g, "**")};`)(x, Math.sqrt, Math.abs, Math.sin, Math.E, Math.log10);
    assert.equal(evaluate(normaliseExpr("y = x√x + 12/√x, x > 0"), 4), 14);
    assert.equal(evaluate(normaliseExpr("(x - 1)(x^2 + 2)"), 2), 6);
    assert.equal(evaluate(normaliseExpr("-x^2 + 4x - 3"), 2), 1);
    assert.equal(evaluate(normaliseExpr("x^{3/2} + 12x^{-1/2}"), 4), 14);
    // Codex review on #416: a negated power after a division keeps its meaning.
    assert.equal(evaluate(normaliseExpr("1/-x^2"), 2), -0.25);
    assert.equal(evaluate(normaliseExpr("-2^x"), 3), -8);
  });

  it("returns a formula it cannot make sense of unchanged", () => {
    for (const text of ["hello world", "", "x > 3 and x < 5", "alert(1)", "process.exit()"]) {
      assert.equal(normaliseExpr(text), text);
      assert.equal(plottable(text), false);
    }
  });

  it("only ever runs arithmetic on whitelisted names", () => {
    for (const text of ["constructor", "x.constructor", "globalThis", "require('fs')", "x; 1", "x = 2", "`x`", "x[0]"]) {
      assert.equal(plottable(text), false, text);
    }
  });

  it("knows that a call is not multiplication and a bare minus before a power is not JavaScript", () => {
    assert.equal(plottable("(x - 1)(x + 2)"), false);
    assert.equal(plottable("x(x + 1)"), false);
    assert.equal(plottable("2x"), false);
    assert.equal(plottable("-x^2"), false);
    assert.equal(plottable("sqrt(x - 3)"), true, "outside its domain is still a formula");
  });
});

describe("formula graphs: validation", () => {
  // Both passed validation and drew empty axes before RES-129.
  it("refuses a formula the plotter would draw as nothing, and says how to write it", () => {
    for (const expr of ["2x", "-x^2", "y = x^2", "", undefined]) {
      assert.throws(() => validateDiagram(plot([{ type: "expression", expr }]), "diagram"),
        /functions\[0\]\.expr cannot be plotted: write the formula in x with \* for every multiplication/, String(expr));
    }
    validateDiagram(plot([{ type: "expression", expr: "2*x" }]), "diagram");
    validateDiagram(plot([{ type: "linear", m: 1, b: 0 }]), "diagram");
  });

  it("tells the model how to write an expression graph in the prompt", () => {
    const note = DIAGRAM_REGISTRY["function-plot"].promptNote;
    assert.match(note, /"type": "expression", "expr": "x\*sqrt\(x\) \+ 12\/sqrt\(x\)"/);
    assert.match(note, /A curve's equation goes in that function's "label", never on a point/);
  });
});

describe("formula graphs: an equation hung on a point", () => {
  it("moves the equation to the one curve without a label and drops the point that held it", () => {
    const spec = plot([{ type: "expression", expr: "x*sqrt(x)" }, { type: "linear", m: 2, b: 5, label: "tangent" }],
      { points: [{ x: 4, y: 14, label: "P" }, { x: 6, y: 20, label: "y = x√x + 12/√x, x > 0" }] });
    normaliseDiagramSpec(spec);
    assert.equal(spec.functions[0].label, "y = x√x + 12/√x, x > 0");
    assert.deepEqual(spec.points, [{ x: 4, y: 14, label: "P" }]);
    validateDiagram(spec, "diagram");
  });

  it("does not guess which curve an equation belongs to", () => {
    const spec = plot([{ type: "linear", m: 1, b: 0 }, { type: "linear", m: 2, b: 0 }], { points: [{ x: 1, y: 1, label: "y = x" }] });
    normaliseDiagramSpec(spec);
    assert.equal(spec.functions.some((fn) => fn.label), false);
    assert.equal("points" in spec, false);
  });

  it("draws a column of evenly spaced dots running to a named point as one dashed guide", () => {
    const spec = plot([{ type: "linear", m: 1, b: 10 }], { points: [{ x: 4, y: 14, label: "P" }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((y) => ({ x: 4, y }))] });
    normaliseDiagramSpec(spec);
    assert.deepEqual(spec.guides, [{ from: [4, 1], to: [4, 14] }]);
    assert.deepEqual(spec.points, [{ x: 4, y: 14, label: "P" }]);
  });

  // Codex review on #416: collinear points can be what the graph is showing.
  it("keeps unlabelled points the graph is meant to show", () => {
    const roots = plot([{ type: "cubic", a: 1, b: 0, c: -1, d: 0 }], { minX: -3, maxX: 3, minY: -5, maxY: 5, points: [{ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }] });
    assert.deepEqual(normaliseDiagramSpec(structuredClone(roots)).filter((fix) => /guide/.test(fix)), []);

    const spread = plot([{ type: "linear", m: 0, b: 2 }], { minX: -5, maxX: 5, minY: -5, maxY: 5, points: [-4, -2, 0, 2, 4].map((x) => ({ x, y: 2 })) });
    normaliseDiagramSpec(spread);
    assert.equal(spread.points.length, 5, "gaps wider than an eighth of the axis are data, not dots");

    const uneven = plot([{ type: "linear", m: 1, b: 0 }], { points: [0, 0.5, 1.5, 1.75, 3].map((y) => ({ x: 1, y })) });
    normaliseDiagramSpec(uneven);
    assert.equal(uneven.points.length, 5);

    const floating = plot([{ type: "linear", m: 1, b: 0 }], { minY: -10, maxY: 10, points: [4, 4.5, 5, 5.5, 6].map((y) => ({ x: 2, y })) });
    normaliseDiagramSpec(floating);
    assert.equal(floating.points.length, 5, "a run that reaches neither an axis nor a named point is kept");
  });

  it("keeps a point's name and its coordinates", () => {
    for (const label of ["P", "(2, 0)", "A(1, 3)", "x = 4", "max", "4", "(−1, 0)"]) assert.equal(isEquationLabel(label), false, label);
    for (const label of ["y = x^2 - 4", "f(x) = 2x + 1", "y = x√x + 12/√x, x > 0", "area = 12 square centimetres"]) assert.equal(isEquationLabel(label), true, label);
  });
});

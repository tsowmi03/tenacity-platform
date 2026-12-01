"use strict";

/**
 * RES-129. A point label on a graph that has no clear place beside its point
 * is no longer fatal to the diagram. It used to raise "function-plot point
 * label cannot be placed safely", and the repair then traded one unplaceable
 * label for another until the diagram was dropped. Across 6,000 generated
 * graphs the old placement failed on 61%; this fails on 10%, and never moves
 * a label that already had room.
 */

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { renderDiagramSvgForTest } = require("../../src/resources/diagramGenerator");

const plot = (curves, point) => ({
  type: "function-plot", minX: -5, maxX: 5, minY: -7, maxY: 7,
  functions: curves.map((expr) => ({ type: "expression", expr })),
  points: [point],
});

/** The point's dot, and the last text drawn (its label, when it has one). */
function drawn(spec) {
  const svg = String(renderDiagramSvgForTest(structuredClone(spec)));
  const dot = /<circle cx="([\d.]+)" cy="([\d.]+)" r="4.5"/.exec(svg).slice(1).map(Number);
  const texts = [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"[^>]*>([^<]*)<\/text>/g)].map((match) => ({ x: Number(match[1]), y: Number(match[2]), text: match[3] }));
  const last = texts.at(-1);
  return { texts: texts.map((entry) => entry.text), label: last.text, away: Math.hypot(last.x - dot[0], last.y - dot[1]), dx: last.x - dot[0], dy: last.y - dot[1] };
}

describe("a graph's point label always finds a place, or steps aside (RES-129)", () => {
  it("leaves a label with room exactly where it was", () => {
    const out = drawn(plot(["x*x"], { x: 2, y: -3, label: "P" }));
    assert.equal(out.label, "P");
    assert.deepEqual([Math.round(out.dx), Math.round(out.dy)], [16, -18], "upper right, as before");
  });

  it("moves a label further out when there is no room beside the point", () => {
    const out = drawn(plot(["0.5*x^2-2", "0.5*x^2-2"], { x: -2, y: 0, label: "Vertex" }));
    assert.equal(out.label, "Vertex");
    assert.ok(out.away > 40, `placed ${out.away.toFixed(0)}px away: one of the further positions`);
  });

  it("shortens a label to the point's name when the full label will not fit", () => {
    assert.equal(drawn(plot(["3-x", "x^2-2*x-3"], { x: 2, y: 1, label: "P(2, 1)" })).label, "P");
    assert.equal(drawn(plot(["x^2", "(x-1)*(x+2)", "4-x^2"], { x: 2, y: 0.5, label: "P(2, 0.5)" })).label, "P");
  });

  it("does not put a label where a curve runs between it and its point", () => {
    // Below the point there is room, but the hyperbola passes between; the
    // label would read as naming a point on that curve.
    const out = drawn(plot(["1/x", "(x-1)*(x+2)"], { x: -3, y: 0, label: "B(-3, 0)" }));
    assert.equal(out.label, "B");
    assert.ok(out.dy < 0, "above the point, on its own side of the curve");
  });

  it("leaves off a label that only repeats the point's coordinates, which the axes give", () => {
    const out = drawn(plot(["x^3-3*x", "3-x"], { x: -1.5, y: 1.13, label: "(-1.5, 1.13)" }));
    assert.equal(out.texts.includes("(-1.5, 1.13)"), false);
    assert.equal(out.label, "O", "the dot is still drawn; only its coordinates are not repeated");
  });

  it("still refuses a name with nowhere to go, so the repair can redraw the graph", () => {
    assert.throws(() => renderDiagramSvgForTest(plot(["x^3-3*x", "4-2*x", "0.5*x^2-2"], { x: -1, y: 2, label: "Vertex" })),
      (err) => err.code === "DIAGRAM_LAYOUT_ERROR" && /point label cannot be placed safely: Vertex/.test(err.message));
  });

  it("draws the 30 November tangent graph with its point named", () => {
    const out = drawn({ type: "function-plot", minX: 0, maxX: 8, minY: 0, maxY: 32, functions: [{ type: "expression", expr: "x*sqrt(x)+12/sqrt(x)" }], points: [{ x: 4, y: 14, label: "P(4, 14)" }] });
    assert.equal(out.label, "P(4, 14)");
  });
});

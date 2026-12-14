"use strict";
const { it, describe } = require("node:test");
const assert = require("node:assert/strict");
const { validateDiagram } = require("../../src/resources/builder/validation");
const { renderDiagramSvgForTest } = require("../../src/resources/diagramGenerator");
const { buildDiagramSchema } = require("../../src/resources/diagramSchema");
const { buildDiagramFillPrompt, buildDiagramRepairPrompt } = require("../../src/resources/promptBuilder");
const { getDiagramDefinition } = require("../../src/resources/diagramRegistry");

const lines = { line1: "l", line2: "m", transversal: "t" };
const POSITIONS = ["above-left", "above-right", "below-left", "below-right"];

describe("parallel-lines angle positions (RES-115)", () => {
  it("accepts any of the 8 angles, each once", () => {
    const marked = ["line1", "line2"].flatMap((line) => POSITIONS.map((position, i) => ({ line, position, label: `${40 + i} degrees` })));
    assert.doesNotThrow(() => validateDiagram({ type: "parallel-lines", marked, labels: lines }, "d"));
    assert.throws(() => validateDiagram({ type: "parallel-lines", marked: [marked[0], marked[0]], labels: lines }, "d"), /same angle twice/);
    assert.throws(() => validateDiagram({ type: "parallel-lines", marked: [{ line: "line1", position: "middle", label: "x" }], labels: lines }, "d"), /position/);
  });

  it("draws each angle in its own corner", () => {
    // The arc starts on the ray that opens its corner: right (0°), lower
    // transversal arm, left (180°), upper transversal arm.
    const arcFor = (position) => {
      const svg = renderDiagramSvgForTest({ type: "parallel-lines", marked: [{ line: "line1", position, label: "x" }], labels: lines });
      const m = String(svg.svg || svg).match(/<path d="M ([\d.-]+) ([\d.-]+) A [\d.]+ [\d.]+ 0 \d 1 ([\d.-]+) ([\d.-]+)"/);
      return m.slice(1).map(Number);
    };
    const [brx1, bry1] = arcFor("below-right");
    const [alx1, aly1] = arcFor("above-left");
    assert.ok(bry1 <= aly1 + 1e-6 && brx1 > alx1, "below-right starts on the right-hand ray, above-left on the left");
    const ends = POSITIONS.map((p) => arcFor(p).join(","));
    assert.equal(new Set(ends).size, 4, "four different arcs");
  });

  it("still draws a saved resource's old top/bottom pair", () => {
    const svg = renderDiagramSvgForTest({ type: "parallel-lines", angles: { top: "x degrees", bottom: "55 degrees" }, labels: lines });
    assert.equal((String(svg.svg || svg).match(/<path d="M/g) || []).length, 2);
    assert.doesNotThrow(() => validateDiagram({ type: "parallel-lines", angles: { top: "x degrees", bottom: "55 degrees" }, labels: lines }, "d"));
  });

  it("offers the model positions, not top/bottom", () => {
    const schema = JSON.stringify(buildDiagramSchema ? buildDiagramSchema("parallel-lines") : {});
    if (buildDiagramSchema) {
      assert.match(schema, /above-left/);
      assert.doesNotMatch(schema, /"top"/);
    }
    const definition = getDiagramDefinition("parallel-lines");
    const job = { year: 7, subject: "maths" };
    for (const build of [buildDiagramFillPrompt, buildDiagramRepairPrompt]) {
      const prompt = build({ job, type: "parallel-lines", definition, constrained: true });
      assert.match(prompt, /corner the angle sits in/);
      assert.match(prompt, /Never write where something is/);
    }
  });
});

describe("diagram labels are values, not descriptions (RES-115)", () => {
  it("rejects the labels seen in the RES-113 baseline", () => {
    const d = (label) => ({ type: "parallel-lines", marked: [{ line: "line1", position: "below-right", label }], labels: lines });
    assert.throws(() => validateDiagram(d("48° above l and to the right of t"), "d"), /value or name only/);
    assert.throws(() => validateDiagram(d("x above m and to the right of t"), "d"), /value or name only/);
    assert.doesNotThrow(() => validateDiagram(d("2x + 10 degrees"), "d"), "a long-ish expression in degrees is fine");
  });

  it("rejects an over-long side label but keeps trig side names", () => {
    const rect = (width) => ({ type: "rectangle", dimensions: { width: 12, height: 7 }, dimensionLabels: { width, height: "7 cm" } });
    assert.throws(() => validateDiagram(rect("the width of the garden bed"), "d"), /too long/);
    assert.doesNotThrow(() => validateDiagram(rect("x cm"), "d"));
    assert.doesNotThrow(() => validateDiagram({ type: "right-triangle", dimensions: { base: 8, height: 6, hypotenuse: 10 }, unit: "cm", dimensionLabels: { base: "adjacent", height: "opposite", hypotenuse: "hypotenuse" } }, "d"));
  });

  it("doesn't treat non-label fields as labels", () => {
    assert.doesNotThrow(() => validateDiagram(getDiagramDefinition("net").fixture, "d"), "net's solid: rectangular-prism is not a label");
  });
});

describe("parallel-lines angles are drawn to size (RES-115)", () => {
  const { renderDiagramSvgForTest: render } = require("../../src/resources/diagramGenerator");
  // The arc's sweep in degrees, read from its SVG path around the crossing.
  const sweep = (marked) => {
    const svg = String(render({ type: "parallel-lines", marked, labels: lines }).svg || render({ type: "parallel-lines", marked, labels: lines }));
    const m = svg.match(/<path d="M ([\d.-]+) ([\d.-]+) A ([\d.]+) [\d.]+ 0 (\d) 1 ([\d.-]+) ([\d.-]+)"/);
    const [x1, y1, r, , x2, y2] = m.slice(1).map(Number);
    const chord = Math.hypot(x2 - x1, y2 - y1);
    return 2 * Math.asin(Math.min(1, chord / (2 * r))) * 180 / Math.PI;
  };
  it("draws a numbered angle at its true size in any corner", () => {
    assert.ok(Math.abs(sweep([{ line: "line1", position: "below-right", label: "133 degrees" }]) - 133) < 1);
    assert.ok(Math.abs(sweep([{ line: "line2", position: "above-right", label: "52°" }]) - 52) < 1);
    assert.ok(Math.abs(sweep([{ line: "line1", position: "above-left", label: "70" }]) - 70) < 1);
  });
  it("keeps very sharp angles drawable", () => {
    assert.ok(Math.abs(sweep([{ line: "line1", position: "below-right", label: "15 degrees" }]) - 40) < 1);
  });
});

// RES-166. A question whose angle is split by one more ray had no diagram that
// could show it: every redraw joined the parts into one label and was refused.
describe("parallel-lines splitting rays (RES-166)", () => {
  const ray = { line: "line1", position: "below-right", lineSideLabel: "35 degrees", transversalSideLabel: "73 degrees" };
  const d = (extra) => ({ type: "parallel-lines", marked: [{ line: "line2", position: "above-left", label: "x" }], rays: [ray], labels: lines, ...extra });

  it("accepts one ray at a crossing, with a label on at least one part", () => {
    assert.doesNotThrow(() => validateDiagram(d(), "d"));
    assert.doesNotThrow(() => validateDiagram(d({ rays: [] }), "d"));
    assert.doesNotThrow(() => validateDiagram(d({ rays: [{ ...ray, transversalSideLabel: "" }, { ...ray, line: "line2", position: "below-left" }] }), "d"));
    assert.throws(() => validateDiagram(d({ rays: [{ ...ray, lineSideLabel: "", transversalSideLabel: "" }] }), "d"), /needs a label/);
    assert.throws(() => validateDiagram(d({ rays: [ray, { ...ray, position: "above-left" }] }), "d"), /second ray at the same crossing/);
    assert.throws(() => validateDiagram(d({ rays: [{ ...ray, position: "middle" }] }), "d"), /position/);
    assert.throws(() => validateDiagram(d({ rays: [{ ...ray, length: 3 }] }), "d"), /length is not supported/);
  });

  it("refuses a whole-angle mark in the corner the ray splits, and a label that says where it is", () => {
    assert.throws(() => validateDiagram(d({ marked: [{ line: "line1", position: "below-right", label: "108 degrees" }] }), "d"), /a ray splits/);
    assert.throws(() => validateDiagram(d({ rays: [{ ...ray, lineSideLabel: "35 degrees below l" }] }), "d"), /value or name only/);
  });

  it("draws the ray, both parts at their sizes and the corner at their sum", () => {
    const svg = String(renderDiagramSvgForTest(d()).svg || renderDiagramSvgForTest(d()));
    const plain = String(renderDiagramSvgForTest(d({ rays: [] })).svg || renderDiagramSvgForTest(d({ rays: [] })));
    assert.equal((svg.match(/<line /g) || []).length, (plain.match(/<line /g) || []).length + 1);
    assert.match(svg, />35°<\/text>/);
    assert.match(svg, />73°<\/text>/);
    // Two arcs for the split corner and one for x, each of the two a different radius.
    const radii = [...svg.matchAll(/ A (\d+(?:\.\d+)?) /g)].map((m) => Number(m[1]));
    assert.equal(radii.length, 3);
    assert.equal(new Set(radii).size, 2);
    // The ray leaves the upper crossing 35 degrees below the parallel line.
    const slopes = [...svg.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"/g)]
      .map((m) => m.slice(1).map(Number)).map(([x1, y1, x2, y2]) => Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI);
    assert.ok(slopes.some((deg) => Math.abs(deg - 35) < 0.5), slopes.join(", "));
    assert.ok(slopes.some((deg) => Math.abs(Math.abs(deg) - 108) < 0.5 || Math.abs(Math.abs(deg) - 72) < 0.5), slopes.join(", "));
  });

  it("offers rays in the schema and explains them in the prompt", () => {
    assert.match(JSON.stringify(buildDiagramSchema("parallel-lines")), /"rays".*"lineSideLabel".*"transversalSideLabel"/);
    assert.match(getDiagramDefinition("parallel-lines").promptNote, /splits a corner's angle in two/);
  });
});

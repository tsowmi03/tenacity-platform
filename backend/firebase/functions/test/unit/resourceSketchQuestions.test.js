"use strict";
const { it, describe } = require("node:test");
const assert = require("node:assert/strict");
const { asksForSketch, blankSketchDiagrams, sketchRangeFor } = require("../../src/resources/sketchQuestions");

describe("sketch questions get an empty number plane (RES-115)", () => {
  it("recognises an instruction to sketch, draw or plot, not a mention of a graph", () => {
    for (const t of ["Sketch the graph of y = 2/5x − 3 using the gradient-intercept method.", "Plot the points A(1, 2) and B(3, 4).", "Draw the line y = x + 1 on the axes.", "Graph y = −2x − 1."]) assert.equal(asksForSketch(t), true, t);
    for (const t of ["The graph shows the line y = 2x + 1. Find its gradient.", "Use the graph to estimate x when y = 3.", "Find the equation of the line."]) assert.equal(asksForSketch(t), false, t);
  });

  it("blanks the textbook crop seen in the RES-113 baseline (m07 Q6)", () => {
    const resource = { questions: [{ number: 6, stem: "Sketch the graph of y = 2/5x − 3 using the gradient-intercept method.", diagram: { type: "source-image", image: Buffer.from("png"), width: 300, height: 200 } }] };
    const changed = blankSketchDiagrams(resource);
    assert.deepEqual(resource.questions[0].diagram, { type: "coordinate-plane", minX: -6, maxX: 6, minY: -6, maxY: 6, points: [] });
    assert.equal(changed[0].from, "source-image");
  });

  it("keeps a drawn graph's axes but removes the lines and points", () => {
    const resource = { questions: [{ stem: "Plot y = x^2 − 4.", diagram: { type: "function-plot", minX: -3, maxX: 3, minY: -5, maxY: 6, functions: [{ type: "quadratic", a: 1, b: 0, c: -4 }], points: [] } }] };
    blankSketchDiagrams(resource);
    assert.deepEqual(resource.questions[0].diagram, { type: "coordinate-plane", minX: -3, maxX: 3, minY: -5, maxY: 6, points: [] });
  });

  it("decides per part and leaves reading questions and answers alone", () => {
    const graph = () => ({ type: "function-plot", minX: -5, maxX: 5, minY: -5, maxY: 5, functions: [{ type: "linear", m: 2, b: 1 }], points: [] });
    const resource = {
      questions: [{ stem: "The graph shows a line.", diagram: graph(), parts: [{ label: "a", stem: "Find its gradient.", diagram: graph() }, { label: "b", stem: "Sketch a parallel line through (0, 3).", diagram: graph() }] }],
      answers: [{ questionNumber: 1, answer: "Sketch shown", diagram: graph() }],
    };
    blankSketchDiagrams(resource);
    assert.equal(resource.questions[0].diagram.type, "function-plot");
    assert.equal(resource.questions[0].parts[0].diagram.type, "function-plot");
    assert.equal(resource.questions[0].parts[1].diagram.type, "coordinate-plane");
    assert.equal(resource.answers[0].diagram.type, "function-plot", "an answer may show the finished graph");
  });
});

describe("a sketch grid fits the graph (RES-150)", () => {
  const STANDARD = { minX: -6, maxX: 6, minY: -6, maxY: 6 };

  it("holds the turning points the 10 Dec 2026 benchmark found off the grid (m08 Q14, Q15, Q17)", () => {
    // Q14: the answer names the intercepts; the turning point (1, −9) between them comes from the equation.
    assert.deepEqual(
      sketchRangeFor(["Consider the parabola $y = x^{2} - 2x - 8$. Sketch the parabola.", "x-intercepts (-2, 0) and (4, 0); y-intercept (0, -8)."]),
      { minX: -6, maxX: 6, minY: -10, maxY: 6 }
    );
    // Q15: vertex (2.5, 12.25), with typographic minus signs and a superscript.
    assert.deepEqual(
      sketchRangeFor(["Sketch the graph of y = −x² + 5x + 6 on the axes.", "Intercepts (−1, 0), (6, 0) and (0, 6); vertex (2.5, 12.25)."]),
      { minX: -6, maxX: 7, minY: -6, maxY: 14 }
    );
    // Q17: fractions written in LaTeX.
    assert.deepEqual(
      sketchRangeFor(["Sketch the graph of $y = 4x^2 - 8x - 5$ on the number plane.", "x-intercepts $\\left(-\\frac{1}{2}, 0\\right)$ and $\\left(\\frac{5}{2}, 0\\right)$, y-intercept (0, -5)."]),
      { minX: -6, maxX: 6, minY: -10, maxY: 6 }
    );
  });

  it("draws a line over its stated domain (m07 Q3: y = 8 + 2x reaches 12)", () => {
    for (const stem of ["Sketch the graph of y = 8 + 2x on the number plane for −6 ≤ x ≤ 2.", "Sketch the graph of $y = 8 + 2x$ for $-6 \\leq x \\leq 2$."]) {
      assert.deepEqual(sketchRangeFor([stem]), { minX: -7, maxX: 6, minY: -6, maxY: 14 }, stem);
    }
  });

  it("never shrinks the standard grid, and rounds a large one to its tick size", () => {
    assert.deepEqual(sketchRangeFor(["Sketch y = (x - 1)(x - 5).", "Intercepts (1, 0), (5, 0) and (0, 5)."]), STANDARD);
    assert.deepEqual(sketchRangeFor(["Plot the points A(1, 2) and B(30, 45)."]), { minX: -6, maxX: 32, minY: -6, maxY: 50 });
  });

  it("has nothing to say when the texts name no point or domain, or the numbers are not coordinates", () => {
    assert.equal(sketchRangeFor(["Sketch the graph of y = 2/5x − 3 using the gradient-intercept method."]), null);
    assert.equal(sketchRangeFor(["Sketch the cost line. A week costs (1500, 20000) dollars."]), null, "far beyond a printed grid");
    assert.equal(sketchRangeFor([null, undefined]), null);
  });

  it("only evaluates a polynomial: a curve with an asymptote is sized by its points", () => {
    assert.deepEqual(sketchRangeFor(["Sketch y = 1/x for -4 ≤ x ≤ 4.", "It passes through (1, 1) and (-1, -1)."]), STANDARD);
    assert.deepEqual(sketchRangeFor(["Sketch y = 2^x for -2 ≤ x ≤ 5.", "(5, 32)"]), { minX: -6, maxX: 6, minY: -6, maxY: 34 });
  });

  it("gives a bank crop's blank plane the range saved with it, else what the question says", () => {
    const crop = (extra) => ({ type: "source-image", image: Buffer.from("png"), width: 300, height: 200, ...extra });
    const resource = { questions: [
      { number: 1, stem: "Sketch the parabola y = x^2 - 2x - 8.", diagram: crop({ sketchRange: { minX: -6, maxX: 6, minY: -10, maxY: 6 } }) },
      { number: 2, stem: "Sketch the graph of y = 8 + 2x for −6 ≤ x ≤ 2.", diagram: crop() },
      { number: 3, stem: "Sketch the graph of y = x + 1.", diagram: crop({ sketchRange: { minX: 4, maxX: 1, minY: 0, maxY: 0 } }) },
    ] };
    blankSketchDiagrams(resource);
    assert.deepEqual(resource.questions.map((q) => q.diagram), [
      { type: "coordinate-plane", minX: -6, maxX: 6, minY: -10, maxY: 6, points: [] },
      { type: "coordinate-plane", minX: -7, maxX: 6, minY: -6, maxY: 14, points: [] },
      { type: "coordinate-plane", ...STANDARD, points: [] },
    ]);
  });

  it("saves the range on the crop when the bank fills a sketch question, where the answer is known", () => {
    const { applySwap } = require("../../src/resources/questionBankFill");
    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
    png.write("IHDR", 12, "ascii");
    png.writeUInt32BE(300, 16);
    png.writeUInt32BE(200, 20);
    const candidate = { id: "bank1", figures: [{ storagePath: "bank/1.png" }] };
    const swap = (stem, answer) => {
      const owner = { type: "short-answer", stem: "old", diagramType: "coordinate-plane", diagramBrief: "Empty axes." };
      applySwap({ owner, kind: "part", answers: null, answerRows: [] }, { png, stem, answer, workingOut: "", candidate });
      return owner.diagram;
    };
    assert.deepEqual(swap("Sketch the parabola y = x^2 - 2x - 8.", "Intercepts (-2, 0), (4, 0), (0, -8); turning point (1, -9).").sketchRange, { minX: -6, maxX: 6, minY: -10, maxY: 6 });
    assert.equal("sketchRange" in swap("Use the graph to find the turning point.", "(1, -9)"), false, "only a sketch question is blanked");
  });
});

describe("bank crop fit check (RES-115)", () => {
  const { readFit, fitPrompt, FIT_SCHEMA } = require("../../src/resources/questionBankFit");
  it("asks about every failure seen in the RES-113 baseline", () => {
    const prompt = fitPrompt({ stem: "Sketch the graph of y = 2x + 1.", options: [] });
    for (const phrase of [/same letter or label/, /a student has what they need/, /same figure, scenario and numbers/, /must not already show it/, /no other questions/, /not a fragment of text/, /an angle θ and a 38° on a question that only uses side lengths/]) assert.match(prompt, phrase);
    assert.deepEqual(FIT_SCHEMA.required, ["fits", "problems", "note"]);
  });
  // RES-138: what the check called a problem and was not, in the live runs.
  it("does not count reading the diagram, a derivable value or the same figure's other labels as problems", () => {
    const prompt = fitPrompt({ stem: "Find r and s.", options: [] });
    for (const phrase of [
      /Reading a value off a scale or grid, counting, or working from a line or tangent that is drawn but whose equation is not printed is the task, not the answer/,
      /must not print the very thing asked for: the coordinates of the point to be found/,
      /follows from a fact the question or diagram states \(a diameter gives a right angle\)/,
      /A value is not missing only because no numbers are printed/,
      /A name the question introduces itself does not have to be printed: a function it gives by its formula, or a point it defines in words/,
      /Other labelled parts of the same figure are fine: the other angles of the triangle, a second line on the same graph, the scale on the axes/,
      /empty answer boxes or stray text/,
      /The question reads as finished: no notes to self, corrections, abandoned or repeated instructions/,
    ]) assert.match(prompt, phrase);
    assert.equal(readFit({ fits: false, problems: ["question_unfinished"], note: "" }).problems[0], "question_unfinished");
  });
  it("treats listed problems as a failure and a missing verdict as a fit", () => {
    assert.equal(readFit({ fits: true, problems: ["answer_shown"], note: "" }).fits, false);
    assert.equal(readFit({ fits: false, problems: [], note: "x" }).fits, false);
    assert.equal(readFit({ fits: true, problems: [], note: "" }).fits, true);
    assert.equal(readFit(null).fits, true);
    assert.deepEqual(readFit({ fits: false, problems: ["made_up", "no_diagram"], note: "" }).problems, ["no_diagram"]);
  });
});

describe("sketch blanking keeps what the question needs (Codex review on #374)", () => {
  const crop = () => ({ type: "source-image", image: Buffer.from("png"), width: 300, height: 200 });
  it("doesn't treat geometric constructions as graphs", () => {
    for (const t of ["Draw the perpendicular bisector of line AB shown in the diagram.", "Draw a circle with centre O and radius 3 cm.", "Construct and draw the line through P parallel to QR."]) assert.equal(asksForSketch(t), false, t);
    const resource = { questions: [{ stem: "Draw the perpendicular bisector of line AB.", diagram: crop() }] };
    blankSketchDiagrams(resource);
    assert.equal(resource.questions[0].diagram.type, "source-image");
  });

  it("keeps given points the line must pass through", () => {
    const plane = { type: "coordinate-plane", minX: -5, maxX: 5, minY: -5, maxY: 5, points: [{ x: 1, y: 2, label: "A(1, 2)" }, { x: 3, y: 4, label: "B" }] };
    const resource = { questions: [{ stem: "Draw a straight line through the points A and B on the grid.", diagram: { ...plane } }] };
    blankSketchDiagrams(resource);
    assert.equal(resource.questions[0].diagram.points.length, 2);
  });

  it("keeps a reference graph needed for a transformation or marked as given", () => {
    const graph = () => ({ type: "function-plot", minX: -5, maxX: 5, minY: -5, maxY: 5, functions: [{ type: "quadratic", a: 1, b: 0, c: 0, label: "y = x^2" }], points: [] });
    for (const stem of ["On the same axes, sketch y = x^2 + 3, a translation of the graph.", "Sketch the reflection of the graph shown in the x-axis.", "The graph of y = x^2 is given. Sketch y = (x - 2)^2 on the same grid."]) {
      const resource = { questions: [{ stem, diagram: graph() }] };
      blankSketchDiagrams(resource);
      assert.equal(resource.questions[0].diagram.type, "function-plot", stem);
    }
  });

  it("still blanks the baseline's sketch questions", () => {
    for (const stem of ["On the axes, sketch the graph of $y = 2x - 3$.", "Sketch the line $y = \\frac{2x}{3} + 4$ on the number plane.", "Sketch the lines $x + y - 6 = 0$ and $y = 2x - 6$ on the number plane."]) {
      const resource = { questions: [{ stem, diagram: crop() }] };
      blankSketchDiagrams(resource);
      assert.equal(resource.questions[0].diagram.type, "coordinate-plane", stem);
    }
  });
});

it("blanks points the question asks students to plot from given coordinates", () => {
  const resource = { questions: [{ stem: "Plot the points A(1, 2) and B(3, 4) on the number plane.", diagram: { type: "coordinate-plane", minX: -5, maxX: 5, minY: -5, maxY: 5, points: [{ x: 1, y: 2, label: "A" }, { x: 3, y: 4, label: "B" }] } }] };
  blankSketchDiagrams(resource);
  assert.deepEqual(resource.questions[0].diagram.points, []);
});

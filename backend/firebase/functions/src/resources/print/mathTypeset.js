"use strict";

// RES-128. Maths in the printed PDF is typeset by MathJax, a maintained maths
// typesetter, and drawn as vector outlines. Nothing in the print path depends
// on Word's or LibreOffice's own equation rendering, which is where "¿" for
// "=" (a piece of an equation starting with a relation), missing equations
// (RES-118) and baseline drift (RES-40) all came from.
//
// Two inputs:
//  - MathML, built from the Word equation the builder already made (see
//    ommlToMathml.js), so the PDF and the editable .docx show the same maths.
//  - LaTeX, the "second reader": an expression the builder's own parser could
//    not read is given to MathJax's full LaTeX parser before anyone gives up.
//
// MathJax is large, so it is loaded on first use, never at function start.

let engine = null;

// Packages that change behaviour beyond typesetting (loading code, HTML
// output, swallowing errors) are left out. An unknown command must fail: it is
// how a broken expression is told from a good one.
const SKIPPED_TEX_PACKAGES = new Set([
  "noerrors", "noundefined", "require", "autoload", "html", "action", "setoptions", "tagformat", "configmacros",
  "bussproofs", "physics", "verb", "unicode", "enclose", "extpfeil", "colorv2", "mhchem", "newcommand", "textmacros",
]);

function load() {
  if (engine) return engine;
  const { mathjax } = require("mathjax-full/js/mathjax.js");
  const { TeX } = require("mathjax-full/js/input/tex.js");
  const { MathML } = require("mathjax-full/js/input/mathml.js");
  const { SVG } = require("mathjax-full/js/output/svg.js");
  const { liteAdaptor } = require("mathjax-full/js/adaptors/liteAdaptor.js");
  const { RegisterHTMLHandler } = require("mathjax-full/js/handlers/html.js");
  const { AllPackages } = require("mathjax-full/js/input/tex/AllPackages.js");

  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);
  const fail = (_jax, err) => { throw err; };
  const tex = new TeX({
    packages: AllPackages.filter((name) => !SKIPPED_TEX_PACKAGES.has(name)),
    formatError: fail,
  });
  const mml = new MathML({
    parseError(node) {
      throw new Error(`MathML could not be read: ${String(adaptor.textContent(node) || "").slice(0, 120)}`);
    },
  });
  // fontCache "none": every equation carries its own outlines, so one SVG can
  // be lifted out of the page (into a Word picture, for example) on its own.
  const texDocument = mathjax.document("", { InputJax: tex, OutputJax: new SVG({ fontCache: "none" }) });
  const mmlDocument = mathjax.document("", { InputJax: mml, OutputJax: new SVG({ fontCache: "none" }) });
  engine = { adaptor, texDocument, mmlDocument };
  return engine;
}

class MathTypesetError extends Error {
  constructor(message, source) {
    super(message);
    this.name = "MathTypesetError";
    this.code = "MATH_TYPESET_FAILED";
    this.source = source;
  }
}

const EX = (value) => {
  const match = /^(-?[\d.]+)ex$/.exec(String(value || "").trim());
  return match ? Number(match[1]) : null;
};

/**
 * { svg, widthEx, heightEx, depthEx }. Sizes are in ex, so the equation
 * scales with the text it sits in: `depthEx` is how far it hangs below the
 * baseline.
 */
function finish(node, source) {
  const { adaptor } = load();
  const svgNode = adaptor.firstChild(node);
  if (!svgNode || adaptor.kind(svgNode) !== "svg") throw new MathTypesetError("The typesetter returned no drawing", source);
  const svg = adaptor.outerHTML(svgNode);
  // An expression MathJax could not typeset is drawn as an error box, not
  // thrown, in a few paths (a bad MathML token, for one).
  if (/data-mml-node="merror"/.test(svg)) throw new MathTypesetError("The expression could not be typeset", source);
  const widthEx = EX(adaptor.getAttribute(svgNode, "width"));
  const heightEx = EX(adaptor.getAttribute(svgNode, "height"));
  const depth = /vertical-align:\s*(-?[\d.]+)ex/.exec(adaptor.getAttribute(svgNode, "style") || "");
  if (!(widthEx >= 0) || !(heightEx >= 0)) throw new MathTypesetError("The typesetter returned no size", source);
  return { svg, widthEx, heightEx, depthEx: depth ? -Number(depth[1]) : 0 };
}

function typesetMathml(mathml, { display = false } = {}) {
  const { mmlDocument } = load();
  try {
    return finish(mmlDocument.convert(mathml, { display, em: 16, ex: 8, containerWidth: 1280 }), mathml);
  } catch (err) {
    if (err instanceof MathTypesetError) throw err;
    throw new MathTypesetError(err?.message || "MathML could not be typeset", mathml);
  }
}

function typesetLatex(latex, { display = false } = {}) {
  const { texDocument } = load();
  const source = String(latex ?? "").trim();
  if (!source) throw new MathTypesetError("Empty expression", source);
  try {
    return finish(texDocument.convert(source, { display, em: 16, ex: 8, containerWidth: 1280 }), source);
  } catch (err) {
    if (err instanceof MathTypesetError) throw err;
    throw new MathTypesetError(err?.message || "LaTeX could not be typeset", source);
  }
}

/** True when MathJax's LaTeX parser reads the expression. Never throws. */
function latexTypesets(latex) {
  try {
    typesetLatex(latex);
    return true;
  } catch {
    return false;
  }
}

module.exports = { MathTypesetError, latexTypesets, typesetLatex, typesetMathml };

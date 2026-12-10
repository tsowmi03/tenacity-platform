"use strict";

// A param declared with defineString, defineBoolean or defineInt needs a value
// in each project's dotenv file, even when it has a default: Firebase's
// non-interactive deploy stops without one. Three params added for RES-158 and
// RES-159 had none, and the production deploy of 11 December 2026 failed at
// its dry run.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const ROOT = path.join(__dirname, "..", "..");
const PROJECT_FILES = [".env.tenacity-tutoring-b8eb2", ".env.tenacity-tutoring-staging"];

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return entry.name.endsWith(".js") ? [full] : [];
  });
}

function declaredParams() {
  const names = new Set();
  for (const file of [path.join(ROOT, "index.js"), ...sourceFiles(path.join(ROOT, "src"))]) {
    if (!fs.existsSync(file)) continue;
    for (const match of fs.readFileSync(file, "utf8").matchAll(/\bdefine(?:String|Boolean|Int|Float|List)\(\s*["']([A-Z0-9_]+)["']/g)) names.add(match[1]);
  }
  return [...names].sort();
}

function valuesIn(file) {
  return new Set(fs.readFileSync(path.join(ROOT, file), "utf8").split("\n").map((line) => /^([A-Z0-9_]+)=/.exec(line)?.[1]).filter(Boolean));
}

test("the scan finds the params the resource generator declares", () => {
  const params = declaredParams();
  for (const name of ["RESOURCE_BOOKLET_EDITOR", "RESOURCE_DIAGRAM_LOOK", "RESOURCE_STIMULUS_CHECK", "RESOURCE_AI_FIXER_ENABLED"]) assert.ok(params.includes(name), name);
});

for (const file of PROJECT_FILES) {
  test(`every declared param has a value in ${file}`, () => {
    const present = valuesIn(file);
    assert.deepEqual(declaredParams().filter((name) => !present.has(name)), []);
  });
}

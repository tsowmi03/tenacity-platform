import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, test } from "node:test";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(root, "src/lib/turnstile.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});
const module = { exports: {} };
new Function("module", "exports", outputText)(module, module.exports);
const { verifyTurnstile } = module.exports;

let warnings;
let realFetch;
let realWarn;
let realSecret;

const answer = (body, ok = true, status = 200) => {
  globalThis.fetch = async () => ({ ok, status, json: async () => body });
};

beforeEach(() => {
  warnings = [];
  realFetch = globalThis.fetch;
  realWarn = console.warn;
  realSecret = process.env.TURNSTILE_SECRET_KEY;
  console.warn = (...args) => warnings.push(args.join(" "));
  process.env.TURNSTILE_SECRET_KEY = "test-secret";
});

afterEach(() => {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
  if (realSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
  else process.env.TURNSTILE_SECRET_KEY = realSecret;
});

test("a passed check is true and logs nothing", async () => {
  answer({ success: true });
  assert.equal(await verifyTurnstile("token"), true);
  assert.deepEqual(warnings, []);
});

test("a failed check logs Cloudflare's codes and nothing else (WEB-6)", async () => {
  answer({ success: false, "error-codes": ["timeout-or-duplicate", "invalid-input-response"] });
  assert.equal(await verifyTurnstile("the-visitors-token", "203.0.113.9"), false);
  assert.deepEqual(warnings, [
    "Turnstile check failed: timeout-or-duplicate, invalid-input-response.",
  ]);
});

test("a failed check with no codes still logs", async () => {
  answer({ success: false });
  assert.equal(await verifyTurnstile("token"), false);
  assert.deepEqual(warnings, ["Turnstile check failed: none given."]);
});

test("an unreachable Cloudflare is false and logs the status", async () => {
  answer({}, false, 503);
  assert.equal(await verifyTurnstile("token"), false);
  assert.deepEqual(warnings, ["Turnstile check could not be made: HTTP 503."]);
});

test("a missing secret throws", async () => {
  delete process.env.TURNSTILE_SECRET_KEY;
  await assert.rejects(() => verifyTurnstile("token"), /not configured/);
});

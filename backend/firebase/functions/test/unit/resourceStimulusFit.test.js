"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { FIT_STAGE_ID, FIT_SYSTEM_PROMPT, fitMessage, readFit, readStimulusFit } = require("../../src/resources/stimulusFit");

const job = { jobId: "j1", year: 5, resourceType: "worksheet", subject: "english", customPrompt: "Worksheet on similes, built around  a short poem suitable for Year 5." };
const poem = { id: "owl", type: "poem", title: "The Owl", author: "Barry Cornwall", text: "In the hollow tree, in the old grey tower,\nThe spectral owl doth dwell;\nDull, hated, despised in the sunshine hour." };

describe("a second read of a chosen reading text (RES-159)", () => {
  it("shows the reader the request, what the text is wanted as, and the whole text with its size", () => {
    const text = fitMessage({ job, slot: { label: "poem on any subject" }, stimulus: poem });
    assert.match(text, /Student: Year 5/);
    assert.match(text, /Tutor's request: Worksheet on similes, built around a short poem suitable for Year 5\./);
    assert.match(text, /wanted as: a poem on any subject/);
    assert.match(text, /\(poem, "The Owl" by Barry Cornwall; 21 words, 3 lines\):/);
    assert.match(text, /The spectral owl doth dwell;/);
    const long = fitMessage({ job, slot: {}, stimulus: { text: "word ".repeat(4000) } });
    assert.match(long, /\[\.\.\. the text continues\]$/);
  });

  it("hands back what the read cost with its verdict, so the job can count it", async () => {
    const usage = { inputTokens: 2100, outputTokens: 60 };
    const counted = await readStimulusFit({ job, slot: { label: "poem" }, stimulus: poem, model: "claude-opus-5-5", callAi: async () => ({ parsed: { fits: true, problems: [], note: "" }, provider: "anthropic", usage }) });
    assert.deepEqual(counted.aiUsage, { provider: "anthropic", usage });
    const unnamed = await readStimulusFit({ job, slot: { label: "poem" }, stimulus: poem, model: "claude-opus-5-5", callAi: async () => ({ parsed: { fits: true, problems: [], note: "" }, usage }) });
    assert.equal(unnamed.aiUsage.provider, "anthropic", "the provider is the reader model's when the call does not name it");
  });

  it("asks as an optional step that runs beside the others, and reads the verdict", async () => {
    let seen;
    const verdict = await readStimulusFit({
      job, slot: { label: "poem" }, stimulus: poem, model: "m", anthropicApiKey: "k",
      callAi: async (request) => { seen = request; return { parsed: { fits: false, problems: ["too_hard", "invented"], note: " Archaic  diction throughout. " } }; },
    });
    assert.deepEqual(verdict, { fits: false, problems: ["too_hard"], note: "Archaic diction throughout." });
    assert.equal(seen.stageId, FIT_STAGE_ID);
    assert.equal(seen.systemPrompt, FIT_SYSTEM_PROMPT);
    assert.equal(seen.bestEffort, true);
    assert.equal(seen.concurrent, true);
    assert.equal(seen.anthropicApiKey, "k");
    await assert.rejects(readStimulusFit({ job, slot: {}, stimulus: poem, model: null, callAi: async () => ({}) }), { code: "SECOND_READ_UNAVAILABLE" });
  });

  it("keeps a text on a verdict it cannot read, and turns one down when problems are listed", () => {
    assert.equal(readFit(undefined).fits, true);
    assert.equal(readFit({ fits: "no" }).fits, true);
    assert.equal(readFit({ fits: true, problems: ["wrong_length"], note: "" }).fits, false);
    assert.deepEqual(readFit({ fits: true, problems: [], note: "Fine." }), { fits: true, problems: [], note: "Fine." });
  });

  it("tells the reader to turn down only what a tutor would send back", () => {
    assert.match(FIT_SYSTEM_PROMPT, /a student in this year can read it unaided/);
    assert.match(FIT_SYSTEM_PROMPT, /Turn a text down only for something the tutor would send it back for/);
  });
});

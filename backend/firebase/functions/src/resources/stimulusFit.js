"use strict";

// RES-159. A second reader for a reading text chosen from the bank, before
// any question is written on it.
//
// The pick (englishBankSourcing.js) chooses from a shortlist in one quick
// call, shown the first part of each candidate. It is told to match the
// student and the request and still settles: asked for "a short poem
// suitable for Year 5", it chose a 32-line poem of 1830s diction ("doth",
// "hath", "heareth", "e'er"), and every question in the worksheet was then
// written on a text the student could not read (benchmark e01, 11 Dec 2026).
// Nothing downstream can put that right: the booklet editor can only warn
// the tutor, because changing the text means writing the resource again.
//
// So the chosen text is read in full against the request by the model that
// reads the finished booklet. A text it turns down leaves its slot open, and
// the slot goes on to the next source as if the bank had nothing suitable.

const { providerForModel } = require("./modelRegistry");
const FIT_STAGE_ID = "sourcing.bank.second_read.v1";
const FIT_EFFORT = "low";
const FIT_MAX_TOKENS = 1500;
// The text shown, in words. A longer text is judged on this much of it.
const FIT_TEXT_WORDS = 2500;

const FIT_PROBLEMS = Object.freeze([
  "too_hard",        // vocabulary, old forms or ideas beyond what this year reads unaided
  "too_easy",        // written for students well below this year
  "wrong_length",    // much longer or shorter than the tutor asked for
  "wrong_form",      // not the kind of text asked for (a poem, a speech, a narrative)
  "off_topic",       // not about what the tutor asked for
  "lacks_features",  // does not contain what the questions are to be about (no simile in a text for similes)
  "unsuitable",      // content not for this age
  "not_a_text",      // a lesson, exercise, fragment or garbled transcription
]);

const FIT_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  required: ["fits", "problems", "note"],
  properties: {
    fits: { type: "boolean" },
    problems: { type: "array", items: { type: "string", enum: [...FIT_PROBLEMS] } },
    note: { type: "string" },
  },
});

const FIT_SYSTEM_PROMPT = `You are the second reader of a reading text chosen for an Australian English tutor's resource. Every question in the resource will be written on this text, so a text that does not suit the student or the request spoils all of it. Read the whole text and decide whether the tutor, seeing it, would keep it.

It fits only if all of these hold:
- Level: a student in this year can read it unaided. Judge the vocabulary, the sentence length and any old or unusual forms ("doth", "hath", "e'er"). One or two hard words a tutor would gloss are fine; a text the student would stall on every few lines is not. It is not written for much younger students either.
- Length: when the tutor asks for a length ("short", "one page", a number of lines or words), the text is about that. Otherwise any length the resource can use is fine.
- Form and subject: it is the kind of text asked for, about what was asked for, when the tutor says.
- Features: when the request says what the questions are to be about (similes, persuasive devices, a theme), the text has clear examples of it.
- It is fit for the student's age, and is a complete, clean text a student reads and responds to.

Turn a text down only for something the tutor would send it back for. A text that is not the one you would have chosen, but that the tutor could use as asked, fits.

List each problem found (none if it fits) and give a one-sentence note naming what is wrong.`;

const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

function shown(text) {
  const words = String(text || "").split(/(\s+)/);
  const limit = FIT_TEXT_WORDS * 2;
  return words.length > limit ? `${words.slice(0, limit).join("").trim()}\n[... the text continues]` : String(text || "").trim();
}

function fitMessage({ job, slot, stimulus }) {
  const count = String(stimulus?.text || "").trim().split(/\s+/).filter(Boolean).length;
  const lines = String(stimulus?.text || "").split("\n").filter((line) => line.trim()).length;
  return [
    `Student: Year ${job?.year ?? "?"}`,
    `Resource: ${String(job?.resourceType || "resource").replace(/-/g, " ")}`,
    `Tutor's request: ${clean(job?.customPrompt) || "(none given)"}`,
    `This text is wanted as: a ${clean(slot?.label) || "reading text"}`,
    "",
    `The chosen text (${stimulus?.type || "text"}${clean(stimulus?.title) ? `, "${clean(stimulus.title)}"` : ""}${clean(stimulus?.author) ? ` by ${clean(stimulus.author)}` : ""}; ${count} words, ${lines} lines):`,
    "",
    shown(stimulus?.text),
  ].join("\n");
}

/**
 * The verdict from the reader's parsed output. Anything malformed counts as
 * fitting, so a flaky read never costs a good text.
 */
function readFit(out) {
  if (!out || typeof out.fits !== "boolean") return { fits: true, problems: [], note: "second read unavailable" };
  const problems = Array.isArray(out.problems) ? out.problems.filter((problem) => FIT_PROBLEMS.includes(problem)) : [];
  return { fits: out.fits && problems.length === 0, problems, note: clean(out.note).slice(0, 300) };
}

/** One read of a chosen text against the request. Throws when the call fails; the caller keeps the text. */
async function readStimulusFit({ job, slot, stimulus, callAi, model, signal, anthropicApiKey, openaiApiKey }) {
  if (!model) throw Object.assign(new Error("No model available for the second read"), { code: "SECOND_READ_UNAVAILABLE" });
  const result = await callAi({
    anthropicApiKey,
    openaiApiKey,
    model,
    maxTokens: FIT_MAX_TOKENS,
    effort: FIT_EFFORT,
    mathBearing: false,
    systemPrompt: FIT_SYSTEM_PROMPT,
    userMessage: fitMessage({ job, slot, stimulus }),
    responseSchema: FIT_SCHEMA,
    signal,
    stageId: FIT_STAGE_ID,
    stageLabel: "Reading the chosen text against the request",
    progressPhase: "plan",
    // One per chosen text, side by side; a read that fails keeps the text.
    bestEffort: true,
    concurrent: true,
  });
  const verdict = readFit(result?.parsed);
  // The caller of this read is not the one that counts a job's tokens, so
  // what the read cost travels with its verdict and is counted with the
  // bank's own pick.
  return result?.usage ? { ...verdict, aiUsage: { provider: result.provider || providerForModel(model), usage: result.usage } } : verdict;
}

module.exports = { FIT_PROBLEMS, FIT_SCHEMA, FIT_STAGE_ID, FIT_SYSTEM_PROMPT, fitMessage, readFit, readStimulusFit };

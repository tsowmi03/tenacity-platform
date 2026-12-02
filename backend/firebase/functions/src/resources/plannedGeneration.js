"use strict";

const { controlError, requestedQuestionCount, MAX_QUESTIONS } = require("./durableStages");
const { buildResponseSchema } = require("./responseSchema");
const { buildSystemPrompt } = require("./promptBuilder");
const { canKeepDraftAfterReview, requestedMinutes, sourceScope, timingFits, validatePlannedCoverage, verifyPlannedContent } = require("./contentVerification");
const { resourceEvent, resourceStage } = require("./resourceLog");
const { noteProgress } = require("./progressModel");
const { referencedTextNumbers } = require("./stimulusIntegrity");
const obj = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const str = { type: "string" };
const int = { type: "integer" };
const list = (items) => ({ type: "array", items });
const PLAN_SCHEMA = obj({
  title: str, timeAllowed: str, clarification: str, clarificationOptions: list(str),
  requestedTotal: int, requestedTotalEvidence: str,
  topics: list(obj({ name: str, evidence: str })),
  questions: list(obj({ number: int, topic: str, section: str, difficulty: str, marks: int, focus: str, sourceIds: list(str), estimatedMinutes: { type: "number" } })),
});

// RES-90. A plan's `section` becomes a printed heading. The planner sometimes
// wrote a description of each question there ("A, Three multiple-choice parts,
// labelled (a), (c)"), so every question became its own section and the paper
// printed planning notes as headings. A name that reads like a description is
// cut back to its section letter, and questions sharing a letter share one
// heading. A real name ("Section B: Writing", "Reading") is kept.
const PLANNING_WORDS = /\blabell?ed\b|\bparts?\b|multiple[- ]choice|\bquestions?\b|\bmarks?\b|\(\s*[a-z]\s*\)|\bextended\b|\bshort[- ]answer\b/i;
function sectionTitle(raw) {
  const text = String(raw ?? "").replace(/\s+/g, " ").trim();
  const lettered = text.match(/^(?:section\s+)?([A-Z])(?=$|[\s,:.\-–—])[\s,:.\-–—]*(.*)$/i);
  if (lettered) {
    const letter = lettered[1].toUpperCase();
    const rest = lettered[2].trim();
    if (!rest || PLANNING_WORDS.test(rest) || rest.length > 40) return `Section ${letter}`;
    return `Section ${letter}: ${rest}`;
  }
  return text;
}

function perTopicCount(prompt = "") {
  const match = String(prompt).match(/\b(\d+)\s+(?:[a-z]+[ -]){0,3}(?:questions?|problems?)\s+(?:per|for each|in each|for every)\s+(?:remaining\s+)?(?:topics?|chapters?|sections?)\b/i);
  return match ? Number(match[1]) : null;
}

const CLARIFICATION_FALLBACK = "Clarify the requested topics or attach the relevant contents pages, then submit again.";

// The planner's own reason for stopping, shown to the tutor so they know what to
// change (for example, a prompt that belongs to a different subject).
function clarificationMessage(text) {
  const reason = String(text || "").replace(/\s+/g, " ").trim();
  if (reason.length < 12) return CLARIFICATION_FALLBACK;
  const clamped = reason.length > 300 ? `${reason.slice(0, 300).trim()}…` : reason;
  return `${clamped}${/[.!?…]$/.test(clamped) ? "" : "."}`;
}

const MAX_CLARIFICATION_OPTIONS = 8;
const MAX_CLARIFICATION_OPTION_LENGTH = 80;

// The topics offered as tick boxes on the "Needs your input" card. Model output,
// so it is trimmed, de-duplicated and bounded before it reaches the job.
function clarificationOptions(options) {
  const seen = new Set();
  return (Array.isArray(options) ? options : [])
    .filter((option) => typeof option === "string")
    .map((option) => option.replace(/\s+/g, " ").trim())
    .filter((option) => {
      const key = option.toLowerCase();
      if (!option || option.length > MAX_CLARIFICATION_OPTION_LENGTH || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_CLARIFICATION_OPTIONS);
}

function statedTotal(plan) {
  return Number.isInteger(plan?.requestedTotal) && plan.requestedTotal > 0 ? plan.requestedTotal : null;
}

/**
 * RES-129. Faults in a plan that have one obvious fix are fixed, in place,
 * instead of sending the whole plan back to the model: questions numbered out
 * of order, a missing section name, marks outside 1 to 30, a section split in
 * two, a repeated topic. Each of these used to cost an attempt, and three
 * failed attempts failed the resource. Returns what was changed, for the log.
 */
function tidyPlan(plan, job = {}) {
  const fixes = [];
  if (!plan || typeof plan !== "object" || !Array.isArray(plan.topics) || !Array.isArray(plan.questions)) return fixes;

  if (typeof plan.title !== "string" || !plan.title.trim()) {
    const type = String(job.resourceType || "resource").replace(/-/g, " ");
    plan.title = [job.year != null ? `Year ${job.year}` : "", job.subject ? String(job.subject).replace(/^./, (c) => c.toUpperCase()) : "", type].filter(Boolean).join(" ");
    fixes.push("title_added");
  }

  const seen = new Set();
  const topics = plan.topics.filter((topic) => {
    const name = typeof topic?.name === "string" ? topic.name.trim() : "";
    if (!name || seen.has(name)) return false;
    seen.add(name);
    return true;
  });
  // An empty list is left for validation to refuse: there is nothing to keep.
  if (topics.length && topics.length !== plan.topics.length) {
    plan.topics = topics;
    fixes.push("topics_deduplicated");
  }

  const questions = plan.questions.filter((q) => q && typeof q === "object");
  if (!questions.length) return fixes;
  if (questions.length !== plan.questions.length) fixes.push("empty_questions_removed");

  let lastSection = null;
  for (const q of questions) {
    if (!q.section) {
      q.section = lastSection || "Questions";
      fixes.push("section_added");
    }
    lastSection = q.section;
    const marks = Math.round(Number(q.marks));
    const clamped = Number.isFinite(marks) ? Math.min(30, Math.max(1, marks)) : 1;
    if (q.marks !== clamped) {
      q.marks = clamped;
      fixes.push("marks_clamped");
    }
  }

  // A section's questions sit together, in the order the sections first appear.
  const order = [];
  for (const q of questions) if (!order.includes(sectionTitle(q.section))) order.push(sectionTitle(q.section));
  const grouped = order.flatMap((name) => questions.filter((q) => sectionTitle(q.section) === name));
  if (grouped.some((q, i) => q !== questions[i])) fixes.push("sections_regrouped");
  if (grouped.some((q, i) => q.number !== i + 1)) fixes.push("questions_renumbered");
  grouped.forEach((q, i) => { q.number = i + 1; });
  plan.questions = grouped;

  // A paper with no sitting time and no per-question estimates still needs one:
  // a mark a minute and a half is the usual allowance.
  if (job.resourceType === "practice-paper" && !plannedTimeAllowed(plan)) {
    const marks = grouped.reduce((sum, q) => sum + q.marks, 0);
    plan.timeAllowed = `${Math.max(10, Math.ceil((marks * 1.5) / 5) * 5)} minutes`;
    fixes.push("time_allowed_derived");
  }
  return [...new Set(fixes)];
}

function validatePlan(result, job, _userMessage, scope = { eligible: [], excluded: [], minutes: null }, { finalAttempt = false } = {}) {
  const plan = result?.parsed;
  if (plan?.clarification === "SIZE_LIMIT") throw controlError("RESOURCE_SIZE_LIMIT", `The resolved request exceeds ${MAX_QUESTIONS} questions. Split it into smaller resources.`);
  if (plan?.clarification) throw Object.assign(controlError("RESOURCE_SCOPE_CLARIFICATION", clarificationMessage(plan.clarification)), { clarificationOptions: clarificationOptions(plan.clarificationOptions) });
  // Each check has its own reason (RES-70). The reason is logged and also sent
  // back to the model as correction guidance, so a catch-all code left every
  // retry guessing at what to fix.
  const invalid = (reason) => { throw Object.assign(controlError("RESOURCE_PLAN_INVALID", "The generation plan did not match the requested scope. Check the topics and requested size, then retry."), { reason }); };
  const tidied = tidyPlan(plan, job);
  if (tidied.length) resourceEvent(job, "plan.tidied", { stageId: "plan.v2", fixes: tidied.join(",") });
  if (!plan || typeof plan.title !== "string") invalid("plan_title_missing");
  if (!Array.isArray(plan.topics) || !plan.topics.length) invalid("plan_topics_empty");
  if (!Array.isArray(plan.questions) || !plan.questions.length) invalid("plan_questions_empty");
  if (plan.questions.length > MAX_QUESTIONS) throw controlError("RESOURCE_SIZE_LIMIT", `The resolved request exceeds ${MAX_QUESTIONS} questions. Split it into smaller resources.`);
  if (plan.topics.some((t) => !t || typeof t.name !== "string" || !t.name.trim())) invalid("topic_name_missing");
  if (new Set(plan.topics.map((t) => t.name)).size !== plan.topics.length) invalid("topic_names_duplicated");
  if (plan.questions.some((q, i) => !q || q.number !== i + 1)) invalid("questions_not_numbered_1_to_n");
  // Topic evidence and question-topic labels are not checked here: an
  // unmatched quote is only logged and a stray label is reassigned
  // (reconcilePlanTopics), so neither can fail the resource.
  const reconciled = reconcilePlanTopics(plan).plan;
  const names = reconciled.topics.map((t) => t.name);
  if (plan.questions.some((q) => !q.section)) invalid("question_section_missing");
  if (plan.questions.some((q) => !Number.isInteger(q.marks) || q.marks < 1 || q.marks > 30)) invalid("question_marks_outside_1_to_30");
  const each = perTopicCount(job.customPrompt);
  // RES-129. A count that still disagrees on the last attempt no longer fails
  // the resource. The plan is kept, the difference is recorded on the plan (so
  // a saved plan is read the same way next time) and the tutor is warned.
  const countMismatch = (reason, stated) => {
    if (plan.countAccepted) return;
    if (!finalAttempt) invalid(reason);
    plan.countAccepted = { planned: plan.questions.length, stated: stated ?? null, ...(each ? { perTopic: each } : {}) };
    if (statedTotal(plan)) plan.requestedTotal = plan.questions.length;
    resourceEvent(job, "plan.count_accepted", { stageId: "plan.v2", questionCount: plan.questions.length, requestedTotal: stated ?? null, recoveryDecision: "accept_plan" }, "warn");
  };
  if (each && scope.eligible.length) {
    if (plan.questions.some((q) => q.sourceIds?.length !== 1) || scope.eligible.some((topic) => plan.questions.filter((q) => q.sourceIds?.includes(topic.id)).length !== each)) countMismatch("per_topic_count_mismatch");
  } else if (each && names.some((topic) => reconciled.questions.filter((q) => q.topic === topic).length !== each)) countMismatch("per_topic_count_mismatch");
  // The planner reads the request and states the total it found, with the
  // words it came from. Holding the plan to the model's own reading catches a
  // plan that drifts from it. A regex used to supply the total and picked the
  // largest "N ... questions" phrase: "3 Easy, 3 Medium and 2 Hard questions
  // per topic ... 10 multiple-choice and 6 short-answer questions" became
  // exactly 6, and every 48-question plan was rejected.
  const stated = statedTotal(plan);
  if (!each && stated && plan.questions.length !== stated) {
    countMismatch(`question_count_not_stated_total: the plan has ${plan.questions.length} questions but requestedTotal is ${stated}; plan exactly requestedTotal questions, or correct requestedTotal if it misreads the request`, stated);
  }
  // Coded scope is checked through sourceIds; a multipart question may test several topics.
  // Coverage shortfalls are reported as review notes, never a late fatal error.
  const sections = plan.questions.map((q) => sectionTitle(q.section)).filter((name, i, all) => i === 0 || all[i - 1] !== name);
  if (new Set(sections).size !== sections.length) invalid("section_questions_not_consecutive");
  // A paper needs a sitting time, but a tutor often gives none ("short answer
  // questions on a poem"). Rejecting an empty one failed every attempt of such
  // a request; plannedTimeAllowed derives one from the question estimates.
  if (job.resourceType === "practice-paper" && !plannedTimeAllowed(plan)) invalid("time_allowed_missing");
  // RES-140. A booklet sized by its work must hold about that much. A plan
  // that is still off on the last attempt is kept, and the review reports the
  // difference to the tutor.
  const wanted = isBooklet(job) ? bookletMinutes(plan) : null;
  if (wanted && !plan.workAccepted) {
    const minutes = plan.questions.reduce((n, q) => n + (Number(q.estimatedMinutes) > 0 ? Number(q.estimatedMinutes) : 0), 0);
    if (!timingFits(minutes, wanted)) {
      if (!finalAttempt) invalid(`booklet_work_not_requested_total: the planned questions add up to ${Math.round(minutes)} minutes of work but timeAllowed is ${wanted} minutes; plan questions whose estimatedMinutes sum to 90-100% of timeAllowed, or correct timeAllowed if it misreads the request`);
      // Recorded on the plan, so a saved plan is read the same way next time.
      plan.workAccepted = { planned: Math.round(minutes), requested: wanted };
      resourceEvent(job, "plan.work_accepted", { stageId: "plan.v2", estimatedMinutes: Math.round(minutes), requestedMinutes: wanted, recoveryDecision: "accept_plan" }, "warn");
    }
  }
  validatePlannedCoverage(plan, scope);
}

// Each planned topic quotes the words in the request or uploads that put it in
// scope. A quote that cannot be found used to fail the plan, and three failures
// failed the resource: the model routinely retypes a PDF's curly apostrophes and
// dashes as plain ones, so a correct quote of "Pythagoras’ theorem" never
// matched. The other safeguards (clarification for an unknown contents list,
// sourceIds against coded references, the content review) already stop an
// invented syllabus, so an unmatched quote is now a review note for the tutor.
function normaliseQuote(text) {
  return String(text || "")
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC\u02B9\u0060\u00B4]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, "\"")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// RES-95. The planner often strings several quotes together ("Section A: …"
// "Title: …"), which never matched as one phrase and put this warning on every
// English paper. Any quoted piece found in the source counts.
function evidenceFragments(evidence) {
  const text = normaliseQuote(evidence);
  const quoted = [...text.matchAll(/"([^"]{4,})"/g)].map((m) => m[1].trim());
  return quoted.length ? quoted : text ? [text] : [];
}

function unmatchedEvidenceTopics(plan, sourceText) {
  const haystack = normaliseQuote(sourceText);
  return (plan?.topics || [])
    .filter((t) => !evidenceFragments(t?.evidence).some((quote) => haystack.includes(quote)))
    .map((t) => t.name);
}

const topicWords = (text) => new Set(normaliseQuote(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["and", "the", "for", "with", "chapter", "unit", "topic"].includes(w)));

// The planned topic a question label most likely means, or null when it shares
// nothing with any of them.
function closestTopic(label, names) {
  if (names.includes(label)) return label;
  const wanted = normaliseQuote(label);
  if (!wanted) return names[0] || null;
  const same = names.find((name) => normaliseQuote(name) === wanted);
  if (same) return same;
  // The most specific overlap wins: "Non-linear equations and graphs" is
  // "Non-linear equations", not the "Linear equations" it also contains.
  const within = names.filter((name) => wanted.includes(normaliseQuote(name)))
    .sort((a, b) => normaliseQuote(b).length - normaliseQuote(a).length);
  if (within.length) return within[0];
  const around = names.filter((name) => normaliseQuote(name).includes(wanted))
    .sort((a, b) => normaliseQuote(a).length - normaliseQuote(b).length);
  if (around.length) return around[0];
  const words = topicWords(label);
  let best = null;
  let bestScore = 0;
  for (const name of names) {
    const score = [...topicWords(name)].filter((w) => words.has(w)).length;
    if (score > bestScore) { best = name; bestScore = score; }
  }
  return best;
}

// A question labelled with a topic the plan never listed used to fail the plan.
// It is reassigned to the closest planned topic, or, sharing no words with any,
// added as a topic of its own (which then carries an evidence warning).
function reconcilePlanTopics(plan) {
  const topics = [...plan.topics];
  const reassigned = [];
  const added = [];
  const questions = plan.questions.map((q) => {
    const names = topics.map((t) => t.name);
    if (names.includes(q?.topic)) return q;
    const match = closestTopic(q?.topic, names);
    if (match) { reassigned.push({ number: q?.number, from: q?.topic ?? null, to: match }); return { ...q, topic: match }; }
    const name = String(q.topic).trim();
    topics.push({ name, evidence: "" });
    added.push(name);
    return { ...q, topic: name };
  });
  return { plan: { ...plan, topics, questions }, reassigned, added };
}

// The plan's sitting time, or one derived from its per-question estimates
// (rounded up to five minutes) when the tutor named none.
function plannedTimeAllowed(plan) {
  if (typeof plan?.timeAllowed === "string" && plan.timeAllowed.trim()) return plan.timeAllowed.trim();
  const minutes = (plan?.questions || []).reduce((sum, q) => sum + (Number(q?.estimatedMinutes) > 0 ? Number(q.estimatedMinutes) : 0), 0);
  return minutes > 0 ? `${Math.max(5, Math.ceil(minutes / 5) * 5)} minutes` : "";
}

// Papers and mixed reviews hold their questions in sections; a worksheet holds
// one flat list.
const SECTIONED_TYPES = ["practice-paper", "mixed-review"];
function questionRows(parsed, type) {
  return SECTIONED_TYPES.includes(type) ? (parsed?.sections || []).flatMap((s) => s.questions || []) : parsed?.questions;
}

// RES-140. A mixed review is a booklet of revision work, not a sitting. A
// tutor sizes one by the work it should hold ("8 hours worth", "30 minutes a
// day for two weeks"), and the planner works out that total itself: the first
// time phrase in such a request is often a daily rate, not the whole.
const isBooklet = (job) => job?.resourceType === "mixed-review";
const BOOKLET_PLAN_RULES = `
This resource is a mixed review: a booklet of revision questions grouped by topic. These rules replace the sitting-time rules above. Make each section one topic group and use the topic's plain name as its section (e.g. "Algebra" or "Trigonometry"), with the questions inside each group getting progressively harder. When the request gives no size, plan 3-5 topic groups of 4-6 questions each. When the tutor says how much work the booklet should hold (for example "8 hours worth", or "30 minutes a day for two weeks"), work out the total working time across the whole booklet and set timeAllowed to that total in minutes, e.g. "480 minutes"; then plan enough questions, spread fairly across the topics, that their estimatedMinutes sum to 90-100% of it. Prefer multi-part questions for a long booklet so the question count stays at or under ${MAX_QUESTIONS}. When the request states no amount of work, set timeAllowed to "". The working time is a total across many sessions, never one sitting: do not shorten the booklet to fit a sitting.`;

function bookletMinutes(plan) {
  return requestedMinutes(typeof plan?.timeAllowed === "string" ? plan.timeAllowed : "");
}

// RES-96. "Read the prose extract below and answer Questions 1 to 5" was
// wrong as soon as Question 6 also used the extract, and a range in a stem
// goes stale whenever a batch or a revision changes the numbering. Each
// question names the text it uses instead.
const QUESTION_RANGE = /\bquestions\s+\d+\s*(?:to|-|–|through)\s*\d+\b/i;

const isTextEntry = (entry) => entry && typeof entry === "object" && entry.kind !== "image";
const sameText = (a, b) => {
  const norm = (v) => String(v ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  return (norm(a.title) && norm(a.title) === norm(b.title)) || (norm(a.body) && norm(a.body) === norm(b.body));
};
// The texts a batch adds to the booklet: those in its "stimulus" that are not
// already there (a batch that repeats the whole booklet adds only the rest).
function newStimulusTexts(parsed, existing = []) {
  return (Array.isArray(parsed?.stimulus) ? parsed.stimulus : [])
    .filter(isTextEntry)
    .filter((entry) => !existing.some((have) => sameText(have, entry)));
}

function questionTextReferences(rows) {
  const strings = [];
  for (const q of rows) {
    strings.push(q.stem);
    for (const part of q.parts || []) strings.push(part?.stem);
  }
  return referencedTextNumbers(strings.filter((v) => typeof v === "string"));
}

// A stem whose paragraphs before the last run to a passage's length. A task's
// own instructions are a sentence or two; a pasted extract or speech is
// hundreds of words over several paragraphs.
const PASTED_PASSAGE_WORDS = 220;
function stemHoldsPassage(question) {
  const paragraphs = String(question?.stem || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length < 3) return false;
  const words = paragraphs.slice(0, -1).join(" ").split(/\s+/).filter(Boolean).length;
  return words >= PASTED_PASSAGE_WORDS;
}

const TEXT_WORDS_GRACE = 1.25;

// RES-117. Diagram questions may share a stem ("Find x. Give a reason.") and
// differ only in what their diagrams show, so a question is identified by its
// stem with its diagram briefs and those of its parts (Codex review on #381).
function questionIdentity(q) {
  const brief = (node) => (typeof node?.diagramBrief === "string" ? node.diagramBrief.trim() : "");
  const briefs = [brief(q), ...(Array.isArray(q?.parts) ? q.parts.map(brief) : [])].filter(Boolean);
  const stem = String(q?.stem || "");
  return briefs.length ? `${stem} [diagram: ${briefs.join(" / ")}]` : stem;
}
const normalIdentity = (value) => String(value).toLowerCase().replace(/\s+/g, " ").trim();

function validateQuestions(result, specs, type, prior = [], { english = false, existingTexts = null, maxTextWords = null, sourcedCount = 0 } = {}) {
  const rows = questionRows(result?.parsed, type);
  if (!Array.isArray(rows) || rows.length !== specs.length || rows.some((q, i) =>
    !q || q.number !== specs[i].number || q.marks !== specs[i].marks || (q.parts?.length && q.parts.reduce((n, p) => n + (Number(p.marks) || 0), 0) !== q.marks) || typeof q.stem !== "string" || !q.stem.trim())) {
    throw controlError("RESOURCE_BATCH_INVALID", "A question batch did not match its saved plan. Retry this stage.");
  }
  const stems = [...prior, ...rows.map(questionIdentity)].map(normalIdentity);
  if (new Set(stems).size !== stems.length) throw controlError("RESOURCE_BATCH_INVALID", "Repeated questions were detected in a question batch. Retry this stage.");
  checkStimulusUse(result?.parsed, rows, { english, existingTexts, maxTextWords, sourcedCount });
}

// The rules on how questions use the stimulus booklet, shared by question
// batches and repairs.
function checkStimulusUse(parsed, rows, { english = false, existingTexts = null, maxTextWords = null, sourcedCount = 0 } = {}) {
  // RES-89. A text the generator writes itself keeps to the reading budget.
  // Sourced texts were already cut to it when fetched.
  if (existingTexts && maxTextWords) {
    const added = newStimulusTexts(parsed, existingTexts).slice(existingTexts.length ? 0 : sourcedCount);
    const long = added.filter((entry) => String(entry.body || "").split(/\s+/).filter(Boolean).length > maxTextWords * TEXT_WORDS_GRACE);
    if (long.length) {
      throw Object.assign(controlError("RESOURCE_BATCH_INVALID", "A reading text was too long for the sitting. Retry this stage."), {
        reason: `stimulus_too_long: "${String(long[0].title || "a text").slice(0, 60)}" is over the limit; keep each text you write to at most ${maxTextWords} words`,
      });
    }
  }
  // RES-96. A question may only name a text the booklet has. The first batch
  // wrote the booklet from its own questions alone, so the speech that Q6-Q8
  // were about was never written and their model answers said so. A batch
  // that needs a text the booklet lacks now adds it (see stimulusNote).
  if (existingTexts) {
    const available = existingTexts.length + newStimulusTexts(parsed, existingTexts).length;
    const missing = rows.filter((q) => [...questionTextReferences([q])].some((n) => n > available));
    if (missing.length) {
      throw Object.assign(controlError("RESOURCE_BATCH_INVALID", "A question named a text that is not in the stimulus booklet. Retry this stage."), {
        reason: `question_text_missing: Q${missing.map((q) => q.number).join(", Q")} named a text beyond Text ${available}, but the booklet has ${available} text(s); write that text into "stimulus" (numbered after the existing ones) or use a text the booklet has`,
      });
    }
    // RES-99. With a stimulus booklet available, a passage pasted into a
    // question (the 7 Nov paper's prose and speech sat inside Q1 and Q7) is
    // sent back to be written into the booklet instead.
    const pasted = rows.filter(stemHoldsPassage);
    if (pasted.length) {
      throw Object.assign(controlError("RESOURCE_BATCH_INVALID", "A question contained a reading passage. Retry this stage."), {
        reason: `passage_in_question: Q${pasted.map((q) => q.number).join(", Q")} contained a reading passage; put the passage in "stimulus" as its own text and refer to it by its label in the question`,
      });
    }
  }
  if (english) {
    const ranged = rows.filter((q) => QUESTION_RANGE.test(q.stem));
    if (ranged.length) {
      throw Object.assign(controlError("RESOURCE_BATCH_INVALID", "A question named a range of questions. Retry this stage."), {
        reason: `question_range_lead_in: Q${ranged.map((q) => q.number).join(", Q")} named a range of questions ("answer Questions 1 to 5"); name the text the question uses ("In Text 1, ...") and nothing about other questions`,
      });
    }
  }
}

// RES-91. An answer that says the text it needs is missing ("Cannot determine
// from the supplied material: Text 2 is missing") was delivered as the answer.
// The text was in the paper; the answer stage had not been shown it. Reject
// such a row so the stage retries with the reason, instead of shipping it.
// Only a claim that a text ITSELF is absent counts. "The narrator's age cannot
// be determined from the text" is a correct answer about a detail the passage
// leaves out, and must pass.
// RES-96 widened it to the wordings that still got through: "The prose extract
// about Amira and Toby has not been supplied", "Image 1 has not been supplied".
// A few words may sit between the noun and the verb, and "has not been" counts
// as well as "has been not".
const MISSING_CONTEXT = /\b(?:text|passage|extract|stimulus|source|image|poem|speech|article)\b(?:\s+[^\s.;:]+){0,6}?\s+(?:is|was|were|are|has|have)\s+(?:been\s+)?(?:missing|not\s+(?:been\s+)?(?:provided|supplied|included|given|shown|available))(?=\s*(?:[.;:,)"]|$|from\b|here\b|in the (?:supplied|provided)|so\b|and\b))/i;
// And the one that answered Q6-Q8 of the 8 Nov replay: "The speech's exact
// opening is needed to identify the addressee…" in place of an answer.
const NEEDS_CONTEXT = /\b(?:text|passage|extract|stimulus|source|image|poem|speech|article)\b(?:['’]s)?[^.;]{0,40}?\b(?:is|are)\s+(?:needed|required)\s+to\s+(?:identify|quote|answer|provide|explain|write|analyse|analyze|complete)\b/i;
function answerClaimsMissingContext(row) {
  const text = JSON.stringify(row ?? "");
  return MISSING_CONTEXT.test(text) || NEEDS_CONTEXT.test(text);
}

const MAX_CONTENT_REPAIRS = 2;

// A repair returns only the questions it changed, each still numbered as in
// the paper, never worth more than before, with a matching answer for each.
function validateRepair(result, rows, job, answerKey, rules) {
  const changed = result?.parsed?.questions;
  const originals = new Map(rows.map((q) => [q.number, q]));
  const invalid = (reason) => { throw Object.assign(controlError("RESOURCE_BATCH_INVALID", "A repair did not match the paper. Retry this stage."), { reason }); };
  if (!Array.isArray(changed) || !changed.length) invalid("repair_changed_nothing: return the questions you changed");
  if (new Set(changed.map((q) => q?.number)).size !== changed.length) invalid("repair_repeated_question");
  for (const q of changed) {
    const original = originals.get(q?.number);
    if (!original) invalid(`repair_unknown_question: there is no question ${q?.number}`);
    if (typeof q.stem !== "string" || !q.stem.trim()) invalid(`repair_empty_question: Q${q.number}`);
    if (!Number.isInteger(q.marks) || q.marks < 1 || q.marks > original.marks) invalid(`repair_marks: Q${q.number} must be worth between 1 and ${original.marks} marks`);
    if (q.parts?.length && q.parts.reduce((n, p) => n + (Number(p.marks) || 0), 0) !== q.marks) invalid(`repair_part_marks: Q${q.number}'s parts must add up to its marks`);
  }
  checkStimulusUse({}, changed, rules);
  if (job.answerMode !== "none") validateAnswers(result, changed, answerKey);
}

function validateAnswers(result, questions, answerKey) {
  const rows = result?.parsed?.[answerKey];
  const expected = questions.flatMap((q) => q.parts?.length
    ? q.parts.map((p) => `${q.number}:${String(p.label).replace(/[()]/g, "")}`) : [`${q.number}:`]);
  const keys = (Array.isArray(rows) ? rows : []).map((a) => `${a?.questionNumber}:${String(a?.partLabel || "").replace(/[()]/g, "")}`);
  if (!Array.isArray(rows) || keys.length !== expected.length || new Set(keys).size !== keys.length ||
      expected.some((key) => !keys.includes(key))) {
    throw controlError("RESOURCE_BATCH_INVALID", "A solution batch is missing answers or contains incorrect question references. Retry this stage.");
  }
  const blind = rows.filter(answerClaimsMissingContext);
  if (blind.length) {
    throw Object.assign(controlError("RESOURCE_BATCH_INVALID", "A solution said a text was missing. Retry this stage."), {
      reason: `answer_claims_text_missing: Q${blind.map((a) => `${a.questionNumber}${a.partLabel ? `(${String(a.partLabel).replace(/[()]/g, "")})` : ""}`).join(", Q")} said a text was missing, but every text is in FINAL STIMULUS; answer from it`,
    });
  }
}

// RES-129. Shown when a plan was kept although its question count did not
// match the request.
function planCountWarning({ planned, stated, perTopic }) {
  const asked = perTopic ? `${perTopic} questions for each topic` : stated ? `${stated} questions` : "a different number of questions";
  return { code: "RESOURCE_PLAN_COUNT_WARNING", message: `This resource has ${planned} questions, but the request read as ${asked}. Check the count before you print, or use Revise to add or remove questions.` };
}

function usesPlannedGeneration(job) {
  const count = requestedQuestionCount(job.customPrompt);
  // RES-140. A mixed review is always planned: written in one call, a long one
  // ("8 hours worth of holiday work") ran out the stage timer on every attempt.
  return job.generationVersion === 1 && ["worksheet", "practice-paper", "mixed-review"].includes(job.resourceType) &&
    (job.resourceType !== "worksheet" || perTopicCount(job.customPrompt) || !count || count > 15);
}

async function generatePlannedResource({ job, request, callAi, hasStimulus = false, stimulusImages = [], referenceText = "", maxTextWords = null, sourcedCount = 0 }) {
  const each = perTopicCount(job.customPrompt);
  if (each > MAX_QUESTIONS) throw controlError("RESOURCE_SIZE_LIMIT", "Request fewer questions per topic.");
  const scope = sourceScope(job, referenceText);
  const booklet = isBooklet(job);
  // The planner reads a booklet's total work from the request; the minutes are
  // filled in from its plan below.
  if (booklet) Object.assign(scope, { booklet: true, minutes: null });
  if (each && scope.eligible.length * each > MAX_QUESTIONS) throw controlError("RESOURCE_SIZE_LIMIT", `The resolved request needs ${scope.eligible.length * each} questions, above the ${MAX_QUESTIONS}-question limit. Split it by topic or chapter.`);
  const planMessage = `${request.userMessage}\n\nSELECTED SETTINGS: subject ${job.subject || "unspecified"}, Year ${job.year ?? "unspecified"}, ${job.resourceType}.\n\nREFERENCE-DERIVED SCOPE (use representative chapter coverage for papers unless every subsection is explicitly requested; honour exclusions): ${JSON.stringify(scope)}`;
  const validateStageResult = (result, options) => validatePlan(result, job, planMessage, scope, options);
  const { parsed: modelPlan } = await callAi({ ...request,
    // The contract covers the saved stage's meaning. Update its version when
    // changing instructions in a way that makes old results unsuitable.
    checkpointContract: { version: 1, inputs: [request.userMessage, job.subject, job.year, job.resourceType, scope] },
    stageId: "plan.v2", stageLabel: "Planning topics, question counts and sections",
    maxTokens: 16000, responseSchema: PLAN_SCHEMA, validateStageResult,
    userMessage: planMessage,
    systemPrompt: `Plan an educational resource; do not write questions or solutions. Return the supplied JSON schema.
Resolve the tutor's exact scope and exclusions using the supplied references. Topics must each quote exact evidence from the user's message or references. A textbook title alone does not establish its chapter contents. A broad subject area or syllabus topic does establish the scope: when the tutor names one (for example non-linear relationships, measurement, probability or persuasive writing), expand it into the subtopics normally taught at the selected year under the NSW syllabus, and give the tutor's own words, copied character for character, as the evidence for each subtopic. Return a non-empty clarification and empty topics/questions only when no topic can be identified, the request depends on a textbook or document whose contents were not supplied, a term cannot be interpreted, or the exclusions cannot be established; never invent a textbook's contents list. With a clarification about missing or unclear topics, set clarificationOptions to 3–6 short topic names the tutor could choose from for the selected subject and year; otherwise leave clarificationOptions empty. If the request clearly belongs to a different subject than the selected subject (for example, an English reading or writing paper with maths selected), return a clarification and empty topics/questions. Write any clarification other than "SIZE_LIMIT" as one or two plain sentences addressed to the tutor that name exactly what is unclear or mismatched and what to change, e.g. "The prompt describes an English paper, but the subject is set to Maths. Change the subject to English or rewrite the prompt for maths."
For "N per topic", allocate exactly N questions to EACH eligible topic. Otherwise set requestedTotal to the number of questions the whole resource must contain, read from the whole request: add up counts given per section, per difficulty, per topic or per question type, and include any extra section the request asks for (such as a final mock exam). "About N" counts as N. Set requestedTotalEvidence to the request's own words the total comes from. When the request gives no count, set requestedTotal to 0 and requestedTotalEvidence to "" and choose a sensible number. When requestedTotal is above 0, questions must contain exactly that many entries. For timed papers, allocate sections, progressively harder questions and marks that reasonably fit the sitting time. Use a reasonable number of main questions with labelled parts to combine related skills. topics may group by chapter; sourceIds track detailed coverage independently of the primary topic label. Aim for the sitting time with representative chapter coverage. If the coverage is ambitious, produce a usable plan and let the review flag the trade-off; do not return a clarification solely for workload or coverage concerns. Do not silently reduce scope to fit a limit: if the resolved total exceeds ${MAX_QUESTIONS}, set clarification to "SIZE_LIMIT" and leave questions empty. Use consecutive global numbers from 1; assign each a topic, section, difficulty and marks. Give each question a "focus": one short phrase naming the specific skill it tests and, for a question on a reading text or image, which text or part of it (e.g. "inference about the narrator's feelings, Text 1 opening" or "effect of the speech's rhetorical questions"). No two questions may share a focus, and questions on the same text should draw on different parts of it. section is the student-facing heading a question is printed under, shared by every question in that section, e.g. "Section A: Reading" or "Section B: Writing"; never describe the parts, type or labels of its questions there. Give every question sourceIds from the eligible reference inventory (multiple IDs allowed when the actual multipart question tests those skills), and a realistic positive estimatedMinutes. For chapter coverageMode, sample across every eligible chapter; do not force every subsection into a timed paper. For section coverageMode, aim to cover every requested ID. Balance chapter marks fairly. Do not merely attach IDs to questions that do not test them. A question's estimatedMinutes covers all of its work: reading it, rereading for evidence, planning, writing and checking; count the first reading of a stimulus text once, in the first question that uses it. Sum the question minutes to 75–100% of the requested sitting time; preserve the exact requested timeAllowed. Never return a clarification because a reading text the request needs has not been supplied: the writing stage supplies any such text. Without coded references use an empty sourceIds array. Supply title and timeAllowed (empty for untimed worksheets). For a paper whose request names no sitting time, choose a realistic one for the year level and question count. clarification must be empty when the scope is resolved.${booklet ? BOOKLET_PLAN_RULES : ""}`,
  });
  validateStageResult({ parsed: modelPlan });
  const { plan, reassigned, added } = reconcilePlanTopics(modelPlan);
  if (booklet) scope.minutes = bookletMinutes(plan);
  // The regex count is now only a hint. A difference from the planner's own
  // reading is logged for review and never fails the resource.
  const hintedTotal = requestedQuestionCount(job.customPrompt);
  if (!each && hintedTotal && hintedTotal !== plan.questions.length) {
    resourceEvent(job, "plan.count_hint_mismatch", { stageId: "plan.v2", hintedTotal, requestedTotal: statedTotal(plan), questionCount: plan.questions.length }, "warn");
  }
  if (job.resourceType === "practice-paper") plan.timeAllowed = plannedTimeAllowed(plan);
  noteProgress(job, { questionCount: plan.questions.length });
  resourceEvent(job, "plan.resolved", { stageId: "plan.v2", questionCount: plan.questions.length, requestedTotal: statedTotal(plan), generationVersion: 1,
    topicsReassigned: reassigned.length, topicsAdded: added.length, unmatchedEvidence: unmatchedEvidenceTopics(plan, planMessage).length });
  const contentOptions = { year: job.year, subject: job.subject, answerMode: "none", hasStimulus, stimulusImages };
  const answerKey = job.subject === "english" ? "markingGuide" : "answers";
  const fullSchema = buildResponseSchema(job.resourceType, { subject: job.subject, answerMode: job.answerMode, hasStimulus });
  const answerSchema = obj({ [answerKey]: fullSchema.properties[answerKey] });
  const contentSchema = buildResponseSchema(job.resourceType, contentOptions);
  const questionSchema = (SECTIONED_TYPES.includes(job.resourceType)
    ? contentSchema?.properties?.sections?.items?.properties?.questions
    : contentSchema?.properties?.questions)?.items;
  const chunks = [];
  const batchSize = job.answerMode === "worked" ? 5 : 10;

  // RES-91. The first question batch writes the stimulus booklet: the sourced
  // texts plus any the model wrote itself (a contemporary extract alongside a
  // sourced poem). Only the sourced ones are in the request, so the answer
  // stages and later question batches never saw the model's own texts: answers
  // to questions on Text 2 and Text 3 said the texts were missing. Every later
  // stage is now given the booklet exactly as the student will see it.
  let fixedStimulus = null;
  const english = job.subject === "english";
  // RES-96. Images are inserted after generation, so they are never in the
  // model's own stimulus. Without them here, the answer stage was told only an
  // image's caption and wrote "Image 1 has not been supplied" as the model
  // plan. Each image is described from its archive record instead.
  const imageNotes = (Array.isArray(stimulusImages) ? stimulusImages : []).map((image, i) => ({
    image: i + 1,
    label: `Image ${i + 1}`,
    title: image?.title || "",
    description: image?.description || "",
    task: image?.task || "",
  }));
  const stimulusNote = (forAnswers) => {
    const numbered = (fixedStimulus || []).map((entry, i) => ({ text: i + 1, ...entry }));
    if (!numbered.length && !imageNotes.length) return "";
    const images = imageNotes.length
      ? `\nIMAGES in the stimulus booklet (you cannot see them; this is each one's archive title and description). ${forAnswers ? "Write the model answer or plan from what the image shows as described here; never say the image is missing or was not supplied." : "Refer to each by its label."}\n${JSON.stringify(imageNotes)}`
      : "";
    if (!numbered.length) return `\n\nFINAL STIMULUS${images}`;
    return forAnswers
      ? `\n\nFINAL STIMULUS — every text in the student's stimulus booklet, numbered as the questions refer to them ("Text 1" is text 1). All of them are present: answer from these texts and quote them as evidence. Never say a text is missing.\n${JSON.stringify(numbered)}${images}`
      : `\n\nFINAL STIMULUS — the stimulus booklet is already written. Write these questions against these texts, referring to them by these numbers. Set "stimulus" to null in this response unless a question in this batch needs a reading text the booklet does not have: then put ONLY that new text in "stimulus" and refer to it as Text ${numbered.length + 1} (and so on). Never rewrite or repeat a text already in the booklet.\n${JSON.stringify(numbered)}${images}`;
  };
  // RES-96. The first batch writes the booklet for the whole paper, so it is
  // shown every planned question's section and focus, not just its own.
  const wholePaperNote = () => (!fixedStimulus && hasStimulus
    ? `\n\nWHOLE PAPER (for the stimulus booklet only): ${JSON.stringify(plan.questions.map((q) => ({ number: q.number, section: q.section, focus: q.focus || "" })))}\nThis response writes the stimulus booklet for the WHOLE paper: include every reading text that any question in the whole paper needs (for example the speech a later section analyses), in the order the paper uses them, not only the texts this batch's questions use.${maxTextWords ? ` Keep each text you write yourself to at most ${maxTextWords} words.` : ""}`
    : "");

  // Texts the booklet has before a batch, for the text-reference check; null
  // (no check) when the resource has no stimulus booklet.
  const textCheck = () => (english && hasStimulus ? (fixedStimulus || []).filter(isTextEntry) : null);
  const stimulusRules = () => ({ english, existingTexts: textCheck(), maxTextWords, sourcedCount });

  async function batch(specs, path) {
    const prior = chunks.flatMap((p) => questionRows(p, job.resourceType)).map(questionIdentity);
    let result;
    try {
      result = await callAi({ ...request, stageId: `questions.${path}`,
        checkpointContract: { version: 1, inputs: [request.userMessage, specs, prior, contentOptions, fixedStimulus, maxTextWords, sourcedCount,
          hasStimulus && !fixedStimulus ? plan.questions : null] },
        splitAllowed: specs.length > 1,
        stageLabel: `Writing questions ${specs[0].number}–${specs.at(-1).number} of ${plan.questions.length}`,
        maxTokens: 16000, systemPrompt: buildSystemPrompt(job.resourceType, contentOptions),
        responseSchema: buildResponseSchema(job.resourceType, contentOptions),
        validateStageResult: (r) => validateQuestions(r, specs, job.resourceType, prior, stimulusRules()),
        userMessage: `${request.userMessage}\n\nSAVED PLAN (overrides whole-resource counts for this response): ${JSON.stringify(specs)}\nGenerate ONLY these question numbers, topics, difficulty, sections and exact marks, each testing its planned focus. The section heading is printed separately, so never write it into a question's text. Preserve global numbering. Do not include solutions or marking guides in this response. Return the normal resource shape for this batch. ${prior.length ? `These questions are already written. Do not repeat their wording, their skill or the evidence (quotations, lines or details) they use: ${JSON.stringify(prior)}` : ""}${wholePaperNote()}${stimulusNote(false)}`,
      });
    } catch (err) {
      if (err?.code !== "RESOURCE_STAGE_SPLIT") throw err;
      const mid = Math.ceil(specs.length / 2);
      await batch(specs.slice(0, mid), `${path}.a`);
      await batch(specs.slice(mid), `${path}.b`);
      return;
    }
    validateQuestions(result, specs, job.resourceType, prior, stimulusRules());
    const part = result.parsed;
    // The first batch that writes a stimulus fixes the paper's booklet. A
    // later batch adds only texts it needs that the booklet lacks; assembly
    // uses the booklet built here.
    if (!fixedStimulus && hasStimulus && Array.isArray(part.stimulus) && part.stimulus.length) fixedStimulus = part.stimulus;
    else if (fixedStimulus && hasStimulus) {
      const added = newStimulusTexts(part, fixedStimulus);
      if (added.length) {
        fixedStimulus = [...fixedStimulus, ...added];
        resourceEvent(job, "stimulus.text_added", { stageId: `questions.${path}`, added: added.length });
      }
    }
    const questions = questionRows(part, job.resourceType);
    if (job.answerMode !== "none") {
      const answers = await solutionBatch(questions, path);
      part[answerKey] = answers;
    }
    chunks.push(part);
    noteProgress(job, { questionsWritten: specs.length });
  }

  async function solutionBatch(questions, path) {
    try {
      const result = await callAi({ ...request, stageId: `solutions.${path}`,
        checkpointContract: { version: 1, inputs: [request.userMessage, questions, job.answerMode, fixedStimulus, imageNotes] },
        splitAllowed: questions.length > 1,
        stageLabel: `Writing solutions for questions ${questions[0].number}–${questions.at(-1).number}`,
        maxTokens: 16000, responseSchema: answerSchema,
        validateStageResult: (r) => validateAnswers(r, questions, answerKey),
        userMessage: `${request.userMessage}\n\nWrite ONLY the ${answerKey} object for these SAVED questions. Do not rewrite or renumber questions. Include exactly one row per question, or one per labelled part for multipart questions. ${job.answerMode === "worked" ? "Give complete worked solutions/model responses." : "Give final answers/marking criteria only."}\n${JSON.stringify(questions)}${stimulusNote(true)}`,
      });
      validateAnswers(result, questions, answerKey);
      return result.parsed[answerKey];
    } catch (err) {
      if (err?.code !== "RESOURCE_STAGE_SPLIT") throw err;
      const mid = Math.ceil(questions.length / 2);
      return [...await solutionBatch(questions.slice(0, mid), `${path}.a`), ...await solutionBatch(questions.slice(mid), `${path}.b`)];
    }
  }

  for (let i = 0; i < plan.questions.length; i += batchSize) await batch(plan.questions.slice(i, i + batchSize), String(i / batchSize + 1));
  const assembled = await resourceStage(job, "assembly.validation", async () => {
    const rows = chunks.flatMap((p) => questionRows(p, job.resourceType));
    if (new Set(rows.map((q) => normalIdentity(questionIdentity(q)))).size !== rows.length) throw controlError("RESOURCE_BATCH_INVALID", "Repeated questions were detected. Review the scope and retry.");
    const parsed = { ...chunks[0], title: plan.title, totalMarks: plan.questions.reduce((n, q) => n + q.marks, 0),
      [answerKey]: chunks.flatMap((p) => p[answerKey] || []) };
    if (fixedStimulus) parsed.stimulus = fixedStimulus;
    if (job.resourceType === "practice-paper") {
      parsed.timeAllowed = scope.minutes ? `${scope.minutes} minutes` : plan.timeAllowed;
      parsed.topics = plan.topics.map((t) => t.name);
      parsed.sections = [...new Set(plan.questions.map((q) => sectionTitle(q.section)))].map((title) => ({ title,
        questions: rows.filter((q) => sectionTitle(plan.questions[q.number - 1].section) === title) }));
    } else if (booklet) {
      // One printed group per planned section, named after its topic.
      parsed.topics = plan.topics.map((t) => t.name);
      parsed.sections = [...new Set(plan.questions.map((q) => sectionTitle(q.section)))].map((topic) => ({ topic,
        questions: rows.filter((q) => sectionTitle(plan.questions[q.number - 1].section) === topic) }));
    } else {
      // The worksheet builder prints each section's heading once, above its
      // first question, from this field.
      parsed.questions = rows.map((q) => ({ ...q, section: sectionTitle(plan.questions[q.number - 1]?.section) }));
      parsed.topic = plan.topics.map((t) => t.name).join(", ");
    }
    validateQuestions({ parsed }, plan.questions, job.resourceType);
    if (job.answerMode !== "none") validateAnswers({ parsed }, rows, answerKey);
    return { parsed, raw: JSON.stringify(parsed) };
  });
  // RES-95. What the review finds and the generator can fix is fixed and
  // re-checked; only what is still wrong after that reaches the tutor.
  async function repairContent(attempt, { overrun, estimatedMinutes, requestedMinutes, minutesByQuestion, issues }) {
    const parsed = assembled.parsed;
    const rows = questionRows(parsed, job.resourceType);
    const tasks = [
      ...(overrun ? [`TIMING: this paper takes about ${Math.round(estimatedMinutes)} minutes but the sitting is ${requestedMinutes} minutes. Reduce the work by at least ${Math.ceil(estimatedMinutes - requestedMinutes)} minutes, spreading the cut across the longest questions rather than halving one: narrow what a task asks, remove a part, or lower its marks where the work shrinks. An extended task the tutor asked for must stay a substantial extended task. Each question must still test its planned focus.`] : []),
      ...issues.map((issue) => `Question${issue.questions.length > 1 ? "s" : ""} ${issue.questions.join(", ")}: ${issue.problem} Fix: ${issue.fix}`),
    ];
    const repairSchema = obj({ questions: list(questionSchema || { type: "object" }), ...(job.answerMode !== "none" ? { [answerKey]: answerSchema.properties[answerKey] } : {}) });
    const validate = (result) => validateRepair(result, rows, job, answerKey, stimulusRules());
    try {
      const result = await callAi({ ...request, optionalReview: true, stageId: `content.repair.${attempt}`,
        checkpointContract: { version: 1, inputs: [request.userMessage, tasks, rows, minutesByQuestion, parsed[answerKey], fixedStimulus, imageNotes] },
        stageLabel: "Repairing what the review found",
        maxTokens: 16000, responseSchema: repairSchema, validateStageResult: validate,
        userMessage: `${request.userMessage}\n\nA review of the finished resource found the problems below. Fix them by rewriting only the questions you must. Never raise a question's marks, never add to the paper's overall workload${scope.minutes ? ` (the sitting is ${scope.minutes} minutes)` : ""}, and never state a time allowance in a question. Do not change the stimulus texts or any other question, and keep each question's number. Return ONLY the questions you changed, in the normal question shape, in "questions"${job.answerMode !== "none" ? `, and "${answerKey}" with exactly one row for each changed question, or one per labelled part, rewritten to match it` : ""}.\n\nPROBLEMS:\n- ${tasks.join("\n- ")}\n\nTHE RESOURCE'S QUESTIONS, with estimated minutes:\n${JSON.stringify(rows.map((q) => ({ ...q, estimatedMinutes: minutesByQuestion[q.number] })))}\n\nTHEIR CURRENT ${answerKey}:\n${JSON.stringify(parsed[answerKey] || [])}${stimulusNote(true)}`,
      });
      validate(result);
      const changed = new Map(result.parsed.questions.map((q) => [q.number, q]));
      const merge = (q) => (changed.has(q.number) ? { ...q, ...changed.get(q.number) } : q);
      if (SECTIONED_TYPES.includes(job.resourceType)) parsed.sections = parsed.sections.map((section) => ({ ...section, questions: section.questions.map(merge) }));
      else parsed.questions = parsed.questions.map(merge);
      if (job.answerMode !== "none") {
        parsed[answerKey] = [...parsed[answerKey].filter((row) => !changed.has(Number(row.questionNumber))), ...result.parsed[answerKey]]
          .sort((a, b) => Number(a.questionNumber) - Number(b.questionNumber));
      }
      for (const spec of plan.questions) if (changed.has(spec.number)) spec.marks = changed.get(spec.number).marks;
      parsed.totalMarks = plan.questions.reduce((n, q) => n + q.marks, 0);
      resourceEvent(job, "content.repaired", { attempt, outcome: "applied", overrun, issueCount: issues.length, questionsChanged: changed.size, estimatedMinutes });
      return true;
    } catch (err) {
      if (!canKeepDraftAfterReview(err)) throw err;
      resourceEvent(job, "content.repaired", { attempt, outcome: "failed", overrun, issueCount: issues.length, errorCode: err?.code || "REPAIR_FAILED", estimatedMinutes }, "warn");
      return false;
    }
  }

  let review = await verifyPlannedContent({ job, request, callAi, plan, parsed: assembled.parsed, scope, images: imageNotes });
  // Once a task has been cut to fit the sitting the re-check must not ask for
  // it back: a Year 8 paper went 72 → 64 → 77 minutes, one repair undoing the
  // other.
  let trimmedForTime = false;
  for (let attempt = 1; attempt <= MAX_CONTENT_REPAIRS && review.repair; attempt += 1) {
    trimmedForTime = trimmedForTime || review.repair.overrun;
    if (!(await repairContent(attempt, review.repair))) break;
    review = await verifyPlannedContent({ job, request, callAi, plan, parsed: assembled.parsed, scope, images: imageNotes, attempt, trimmedForTime });
  }
  // The review measured the finished paper, so the plan's own estimate has
  // nothing to add.
  const planChecks = validatePlannedCoverage(plan, scope)
    .filter((w) => !(w.code === "RESOURCE_PLAN_TIMING_WARNING" && review.summary?.estimatedMinutes));
  if (plan.countAccepted) planChecks.push(planCountWarning(plan.countAccepted));
  return { ...assembled, raw: JSON.stringify(assembled.parsed), reviewStatus: review.status, contentReview: review.summary,
    warnings: [...planChecks, ...review.warnings] };
}

module.exports = { SECTIONED_TYPES, tidyPlan, planCountWarning, MAX_CONTENT_REPAIRS, questionIdentity, statedTotal, validateRepair, PLAN_SCHEMA, stemHoldsPassage, clarificationMessage, clarificationOptions, questionRows, sectionTitle, answerClaimsMissingContext, usesPlannedGeneration, generatePlannedResource, perTopicCount, plannedTimeAllowed, validatePlan, reconcilePlanTopics, unmatchedEvidenceTopics, validateQuestions, validateAnswers };

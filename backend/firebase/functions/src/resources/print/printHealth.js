"use strict";

// RES-128. A daily check that booklets still print correctly, run against the
// real converter, because the things that broke printing before were not in
// this repository: a converter image that lost its maths module (RES-118), a
// renderer that draws "¿" for an operator with no left side. A unit test
// cannot see either.
//
// Three parts:
//  1. A canary booklet of the notation that has gone wrong before is built
//     and printed through both paths, and its pages are scanned.
//  2. Booklets that passed the check are printed again from their saved
//     content. Every booklet the check once had to repair stays on this list,
//     so a fault that was fixed is tested every day from then on.
//  3. The last seven days of jobs are counted: held back, printed through
//     the fallback, repaired.
//
// The result is stored (resourcePrintHealth/<date>) and, when anything is
// wrong, logged as an error named resource_print_health_alert, which the
// Cloud Monitoring alert emails (scripts/applyPrintHealthAlert.js).

const { buildResourceDocx } = require("../builder");
const { loadSourceImages } = require("../sourceImages");
const { pdfPageTexts } = require("../layoutPass");
const { ENGINES, printResourcePdf } = require("./printPdf");
const { scanRawMarkup } = require("./rawScan");

const HEALTH_COLLECTION = "resourcePrintHealth";
const CASES_DOC = "faultCases";
const MAX_CASES = 40;
const RECENT_JOBS_READ = 300;
const REPLAY_RECENT = 6;
const REPLAY_CASES = 10;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Above these, something is wrong with printing, not with one booklet.
const LIMITS = Object.freeze({
  heldBack: 3,
  heldBackShare: 0.1,
  heldBackShareMinJobs: 10,
  printUnavailable: 3,
  fallbackShare: 0.2,
  fallbackShareMinJobs: 5,
});

// Each line is notation that has printed wrongly at least once, or sits next
// to something that did. The first is the worksheet that started RES-128.
const CANARY_QUESTIONS = Object.freeze([
  "Expand and simplify y = (2x^{2} - 3x + 1)(x^{2} + 2x - 4), then find \\frac{dy}{dx}.",
  "Let f(x) = \\frac{3x^{2} - 2x + 4}{\\sqrt{x}} + 5\\sqrt{x}, where x > 0. Find f'(x).",
  "Consider y = \\frac{x^{4} - 5x^{2} + 4}{x^{2} - x - 2}. State the domain.",
  "Show that P(A \\cup B) = P(A) + P(B) - P(A \\cap B) for the events in the table.",
  "Simplify \\left(\\frac{2}{3}\\right)^{-2} and write 25^{\\frac{1}{2}} as a whole number.",
  "Solve x = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a} when a = 1, b = -5 and c = 6.",
  "Tom has $15 and Sam has $20. Tickets cost $4.50 each. How many can they buy together?",
  "A car travels 60 km/h for 2.5 h. A tank holds 25 cm^{3}. Write 3.2 \\times 10^{-4} as a decimal.",
  "Find the 10th term of a_{n} = 3n + 2, and evaluate \\sqrt[3]{27} + |x - 3| when x = 1.",
  "Solve the pair \\begin{cases} 2x + y = 7 \\\\ x - y = 2 \\end{cases} and check both equations.",
  "In the ratio 2:3:5, the angle \\angle ABC = 90^\\circ and \\triangle ABC is similar to \\triangle DEF.",
  "Red total: $ 22 + 21 + 27 = 70$ students, so the mean is \\frac{70}{3}.",
]);

const CANARY_WORD = "Printcheck";

function canaryResource() {
  return {
    title: `${CANARY_WORD} canary booklet`,
    subject: "maths",
    year: 10,
    topic: "Print check",
    totalMarks: CANARY_QUESTIONS.length * 2,
    questions: CANARY_QUESTIONS.map((stem, index) => ({ number: index + 1, stem, marks: 2, type: "calculation", options: null, parts: null })),
    answers: CANARY_QUESTIONS.map((stem, index) => ({ questionNumber: index + 1, partLabel: null, answer: "x = \\frac{1}{2}", workingOut: stem })),
  };
}

const CANARY_OPTIONS = Object.freeze({ studentName: "Print Check", subject: "maths", year: 10, answerMode: "worked", showMarks: true });

function buildOptionsFor(job) {
  return {
    studentName: job.studentName,
    subject: job.subject,
    year: job.year,
    answerMode: job.answerMode,
    showMarks: typeof job.showMarks === "boolean" ? job.showMarks : job.resourceType === "practice-paper",
  };
}

const excerpts = (faults) => faults.slice(0, 5).map((fault) => `page ${fault.page} “${String(fault.excerpt).slice(0, 60)}”`).join("; ");

/** Build the canary, print it both ways and scan both PDFs. Returns { problems, detail }. */
async function checkCanary({ pdfConverter, readPages, buildDocx }) {
  const problems = [];
  const detail = {};
  const mathIssues = [];
  let docx;
  try {
    docx = await buildDocx("worksheet", canaryResource(), { ...CANARY_OPTIONS, mathIssues });
  } catch (err) {
    return { problems: [`The canary booklet could not be built: ${err?.message || err}`], detail };
  }
  if (mathIssues.length) problems.push(`The builder could not typeset canary maths: ${mathIssues.slice(0, 3).map((issue) => issue.source).join(" | ")}`);

  for (const engine of [ENGINES.CHROMIUM, ENGINES.LIBREOFFICE]) {
    const name = engine === ENGINES.CHROMIUM ? "print typesetter" : "LibreOffice fallback";
    try {
      const printed = await printResourcePdf({ docxBuffer: docx, fileName: "canary.docx", converter: pdfConverter, engine, readPages });
      const pages = await readPages(printed.pdf);
      const faults = scanRawMarkup(pages);
      detail[engine] = { engine: printed.engine, pages: pages.length, faults: faults.length, equations: printed.stats?.equations ?? null };
      if (engine === ENGINES.CHROMIUM && printed.engine !== ENGINES.CHROMIUM) {
        problems.push(`The print typesetter could not print the canary and fell back to LibreOffice (${printed.fallbackReason}).`);
      }
      if (!pages.length || !pages.join("\n").includes(CANARY_WORD)) problems.push(`The ${name} printed a canary with no readable text.`);
      if (faults.length) problems.push(`The ${name} printed code in the canary: ${excerpts(faults)}`);
      if (engine === ENGINES.CHROMIUM && printed.engine === ENGINES.CHROMIUM && !(printed.stats?.equations > 20)) {
        problems.push("The print typesetter drew too few equations in the canary.");
      }
    } catch (err) {
      detail[engine] = { error: String(err?.message || err).slice(0, 200) };
      problems.push(`The ${name} could not print the canary: ${String(err?.message || err).slice(0, 200)}`);
    }
  }
  return { problems, detail };
}

/** Print one saved booklet again from its content. Returns { jobId, ok, … }. */
async function replayJob({ job, bucket, pdfConverter, readPages, buildDocx }) {
  const row = { jobId: job.jobId, resourceType: job.resourceType || null };
  let docx;
  try {
    const resource = JSON.parse(job.generatedJson);
    await loadSourceImages(resource, bucket);
    docx = await buildDocx(job.resourceType, resource, buildOptionsFor(job));
  } catch (err) {
    // Content an older builder accepted, or a picture since removed: not a
    // print fault, so it is counted and left.
    return { ...row, skipped: String(err?.message || err).slice(0, 120) };
  }
  try {
    const printed = await printResourcePdf({ docxBuffer: docx, fileName: "replay.docx", converter: pdfConverter, engine: ENGINES.CHROMIUM, readPages });
    const faults = scanRawMarkup(await readPages(printed.pdf), { maths: !/english/i.test(String(job.subject || "")) });
    return {
      ...row,
      engine: printed.engine,
      ...(printed.fallbackReason ? { fallbackReason: printed.fallbackReason } : {}),
      faults: faults.length,
      ...(faults.length ? { found: excerpts(faults) } : {}),
      ok: printed.engine === ENGINES.CHROMIUM && !faults.length,
    };
  } catch (err) {
    return { ...row, ok: false, error: String(err?.message || err).slice(0, 200) };
  }
}

const millis = (value) => (typeof value?.toMillis === "function" ? value.toMillis() : value instanceof Date ? value.getTime() : Number(value) || 0);

/** Counts for the jobs of the last seven days, and the problems they show. */
function weekSummary(jobs, nowMs) {
  const recent = jobs.filter((job) => nowMs - millis(job.createdAt) <= WEEK_MS && ["complete", "failed"].includes(job.status));
  const complete = recent.filter((job) => job.status === "complete");
  const checked = complete.filter((job) => job.visualCheck?.engine);
  const week = {
    finished: recent.length,
    complete: complete.length,
    heldBack: recent.filter((job) => job.errorCode === "RESOURCE_PRINT_CHECK_FAILED").length,
    printUnavailable: recent.filter((job) => job.errorCode === "RESOURCE_PRINT_UNAVAILABLE").length,
    checked: checked.length,
    fallbacks: checked.filter((job) => job.visualCheck.engine !== ENGINES.CHROMIUM).length,
    repaired: checked.filter((job) => job.visualCheck.rounds > 0).length,
    withWarnings: checked.filter((job) => job.visualCheck.warned > 0).length,
  };
  const problems = [];
  if (week.heldBack >= LIMITS.heldBack || (week.finished >= LIMITS.heldBackShareMinJobs && week.heldBack / week.finished > LIMITS.heldBackShare)) {
    problems.push(`${week.heldBack} of ${week.finished} booklets in the last seven days were held back for printing code.`);
  }
  if (week.printUnavailable >= LIMITS.printUnavailable) problems.push(`${week.printUnavailable} booklets in the last seven days had no PDF made.`);
  if (week.checked >= LIMITS.fallbackShareMinJobs && week.fallbacks / week.checked > LIMITS.fallbackShare) {
    problems.push(`${week.fallbacks} of ${week.checked} booklets in the last seven days were printed through the LibreOffice fallback.`);
  }
  return { week, problems };
}

const hadFaults = (job) => job.status === "complete" && job.visualCheck?.engine && (job.visualCheck.faults > 0 || job.visualCheck.rounds > 0);

/**
 * Run the whole check and store the report. Returns the report.
 * `now` is a Date. Nothing here calls a model.
 */
async function runPrintHealthCheck({ db, storage, pdfConverter, now = new Date(), readPages = pdfPageTexts, buildDocx = buildResourceDocx, logger = console }) {
  if (!db || !storage) throw new TypeError("runPrintHealthCheck requires db and storage");
  const date = now.toISOString().slice(0, 10);
  if (!pdfConverter) {
    // Staging has no converter, and nothing prints there.
    return { date, skipped: "converter_unconfigured", healthy: true, problems: [] };
  }
  const problems = [];
  const canary = await checkCanary({ pdfConverter, readPages, buildDocx });
  problems.push(...canary.problems);

  const snap = await db.collection("resourceJobs").orderBy("createdAt", "desc").limit(RECENT_JOBS_READ).get();
  // Weekly health-check jobs are reported by their own script.
  const jobs = snap.docs.map((doc) => ({ ...doc.data(), jobId: doc.id })).filter((job) => job.healthCheck !== true);
  const { week, problems: weekProblems } = weekSummary(jobs, now.getTime());
  problems.push(...weekProblems);

  // Booklets the check had to repair are kept as cases for good.
  const casesRef = db.collection(HEALTH_COLLECTION).doc(CASES_DOC);
  const known = ((await casesRef.get()).data()?.jobIds || []).filter((id) => typeof id === "string");
  const fresh = jobs.filter(hadFaults).map((job) => job.jobId).filter((id) => !known.includes(id));
  const caseIds = [...fresh, ...known].slice(0, MAX_CASES);
  if (fresh.length) await casesRef.set({ jobIds: caseIds, updatedAt: now.toISOString() });

  const printable = (job) => job && job.status === "complete" && job.visualCheck?.engine && typeof job.generatedJson === "string" && job.generatedJson.trim();
  const byId = new Map(jobs.map((job) => [job.jobId, job]));
  const targets = [];
  for (const id of caseIds.slice(0, REPLAY_CASES)) {
    let job = byId.get(id);
    if (!job) {
      const doc = await db.collection("resourceJobs").doc(id).get();
      job = doc.exists ? { ...doc.data(), jobId: id } : null;
    }
    if (printable(job)) targets.push({ ...job, replayAs: "case" });
  }
  for (const job of jobs.filter(printable)) {
    if (targets.filter((target) => target.replayAs === "recent").length >= REPLAY_RECENT) break;
    if (!targets.some((target) => target.jobId === job.jobId)) targets.push({ ...job, replayAs: "recent" });
  }

  const bucket = storage.bucket();
  const replayed = [];
  for (const job of targets) {
    const row = await replayJob({ job, bucket, pdfConverter, readPages, buildDocx });
    replayed.push({ ...row, as: job.replayAs });
    if (row.ok === false) {
      const why = row.error || (row.engine !== ENGINES.CHROMIUM ? `fell back to LibreOffice (${row.fallbackReason})` : `prints code: ${row.found}`);
      problems.push(`A booklet that passed the check no longer prints cleanly (job ${row.jobId}): ${why}`);
    }
  }

  const report = {
    date,
    checkedAt: now.toISOString(),
    healthy: problems.length === 0,
    problems: problems.slice(0, 20),
    canary: canary.detail,
    week,
    replay: { count: replayed.length, failed: replayed.filter((row) => row.ok === false).length, skipped: replayed.filter((row) => row.skipped).length, rows: replayed },
    cases: caseIds.length,
  };
  await db.collection(HEALTH_COLLECTION).doc(date).set(report);
  if (report.healthy) {
    logger.info("resource_print_health_ok", { date, replayed: replayed.length, cases: caseIds.length, ...week });
  } else {
    // The Cloud Monitoring alert matches this message name.
    logger.error("resource_print_health_alert", { date, problemCount: problems.length, problems: report.problems.slice(0, 5), ...week });
  }
  return report;
}

module.exports = { CANARY_QUESTIONS, HEALTH_COLLECTION, LIMITS, canaryResource, checkCanary, replayJob, runPrintHealthCheck, weekSummary };

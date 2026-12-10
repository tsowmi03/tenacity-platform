# Resource generation recovery

Resource workers save completed AI responses in private Storage objects under
`resources/checkpoints/<jobId>/`. The response key includes the model, schema,
and full prompt. Replay reads the saved response and never resubmits that call.
Only one new AI call runs in an invocation; the next uncached call yields to
`pending`, which the existing update worker resumes. The exception is the question bank
step (RES-71): its best-effort calls (`bestEffort` and `concurrent`) run four
at a time, each saved as it finishes, while the invocation budget allows. Its
waves of four (RES-80) are worked out from the saved searches and saved
responses alone, so a worker that carries the step on replays the same calls. Concurrent stages (diagram
fills) take that slot before any await, and the others wait for the started
call to be saved before yielding. Output finalization remains
fenced by the active attempt ID.

Maths worksheets with an explicit numeric question count ("180 worked
questions", "250 algebra questions") above 15 are generated
in batches of 15, with global numbering and earlier question stems supplied to
avoid duplicates. Worked answers are checked in batches of 15 for every resource
type. Explicit requests above 200 questions are rejected at submission. Requests
whose size is only described in prose or reference files still have the bounded
stage timeout and actionable failure; the numeric limit parser is not a semantic
interpreter of arbitrary instructions.

Each AI stage has a six-minute deadline and an AbortSignal. The remaining
invocation budget can shorten that deadline. A timed-out stage fails visibly
without automatic whole-resource regeneration; Retry reuses completed stages.
Successful batches are validated before they enter the journal. A stage
continuation moves to the back of that tutor's pending queue.

The minute scheduler only requeues expired leases and wakes pending jobs. It
never generates resources. Transactional attempt and lease checks prevent
concurrent recovery runs from replacing a live worker. Three automatic recovery
attempts are allowed before an actionable failure. Manual Retry resets that
counter. Retry resumes saved stages after a stage timeout or limit, a busy or
unreachable provider, or a cancellation. After a content failure (invalid JSON,
a missing required diagram, a model error) a saved response may be the cause, so
Retry deletes the journal and starts fresh. Deleting a resource also deletes its private journal.

Regression coverage includes a slow 180-question worksheet, hung providers,
late/superseded responses, invalid batches, queue fairness, and concurrent
recovery transactions in the Firestore emulator.

## Maths formatting repair (RES-45)

A maths resource is never marked Ready while the renderer falls back to plain
text for any expression. After the build reports fallbacks, only the fields
holding the broken notation are sent back to the model for a notation-only
rewrite (`src/resources/mathRepair.js`); a rewrite that changes the wording or
length substantially is ignored. The DOCX is then rebuilt from the same
content. Two repair rounds are allowed. If fallbacks remain, the job fails with
`RESOURCE_MATH_UNRESOLVED`, naming the expressions, and no DOCX is uploaded.
Retry keeps saved stages and asks for a fresh repair, because the attempt
number is part of the repair prompt.

`generatedJson` is the exact JSON the DOCX was built from: after answer
verification, omitted optional diagrams and maths repairs.

## RES-51: planned generation and lifecycle logs

`RESOURCE_PLANNED_GENERATION_ENABLED` is a Firebase boolean parameter (default
`false`). The production dotenv explicitly enables it for the RES-51 release.
Resource functions are excluded from the staging inventory, so local real-provider
replay, emulator tests and exact-commit CI are the available pre-release checks.
Submission stamps `generationVersion: 1`
onto new jobs; switching it off stops opting new jobs in without changing jobs
already running. Existing jobs retain their legacy checkpoint hashes and path.
No existing failed jobs are retried automatically.

For version 1 worksheets with an implicit, per-topic or large count, and all
practice papers, the first saved AI response is a validated plan: reference-backed
topics, exclusions, global question numbers, marks, difficulty and sections.
A textbook name alone is not enough to establish chapter contents. Unresolved
scope stops with `RESOURCE_SCOPE_CLARIFICATION`; attach relevant contents pages
or specify the eligible topics before resubmitting. Numeric "7 per topic"
requests must resolve to seven questions for each planned topic. Resolved totals
above 200 are rejected before question generation.

Question batches contain at most five questions for worked/model-answer jobs,
ten otherwise. Solutions/marking guides are separate calls against immutable
saved questions. Every batch is validated before checkpointing; assembly checks
numbering, question/answer links, marks and exact duplicate stems before the
existing diagram, answer-verification and DOCX validation pipeline. Semantic
coverage and time suitability depend on the planner; source evidence checks are
exact quote checks, not proof of a model's interpretation of exclusions.

A timeout splits a multi-question stage into two children on its next worker.
At minimum size (or for an indivisible stage), one transient retry is allowed,
then one backup-provider attempt if configured. Retry counters and subdivision
choices are persisted transactionally under the attempt fence. Recovery stops
on the thirteenth recovery decision for the whole job, or when a stage exhausts
its provider attempts. Normal continuations do not consume this recovery budget.
Version 1 has a 600-stage ceiling to allow subdivisions and solution stages;
the legacy ceiling remains 80. The six-minute call deadline and 450-second
invocation budget remain; a fresh call is deferred if less than 30 seconds
remain. A shortened deadline is reported as a time limit, never as a claim that
six minutes elapsed.

Version 1 checkpoint identity includes the logical stage and request inputs,
excluding the provider model, so valid completed artifacts survive a provider
change. The original provider/model and usage remain in each saved response.
Manual Retry starts a new `runId` and resets failure counters while preserving
subdivision decisions and valid checkpoints for resumable failures. Content
failures that previously required discarding the journal still do so.

### Finding a job's history

Cloud Logging filter (replace the job ID):

```text
resource.type="cloud_run_revision"
jsonPayload.jobId="JOB_ID"
jsonPayload.schemaVersion=1
```

Sort oldest first, or use:

```sh
gcloud logging read 'jsonPayload.jobId="JOB_ID" AND jsonPayload.schemaVersion=1' \
  --project=tenacity-tutoring-b8eb2 --order=asc --limit=1000 --format=json
```

All new events use `message: resource_lifecycle`, `schemaVersion: 1` and a stable
`event`. Correlate `jobId` across the resource's lifetime; `runId` across manual
retries; `attemptId` with ownership; `invocationId` with worker execution; and
`stageExecutionId` with each paired start/end. `stageId` identifies the logical
stage across continuations. Question/solution stages include the batch index.

Expected sequence:

- `job.queued`, `worker.claimed` (queue wait, model and recovery counters).
- `stage.started` / `stage.completed`, or `stage.skipped`, for references,
  sourcing, generation, validation/repair, document build and upload.
- `provider.started` / `provider.completed` for real calls, with timeout budget,
  provider response ID and token usage when available.
- `checkpoint.saved` for a newly durable response; `checkpoint.reused` for
  replay, which is **not** a new provider request or billable token event.
- `recovery.decided` (split/retry/fallback/exhausted), `worker.continued`,
  `worker.lease_recovered`, `provider.fallback_queued`, or cancellation events.
- `job.completed`, `job.failed` or `job.cancelled`. Application failures emit
  ERROR events even if the Cloud Run request returns HTTP 200.
- Preview events follow document completion independently. A preview failure
  does not invalidate the ready DOCX; its surrounding stage completion means
  the preview operation returned, not that a PDF was produced.

A hard process termination may leave an unmatched `stage.started` or
`provider.started`. Use the attempt ID, Cloud Run request logs and subsequent
lease-recovery event to distinguish it from a handled timeout. There can be no
guaranteed final event from a killed process, and no visibility into the model's
internal reasoning. Older ad-hoc logs remain alongside the new event stream.

The lifecycle schema allows only metadata/counts. It excludes prompts,
reference text, generated content, student details and raw exception messages.
Terminal summaries include available elapsed-time, stage and recovery counters;
provider events give exact per-call details. Operational queries and totals must
not count repeated checkpoint usage as fresh provider work.

### Validation and rollout

Run the backend unit and Auth/Firestore emulator suites before committing.
Regression fixtures cover the per-topic request shape, timed papers, separate
solution stages, real DOCX construction, replay, invalid batches, timeout splits,
provider exhaustion and redaction. Emulator coverage verifies committed recovery
and rejection of superseded workers, alongside existing lease/cancellation and
queue-concurrency tests.

Before enabling production: run the local real-provider replay, verify the
DOCX output and correlated job timeline, and pass exact-commit CI. Resource
Functions are not present in the staging inventory; verify deployed revisions
and the resource portal after release. Enable new production submissions with
the explicit project dotenv parameter; disable the parameter if completion rates or recovery
costs regress. Local deterministic tests do not establish real provider latency
or content quality.

### Complete summaries and content checks

Terminal `job.completed`, `job.failed` and `job.cancelled` events read the latest
committed job state, including the final invocation. Each includes
`totalElapsedMs`, `activeElapsedMs`, `queueElapsedMs`, `completedStages`,
`stageCount`, `providerCallCount`, `retryCount`, `fallbackCount`, `recoveryCount`
and `leaseRecoveryCount`. Actual provider retry/fallback starts are counted
separately from decisions to retry, split or switch providers. Queue time and
completed invocation time accumulate across worker handoffs; total elapsed time
starts again on a manual Retry. A killed worker's precise active duration cannot
be recovered, so active time covers completed handoffs, not an invented death
time. Lease exhaustion and recovered cancellations also emit terminal summaries.

Optional reference extraction, sourcing, planning, content review, diagram fills,
diagram validation, answer checking, maths repair and preview record explicit
skip reasons. Cancellation/supersession is a stopped stage with the matching
outcome. Optional preview stages can finish with `outcome: unavailable`; inspect
`preview.failed`, `preview.discarded` or the skip event to see why.

For exhaustive requests backed by coded contents pages (for example `1A`, `1B`,
`10H`), the scope resolver extracts a section inventory from the reference text.
It supports chapter exclusions and an inclusive “everything after section X”
boundary. The plan aims to respect exclusions, balance chapter marks and preserve the
requested sitting duration. Coverage/timing concerns are advisory warnings. Multipart
questions may cover several section IDs. Planned answering estimates target
75–100% of the sitting duration; a mismatch is a review note, not a fatal error. Per-topic worksheets resolve their true total
before generation; totals above the configured limit are rejected, not silently
reduced. Uncoded or more complex source layouts still require model review and
may require clarification; this is not a general textbook parser.

A separate, checkpointed `content.review.v1` call reads the original request,
reference scope and actual assembled questions/solutions. It independently
reports actual covered IDs and answering-time estimates, and checks exclusions,
mathematical validity, chapter balance and difficulty progression. Passing plan
labels alone are insufficient. Missing/extra coverage, review issues or a
reviewed timing mismatch produce a downloadable document with review notes.
A whole-document rewrite is not used to chase a speculative quality score.
This model review is an additional quality gate, not a guarantee of educational
or mathematical correctness.

Plan validation failures include a safe finite `reason` code in lifecycle logs.
The following attempt receives that reason as correction guidance without
changing the stable checkpoint identity. Provider response bodies never enter
lifecycle logs.

### Local replay with real providers

To reproduce a failed resource without writing to Firebase, first obtain its
prompt/settings and reference file locally. Then run:

```sh
node backend/firebase/functions/scripts/replayResourceLocally.js \
  --input /private/tmp/original-input.json \
  --reference /private/tmp/original-reference.pdf \
  --output /private/tmp/resource-replay \
  --firebase-secrets --max-calls 60
```

The input manifest contains the original `resourceType`, `subject`, `year`,
`customPrompt`, `answerMode`, `modelChoice`, marks setting and upload metadata.
This runner supports one original reference file. Without `--firebase-secrets`,
keys must already be available locally. Production access from the runner is
limited to optional read-only Secret Manager access. The queue and all writes
are local, with synthetic student/tutor identity; PostHog is disabled.

Real-provider replay sends the original prompt/reference-derived text to those
providers and incurs their API usage. Obtain the user's authorization for that
transfer. Do not silently substitute mock responses and describe them as a real
replay.

The output contains `events.jsonl`, `job.json`, `summary.json`, private local
checkpoint objects and, on success, `resource.docx`. `provider-responses/` keeps
response bodies for local diagnosis only; it excludes API keys and must not be
committed or published. Choose a fresh output directory per replay. The runner
has a bounded call budget and stops starting calls after 45 minutes.


## Advisory review and downloadable drafts (current completion policy)

Coverage, sitting-time estimates and difficulty are review findings. They never
invalidate otherwise usable generated questions/solutions. Jobs finish with
`status: complete` so downloads and previews remain available, plus:

- `reviewStatus: warnings`: a completed review raised concerns. The app shows
  **Review recommended**, the details show every warning, and the DOCX includes
  a tutor-review notice.
- `reviewStatus: draft`: an optional content, answer, diagram or notation review
  could not finish. The app shows **Draft available**, and the file is labelled
  **DRAFT - tutor review required**. Valid original content is retained.

Timed papers use representative chapter coverage by default. Explicit requests
to test every subsection/subtopic, and per-topic worksheets, still track detailed
section coverage. Exclusions are checked in both modes. Timing estimates and
coverage counts remain visible; an estimated overrun is not a reason to throw
away the paper. The requested sitting time remains on the cover even when the
review estimates a different workload.

Optional provider review calls have at most a two-minute deadline. An unavailable
review is persisted under the job's attempt fence and skipped on subsequent
continuations, preventing an endless cycle of redoing a failed review. Manual
Retry clears that marker. Older `RESOURCE_CONTENT_INVALID` failures retain their
saved journal on Retry instead of deliberately deleting valid content. Ordinary generation and targeted repair budgets remain
bounded; warnings do not trigger whole-resource regeneration.

Cancellation, superseded workers and normal continuation are never swallowed as
warnings. Broken question/answer links, invalid document structure and failed
file writes still stop completion. A required figure that cannot be drawn no
longer does (RES-129, below). A readable
notation fallback after exhausted maths review can be retained in an explicitly
labelled draft. The draft builder still runs normal document validation.

A previous local replay was rejected by the former strict content gate. Its
saved real-provider responses can now be recovered offline into a labelled DOCX
with warnings, without repeating the expensive generation. Such an offline
recovery must disclose any optional diagrams/reviews for which no saved response
exists; it is a draft, not a newly verified paper.

## RES-70: optional stages, strict schemas and planning reasons

Diagram schemas (`diagramSchema.js`) list every property in `required`.
OpenAI strict mode rejects any other shape with `invalid_json_schema` before
generation. Optional fields are nullable instead, and `stripDiagramNulls`
removes the nulls from a filled or repaired diagram before validation.
`test/unit/resourceOpenAiStrictSchemas.test.js` checks every diagram and
resource schema against the strict-mode rules. After a schema change, sweep
both providers live:

```sh
ANTHROPIC_API_KEY=... node scripts/sweepDiagramSchemas.js
OPENAI_API_KEY=... RESOURCE_LLM_MODEL=gpt-6.1-sol node scripts/sweepDiagramSchemas.js
```

A diagram fill whose diagrams are all optional is a best-effort stage. When it
fails, the job records `optionalStageFailures[<checkpoint key>]` with the
error code and count. Later workers skip it (`stage.skipped`,
`reason: best_effort_failed_before`) instead of sending it again. A 429 or
5xx is given up after two attempts. Anything else is given up after one,
including the two-minute optional-stage timeout (`OPTIONAL_STAGE_TIMEOUT_MS`,
shared with optional reviews). A response cut off at its token limit is
retried once. A fill's output ceiling is `2000 + 300 × diagrams` tokens (at
most 16,000). When a question describes something its diagram type cannot
draw, GPT can stall and pad the JSON with whitespace until the ceiling. Each
omitted diagram becomes an `OPTIONAL_DIAGRAM_OMITTED` warning. Manual Retry
clears the record. Shape `unit` is an enum (`mm`, `cm`, `m`, `km`, `units`).

Plan validation reasons are specific: `plan_topics_empty`,
`questions_not_numbered_1_to_n`, `question_topic_not_in_topics`,
`question_section_missing`, `question_marks_outside_1_to_30`,
`question_count_not_requested_total`, `section_questions_not_consecutive`,
`time_allowed_missing` and `source_evidence_not_found`. A practice paper with
no requested sitting time takes one from the sum of the questions'
`estimatedMinutes`, rounded up to five minutes. When planning exhausts its
retries, the tutor is asked what to cover (RES-129, below).

Manual Retry of a `generationVersion` 0 job that failed with
`RESOURCE_STAGE_TIMEOUT` or `RESOURCE_STAGE_LIMIT` sets `generationVersion: 1`
(when `RESOURCE_PLANNED_GENERATION_ENABLED` is on). It also discards the
legacy checkpoints, which planned generation cannot reuse.

When Claude rejects a schema at compile time (`compiled grammar is too large`,
`schema is too complex`, compile timeout), `callAnthropicForResource` sends the
same request once without `output_config.format`.

### Versioned checkpoints for planned stages (RES-111)

Plan, question, answer and content-review/repair stages use a named checkpoint
contract. Its version, structured inputs and response schema identify a
compatible saved result. The current validator still checks saved responses
before they are reused. Changes to a stage's meaning or validation contract
require a version bump. Changes to the actual upstream data or response
schema change the identity directly. Unnamed stages continue to use exact
request hashes.

Because prompt text is not part of a versioned identity, the unit test
`test/unit/resourceCheckpointContracts.test.js` fingerprints each contracted
stage's prompts. It fails when a prompt changes under the same version. Bump
the version if results saved under the old prompt are unsuitable. Otherwise
keep it. In both cases refresh
`test/fixtures/checkpointContractFingerprints.json` with
`UPDATE_CHECKPOINT_FINGERPRINTS=1`, so the decision is visible in review.

An existing exact-hash artifact can be migrated the first time a worker with
the version-one contract reads it. A resumable Retry can reuse compatible
checkpoints. The regular fresh-retry cleanup still removes the whole journal
where required. Logs include checkpoint lookup outcome and duration, save
duration, migration and the reason for invalidating an older artifact.

### Two-turn tutor pilot (RES-112)

The queue reads the server-only Firestore document `config/resourceQueue`
when claiming a job. Missing or invalid budget settings keep one active turn
per tutor. Configure these fields in the staging project first.

| Field | Value |
| --- | --- |
| `twoTurnTutorUids` | Array of Firebase tutor UIDs eligible for two concurrent turns |
| `twoTurnsForAllTutors` | Boolean. Set to `true` to allow two turns for every tutor account, including new accounts. |
| `providerLimits.anthropic` | Map with integer `maxConcurrent` and `maxStartsPerMinute` |
| `providerLimits.openai` | Map with integer `maxConcurrent` and `maxStartsPerMinute` |

Both provider maps are required. Concurrent limits accept 2–80 and start
limits accept 2–1,000 per rolling minute. Choose values with headroom under
the actual provider request and token limits, accounting for other traffic
using the same keys. The shared limits cover Resource Generator calls and bank
embeddings. A second turn leaves at least one concurrent permit and a quarter
of the request-start allowance for first turns. Provider responses with HTTP
429 apply shared cooldown using Retry-After when supplied. With the budget on,
the SDKs retry nothing. Other transient failures that the SDKs would retry
(408, 409, 5xx, 529 and dropped connections) are retried twice inside the
permit on the SDK schedule, and each retry is logged as `provider.retried`.
Each retry counts as a request start. A retry over the start allowance, or
during a shared cooldown, yields the stage without spending a content retry. The
budget applies to every tutor's calls once both maps are valid, not only the
pilot cohort. A capacity deferral
releases the job turn and waits for eligibility, with the minute recovery
sweep as a backstop. It does not consume a content retry.

The claim log exposes `queueCap` and `extraTurn`. Use `provider.deferred` to
see how often requests wait for capacity. Compare matched one- and two-turn
batches with a second tutor's single job. Record time to first and last ready
DOCX, the other tutor's wait, valid output, provider usage and throttles, and
worker memory. The pilot target is at least 25% faster median batch completion
with stable completion, document quality, other-tutor wait and cost per ready
file. Keep the second turn restricted to the pilot cohort while collecting
those results.

To roll back concurrency for everyone, set `twoTurnsForAllTutors` to `false`,
clear `twoTurnTutorUids`, and leave the budget maps in place while current turns
finish. New claims immediately use the one-turn cap. The two trigger functions
read the same configuration.

## RES-129: one bad question, plan or diagram never fails a booklet

A tutor should only see **Ready**, **Ready with warnings** or **Needs your
input**. **Failed** is left for real outages (both providers down, a file that
cannot be written). In November 2026 about one request in five ended as
Failed; every cause found is now handled as follows.

### Diagrams

| Step | What happens to a diagram that cannot be made |
| --- | --- |
| Clean-up (`diagramNormalise.js`) | Known near-misses are put right with no AI call: a formula graph written as `"type": "custom"` with `"expression"` (the plotter takes `"expression"` with `"expr"`), a formula in everyday or LaTeX notation (`2x`, `√x`, `-x^2`, `\frac{a}{b}`), a curve's equation hung on a point, and a guide drawn as a column of points. |
| Validation | An `expression` formula the plotter cannot evaluate is refused with the syntax spelt out. It used to pass and draw empty axes. |
| Fill (`diagrams.fill`) | A required group whose retries are spent gets one more call that keeps whatever comes back (`diagrams.fill_salvaged`). Anything still missing is left out. |
| Repair (`diagrams.validate_repair`) | Four attempts a diagram. Each call sees the original, why it failed, and the last three attempts with why each was rejected. With a backup model, attempts three and four go to it; if it cannot be reached the main model takes them back. |
| Last resort | The diagram is left out, required or not, and `diagramRequired` is cleared. The question is then reworded to stand without it where that is safe (`omittedDiagrams.js`), and otherwise replaced (RES-131, below). Only when that fails too does the job carry the warning "Question N needs a diagram that couldn't be made. Add one by hand or use Revise." |
| Build | A question still marked as needing a diagram it does not have is released with the same warning, and a required diagram that will not draw at build time is left out with it. |
| Function-plot point labels | A label with no clear place beside its point is tried further out (never with a curve between it and the point), then shortened to the point's name ("P(4, 14)" becomes "P"); a label that only repeats the coordinates is left off. A name with nowhere to go still goes to repair. |

A revision or whole-document repair draws the diagrams it left out
(`fillMissingDiagrams`) before the repair pass. Function plots take
`"guides": [{ "from": [4, 0], "to": [4, 14] }]` for a dashed line between two
places, and give each axis its own scale once an equal-units plot would be
under 220 units on its short side (it says "Axes use different scales").

`diagramRepairs` on the job records `normalised`, `requiredOmitted` and every
attempt. `DIAGRAM_RENDER_ERROR` should no longer appear as a job's `errorCode`.

### Planning

- A plan's obvious faults are fixed in place instead of costing an attempt
  (`tidyPlan`, logged as `plan.tidied`): numbering, a missing section name,
  marks outside 1 to 30, a section split in two, repeated or nameless topics, a
  missing title, and a paper with no sitting time and no estimates (a mark and
  a half a minute).
- A question count that still disagrees on a stage's last attempt is accepted
  (`plan.count_accepted`). The plan records `countAccepted`, and the job warns:
  "This resource has N questions, but the request read as M."
- When the plan stage runs out of attempts, the job stops with
  `RESOURCE_SCOPE_CLARIFICATION` and shows **Needs your input**: which topics
  and how many questions, or, after timeouts, that the request is too large to
  plan in one go. It used to end as Failed with "reduce the request".

The stage runner passes `{ finalAttempt: true }` to a stage's validator on the
last attempt it allows, so a check can settle for what it has.

### The alert

"Resource generator: a booklet failed or lost a diagram" emails
admin@tenacitytutoring.com when a job logs `job.failed` (other than
`RESOURCE_SCOPE_CLARIFICATION` or `RESOURCE_SIZE_LIMIT`),
`diagrams.required_omitted` or `document.question_isolated` (RES-134), at most
once an hour. The email's subject carries the event and the failure's code,
and its body the code, reason, stage, question and job, read from the log
entry. Create or update it with:

```bash
cd backend/firebase/functions
node scripts/applyFailedJobAlert.js --projectId=tenacity-tutoring-b8eb2            # dry run
node scripts/applyFailedJobAlert.js --projectId=tenacity-tutoring-b8eb2 --commit --yes
```

When it fires, fix the cause and add the request to
`test/unit/resourceFailureCases.test.js` (content under
`test/fixtures/resourceFailures/`, no student names). Each case there is a
production request that once failed, run through the same code the job runs.

## RES-131: a question that needs a missing diagram is replaced

When a diagram cannot be made, `settleMissingDiagrams` (generation, revision
and repair alike) decides what that means for the resource, in this order:

1. The question works without it, or is reworded to (`omittedDiagrams.js`):
   a note under **Diagrams left out**, no warning.
2. The question cannot work without it: it is replaced
   (`questionReplacement.js`) by a question on the same skill, difficulty and
   marks. The question bank is asked first, for a textbook question with its
   own diagram, unless the bank already reached a verdict on that question in
   this run (`none_suitable`, `check_disagreed`, `tutor_specified` and the
   like: it would be shown the same diagrams again). A revision never asks the
   bank before this, so its first look is here. Otherwise a new question is
   written to need no diagram, and kept only when an independent solve reaches
   the same answer. Two attempts; the second is told why the first was not
   used (it referred to a diagram, repeated the question, or failed the check).
3. The replacement fails too: the warning naming the question, as before.

The question keeps its number, marks, skill and difficulty. A question with
parts is replaced whole, worth the sum of its parts, and its answer rows are
merged into one. A textbook replacement's answer row is left alone by the
answer check (it cannot see the diagram); a written one goes through the usual
answer check. The job records `replacedQuestions` (`label`, `with`: `textbook`
or `written`, `cause`, `reason`, `note`), shown as **Questions replaced** in
the job's details, and logs `questions.replaced`. A textbook replacement is
added to `questionBankUsage.used` with `replacement: true`.

Replacement calls are best-effort stages: a failed one is recorded and not
sent again, and can never fail the resource.

## RES-134: every failure is named, and one bad question is isolated

Every `stage.failed` and `job.failed` event carries a specific `errorCode`,
never `UNCLASSIFIED` (`failureName.js`). An error that names itself keeps its
name. Others are named from what they are:

| Code | Meaning |
| --- | --- |
| `SCHEMA_INVALID` | A document check refused the resource. `reason` is the rule (`must_not_be_empty`) and `fieldPath` the field (`worksheet.questions[3].stem`). |
| `MALFORMED_OUTPUT`, `TOKEN_TRUNCATION`, `REFUSAL`, `MODEL_FAILURE` | The model's answer could not be used. |
| `PROVIDER_BUSY`, `PROVIDER_ACCESS`, `PROVIDER_SERVER`, `PROVIDER_REJECTED`, `PROVIDER_NETWORK` | The model provider. |
| `STORAGE_*`, `FIRESTORE_*` | Google Cloud Storage or Firestore (`STORAGE_NOT_FOUND`, `FIRESTORE_ABORTED`). |
| `STORAGE_LIMIT` | A field over Firestore's 1 MiB limit. |
| `DOCUMENT_BUILD_FAILED`, `INTERNAL_ERROR` | A bug in our own code. `reason` says what kind and where it was thrown: `TypeError at resources/builder/worksheet.js:142 (questionBlock)`. |
| `UNEXPECTED_ERROR` | Anything else, with the same kind of `reason`. |

`reason`, `fieldPath` and `questionLabel` are positions and fixed wording,
never content: a check's message can quote the text it refused, so the message
itself is not logged. `job.failed` adds `failedStage`, the innermost stage that
failed. The job document's `errorCode` is now always set on a failure (it was
empty for any error without a code of its own), with `errorStage` beside it.

A build failure caused by one question names the question
(`questionLabel`) and no longer fails the resource (`questionIsolation.js`):

- For maths, the question is replaced by a new one on the same skill and
  marks, as in RES-131.
- Otherwise it is left out with its answers, the marks total is reduced, and
  the job warns: "Question N couldn't be set out and was left out. Check the
  numbering and the marks total, or use Revise to add a question in its
  place." The other questions keep their numbers.

Leaving a question out is the last resort. A resource written in one call
still has the whole-document repair behind it, which can put the question
right, so its first build passes the error on (replacing is still tried); a
planned resource, and the repair's own build, leave it out. At most three
questions are isolated in one build, and never the only question in its list;
past that the build fails with its code. Each isolation logs
`document.question_isolated`, which raises the alert.

## RES-140: mixed reviews are planned; one-call types refuse an oversized request

On 1 December 2026 two maths mixed reviews asking for "8 hours worth" of
holiday work failed with `RESOURCE_RECOVERY_EXHAUSTED` after 18 and 36
minutes. A mixed review was written in one call, which ran to the six-minute
stage limit on GPT twice and then on the Opus fallback. A stage that cannot be
split can only be sent again.

Every version 1 mixed review now uses planned generation, like practice
papers: `plan.v2`, then `questions.N` and `solutions.N` batches of five (worked
answers) or ten that split on a timeout, then the content review. The
assembled document keeps the mixed-review shape (`sections[].topic`), one
group per planned section.

A mixed review is a booklet, not a sitting, so its timing rules differ:

- The planner works out the total work the tutor asked for ("8 hours worth",
  "30 minutes a day for two weeks") and returns it as `timeAllowed` in minutes.
  The regex reading of the prompt is not used: its first time phrase is often
  a daily rate. `scope.booklet` is `true` and `scope.minutes` is filled from
  the plan.
- A plan whose `estimatedMinutes` are outside 75–115% of that total is sent
  back with `booklet_work_not_requested_total`. One that is still off on the
  last attempt is kept (`plan.work_accepted`, `plan.workAccepted` on the saved
  plan).
- The review reports a booklet that runs long or short as a
  `RESOURCE_TIMING_WARNING`. It never triggers the timing repair: extra
  holiday work is not cut.
- With no stated amount of work the planner uses the usual 3–5 topic groups of
  4–6 questions.

The other types (topic booklet, study guide, diagnostic test, essay scaffold,
annotation task, custom, and a worksheet with a small explicit count) are
still one call. Two things changed for them:

- A request that states more than three hours of work in words that can only
  mean a workload ("8 hours worth", "5 hours of homework", "enough for 6
  hours") is refused before any model call with `RESOURCE_SIZE_LIMIT`
  (`requestedWorkloadMinutes`, `ONE_CALL_MAX_WORK_MINUTES`). A time that
  describes an exam or a lesson ("the 3 hour HSC exam") is not a workload.
- When a stage that cannot split times out on every attempt, the
  `RESOURCE_RECOVERY_EXHAUSTED` message says the request was too large to
  write in one go and to ask for less, instead of "reduce the request".

A mixed review that failed before this release can be retried: Retry runs it
on the planned path.

## RES-141: emailing a finished resource

A job may carry a `delivery` block, written by `submitResourceJob` when the
request names a recipient or asks for the tutor to be told. The portal's
request form sends it: "Email me when it's done" (on by default, remembered
on the device) and "Email the finished resource to" (no one by default). A
job without one is never touched. An answer to "Needs your input" carries the
whole block to the new job; Regenerate carries only the tutor's notice. The code is in `src/resources/delivery.js`; the Functions
are in `src/resources/deliveryFunctions.js`.

| Field | Meaning |
| --- | --- |
| `delivery.recipient` | `{kind: parent, staff or custom, uid, email, name}`, or null for a notice to the tutor only. A parent or staff member is sent by the portal as a uid and looked up on the server; a parent must be linked to the job's student. |
| `delivery.note` | The tutor's optional note, up to 600 characters. |
| `delivery.notifyTutor`, `delivery.tutorEmail` | Whether, and where, the tutor is told. |
| `delivery.status` | `pending`, `sending`, `sent`, `notified` (no recipient; tutor told) or `failed`. |
| `delivery.error` | What the tutor is told when a send fails. Never the email provider's own text. |
| `deliverySends[]` | The last 20 sends: who to, by whom, when, `sent` or `failed`, PDF or Word, automatic or by hand. |

- **`deliverResourceOnChange`** runs on every job update and returns at once
  unless the job has a pending delivery. A complete job with its PDF
  (`previewPath`) is claimed in a transaction (`pending` to `sending`), so a
  repeated trigger cannot send twice, then emailed. The attachment is the
  checked PDF (`previewPath` with `visualCheck.engine`), or the Word file when
  there is none, matching the portal's download buttons. The tutor gets a
  notice listing any warnings. Warnings never hold a send back.
- A job that fails emails the tutor the reason once for each run
  (`delivery.failureNoticeRunId`); one that stops to ask
  (`RESOURCE_SCOPE_CLARIFICATION`) says it needs an answer. The delivery stays
  `pending`, so a Retry that finishes still sends.
- **`sweepResourceDeliveries`** runs every five minutes. A complete job still
  `pending` 15 minutes after it finished (the PDF never arrived) is sent with
  the Word file. A send left in `sending` for ten minutes is marked `failed`
  ("The send was interrupted, so it may not have gone") and the tutor is told.
  It is never sent again automatically.
- **`emailResource`** is the portal's **Email** button on a finished
  resource: any tutor or admin, any finished resource, 30 sends a day each
  (`resourceEmailCounters/{uid}`). It also settles an automatic send that
  failed. The portal shows a job's `delivery` and `deliverySends` on its row
  and in its details (`resourceDelivery.js` in the portal).
- **`listResourceRecipients`** returns the student's parents, the staff and
  the addresses remembered for that student
  (`resourceStudentContacts/{studentId}`, the last five typed addresses,
  written only by Functions).
- **`editResourceRecipient`** (RES-147) is **Edit**, **Remove** and **Undo**
  on a saved address in the portal's Send to list: `update` corrects an
  address in place, `remove` takes it off the list, and `restore` puts a
  removed one back where it was. Any tutor or admin can do it. A wrong
  address can also be removed by editing the `contacts` array of the
  student's `resourceStudentContacts` document.

Email goes through `src/email/sendGuard.js`, so nothing leaves a
non-production project. It is sent from `resources@tenacitytutoring.com` as
"<tutor> via Tenacity Tutoring", with replies going to the tutor. A file over
20 MB is not attached: the send fails with that reason and the tutor is told.
Cancelled jobs and health-check jobs send nothing.

To see why an email did not arrive, read the job's `delivery` and
`deliverySends`, then the `[resourceDelivery]` and `[deliverResourceOnChange]`
log lines for that `jobId`, then SendGrid's activity feed for the address.

## RES-145: long content resources are written in sections

On 2 December 2026 a Year 10 English Custom booklet asking for "roughly six
weeks of work" failed with `RESOURCE_RECOVERY_EXHAUSTED` after 18 minutes
(job `QPb969QzYGlXNU2C2Gld`). RES-140 had moved mixed reviews to batches of
questions; Custom was still one call, and the size check read amounts given in
hours only.

Four types can now be written a section at a time
(`src/resources/sectionedGeneration.js`): Custom, topic booklet, study guide
and diagnostic test. Version 1 jobs only.

| Stage | What it writes |
| --- | --- |
| `outline.v1` | The title and, for each section, a heading and its items (one line per explanation, exemplar or task). At most 40 sections. Counts as planning. |
| `sections.N` | One section: a Custom section's blocks, one booklet sub-topic or one study-guide section, with the type's own prompt and schema. Told the whole outline and what earlier sections hold. |
| `sections.N.a`, `.b` | A Custom section that ran out of time, its items shared between two calls. |
| `questions.N` | Diagnostic test only: batches of ten planned questions (five with worked answers), numbered through the test, splitting on a timeout. |
| `closing.reference` | The quick reference of a booklet or study guide. |
| `solutions.subtopic.N` | Booklet: the tutor copy for one sub-topic's practice questions. Splits on a timeout. |
| `closing.quiz.N` | Booklet: the end-of-topic quiz and its own tutor copy. Split between sub-topics on a timeout. |

The sections are joined into the document shape a single call returns, so
diagrams, sourced texts, the checks and the build are unchanged. A Custom
resource's questions are renumbered through the whole document and its tutor
copy is gathered into one block at the end. The portal shows "Writing sections
· 3 of 20"; such a run does not feed the time-per-question history.

**When sections are used**

- Up front, when the request reads as long (`longRequestReason`): a stated
  workload over three hours, work given in weeks, days or sessions ("six weeks
  of work"), more than 30 questions, or wording such as "holiday booklet" or
  "for two weeks". `outline.resolved` logs the reason and `sectionCount`.
- As a fallback, when a single call for one of these types runs out of time.
  The call is a stage that may split, so the first timeout records
  `stageRecovery[...].split` and the next worker writes sections instead of
  sending the same call again (`sections.fallback`, reason
  `one_call_timed_out`). A booklet whose content finished but whose quiz and
  tutor copy timed out keeps the content (`assessment_timed_out`).

**Checks on each section**

Each section is run through the document build's own validation as it is
written (diagram fields aside, which are filled later). One the build would
refuse is written again with the rule and the field as the reason
(`section_not_printable: must_be_a_string at custom.content[2].text`). On the
last attempt a Custom section drops the refused block
(`sections.blocks_left_out`) rather than fail, and the job warns the tutor
which section lost content (`RESOURCE_SECTION_CONTENT_LEFT_OUT`). A booklet's
quiz is checked the same way before it is saved. A resource written in sections
is never sent to the one-call whole-document repair, and one question the
build refuses is left out with a warning, as for a planned resource.

**Still one call**

An essay scaffold is one essay and an annotation task is one passage, so
neither has sections. They keep the RES-140 refusal, which now also reads
weeks, days and sessions (`longWorkRequested`) and points to Custom, Topic
booklet and Mixed review for a longer booklet.

The failed job can be retried: Retry runs it in sections.

## RES-162: finding where a job went wrong

Start here when a booklet failed, came out wrong or took too long.

```sh
cd backend/firebase/functions
npm run resources:trace -- JOB_ID            # one job's story, from Cloud Logging
npm run resources:trace -- --failures        # failed jobs of the last 7 days, and what they share
npm run resources:trace -- --file path/to/events.jsonl   # a local replay or a benchmark booklet
```

`--staging` reads staging, `--days N` sets how far back to read (Cloud Logging
keeps 30 days), `--verbose` adds every free-form line and `--json` prints the
summary as data. It only reads, and needs `gcloud` signed in. The job id is the
`resourceJobs` document id: it is in the portal's address bar when a resource's
details are open.

The trace prints, in order:

- **The request and the outcome.** Subject, year, resource type and answer
  mode (never a name or the prompt). A failure names the step, the code, the
  reason and the question: `FAILED at document.build · SCHEMA_INVALID ·
  (must_not_be_empty) · Question 4 · worksheet.questions[3].stem`.
- **Steps**, with the longest run of each. A long job is carried by many
  workers and each one logs the steps it replays, so the raw log of one job
  can run past 4,000 lines; the trace folds the repeats into `×19`.
- **Model calls by purpose**: how many, how many failed or were retried, the
  time and the tokens. Every call has a name: its `stageId` (`plan.v2`,
  `questions.3`) or its `purpose` (`bank.fit`, `bank.solve`, `diagram.fill`,
  `diagram.repair`, `diagram.judge`, `math.repair`, `editor.fix`,
  `question.replace_write`, `sourcing.text_plan`, and so on). A call logged as
  `(unnamed)` was made by a version from before 11 December 2026.
- **Problems**: every warning and error.
- **Decisions and repairs**: what the bank gave each diagram question and why
  the others were drawn (`bank.fill_resolved`, `bank.slot_drawn`), what the
  English bank gave each reading text (`sourcing.bank_resolved`,
  `sourcing.bank_fallback`), each diagram repair attempt and how it ended
  (`diagrams.repair_attempt`, `diagrams.repair_resolved`), a diagram look that
  disagreed (`diagrams.look_disagreed`), what the build tidied
  (`document.notes_removed`, `document.marks_removed`), page repairs, the
  editor's rounds, replaced questions and the email (`delivery.resolved`).

Rules the log now keeps, each held by a test in
`test/unit/resourceGenerationLogging.test.js`:

- **A field is never dropped silently.** `resourceEvent` logs only the fields
  listed in `FIELDS` (`src/resources/resourceLog.js`), so that a prompt, a
  booklet's words or a student's name can never reach the log. Twenty fields
  that callers passed were not on the list and vanished. `npm test` now runs
  with `RESOURCE_LOG_STRICT=1`, where an unlisted field throws; production
  still leaves it out and carries on. A new field is added to `FIELDS`.
- **Every model call has a name.** A new call site passes `stageId` (when its
  result is a step of its own) or `purpose` (a label for the log only). The
  purpose is no part of the request, so adding one never changes where a
  result is saved or repeats a call already paid for.
- **A fault in our own code is named as one.** A `TypeError` thrown while
  building a request used to be logged as `PROVIDER_FAILURE`. It is now
  `INTERNAL_ERROR` with `reason: TypeError at apiClient.js:242`. This is how
  the diagram look (RES-159) was found to have failed on every booklet: the
  request had no system prompt, the client refused it before sending, and an
  optional step that fails says nothing to the tutor.
- **An optional step that fails is a warning, not an error** (`optional:
  true` on its events), so an error in the log is a failed booklet.
- **A warning or error says so in the event** (`level`), so a local replay's
  `events.jsonl` reads the same as Cloud Logging.
- Code that is not handed the job (the document build) logs with
  `resourceNote`, against the job whose step it runs in. These lines used to
  carry no job id at all.

The job's last event (`job.completed`, `job.failed`) also carries the kind of
request, the warning codes, and how many questions were replaced, diagrams
left out and textbook questions used, so a search of final events finds the
jobs that lost something without opening each one:

```text
jsonPayload.message="resource_lifecycle" AND jsonPayload.event="job.completed" AND jsonPayload.droppedCount>0
```

## Weekly health check of the live generator

In a quiet week (school holidays) no tutor generates anything, so a deploy,
provider or settings change that broke the generator would go unseen until
term. `scripts/resourceHealthCheck.js` submits five fixed requests to
production as if a tutor had, waits for them and reports how each went:

```bash
cd backend/firebase/functions
node scripts/resourceHealthCheck.js --projectId=tenacity-tutoring-b8eb2                 # dry run
node scripts/resourceHealthCheck.js --projectId=tenacity-tutoring-b8eb2 --commit --yes  # submit and wait
node scripts/resourceHealthCheck.js --projectId=tenacity-tutoring-b8eb2 --report-only   # last run again
```

The requests come from the quality benchmark by id: a Year 7 diagram
worksheet, a Year 9 trigonometry paper (planned), a Year 10 quadratics booklet,
a Year 9 English reading paper (sourced texts) and a Year 9 visual-text
worksheet (a sourced image). They run through the deployed queue, Functions,
models, question bank and PDF converter, so a failure raises the usual alert.

The jobs are flagged `healthCheck: true` and name a placeholder student
(`resource-health-check`) that has no record. The resource portal never shows
them (queue, history, suggestions); the ETA, the bank Gaps tab and print health
leave them out; their lifecycle events carry `healthCheck: true`, so reports
can count tutors' resources on their own. They stay in Firestore so each run
can be compared with the last.

A run is **Holding** when every job finishes with its DOCX and PDF, and **Not
holding** when any fails, times out or comes back without a file. It writes
`summary.json` and `summary.md`, and exits 1 on a fault. A scheduled task on
Tom's Mac runs it every Monday and reports with the week's tutor numbers.


# Tenacity Platform — Change Log

A curated, human-readable record of what changed in this monorepo migration
and why. Unlike `git log`, entries are grouped by task, trivial commits are
omitted, and open follow-ups are tracked at the bottom.

## How to use / update this log

- Newest entries go at the top, directly under this section.
- One entry per task or piece of work, not per commit or file.
- Each entry: date, what changed (a few bullets, plain language), status,
  and Next steps only when there is a specific, real follow-up (not a
  generic "could be improved").
- Pull recurring open items into Open items / backlog rather than repeating
  them in every entry.

---

## Index

| Date | Entry |
| --- | --- |
| 2026-12-29 | [The question writer is told not to name points on a parallel-lines diagram (RES-168)](#2026-12-29--the-question-writer-is-told-not-to-name-points-on-a-parallel-lines-diagram-res-168) |
| 2026-12-15 | [The question writer is told where the parallel-lines diagram stops (RES-165)](#2026-12-15--the-question-writer-is-told-where-the-parallel-lines-diagram-stops-res-165) |
| 2026-12-15 | [A graph the page check resizes is no longer dropped from the booklet (RES-164)](#2026-12-15--a-graph-the-page-check-resizes-is-no-longer-dropped-from-the-booklet-res-164) |
| 2026-12-15 | [Parallel-lines diagrams can draw a ray that splits an angle (RES-166)](#2026-12-15--parallel-lines-diagrams-can-draw-a-ray-that-splits-an-angle-res-166) |
| 2026-12-14 | [PostHog gets the chat event that never fired, and attendance, waitlist, push and invoice events from the server (TP-42)](#2026-12-14--posthog-gets-the-chat-event-that-never-fired-and-attendance-waitlist-push-and-invoice-events-from-the-server-tp-42) |
| 2026-12-14 | [Parents are asked once for a Google review, on the app's home screen (MOB-72)](#2026-12-14--parents-are-asked-once-for-a-google-review-on-the-apps-home-screen-mob-72) |
| 2026-12-14 | [Accepting an enrolment can no longer overbook a class (AWP-28)](#2026-12-14--accepting-an-enrolment-can-no-longer-overbook-a-class-awp-28) |
| 2026-12-14 | [Money shows whether Xero is really connected (AWP-38)](#2026-12-14--money-shows-whether-xero-is-really-connected-awp-38) |
| 2026-12-14 | [A failed security check on registration no longer leaves a parent stuck (WEB-6)](#2026-12-14--a-failed-security-check-on-registration-no-longer-leaves-a-parent-stuck-web-6) |
| 2026-12-13 | [Admins edit a class and its students from the Classes page (AWP-40)](#2026-12-13--admins-edit-a-class-and-its-students-from-the-classes-page-awp-40) |
| 2026-12-11 | [Opus and Sol write booklets about equally well; Sol stays the default (RES-163)](#2026-12-11--opus-and-sol-write-booklets-about-equally-well-sol-stays-the-default-res-163) |
| 2026-12-11 | [One command shows where a resource job went wrong (RES-162)](#2026-12-11--one-command-shows-where-a-resource-job-went-wrong-res-162) |
| 2026-12-11 | [An editor reads every finished booklet and has its faults put right (RES-158)](#2026-12-11--an-editor-reads-every-finished-booklet-and-has-its-faults-put-right-res-158) |
| 2026-12-11 | [Reading texts and drawn diagrams are checked before the booklet depends on them (RES-159)](#2026-12-11--reading-texts-and-drawn-diagrams-are-checked-before-the-booklet-depends-on-them-res-159) |
| 2026-12-11 | [Page repairs reach the tutor (RES-161)](#2026-12-11--page-repairs-reach-the-tutor-res-161) |
| 2026-12-11 | [Years 5 and 6 English resources use plain words, and marking criteria drop their marks when marks are off (RES-160)](#2026-12-11--years-5-and-6-english-resources-use-plain-words-and-marking-criteria-drop-their-marks-when-marks-are-off-res-160) |
| 2026-12-11 | [The quality benchmark grades the PDF tutors receive (RES-157)](#2026-12-11--the-quality-benchmark-grades-the-pdf-tutors-receive-res-157) |
| 2026-12-10 | [Sketch questions get a grid that fits the graph (RES-150)](#2026-12-10--sketch-questions-get-a-grid-that-fits-the-graph-res-150) |
| 2026-12-10 | [Mark tags are removed when marks are off (RES-151)](#2026-12-10--mark-tags-are-removed-when-marks-are-off-res-151) |
| 2026-12-10 | [A diagnostic sub-topic label stays with its question (RES-152)](#2026-12-10--a-diagnostic-sub-topic-label-stays-with-its-question-res-152) |
| 2026-12-10 | [Booklet quiz answers get their own heading (RES-153)](#2026-12-10--booklet-quiz-answers-get-their-own-heading-res-153) |
| 2026-12-10 | [A textbook part swapped into a question must fit the stem above it (RES-154)](#2026-12-10--a-textbook-part-swapped-into-a-question-must-fit-the-stem-above-it-res-154) |
| 2026-12-10 | [Covers name the subject with a capital, and typed comparisons print as signs (RES-155)](#2026-12-10--covers-name-the-subject-with-a-capital-and-typed-comparisons-print-as-signs-res-155) |
| 2026-12-10 | [The quality benchmark knows long English answers are plans (RES-156)](#2026-12-10--the-quality-benchmark-knows-long-english-answers-are-plans-res-156) |
| 2026-12-10 | [Families enrol in Year 11 on the website; the interest form is retired (WEB-24)](#2026-12-10--families-enrol-in-year-11-on-the-website-the-interest-form-is-retired-web-24) |
| 2026-12-10 | [Mobile 3.5.1 (build 525)](#2026-12-10--mobile-351-build-525) |
| 2026-12-09 | [Admins set every detail of a class, and Year 11 levels can share one (AWP-39, MOB-74)](#2026-12-09--admins-set-every-detail-of-a-class-and-year-11-levels-can-share-one-awp-39-mob-74) |
| 2026-12-05 | [The new admin portal does everything the classic one did (AWP-37)](#2026-12-05--the-new-admin-portal-does-everything-the-classic-one-did-awp-37) |
| 2026-12-05 | [The term rollover activates a term added after the last one ended (TP-51)](#2026-12-05--the-term-rollover-activates-a-term-added-after-the-last-one-ended-tp-51) |
| 2026-12-05 | [The admin portal sends reminders, term invoices and emails itself (AWP-35)](#2026-12-05--the-admin-portal-sends-reminders-term-invoices-and-emails-itself-awp-35) |
| 2026-12-04 | [The admin portal is redesigned and runs on the live data (AWP-33, AWP-34)](#2026-12-04--the-admin-portal-is-redesigned-and-runs-on-the-live-data-awp-33-awp-34) |
| 2026-12-04 | [Registration offers "None of these times suit" (WEB-19)](#2026-12-04--registration-offers-none-of-these-times-suit-web-19) |
| 2026-12-04 | [Every website enquiry is saved as a lead (AWP-29)](#2026-12-04--every-website-enquiry-is-saved-as-a-lead-awp-29) |
| 2026-12-03 | [Website has a page for each nearby suburb (WEB-21)](#2026-12-03--website-has-a-page-for-each-nearby-suburb-web-21) |
| 2026-12-03 | [Xero "Pay now" payments mark invoices paid again (TP-50)](#2026-12-03--xero-pay-now-payments-mark-invoices-paid-again-tp-50) |
| 2026-12-03 | [A saved email address can be corrected or removed (RES-147)](#2026-12-03--a-saved-email-address-can-be-corrected-or-removed-res-147) |
| 2026-12-02 | [Long Custom resources, topic booklets, study guides and diagnostic tests finish: written in sections (RES-145)](#2026-12-02--long-custom-resources-topic-booklets-study-guides-and-diagnostic-tests-finish-written-in-sections-res-145) |
| 2026-12-02 | [A general AI repair behind the document build and the print check (RES-144)](#2026-12-02--a-general-ai-repair-behind-the-document-build-and-the-print-check-res-144) |
| 2026-12-02 | [Valid maths no longer holds a booklet back; one unfixable question is replaced (RES-143)](#2026-12-02--valid-maths-no-longer-holds-a-booklet-back-one-unfixable-question-is-replaced-res-143) |
| 2026-12-02 | [Finished resources can be emailed (RES-141)](#2026-12-02--finished-resources-can-be-emailed-res-141) |
| 2026-12-02 | [Long mixed reviews finish: written in batches, not one call (RES-140)](#2026-12-02--long-mixed-reviews-finish-written-in-batches-not-one-call-res-140) |
| 2026-12-01 | [Weekly health check of the live resource generator](#2026-12-01--weekly-health-check-of-the-live-resource-generator) |
| 2026-12-01 | [Every resource failure is named, and one bad question no longer fails a booklet (RES-134)](#2026-12-01--every-resource-failure-is-named-and-one-bad-question-no-longer-fails-a-booklet-res-134) |
| 2026-12-01 | [A question that needs a diagram that can't be made is replaced (RES-131)](#2026-12-01--a-question-that-needs-a-diagram-that-cant-be-made-is-replaced-res-131) |
| 2026-12-01 | [Graph point labels find a place instead of failing the diagram (RES-129)](#2026-12-01--graph-point-labels-find-a-place-instead-of-failing-the-diagram-res-129) |
| 2026-12-01 | [Maths bank diagrams: a fairer fit check, and every worked solution read before it prints (RES-138, RES-137)](#2026-12-01--maths-bank-diagrams-a-fairer-fit-check-and-every-worked-solution-read-before-it-prints-res-138-res-137) |
| 2026-12-01 | [Maths diagrams: any bank diagram of the right kind is used before one is drawn (RES-136)](#2026-12-01--maths-diagrams-any-bank-diagram-of-the-right-kind-is-used-before-one-is-drawn-res-136) |
| 2026-12-01 | [One bad question, plan or diagram no longer fails a booklet (RES-129)](#2026-12-01--one-bad-question-plan-or-diagram-no-longer-fails-a-booklet-res-129) |
| 2026-11-30 | [Booklets print from a checked PDF and repair themselves (RES-128)](#2026-11-30--booklets-print-from-a-checked-pdf-and-repair-themselves-res-128) |
| 2026-11-28 | [Website asks who to thank, shows the Google rating and links its social icons (WEB-17)](#2026-11-28--website-asks-who-to-thank-shows-the-google-rating-and-links-its-social-icons-web-17) |
| 2026-11-28 | [Admin portal and enrolment edits accept two new "how did you hear" choices (TP-48)](#2026-11-28--admin-portal-and-enrolment-edits-accept-two-new-how-did-you-hear-choices-tp-48) |
| 2026-11-27 | [Website gives search engines and AI assistants the basics to read (WEB-5)](#2026-11-27--website-gives-search-engines-and-ai-assistants-the-basics-to-read-web-5) |
| 2026-11-27 | [Names on the website forms saved in normal case, not all capitals (WEB-16)](#2026-11-27--names-on-the-website-forms-saved-in-normal-case-not-all-capitals-web-16) |
| 2026-11-26 | [Resource portal: one calmer, clearer look across every page (RES-85)](#2026-11-26--resource-portal-one-calmer-clearer-look-across-every-page-res-85) |
| 2026-11-26 | [Stimulus library: tutors can browse the English stimuli (RES-68)](#2026-11-26--stimulus-library-tutors-can-browse-the-english-stimuli-res-68) |
| 2026-11-26 | [Bank gaps: an admin tab showing where maths diagrams are drawn instead of taken from the bank (RES-74)](#2026-11-26--bank-gaps-an-admin-tab-showing-where-maths-diagrams-are-drawn-instead-of-taken-from-the-bank-res-74) |
| 2026-11-26 | [Generation ETA measured from logged reports; finishing time added (RES-93, partly)](#2026-11-26--generation-eta-measured-from-logged-reports-finishing-time-added-res-93-partly) |
| 2026-11-26 | [Question bank sources ready for the Year → Topic Drive layout (RES-121)](#2026-11-26--question-bank-sources-ready-for-the-year--topic-drive-layout-res-121) |
| 2026-11-26 | [No near-blank pages; answer lines stay with their question; diagram label and spacing fixes (RES-40)](#2026-11-26--no-near-blank-pages-answer-lines-stay-with-their-question-diagram-label-and-spacing-fixes-res-40) |
| 2026-11-26 | [Contents page shows in the PDF preview (RES-124)](#2026-11-26--contents-page-shows-in-the-pdf-preview-res-124) |
| 2026-11-24 | [Resource assistant: the planning chat recommends what to make and knows what the generator can do (RES-102)](#2026-11-24--resource-assistant-the-planning-chat-recommends-what-to-make-and-knows-what-the-generator-can-do-res-102) |
| 2026-11-24 | [Photos, scans, PowerPoint, Excel and older Word files as reference files (RES-122)](#2026-11-24--photos-scans-powerpoint-excel-and-older-word-files-as-reference-files-res-122) |
| 2026-11-23 | [Worksheet contents and section headings; a missing diagram is asked for again; Retry survives a double-click (RES-123)](#2026-11-23--worksheet-contents-and-section-headings-a-missing-diagram-is-asked-for-again-retry-survives-a-double-click-res-123) |
| 2026-11-23 | [Contact form checks for bots (WEB-14)](#2026-11-23--contact-form-checks-for-bots-web-14) |
| 2026-11-19 | [Website emails name the missing SendGrid setting (WEB-13)](#2026-11-19--website-emails-name-the-missing-sendgrid-setting-web-13) |
| 2026-11-19 | [PDF previews show maths equations again; converter pinned to Gotenberg 8.40.0 (RES-118)](#2026-11-19--pdf-previews-show-maths-equations-again-converter-pinned-to-gotenberg-8400-res-118) |
| 2026-11-19 | [Visual check of the printed pages before delivery (RES-49)](#2026-11-19--visual-check-of-the-printed-pages-before-delivery-res-49) |
| 2026-11-18 | [Flagging a textbook question can take it out of use until an admin reviews it (RES-103)](#2026-11-18--flagging-a-textbook-question-can-take-it-out-of-use-until-an-admin-reviews-it-res-103) |
| 2026-11-18 | [Diagram questions don't repeat what the diagram shows (RES-117)](#2026-11-18--diagram-questions-dont-repeat-what-the-diagram-shows-res-117) |
| 2026-11-18 | [Stories inside collections print the right story; a missing named text asks the tutor (RES-101)](#2026-11-18--stories-inside-collections-print-the-right-story-a-missing-named-text-asks-the-tutor-res-101) |
| 2026-11-18 | [Two resource jobs per account (RES-112)](#2026-11-18--two-resource-jobs-per-account-res-112) |
| 2026-11-18 | [Maths diagrams match their questions (RES-115)](#2026-11-18--maths-diagrams-match-their-questions-res-115) |
| 2026-11-18 | [Internal generator notes kept out of resources (RES-114)](#2026-11-18--internal-generator-notes-kept-out-of-resources-res-114) |
| 2026-11-18 | [Classic poems source cleanly from Wikisource again (RES-116)](#2026-11-18--classic-poems-source-cleanly-from-wikisource-again-res-116) |
| 2026-11-18 | [Quality benchmark for maths and English resources (RES-113)](#2026-11-18--quality-benchmark-for-maths-and-english-resources-res-113) |
| 2026-11-12 | [Saved stages survive deploys; two-job pilot ready behind a flag (RES-110, RES-111, RES-112)](#2026-11-12--saved-stages-survive-deploys-two-job-pilot-ready-behind-a-flag-res-110-res-111-res-112) |
| 2026-11-12 | [No-answers maths resources use the question bank again (RES-109)](#2026-11-12--no-answers-maths-resources-use-the-question-bank-again-res-109) |
| 2026-11-12 | [Question totals come from the planner, not a regex (RES-108)](#2026-11-12--question-totals-come-from-the-planner-not-a-regex-res-108) |
| 2026-11-11 | [Bank diagrams cleaned to black, white and grey (RES-107)](#2026-11-11--bank-diagrams-cleaned-to-black-white-and-grey-res-107) |
| 2026-11-11 | [Mobile 3.5.0 (build 524)](#2026-11-11--mobile-350-build-524) |
| 2026-11-11 | [Warnings only flag problems in the finished resource (RES-106)](#2026-11-11--warnings-only-flag-problems-in-the-finished-resource-res-106) |
| 2026-11-10 | [Files no Function loads no longer force a full deploy (TP-46)](#2026-11-10--files-no-function-loads-no-longer-force-a-full-deploy-tp-46) |
| 2026-11-10 | [Vague resource requests ask the tutor instead of failing (RES-105)](#2026-11-10--vague-resource-requests-ask-the-tutor-instead-of-failing-res-105) |
| 2026-11-10 | [Question bank admin page: browse, hide, restore and correct the whole bank (RES-104)](#2026-11-10--question-bank-admin-page-browse-hide-restore-and-correct-the-whole-bank-res-104) |
| 2026-11-09 | [Functions deploys ship only what changed (TP-44)](#2026-11-09--functions-deploys-ship-only-what-changed-tp-44) |
| 2026-11-09 | [Group chats can be named and their members changed (MOB-70)](#2026-11-09--group-chats-can-be-named-and-their-members-changed-mob-70) |
| 2026-11-09 | [TETAL marking is for analytical tasks only](#2026-11-09--tetal-marking-is-for-analytical-tasks-only) |
| 2026-11-09 | [English texts and images come from the bank first (RES-78)](#2026-11-09--english-texts-and-images-come-from-the-bank-first-res-78) |
| 2026-11-09 | [Warnings stay out of the document; papers are repaired to fit the sitting; better English ETA (RES-95, RES-89, RES-93)](#2026-11-09--warnings-stay-out-of-the-document-papers-are-repaired-to-fit-the-sitting-better-english-eta-res-95-res-89-res-93) |
| 2026-11-08 | [English images are checked before printing, and print full width (RES-97)](#2026-11-08--english-images-are-checked-before-printing-and-print-full-width-res-97) |
| 2026-11-08 | [English DOCX: no stranded booklet page, readable long marking-guide rows (RES-92, RES-99)](#2026-11-08--english-docx-no-stranded-booklet-page-readable-long-marking-guide-rows-res-92-res-99) |
| 2026-11-08 | [English papers: texts in the booklet with source lines, task-only questions, real extracts (RES-96, RES-98, RES-100, RES-88, RES-11)](#2026-11-08--english-papers-texts-in-the-booklet-with-source-lines-task-only-questions-real-extracts-res-96-res-98-res-100-res-88-res-11) |
| 2026-11-08 | [Production Functions deploys ride out Google's "Failed to list functions" (TP-45)](#2026-11-08--production-functions-deploys-ride-out-googles-failed-to-list-functions-tp-45) |
| 2026-11-07 | [Two model slips no longer fail a finished paper (RES-51)](#2026-11-07--two-model-slips-no-longer-fail-a-finished-paper-res-51) |
| 2026-11-07 | [A stopped plan says why, e.g. a subject mismatch (RES-51)](#2026-11-07--a-stopped-plan-says-why-eg-a-subject-mismatch-res-51) |
| 2026-11-07 | [English papers: answers see every text, options lettered once, clean section headings (RES-91, RES-90, RES-50)](#2026-11-07--english-papers-answers-see-every-text-options-lettered-once-clean-section-headings-res-91-res-90-res-50) |
| 2026-11-07 | [English resources with a photo build again, and a failed build no longer hangs at 99% (RES-94)](#2026-11-07--english-resources-with-a-photo-build-again-and-a-failed-build-no-longer-hangs-at-99-res-94) |
| 2026-11-07 | [Live queue: steady progress bar, single ETA, no false "Queued" (RES-84)](#2026-11-07--live-queue-steady-progress-bar-single-eta-no-false-queued-res-84) |
| 2026-11-06 | [Booklet polish: answer space by question type, headings kept with tables, criteria without answers (RES-20, RES-33, RES-48)](#2026-11-06--booklet-polish-answer-space-by-question-type-headings-kept-with-tables-criteria-without-answers-res-20-res-33-res-48) |
| 2026-11-06 | [Textbook questions are no longer dropped over the writer's arithmetic (RES-82)](#2026-11-06--textbook-questions-are-no-longer-dropped-over-the-writers-arithmetic-res-82) |
| 2026-11-06 | [Textbook diagrams decide the question, not the other way round (RES-80)](#2026-11-06--textbook-diagrams-decide-the-question-not-the-other-way-round-res-80) |
| 2026-11-06 | [Questions with diagrams: diagram beside the question, answer lines alongside (RES-81)](#2026-11-06--questions-with-diagrams-diagram-beside-the-question-answer-lines-alongside-res-81) |
| 2026-11-06 | [Question bank: textbook questions carry the book's own answers (RES-63)](#2026-11-06--question-bank-textbook-questions-carry-the-books-own-answers-res-63) |
| 2026-11-06 | [English bank: embeddings and search, with the stimulus year rule (RES-77)](#2026-11-06--english-bank-embeddings-and-search-with-the-stimulus-year-rule-res-77) |
| 2026-11-06 | [English bank: passages, questions, guides and set texts extracted (RES-66, RES-67)](#2026-11-06--english-bank-passages-questions-guides-and-set-texts-extracted-res-66-res-67) |
| 2026-11-06 | [Question bank matching follows the brief: difficulty, year ±1, restate or adapt (RES-76)](#2026-11-06--question-bank-matching-follows-the-brief-difficulty-year-1-restate-or-adapt-res-76) |
| 2026-11-06 | [Question bank: THSC Year 11-12 papers (RES-69)](#2026-11-06--question-bank-thsc-year-11-12-papers-res-69) |
| 2026-11-05 | [Resource portal: progress bar, steps and ETA while generating (RES-73)](#2026-11-05--resource-portal-progress-bar-steps-and-eta-while-generating-res-73) |
| 2026-11-05 | [Every maths diagram comes from the question bank first (RES-71)](#2026-11-05--every-maths-diagram-comes-from-the-question-bank-first-res-71) |
| 2026-11-05 | [Resource generation: topic quotes and labels no longer fail a paper (RES-72)](#2026-11-05--resource-generation-topic-quotes-and-labels-no-longer-fail-a-paper-res-72) |
| 2026-11-05 | [English bank: stimulus taxonomy, page schema and records (RES-64)](#2026-11-05--english-bank-stimulus-taxonomy-page-schema-and-records-res-64) |
| 2026-11-05 | [English bank: which Drive files to extract, with guides paired to papers (RES-65)](#2026-11-05--english-bank-which-drive-files-to-extract-with-guides-paired-to-papers-res-65) |
| 2026-11-05 | [Resource generation: diagrams work on GPT, failures stop repeating (RES-70)](#2026-11-05--resource-generation-diagrams-work-on-gpt-failures-stop-repeating-res-70) |
| 2026-11-05 | [English bank: THSC and NESA Year 12 English papers in Drive (RES-65)](#2026-11-05--english-bank-thsc-and-nesa-year-12-english-papers-in-drive-res-65) |
| 2026-11-05 | [Question bank: weekly update from Drive (RES-62)](#2026-11-05--question-bank-weekly-update-from-drive-res-62) |
| 2026-11-05 | [Question bank: tutors flag textbook questions, admins fix or hide them (RES-61)](#2026-11-05--question-bank-tutors-flag-textbook-questions-admins-fix-or-hide-them-res-61) |
| 2026-11-05 | [Generator: textbook questions with their original diagrams (RES-60)](#2026-11-05--generator-textbook-questions-with-their-original-diagrams-res-60) |
| 2026-11-05 | [Question bank: production backfill complete, 73,290 live questions](#2026-11-05--question-bank-production-backfill-complete-73290-live-questions) |
| 2026-11-04 | [Question bank: search and duplicates across editions (RES-59)](#2026-11-04--question-bank-search-and-duplicates-across-editions-res-59) |
| 2026-11-04 | [Question bank: difficulty ratings, THSC past papers, Years 9-10 first](#2026-11-04--question-bank-difficulty-ratings-thsc-past-papers-years-9-10-first) |
| 2026-11-04 | [Question bank: a proof-of-concept booklet from original diagrams](#2026-11-04--question-bank-a-proof-of-concept-booklet-from-original-diagrams) |
| 2026-11-04 | [Question bank: quality check passed (RES-58)](#2026-11-04--question-bank-quality-check-passed-res-58) |
| 2026-11-04 | [Question bank: extracting questions and diagrams through the Batch API (RES-57)](#2026-11-04--question-bank-extracting-questions-and-diagrams-through-the-batch-api-res-57) |
| 2026-11-04 | [Question bank: which Drive files to extract from (RES-56)](#2026-11-04--question-bank-which-drive-files-to-extract-from-res-56) |
| 2026-11-03 | [Sizing the Drive resources and testing extraction on random pages (RES-54)](#2026-11-03--sizing-the-drive-resources-and-testing-extraction-on-random-pages-res-54) |
| 2026-11-03 | [Pilot: lifting questions and diagrams out of the Drive resources (RES-54)](#2026-11-03--pilot-lifting-questions-and-diagrams-out-of-the-drive-resources-res-54) |
| 2026-10-29 | [Mobile 3.4.0 (build 523)](#2026-10-29--mobile-340-build-523) |
| 2026-10-29 | [The app is released to both stores from the command line (MOB-67)](#2026-10-29--the-app-is-released-to-both-stores-from-the-command-line-mob-67) |
| 2026-10-29 | [Parents can respond to feedback (MOB-52)](#2026-10-29--parents-can-respond-to-feedback-mob-52) |
| 2026-10-24 | [Parents can open invoice PDFs: Storage rules can read Firestore (TP-41)](#2026-10-24--parents-can-open-invoice-pdfs-storage-rules-can-read-firestore-tp-41) |
| 2026-10-23 | [Functions deploys can approve a minimum-bill increase (TP-40)](#2026-10-23--functions-deploys-can-approve-a-minimum-bill-increase-tp-40) |
| 2026-10-23 | [Booking a one-off no longer keeps families waiting (MOB-55)](#2026-10-23--booking-a-one-off-no-longer-keeps-families-waiting-mob-55) |
| 2026-10-22 | [A failed generation step no longer loops a resource forever (RES-47)](#2026-10-22--a-failed-generation-step-no-longer-loops-a-resource-forever-res-47) |
| 2026-10-21 | [Admins can send unsynced invoices to Xero from the portal (AWP-27)](#2026-10-21--admins-can-send-unsynced-invoices-to-xero-from-the-portal-awp-27) |
| 2026-10-21 | [Invoice PDF failures are recorded, and "Opening payment…" no longer lingers (MOB-66)](#2026-10-21--invoice-pdf-failures-are-recorded-and-opening-payment-no-longer-lingers-mob-66) |
| 2026-10-21 | [Xero calls work again after the memory fix broke them (TP-39)](#2026-10-21--xero-calls-work-again-after-the-memory-fix-broke-them-tp-39) |
| 2026-10-21 | [Parents are offered "Book a class", not just a one-off (MOB-56)](#2026-10-21--parents-are-offered-book-a-class-not-just-a-one-off-mob-56) |
| 2026-10-21 | [Booking a one-off with a lesson token now uses the token (MOB-64)](#2026-10-21--booking-a-one-off-with-a-lesson-token-now-uses-the-token-mob-64) |
| 2026-10-20 | [Maths that won't format is repaired, or the resource is held back (RES-45)](#2026-10-20--maths-that-wont-format-is-repaired-or-the-resource-is-held-back-res-45) |
| 2026-10-20 | [Large resources resume from saved stages instead of restarting (RES-44)](#2026-10-20--large-resources-resume-from-saved-stages-instead-of-restarting-res-44) |
| 2026-10-16 | [Staff can start group chats (MOB-54)](#2026-10-16--staff-can-start-group-chats-mob-54) |
| 2026-10-16 | [Mobile 3.3.0 (build 521)](#2026-10-16--mobile-330-build-521) |
| 2026-10-15 | [A second class's feedback no longer overwrites the first (MOB-61)](#2026-10-15--a-second-classs-feedback-no-longer-overwrites-the-first-mob-61) |
| 2026-10-15 | [Functions no longer run out of memory at startup (TP-37)](#2026-10-15--functions-no-longer-run-out-of-memory-at-startup-tp-37) |
| 2026-10-15 | [Session replay starts on the portals and in the app](#2026-10-15--session-replay-starts-on-the-portals-and-in-the-app) |
| 2026-10-15 | [The app reports what parents do, with session replay (MOB-60)](#2026-10-15--the-app-reports-what-parents-do-with-session-replay-mob-60) |
| 2026-10-15 | [Staging sends to PostHog, filtered out of dashboards (TP-36)](#2026-10-15--staging-sends-to-posthog-filtered-out-of-dashboards-tp-36) |
| 2026-10-15 | [Website registration is recorded in session replay (WEB-10)](#2026-10-15--website-registration-is-recorded-in-session-replay-web-10) |
| 2026-10-15 | [The admin portal reports errors, with session replay (AWP-26)](#2026-10-15--the-admin-portal-reports-errors-with-session-replay-awp-26) |
| 2026-10-15 | [The resource portal reports tutor usage, with session replay (RES-43)](#2026-10-15--the-resource-portal-reports-tutor-usage-with-session-replay-res-43) |
| 2026-10-15 | [PostHog shows what families do, by name (TP-35)](#2026-10-15--posthog-shows-what-families-do-by-name-tp-35) |
| 2026-10-14 | [The Terms & Conditions are a web page, not a PDF (WEB-9)](#2026-10-14--the-terms--conditions-are-a-web-page-not-a-pdf-web-9) |
| 2026-10-14 | [Resource generation reports every AI call to PostHog (RES-42)](#2026-10-14--resource-generation-reports-every-ai-call-to-posthog-res-42) |
| 2026-10-14 | [The app reports how it's used, with terms that say so (MOB-59)](#2026-10-14--the-app-reports-how-its-used-with-terms-that-say-so-mob-59) |
| 2026-10-13 | [The website reports where families drop out, with a privacy page (WEB-8)](#2026-10-13--the-website-reports-where-families-drop-out-with-a-privacy-page-web-8) |
| 2026-10-13 | [Mobile 3.2.0 (build 520)](#2026-10-13--mobile-320-build-520) |
| 2026-10-13 | [Nobody can be booked or swapped into a cancelled class (MOB-58)](#2026-10-13--nobody-can-be-booked-or-swapped-into-a-cancelled-class-mob-58) |
| 2026-10-12 | [A parent's permanent enrolment no longer fails after it succeeds (MOB-57)](#2026-10-12--a-parents-permanent-enrolment-no-longer-fails-after-it-succeeds-mob-57) |
| 2026-10-09 | [Referral links open enrolment with the referrer attached (WEB-7)](#2026-10-09--referral-links-open-enrolment-with-the-referrer-attached-web-7) |
| 2026-10-09 | [Admins see who referred whom and tick off rewards (AWP-25)](#2026-10-09--admins-see-who-referred-whom-and-tick-off-rewards-awp-25) |
| 2026-10-09 | [The app asks parents to refer a friend at good moments (MOB-51)](#2026-10-09--the-app-asks-parents-to-refer-a-friend-at-good-moments-mob-51) |
| 2026-10-09 | [Parents get a referral link, and accepted referrals are recorded (TP-33)](#2026-10-09--parents-get-a-referral-link-and-accepted-referrals-are-recorded-tp-33) |
| 2026-10-08 | [The README describes the repo as it is today (TP-26)](#2026-10-08--the-readme-describes-the-repo-as-it-is-today-tp-26) |
| 2026-10-08 | [Maths renders as written: money, sets, ratios, accents, worked examples (RES-31)](#2026-10-08--maths-renders-as-written-money-sets-ratios-accents-worked-examples-res-31) |
| 2026-10-07 | [English resources teach and mark the Tenacity way (RES-37)](#2026-10-07--english-resources-teach-and-mark-the-tenacity-way-res-37) |
| 2026-10-07 | [Resources move to GPT-6.1 Sol, and models switch without a deploy (RES-39)](#2026-10-07--resources-move-to-gpt-61-sol-and-models-switch-without-a-deploy-res-39) |
| 2026-10-07 | [Talk a resource through with AI before generating it (RES-24)](#2026-10-07--talk-a-resource-through-with-ai-before-generating-it-res-24) |
| 2026-10-07 | [Answer modes give what they promise: criteria only, or the full answer (RES-36)](#2026-10-07--answer-modes-give-what-they-promise-criteria-only-or-the-full-answer-res-36) |
| 2026-09-24 | [Superscripts and subscripts render everywhere, or the tutor is told (RES-19)](#2026-09-24--superscripts-and-subscripts-render-everywhere-or-the-tutor-is-told-res-19) |
| 2026-09-24 | [Rules reach staging before production, automatically](#2026-09-24--rules-reach-staging-before-production-automatically) |
| 2026-09-24 | [Vercel stops building previews for non-website pushes](#2026-09-24--vercel-stops-building-previews-for-non-website-pushes) |
| 2026-09-23 | [Resources move to Opus 5.5, and model upgrades become one line (RES-35)](#2026-09-23--resources-move-to-opus-55-and-model-upgrades-become-one-line-res-35) |
| 2026-09-18 | [The generation model is out of the way, and defaults to Sol (RES-27)](#2026-09-18--the-generation-model-is-out-of-the-way-and-defaults-to-sol-res-27) |
| 2026-09-18 | [A broken diagram gets three attempts before it is dropped (RES-34)](#2026-09-18--a-broken-diagram-gets-three-attempts-before-it-is-dropped-res-34) |
| 2026-09-17 | [Booklets open with a contents page and sections keep their formatting (RES-30, RES-32)](#2026-09-17--booklets-open-with-a-contents-page-and-sections-keep-their-formatting-res-30-res-32) |
| 2026-09-14 | [The website says Year 5 to the HSC, with Year 11 from 2027 (WEB-3)](#2026-09-14--the-website-says-year-5-to-the-hsc-with-year-11-from-2027-web-3) |
| 2026-09-11 | [Mobile 3.1.0 build 519, raised to iOS 15 and Android API 36](#2026-09-11--mobile-310-build-519-raised-to-ios-15-and-android-api-36) |
| 2026-09-10 | [Tutors hear about a shift an hour after the admins do (MOB-50)](#2026-09-10--tutors-hear-about-a-shift-an-hour-after-the-admins-do-mob-50) |
| 2026-09-10 | [Queued messages stay visible in the inbox and chat (MOB-49)](#2026-09-10--queued-messages-stay-visible-in-the-inbox-and-chat-mob-49) |
| 2026-09-09 | [Mobile 3.1.0 (build 515) prepared for release](#2026-09-09--mobile-310-build-515-prepared-for-release) |
| 2026-09-09 | [Bookings for a class running today close at 9am (MOB-48)](#2026-09-09--bookings-for-a-class-running-today-close-at-9am-mob-48) |
| 2026-09-08 | [Overstaffed classes say so on the admin timetable (MOB-8)](#2026-09-08--overstaffed-classes-say-so-on-the-admin-timetable-mob-8) |
| 2026-09-08 | [Staging could not load the admin timetable at all](#2026-09-08--staging-could-not-load-the-admin-timetable-at-all) |
| 2026-09-07 | [Failures stopped blaming the user's wifi (MOB-26)](#2026-09-07--failures-stopped-blaming-the-users-wifi-mob-26) |
| 2026-09-06 | [MOB-39 and TP-22 merged; a stale start-week could still be accepted](#2026-09-06--mob-39-and-tp-22-merged-a-stale-start-week-could-still-be-accepted) |
| 2026-09-03 | [Permanent enrolment was two megabytes over its memory limit](#2026-09-03--permanent-enrolment-was-two-megabytes-over-its-memory-limit) |
| 2026-09-02 | [Staging seeds a class holding both of one parent's children](#2026-09-02--staging-seeds-a-class-holding-both-of-one-parents-children) |
| 2026-09-02 | [A run script for the app's flavour, and no picker with one option (MOB-39)](#2026-09-02--a-run-script-for-the-apps-flavour-and-no-picker-with-one-option-mob-39) |
| 2026-09-02 | [Parents choose when a permanent class swap starts (MOB-39)](#2026-09-02--parents-choose-when-a-permanent-class-swap-starts-mob-39) |
| 2026-09-02 | [Permanent swaps could put five students in a room built for four (MOB-38)](#2026-09-02--permanent-swaps-could-put-five-students-in-a-room-built-for-four-mob-38) |
| 2026-09-02 | [Chat attachments had no storage rule at all (TP-21)](#2026-09-02--chat-attachments-had-no-storage-rule-at-all-tp-21) |
| 2026-09-01 | [Staging rules drift is now noticed, not remembered (TP-19)](#2026-09-01--staging-rules-drift-is-now-noticed-not-remembered-tp-19) |
| 2026-09-01 | [Photos and files survive leaving the conversation (MOB-37)](#2026-09-01--photos-and-files-survive-leaving-the-conversation-mob-37) |
| 2026-09-01 | [Chat notifications behave the same on iPhone and Android (MOB-46)](#2026-09-01--chat-notifications-behave-the-same-on-iphone-and-android-mob-46) |
| 2026-09-01 | [Security rules are now tested against what the app writes (TP-18)](#2026-09-01--security-rules-are-now-tested-against-what-the-app-writes-tp-18) |
| 2026-09-01 | [Opening a conversation no longer downloads all of it (MOB-41/42/43)](#2026-09-01--opening-a-conversation-no-longer-downloads-all-of-it-mob-414243) |
| 2026-09-01 | [A sent message no longer depends on the screen that sent it (MOB-36)](#2026-09-01--a-sent-message-no-longer-depends-on-the-screen-that-sent-it-mob-36) |
| 2026-09-01 | [Messages read on screen stayed unread (MOB-40)](#2026-09-01--messages-read-on-screen-stayed-unread-mob-40) |
| 2026-08-31 | [Generated questions and passages no longer credit themselves (RES-28)](#2026-08-31--generated-questions-and-passages-no-longer-credit-themselves-res-28) |
| 2026-08-30 | [English resources can carry sourced visual stimuli (RES-22)](#2026-08-30--english-resources-can-carry-sourced-visual-stimuli-res-22) |
| 2026-08-28 | [The Functions deploy redeployed all 91 Functions every time (TP-17)](#2026-08-28--the-functions-deploy-redeployed-all-91-functions-every-time-tp-17) |
| 2026-08-28 | [Errors showed users raw Dart stack traces (MOB-32/33/34/35)](#2026-08-28--errors-showed-users-raw-dart-stack-traces-mob-32333435) |
| 2026-08-27 | [Sent messages appeared twice for a second (MOB-31)](#2026-08-27--sent-messages-appeared-twice-for-a-second-mob-31) |
| 2026-08-26 | [Firestore index deploys blocked by a new Google API field (TP-15)](#2026-08-26--firestore-index-deploys-blocked-by-a-new-google-api-field-tp-15) |
| 2026-08-26 | [The Functions deploy counted its batches from a literal](#2026-08-26--the-functions-deploy-counted-its-batches-from-a-literal) |
| 2026-08-26 | [Tutors can revise a generated resource instead of starting again (RES-23)](#2026-08-26--tutors-can-revise-a-generated-resource-instead-of-starting-again-res-23) |
| 2026-08-26 | [Mobile release 3.0.2 (build 514)](#2026-08-26--mobile-release-302-build-514) |
| 2026-08-26 | [Booting the app flashed the terms and conditions screen (MOB-29)](#2026-08-26--booting-the-app-flashed-the-terms-and-conditions-screen-mob-29) |
| 2026-08-25 | [The typing indicator in messages was stuck on, or missing (MOB-27)](#2026-08-25--the-typing-indicator-in-messages-was-stuck-on-or-missing-mob-27) |
| 2026-08-25 | [Notification hardening is fully deployed](#2026-08-25--notification-hardening-is-fully-deployed) |
| 2026-08-23 | [Notifications can now be sent by naming what happened](#2026-08-23--notifications-can-now-be-sent-by-naming-what-happened) |
| 2026-08-23 | [Unenrolling a student no longer sends admins twenty notifications](#2026-08-23--unenrolling-a-student-no-longer-sends-admins-twenty-notifications) |
| 2026-08-23 | [Every notification is now recorded, and dead devices are cleaned up](#2026-08-23--every-notification-is-now-recorded-and-dead-devices-are-cleaned-up) |
| 2026-08-22 | [Deleted the dead duplicate notification code](#2026-08-22--deleted-the-dead-duplicate-notification-code) |
| 2026-08-21 | [Stopped a class swap firing twenty admin notifications](#2026-08-21--stopped-a-class-swap-firing-twenty-admin-notifications) |
| 2026-08-20 | [Chat messages could revert to the compose box or send twice (MOB-21)](#2026-08-20--chat-messages-could-revert-to-the-compose-box-or-send-twice-mob-21) |
| 2026-08-20 | [Booklets dropped multiple-choice options and collapsed dot points (RES-16)](#2026-08-20--booklets-dropped-multiple-choice-options-and-collapsed-dot-points-res-16) |
| 2026-08-20 | [Portal Hosting smoke test had no room for propagation lag](#2026-08-20--portal-hosting-smoke-test-had-no-room-for-propagation-lag) |
| 2026-08-20 | [Every toast on the weekly update page was throwing instead of showing](#2026-08-20--every-toast-on-the-weekly-update-page-was-throwing-instead-of-showing) |
| 2026-08-20 | [The weekly update is edited in its own preview](#2026-08-20--the-weekly-update-is-edited-in-its-own-preview) |
| 2026-08-20 | [The weekly parent email is built from blocks](#2026-08-20--the-weekly-parent-email-is-built-from-blocks) |
| 2026-08-19 | [Admin portal installs as a mobile web app](#2026-08-19--admin-portal-installs-as-a-mobile-web-app) |
| 2026-08-19 | [Notified absences now reach the tutor and admin screens](#2026-08-19--notified-absences-now-reach-the-tutor-and-admin-screens) |
| 2026-08-18 | [Mobile release 3.0.1 (build 513)](#2026-08-18--mobile-release-301-build-513) |
| 2026-08-18 | [Resource history rows no longer squash the heading](#2026-08-18--resource-history-rows-no-longer-squash-the-heading) |
| 2026-08-18 | [Tutors can edit a past resource before generating it again](#2026-08-18--tutors-can-edit-a-past-resource-before-generating-it-again) |
| 2026-08-18 | [Tutors can correct feedback after sending it](#2026-08-18--tutors-can-correct-feedback-after-sending-it) |
| 2026-08-18 | [Messages vanished after leaving the inbox and coming back](#2026-08-18--messages-vanished-after-leaving-the-inbox-and-coming-back) |
| 2026-08-17 | [What the admin console calls "needs action"](#2026-08-17--what-the-admin-console-calls-needs-action) |
| 2026-08-17 | [Admin timetable gained a week view and its class lists](#2026-08-17--admin-timetable-gained-a-week-view-and-its-class-lists) |
| 2026-08-17 | [Loading screens now show the shape of what is coming](#2026-08-17--loading-screens-now-show-the-shape-of-what-is-coming) |
| 2026-08-16 | [The messages screen no longer calls everyone "Unknown"](#2026-08-16--the-messages-screen-no-longer-calls-everyone-unknown) |
| 2026-08-15 | [Maths resources are now generated against a fixed schema too](#2026-08-15--maths-resources-are-now-generated-against-a-fixed-schema-too) |
| 2026-08-15 | [Resources no longer invent their own reading texts](#2026-08-15--resources-no-longer-invent-their-own-reading-texts) |
| 2026-08-15 | [English resources are now generated against a fixed schema](#2026-08-15--english-resources-are-now-generated-against-a-fixed-schema) |
| 2026-08-14 | [Teaching resources now generated by a stronger AI model](#2026-08-14--teaching-resources-now-generated-by-a-stronger-ai-model) |
| 2026-08-14 | [Teaching resources moved to their own portal](#2026-08-14--teaching-resources-moved-to-their-own-portal) |
| 2026-08-13 | [Parents could not send messages](#2026-08-13--parents-could-not-send-messages) |
| 2026-08-13 | [Chats with deleted accounts no longer haunt the inbox](#2026-08-13--chats-with-deleted-accounts-no-longer-haunt-the-inbox) |
| 2026-08-12 | [A staging environment for the mobile app](#2026-08-12--a-staging-environment-for-the-mobile-app) |
| 2026-08-11 | [Branded the weekly parent email and gave it a preview](#2026-08-11--branded-the-weekly-parent-email-and-gave-it-a-preview) |
| 2026-08-10 | [Weekly parent email](#2026-08-10--weekly-parent-email) |
| 2026-08-06 | [One-off bookings no longer depend on the phone](#2026-08-06--one-off-bookings-no-longer-depend-on-the-phone) |
| 2026-08-06 | [A paid one-off booking was lost when verification crashed](#2026-08-06--a-paid-one-off-booking-was-lost-when-verification-crashed) |
| 2026-08-05 | [Xero-paid invoices were never recorded as paid](#2026-08-05--xero-paid-invoices-were-never-recorded-as-paid) |
| 2026-08-05 | [Rules deployment pipeline could not ship a real content change](#2026-08-05--rules-deployment-pipeline-could-not-ship-a-real-content-change) |
| 2026-08-04 | [Admin parent feedback results page](#2026-08-04--admin-parent-feedback-results-page) |
| 2026-08-04 | [Parent feedback survey](#2026-08-04--parent-feedback-survey) |
| 2026-08-04 | [Instant tab switching in the mobile app](#2026-08-04--instant-tab-switching-in-the-mobile-app) |
| 2026-08-04 | [Attendance sessions were recording the wrong week](#2026-08-04--attendance-sessions-were-recording-the-wrong-week) |
| 2026-08-03 | [Year 11 information sheet download](#2026-08-03--year-11-information-sheet-download) |
| 2026-07-31 | [Year 11 interest admin screen](#2026-07-31--year-11-interest-admin-screen) |
| 2026-07-31 | [Year 11 class interest form](#2026-07-31--year-11-class-interest-form) |
| 2026-07-29 | [Firestore rules deployed; New enrol picker and feedback-due row](#2026-07-29--firestore-rules-deployed-new-enrol-picker-and-feedback-due-row) |
| 2026-07-29 | [Admin V3 screens visually accepted](#2026-07-29--admin-v3-screens-visually-accepted) |
| 2026-07-29 | [Last reachable legacy mobile flows moved to V3](#2026-07-29--last-reachable-legacy-mobile-flows-moved-to-v3) |
| 2026-07-29 | [Deleted the dead legacy code left by the redesign](#2026-07-29--deleted-the-dead-legacy-code-left-by-the-redesign) |
| 2026-07-29 | [Two tutors can now mark one roll](#2026-07-29--two-tutors-can-now-mark-one-roll) |
| 2026-07-28 | [Admins now use the proper roll screen](#2026-07-28--admins-now-use-the-proper-roll-screen) |
| 2026-07-28 | [Removing a student made clearer and shorter](#2026-07-28--removing-a-student-made-clearer-and-shorter) |
| 2026-07-28 | [Class actions rebuilt; two dangerous ones fixed](#2026-07-28--class-actions-rebuilt-two-dangerous-ones-fixed) |
| 2026-07-28 | [First real admin run-through; four fixes](#2026-07-28--first-real-admin-run-through-four-fixes) |
| 2026-07-28 | [Admin account screen rebuilt](#2026-07-28--admin-account-screen-rebuilt) |
| 2026-07-28 | [Admin billing console; all screens now redesigned](#2026-07-28--admin-billing-console-all-screens-now-redesigned) |
| 2026-07-28 | [Admin people directory on the V3 design](#2026-07-28--admin-people-directory-on-the-v3-design) |
| 2026-07-28 | [Admin class timetable on the V3 design](#2026-07-28--admin-class-timetable-on-the-v3-design) |
| 2026-07-28 | [Admin dashboard on the V3 design](#2026-07-28--admin-dashboard-on-the-v3-design) |
| 2026-07-28 | [Tutor experience accepted; admin phase opened](#2026-07-28--tutor-experience-accepted-admin-phase-opened) |
| 2026-07-28 | [Student details, feedback colour, and bounded navigation](#2026-07-28--student-details-feedback-colour-and-bounded-navigation) |
| 2026-07-28 | [Legacy student, parent and feedback screens replaced](#2026-07-28--legacy-student-parent-and-feedback-screens-replaced) |
| 2026-07-28 | [Tutor experience and the tutor-session contract](#2026-07-28--tutor-experience-and-the-tutor-session-contract) |
| 2026-07-28 | [Parent UX accepted; payment card work deferred](#2026-07-28--parent-ux-accepted-payment-card-work-deferred) |
| 2026-07-28 | [Last legacy parent surfaces moved to V3](#2026-07-28--last-legacy-parent-surfaces-moved-to-v3) |
| 2026-07-27 | [V3 profile, settings and account forms](#2026-07-27--v3-profile-settings-and-account-forms) |
| 2026-07-27 | [V3 parent invoice payment surfaces](#2026-07-27--v3-parent-invoice-payment-surfaces) |
| 2026-07-27 | [V3 terms acceptance and announcement sign-off](#2026-07-27--v3-terms-acceptance-and-announcement-sign-off) |
| 2026-07-27 | [Defer the Classes auth refresh until after build](#2026-07-27--defer-the-classes-auth-refresh-until-after-build) |
| 2026-07-27 | [Defer dashboard loads until after build](#2026-07-27--defer-dashboard-loads-until-after-build) |
| 2026-07-27 | [V3 announcement detail and admin management](#2026-07-27--v3-announcement-detail-and-admin-management) |
| 2026-07-27 | [V3 announcement feeds](#2026-07-27--v3-announcement-feeds) |
| 2026-07-27 | [Login screen on the V3 design](#2026-07-27--login-screen-on-the-v3-design) |
| 2026-07-27 | [Class-browse screen on the V3 design](#2026-07-27--class-browse-screen-on-the-v3-design) |
| 2026-07-26 | [Chat thread reskin and handoff notes](#2026-07-26--chat-thread-reskin-and-handoff-notes) |
| 2026-07-26 | [Parent invoices on the V3 design](#2026-07-26--parent-invoices-on-the-v3-design) |
| 2026-07-26 | [Message inbox on the V3 design](#2026-07-26--message-inbox-on-the-v3-design) |
| 2026-07-25 | [Parent timetable on the V3 design](#2026-07-25--parent-timetable-on-the-v3-design) |
| 2026-07-25 | [Parent dashboard on the V3 design](#2026-07-25--parent-dashboard-on-the-v3-design) |
| 2026-07-25 | [Mobile V3 design system and navigation shell](#2026-07-25--mobile-v3-design-system-and-navigation-shell) |
| 2026-07-25 | [Land the mobile V3 redesign foundation](#2026-07-25--land-the-mobile-v3-redesign-foundation) |
| 2026-07-28 | [One-way Google Calendar timetable export](#2026-07-28--one-way-google-calendar-timetable-export) |
| 2026-07-24 | [Disconnect automatic Xero payment sync](#2026-07-24--disconnect-automatic-xero-payment-sync) |
| 2026-07-24 | [Phase 4 no-op production cutover complete](#2026-07-24--phase-4-no-op-production-cutover-complete) |
| 2026-07-22 | [Activate production workflows (arming disabled)](#2026-07-22--activate-production-workflows-arming-disabled) |
| 2026-07-22 | [Production environment and no-op client config](#2026-07-22--production-environment-and-no-op-client-config) |
| 2026-07-22 | [Provision production federation resources](#2026-07-22--provision-production-federation-resources) |
| 2026-07-22 | [Migrate production templates to federated auth](#2026-07-22--migrate-production-templates-to-federated-auth) |
| 2026-07-22 | [Staging bootstrap and full rehearsal matrix](#2026-07-22--staging-bootstrap-and-full-rehearsal-matrix) |
| 2026-07-22 | [Stage A protection and staging workflow activation](#2026-07-22--stage-a-protection-and-staging-workflow-activation) |
| 2026-07-22 | [Staging foundation and activation preparation](#2026-07-22--staging-foundation-and-activation-preparation) |
| 2026-07-22 | [Phase 3 handoff refresh](#2026-07-22--phase-3-handoff-refresh) |
| 2026-07-21 | [Phase 3 Rules and index safeguards](#2026-07-21--phase-3-rules-and-index-safeguards) |
| 2026-07-21 | [Phase 3 CI and deployment controls](#2026-07-21--phase-3-ci-and-deployment-controls) |
| 2026-07-21 | [Phase 2 Firebase extraction](#2026-07-21--phase-2-firebase-extraction) |
| 2026-07-21 | [Phase 0–1 history import and hardening](#2026-07-21--phase-01-history-import-and-hardening) |

---

## 2026-12-29 — The question writer is told not to name points on a parallel-lines diagram (RES-168)

**What changed**
- The model writing a maths booklet is now told that a `parallel-lines` diagram can't label points, so it shouldn't name a crossing or the end of a ray (A, B, P, Q) in the question, the answer or the description of the diagram.
- The plotter is unchanged. It could already draw the question that failed, once the points had no names. That request and its diagram are now cases in `resourceFailureCases.test.js`.

**Why:** The 28 December health check lost the required diagram for a Year 7 parallel-lines question that named its crossings A and B. The diagram has labels only for the lines, the transversal and the angles, so four redraws by two models were refused.

**Status:** Live. Deployed to production Cloud Functions on 29 December 2026. In-flight jobs keep questions written under the old prompt (checkpoint version kept).

---

## 2026-12-15 — The question writer is told where the parallel-lines diagram stops (RES-165)

**What changed**
- The model writing a maths booklet used to see only an example of each diagram type. It now also sees what `parallel-lines` can draw: two parallel lines, one transversal, angles at the eight corners, and at most one ray at each crossing splitting a corner's angle (RES-166). It can't draw a second transversal, a point between the lines, a triangle or any other line. Angles are given by corner, not by which way the transversal slopes.
- Any diagram type can now carry a note like this (`writerNote` in `diagramRegistry.js`). It is shown under that type's example in every prompt that writes questions.
- The note for the model that draws the diagram no longer says the transversal always runs top-left to bottom-right. The plotter slopes it to fit the first numbered angle.
- The 14 December health-check request is now a case in `resourceFailureCases.test.js`.

**Why:** On 14 December the health check's Year 7 parallel-lines question needed a ray the diagram couldn't draw, and the writer had no way to know. RES-166 added the ray. This stops the writer asking for the next thing the type can't draw.

**Status:** Live. Deployed to production Cloud Functions. In-flight jobs keep questions written under the old prompt (checkpoint version kept).

---

## 2026-12-15 — A graph the page check resizes is no longer dropped from the booklet (RES-164)

**What changed**
- When the page check finds a drawn diagram too large, too small or clipped, it marks the diagram to print smaller or larger and rebuilds the booklet. The rebuild's diagram check did not know that mark on drawn diagrams, so it refused the diagram and left it out. The mark is now accepted on every diagram type, and the diagram prints at the new size.
- Any other value for the mark, and any unknown field on a diagram, is still refused.

**Why:** The 14 December health check lost the graph for Question 17 of a Year 10 quadratics booklet this way, on all nine rebuilds. Only textbook diagrams could be resized without being dropped.

**Status:** Live. Deployed to production Cloud Functions.

---

## 2026-12-15 — Parallel-lines diagrams can draw a ray that splits an angle (RES-166)

**What changed**
- A parallel-lines diagram can now show one more ray at a crossing, splitting one corner's angle into two labelled parts (for example 35° and 73°). At most one ray at each crossing. When both parts are numbers the ray and the transversal are drawn to size.
- The generator is told about the ray in its instructions and its output format. A question without an extra ray sends none, and saved resources build as before.
- A whole-angle label in the corner a ray splits is refused, so the two parts are always labelled separately.

**Why:** The 14 December health check lost the required diagram for a Year 7 parallel-lines question. The question needed a ray splitting an angle, the diagram had no way to draw one, and four redraws by two models each joined the parts into one label and were refused. Splitting rays were listed in RES-115 but never built.

**Status:** Live. Deployed to production Cloud Functions. Checked with a live model: the failed question's brief now gives a valid diagram with the ray.

---

## 2026-12-14 — PostHog gets the chat event that never fired, and attendance, waitlist, push and invoice events from the server (TP-42)

**What changed**
- **Silent events, traced through the code.** One was broken: the app's `chat_message_sent` sat in a controller method that nothing has called since messages moved to the send queue (MOB-36), so it never fired. The queue now reports it: once when a message goes through, and once the first time it fails. `is_group` is no longer on it, because the queue does not know the chat's type.
- The other silent app and website events (`swap_requested`, `waitlist_joined`, `permanent_enrolment_requested`, `invoice_payment_failed`, `enquiry_form_started` / `_succeeded`, `referral_link_opened`, `parent_feedback_submitted`, `email_unsubscribed`) are wired correctly and reachable. Nothing in the code explains their silence. `year11_interest_succeeded` belongs to the form retired in WEB-24 and was already gone from the code and the docs.
- **Errors (`$exception`).** All four clients have error capture switched on with option names that are valid for the installed SDKs, and nothing filters the events out. One real hole, now closed: a website page that crashed while rendering was caught by Next before PostHog could see it, so it is now reported and then handed on to Next's error page.
- **New server events**, built from records the platform already writes and attributed to the family's parent account:
  - `attendance_marked` (attended or absent, one per student per session; a corrected mark replaces the first) and `session_cancelled`.
  - `booking_blocked` (a waitlist entry opened because the class was full or not open), `waitlist_spot_offered`, `waitlist_spot_taken`, `waitlist_offer_expired`.
  - `notification_sent`, one per person per push, with its type and whether any device accepted it.
  - `invoice_created`, `invoice_sent` (emailed through Xero), `invoice_overdue` (the first day past due), `invoice_voided` (an invoice deleted; the platform has no separate void).
  - `weekly_update_sent`, one per send, with recipient, failure and opt-out counts. The weekly update and the parent email blast are the same send.
- They carry IDs, fixed choices, counts, amounts and dates. No names, emails, subject lines or notification wording.
- All but one ride on triggers and schedules that already existed, running beside the trigger's own work so a slow PostHog cannot hold up a notification. **One new Cloud Function, `onNotificationAnalytics`**, reads the notification ledger: pushes are sent from a dozen callables, and sending to PostHog inside a callable would slow the app.
- The app already sends its version and build number with every event (the PostHog SDKs add `$app_version` and `$app_build` on iOS and Android), so nothing was added for that.
- The event list is in `apps/website/docs/analytics.md`.

**Why:** A PostHog audit on 2026-10-28 found events that were declared but had never arrived, and no way to see attendance, waitlist movement, pushes or the life of an invoice.

**Status:** Built and tested in code. Not confirmed in PostHog and not deployed: this work had no PostHog or staging access, so no event has been seen arriving. Functions, CI-script and website tests pass, the website builds, and the app passes format and analyze. The new app tests were written but could not be run here.

**Next steps**
- Run the mobile tests (`flutter test` in `apps/mobile`), then release the app for `chat_message_sent` to start arriving. If `is_group` is wanted back on it, the queue needs to be told the chat's type when a message is queued.
- After the Functions deploy (which adds `onNotificationAnalytics`), check each new event in PostHog on staging, then production.
- In PostHog, check why the correctly wired events and `$exception` are silent: whether they have simply not happened since release, and the error tracking settings (billing cap, suppression rules).
- Email delivered, opened, clicked and bounced need a SendGrid Event Webhook. Not built.
- Nothing runs when a waitlist offer or a one-off seat hold runs out, so `waitlist_offer_expired` only fires when an admin marks one expired, and seat holds have no event.
- A one-off booking refused because the class is full leaves no record on the server, so it has no server event.
- `invoice_overdue` comes from the daily reminder run. A day that run is missed is a day of events missed.
- Not done, from the same ticket: parent person properties (discount, tenure, term, outstanding balance) and the family as a PostHog group.

---

## 2026-12-14 — Parents are asked once for a Google review, on the app's home screen (MOB-72)

**What changed**
- A parent's home screen shows a card, "Review Tenacity on Google", with two buttons: "Leave a review", which opens Tenacity's Google page outside the app, and "No thanks".
- Every family gets it once a term they were part of has finished: the parent's account must be older than the last day of the most recent finished term. A family accepted in the holidays waits until their first term is over. An account with no creation date counts as older. Tutors and admins never see it.
- The card stays until the parent taps one of the buttons, then never returns, on any phone. The answer is saved on the parent's own user record (`googleReviewCard`: when it was first shown, "tapped" or "dismissed", and when), not on the phone.
- The wording is the same for every family and offers nothing in return. Google's rules do not allow asking only happy customers or rewarding a review.
- PostHog gets three new events: `google_review_card_shown` (once per family, the first time), `google_review_card_tapped` and `google_review_card_dismissed`. None carries personal details.
- The Firestore rules let a parent write only that one field on their own record, each part once, with the time set by the server. A parent cannot clear it to bring the card back.
- The Google link is one named setting in the app (`googleReviewUrl`), the same link as the website's "5.0 on Google" badge, so it can be swapped for a direct "write a review" link later.

**Why:** Tenacity has 16 Google reviews against 113 at a competitor, and 5 of 7 surveyed parents scored 9 or 10 for recommending.

**Status:** Built, not released. The rules tests pass (63 of 63). The app's code passes the format and analysis checks, but the app's tests, including the new ones for this card, were not run where this was built: they run in CI when the branch is pushed. The Firestore rules were deployed to production on 29 December 2026. No parent sees the card until the app is released. The rules had to go first. Released the other way round, the app could not save an answer and the card would come back.

---

## 2026-12-14 — Accepting an enrolment can no longer overbook a class (AWP-28)

**What changed**
- Accepting an enrolment (`adminAcceptEnrolment`) now counts seats before it books anyone. The student goes onto each upcoming roll only when that week has a free seat. The count is everyone on the roll: permanent students, one-off bookings and rescheduled lessons.
- A week that is already full is left alone. Whoever holds the seat keeps it.
- The admin is told which weeks were skipped and when the student's first lesson is. It shows when the enrolment is accepted, stays on the accepted enrolment in New families, and is in the activity log.
- A class with no permanent place left refuses the accept, with a message naming the class. Nothing is created, including the parent's login. A class with no class size set is refused too.
- The count is made inside the same transaction that writes the booking, so a booking that lands while an accept is running cannot share the last seat with it.
- New families no longer offers "Add anyway" on a full class. On the live portal the choice was lost on reload, so it never worked. An admin who wants an extra student in a full class can still add one from the Classes page.

**Why:** On 27 November an accept put a fifth student into the Wednesday 2 December 5pm session, which has four seats. The class had a permanent place free, but a rescheduled lesson already held the fourth seat that week, and the accept did not look at the week.

**Status:** Built and tested, not deployed. Tests replay the incident and confirm the roll stays at four. Goes live when the pull request merges and `adminAcceptEnrolment` and the admin portal deploy.

**Next steps**
- The "enrolment accepted" email to the parent does not say which week the student starts. When a week was skipped, the admin has to tell the family.

---

## 2026-12-14 — Money shows whether Xero is really connected (AWP-38)

**What changed**
- The top of Money → Xero used to say "Xero is connected" whatever the truth. It now asks a new admin-only Cloud Function, `adminXeroStatus`, which reads the stored Xero connection and returns only dates, never a token. Nothing is sent to Xero.
- It shows one of four things: connected, with the day it was last used; disconnects soon, from 14 days before Xero's 60-day limit; disconnected, once 60 days pass unused; or not connected, when no connection is stored. If the check itself fails, it says so instead of claiming either way.
- When Xero is not connected, the banner offers Connect or Reconnect Xero (Xero's sign-in opens in a new tab) and a Check again button, and Send to Xero is switched off.
- `adminXeroStatus` is added to the managed Functions policy.

**Why:** The banner was hardcoded. It claimed Xero was connected on staging, which has no Xero, and would have done the same in production if the connection lapsed.

**Status:** Built and tested on 5 December, then left on a branch. Brought onto current main on 14 December. Goes live when the pull request merges and `adminXeroStatus` deploys.

---

## 2026-12-14 — A failed security check on registration no longer leaves a parent stuck (WEB-6)

**What changed**
- When the Cloudflare check on the last step of `/register` fails, a panel appears under it: the check didn't go through, everything entered is still here, a Try again button, and the phone number and email. Try again runs the check again without reloading the page.
- The same panel appears when Cloudflare's script never loads, which a content blocker can cause. It used to show nothing at all. Try again asks for the script again.
- When the server turns a check down, the parent sees the panel in place of a bare "Failed to submit enrolment" alert.
- Each failure is recorded in PostHog with its reason (`error_code` on `registration_turnstile_result`): Cloudflare's own code, `script_not_loaded` or `server_rejected`. A press of Try again is recorded as `registration_turnstile_retried`. The server logs Cloudflare's reason when it rejects a check, with nothing the visitor typed.
- A parent whose check passes sees no change.

**Why:** A parent on iPhone Safari kept getting "Verification failed" and could not submit. Refreshing did not help, and the form gave no other way forward.

**Status:** Built and tested, not deployed. Checked in a browser with a stand-in for the Cloudflare widget: a failing check, a blocked script and a server rejection. Not checked against real Cloudflare or on an iPhone. Goes live when the pull request merges; the website deploys on merge.

---

## 2026-12-13 — Admins edit a class and its students from the Classes page (AWP-40)

**What changed**
- The class drawer has a visible Edit class button. The ⋯ menu keeps Cancel session and Delete class.
- The class form has a Students section: enrol a student by name, remove one (with a leaving reason), undo either before saving, and open a student's own details (name, year, subjects, school).
- Roster changes save with the rest of the form. Leavers come out first, then the class details, then newcomers, so the seats can come down in the same save. If a later step fails, the message says what already went through.
- The Every week tab has an Enrol a student button, which opens the add dialog in Every week mode, and Edit details for each student.
- Uses the existing enrol and unenrol Cloud Functions and the class callable. No backend, rules or data change.

**Why:** Editing a class was hidden in a menu, the class form had no students, and enrolling someone every week took three steps from the This week tab.

**Status:** Live. The admin portal deploys from `main` after validation.

---

## 2026-12-11 — Opus and Sol write booklets about equally well; Sol stays the default (RES-163)

**What changed**
- The 20-booklet quality benchmark was run with every booklet written by Opus 5.5 and compared with the same day's Sol run (`2026-12-11-editor.json`). Same code, editor on, production print, same grader.
- The Opus result is saved as `backend/firebase/functions/scripts/qualityBenchmark/baselines/2026-12-11-opus.json`.

| | Sol | Opus 5.5 |
| --- | --- | --- |
| Overall | 4.36 | 4.31 |
| Maths / English | 4.38 / 4.35 | 4.16 / 4.47 |
| Accuracy / answers | 4.75 / 4.35 | 4.40 / 4.12 |
| Request fit | 4.50 | 4.65 |
| Major faults (booklets) | 6 (3) | 6 (3) |
| Booklets under 4 | 3 | 5 |
| Minutes per booklet (maths / English) | 11.9 / 6.8 | 7.9 / 5.3 |

- Opus wrote every booklet with no fallback to Sol. Its maths misses were a wrong worked answer (Year 7 angles), a question that needs Heron's formula (Year 8 Pythagoras) and a question out of order (Year 5 fractions).
- Opus generation cost $19.80 for the 20 booklets; Sol's cost is not priced in the tool.

**Why:** Sol writes almost every production booklet, and nobody had compared it with Opus on quality.

**Status:** Live. Recorded only; the default model is unchanged (Sol), and nothing in production changed.

---

## 2026-12-11 — One command shows where a resource job went wrong (RES-162)

**What changed**
- New command: `npm run resources:trace -- JOB_ID` (in `backend/firebase/functions`) reads one job's log from Cloud Logging and prints its story: the kind of request, how it ended and where, each step and how long it took, every model call grouped by what it was for, every warning and error, and each decision and repair. `--failures` lists the failed jobs of the last week and what they have in common. `--file` reads a local replay or a benchmark booklet. It only reads.
- Every model call is now named in the log. Before, 117 of the 126 calls in one trigonometry paper were logged under a hash, so nobody could tell a textbook-question check from a diagram repair. Each call now says what it is for (`bank.fit`, `diagram.repair`, `editor.fix`, `math.repair` and so on). The name is for the log only: it does not change the request, or where its result is saved.
- The log no longer loses fields silently. It keeps only an approved list of fields, so that a prompt, a booklet's words or a student's name can never reach it. About twenty fields that the code passed were not on the list and vanished. They are added, and the tests now fail when code passes a field the log would drop.
- Decisions that were recorded only on the job, or not at all, are logged: which questions took a textbook diagram and why each of the others was drawn; what the English bank gave each reading text; each diagram repair attempt and how it ended; a diagram look that disagreed; what the document build tidied; diagrams left out; a preview that failed to upload; and the email.
- About sixty free-form log lines, some with no job id, are now events that carry the job, the step and the reason.
- A fault in our own code that surfaces inside a model call is named as one (`INTERNAL_ERROR`, with the file and line), not as a provider failure.
- A step the booklet can do without logs a warning when it fails, so an error in the log means a failed booklet.
- A job's last log line carries the kind of request, the warning codes, and how many questions were replaced, diagrams left out and textbook questions used.
- The operations guide has a section on finding where a job went wrong.
- The three settings added with the editor and the early checks (RES-158, RES-159) now have values in both projects' settings files. Without them the first production deploy of the editor stopped at its dry run and changed nothing; the editor went live with this deploy. A test now fails when a declared setting has no value.

**Why:** When a booklet came out wrong, finding the step that caused it meant reading thousands of raw log lines, most of them repeats. The first trace run on a real booklet found a fault at once: the diagram look added in RES-159 had failed on every booklet, in one millisecond, because its request was missing a field. It was fixed before RES-159 shipped.

**Status:** Live. Deployed to production Cloud Functions.

---

## 2026-12-11 — An editor reads every finished booklet and has its faults put right (RES-158)

**What changed**
- After a booklet passes the page check, an AI editor (Claude Opus 5.5) reads the PDF the tutor will download, with the tutor's request and Tenacity's house rules beside it. It lists what is wrong: a wrong answer, a question that cannot be answered, a diagram that disagrees with its question, a repeated question, a question off level or off the request, a weak marking guide, a broken house rule, unclear wording.
- What it lists goes back for repair. A drawn diagram it faults is drawn again and looked at beside its question before it is accepted. Everything else goes to the general repair (RES-144), which is shown the whole of a small booklet so a fault that recurs is put right everywhere.
- The booklet is rebuilt, printed and read again. The repaired booklet is delivered only when the second read finds it better: no more major faults, and fewer faults in all. Otherwise the booklet as first read is delivered. Up to two rounds.
- The tutor is told what happened: one line naming the questions corrected, and one line for each major fault still there. A reading text that does not suit the request, or a booklet that does not do what was asked, is reported and not repaired, because putting it right means writing the booklet again.
- A tutor's own revision is read but never changed. Drafts are not read.
- The editor cannot fail a booklet. A read that fails or runs out of time delivers the booklet as it was.
- Tenacity's deliberate choices (placeholder name, black and white printing, plans in place of prose for long English answers, no mark allocations when marks are off) are written once, in `houseRules.js`, and given to both the editor and the benchmark's grader.
- Setting: `RESOURCE_BOOKLET_EDITOR` is `repair` (the default), `read` (warnings only) or `off`.

- Measured on the 20-booklet benchmark, against the same print without the editor or the early checks (RES-159):

  | | Before | After |
  |---|---|---|
  | Overall (out of 5) | 4.11 | 4.36 |
  | Maths | 3.99 | 4.38 |
  | English | 4.24 | 4.35 |
  | Major faults per booklet | 0.6 | 0.3 |
  | Booklets scoring under 4 | 6 | 3 |

  Accuracy rose from 4.25 to 4.75 and answers from 3.88 to 4.35. Ten booklets scored higher, seven the same, and three fell by about a third of a point or less. The result is saved in `scripts/qualityBenchmark/baselines/2026-12-11-editor.json`.
- The ticket's target of under 0.2 major faults per booklet was not reached. The six that remain are three diagrams left out of a parallel-lines worksheet, two missing graphs in a statistics study guide, and one marking guide that gives two answers away (backlog item 27).

**Why:** Seven fixes in one week (RES-150 to RES-156) each patched a single fault the benchmark had found. A reader of the finished pages catches faults nobody has written a rule for.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-11 — Reading texts and drawn diagrams are checked before the booklet depends on them (RES-159)

**What changed**
- A reading text chosen from the English bank is read in full against the tutor's request before any question is written on it: can this year read it unaided, is it the length and kind of text asked for, does it have what the questions are to be about. A text that is turned down leaves its place open, and the next source fills it as if the bank had nothing suitable.
- Every diagram the generator draws is looked at, as a picture, beside its question. One that disagrees (an angle labelled 70° drawn as a right angle, a label the question does not use, the answer already shown) is sent to the diagram repair with what was seen, and a replacement must pass the same look.
- Both checks are optional steps. One that fails to run keeps the text or the diagram.
- Settings: `RESOURCE_STIMULUS_CHECK` and `RESOURCE_DIAGRAM_LOOK`, both on by default.

**Why:** These two faults cannot be repaired cheaply once the booklet is written. A Year 5 worksheet asked for a short poem and was built on a 32-line poem of 1830s English. Drawn diagrams were only ever checked for whether they could be drawn, never for whether the picture agreed with the question, and they were the benchmark's lowest-scoring criterion.

**Status:** Live. Deployed with Cloud Functions. The second read covers texts from the bank only; a text found on the web or written by the generator is read by the editor at the end (RES-158).

---

## 2026-12-11 — Page repairs reach the tutor (RES-161)

**What changed**
- The page check's look at a printed booklet is now saved under the booklet's content, not the PDF file's bytes. The editor's read is saved the same way.
- A later worker that prints the same booklet again is given the look it already had, and the repair carries on from where it stopped.

**Why:** A long job is handed from worker to worker, and each one prints the booklet again. The same booklet prints to a different file every time (the print date, and the order Chromium writes images in), so the saved look was never found. The repair loop started again in every worker until a look happened to find nothing to fix. In production no page repair had ever been delivered: every job with a page check recorded zero repair rounds.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-11 — Years 5 and 6 English resources use plain words, and marking criteria drop their marks when marks are off (RES-160)

**What changed**
- A Year 5 or Year 6 English resource no longer prints "ETA" or "TETAL". The structure is still taught, in plain words: "a quotation, the technique in it, and what the technique does". From Year 7 the terms are used as they are in class.
- When marks are off, a marking criterion no longer starts with its marks: "1 mark: a thesis that…" prints as "A thesis that…". RES-151 had taken marks out of questions and worked solutions but not out of criteria.
- The editor (RES-158) knows both rules and reports a booklet that breaks them.

**Why:** Tom's decision of 10 December 2026: Years 5 and 6 are not taught the terms, which closes the backlog item on "ETA" in marking guides (11 December 2026). A Year 5 worksheet with marks off printed "2 marks: an ETA that…" on every line of its marking guide.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-11 — The quality benchmark grades the PDF tutors receive (RES-157)

**What changed**
- The benchmark now prints each booklet the way production does: through the live PDF converter's Chromium, after the page check and its repairs. Before, it graded a LibreOffice print that no tutor ever sees.
- `--print libreoffice` keeps the old path for a machine that cannot reach the converter.
- `--editor repair|read|off` runs the booklet editor (RES-158) and the early checks (RES-159) as production does, and each result records what the editor found, fixed and left.

**Why:** Scores were being read off a different print from the one delivered, so a fault of the real print path could not be seen and a fault of the old one was counted.

**Status:** Live. Scripts only, nothing to deploy.

---

## 2026-12-10 — Sketch questions get a grid that fits the graph (RES-150)

**What changed**
- When a sketch question takes its diagram from a textbook, the printed blank grid is now sized to the graph the student has to draw. It reads the equation, the stated domain and the key points in the answer.
- Before, every such grid ran from −6 to 6 on both axes, whatever the question.
- A graph that fits in −6 to 6 keeps that grid. Diagrams the generator draws itself are unchanged.

**Why:** The quality benchmark found sketch questions whose answer could not be drawn on the grid: a parabola with a turning point at −9, and a line with a y-intercept of 12.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-10 — Mark tags are removed when marks are off (RES-151)

**What changed**
- A resource made without marks no longer prints "(1 mark)", "[2 marks]" or a "Marks: …" line in its questions or answers. They are removed before the document is built.
- A sentence that talks about marks as its subject ("a response worth 2 marks") is left alone.

**Why:** The quality benchmark found mark tags in worksheets where the tutor had switched marks off.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-10 — A diagnostic sub-topic label stays with its question (RES-152)

**What changed**
- In a diagnostic test, the "Sub-topic" label above a question is kept on the same page as the question.
- A question without a sub-topic no longer gets an empty line above it.

**Why:** The quality benchmark found five labels left alone at the foot of a page, with their question on the next.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-10 — Booklet quiz answers get their own heading (RES-153)

**What changed**
- In a topic booklet's answer pages, the answers to the end of topic quiz sit under their own heading, "End of Topic Quiz: <section>".
- Before, a quiz section named after the sub-topic it tests had its answers filed into that sub-topic's practice answers, so question numbers repeated in one table.

**Why:** The quality benchmark found this in both maths booklets. A tutor could not tell which answer 1 belonged to which question 1.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-10 — A textbook part swapped into a question must fit the stem above it (RES-154)

**What changed**
- When one part of a multi-part maths question is replaced with a textbook question, the step that writes the new part is now shown the stem all the parts share, and is told to decline if no candidate belongs under it.
- The fit check is shown the stem too, and rejects a part that contradicts it. A rejected part is handled like any other: another crop is tried, then the diagram is drawn.

**Why:** The quality benchmark found parts that contradicted their question: a stem about a die and a coin with a part about three coins, and "find each hypotenuse" with a part asking for an angle.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-10 — Covers name the subject with a capital, and typed comparisons print as signs (RES-155)

**What changed**
- Booklet and practice paper covers read "Year 8 English" and "Year 10 Maths". They printed the subject in lowercase.
- A comparison typed between words, such as "minimum <= Q1", prints as ≤ or ≥. A verified source text is left exactly as written.

**Why:** Both were small faults the quality benchmark picked up across several resources.

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-10 — The quality benchmark knows long English answers are plans (RES-156)

**What changed**
- The benchmark's grader is told that a model answer for an English question worth more than 6 marks is a dot-point plan on purpose, and to judge the plan on its content. The rubric is now version 3, so older runs are not directly comparable on the answers criterion.
- The essay scaffold request in the benchmark no longer asks for model answers. An essay scaffold has none, and the portal does not offer them.
- A plan for a whole essay now ends with a conclusion line.

**Why:** The grader reported the plans as major faults in three resources. Tom confirmed on 10 December 2026 that the plan is the intended model answer, so the benchmark was wrong, not the generator.

**Benchmark after this batch (RES-150 to RES-156):** 4.12 overall across the 20 requests (maths 4.13, English 4.12), saved as the new baseline in `scripts/qualityBenchmark/baselines/2026-12-10.json`. None of the faults fixed in this batch was reported again. The lowest scores left are diagrams (3.53) and layout (3.85).

**Status:** Live. Deployed with Cloud Functions.

---

## 2026-12-10 — Families enrol in Year 11 on the website; the interest form is retired (WEB-24)

**What changed**
- Registration offers Year 11. A Year 11 student chooses Maths, English or both, at Standard or Advanced, and picks one class per subject. They only see Year 11 classes, and Years 5 to 10 never see them. Fixes the live bug where Year 11 classes appeared as Years 5 to 10 times.
- The enrolment saves the course codes (for example `advmath11`), so after the admin accepts it the app shows the student the right classes.
- The Year 11 interest form and its API are removed. `/year-11-interest` now opens registration at Year 11.
- Every "coming 2027" or "register interest" line on the website is gone. The programs page shows Year 11 Standard and Advanced: 2 hours a week, $130 a session.
- The admin portal names Year 11 courses ("Maths Advanced") instead of codes. Its student forms offer the Year 11 courses when the year is 11, and the backend now accepts course codes when a student is created or edited.
- The parent's "enrolment accepted" email names Year 11 courses instead of codes.

**Why:** Year 11 classes run now (Maths Tuesday, English Wednesday, 7 to 9pm), so families should enrol the same way as every other year.

**Status:** Live. The website and admin portal deployed on merge, and the accepted-email change deployed with Cloud Functions.

---

## 2026-12-10 — Mobile 3.5.1 (build 525)

**What changed**
- Bumped the mobile app from `3.5.0+524` to `3.5.1+525` with `scripts/release.sh bump 3.5.1`.
- Ships senior classes shared by several courses: a Year 11 class taught to Standard and Advanced together shows to students in either course, titled with both (MOB-74).
- "What's new" in both stores:
  > • Year 11 students see their class whether they take Standard or Advanced.
  > • Small fixes and improvements.

**Status:** Live. Submitted for review on the App Store (released automatically on approval) and sent to Google Play production (released once Google approves it).

---

## 2026-12-09 — Admins set every detail of a class, and Year 11 levels can share one (AWP-39, MOB-74)

**What changed**
- The new portal's class form (new class and Edit class) now sets everything about a class:
  - **Who it's for:** Years 5 to 10, or one or more Year 11 and 12 courses. One class can cover several, such as Maths Standard and Advanced together.
  - **Times:** any start and end time, to the five minutes, with 1, 1½ and 2 hour shortcuts. Moving the start keeps the length.
  - **Seats** (1 to 200), **how many students it needs to run**, a **price per lesson** that overrides the standard one, a **name**, and the tutors.
- A new class starts from the standard for who it's for: an hour and four seats for Years 5 to 10, two hours and eight seats for Year 11 or 12 (1½ hours if it is only Extension). The admin can change any of it.
- The form will not let seats drop below the number enrolled, or a class end before it starts.
- Invoices use a class's own price when it has one, including a one-off lesson added for a single week. A Year 11 or 12 class is otherwise priced from its courses, not its name.
- New families → Year 11 interest opens the same form, with Standard and Advanced of one subject grouped into one class.
- The timetable shows when a class runs longer than an hour, and a class with more than a dozen seats shows a count instead of dots.
- The app (MOB-74) shows a shared class to a student taking any of its courses, names it "Year 11 Standard & Advanced Maths", and lets students swap only between classes that cover the same courses.
- Production data: the Tuesday Year 11 Maths and Wednesday Year 11 English classes were moved to 7–9pm and set to cover Standard and Advanced. Done with Tom's approval.

**Why:** Year 11 classes could only be made as one-hour classes of one course, and admins could not change length, seats or price. Tutoring is grouping Standard and Advanced in the same room.

**Status:** Live in the admin portal. The app change goes out with the next app release (release.sh from the main checkout). Until then, older app versions show a shared class only to students taking its Advanced course; admins can still enrol Standard students from the portal.

---

## 2026-12-05 — The new admin portal does everything the classic one did (AWP-37)

**What changed**
- The last jobs that still needed the classic portal are now in the new one:
  - **Correcting a roll.** A class's Past weeks now has a term picker that goes back to every term the class has run, and each week has a Change link. An admin can set who came and who was away, and can mark a roll the tutor never marked. Bookings are not touched, so nobody is told a student joined or left.
  - **Linking a parent to a student who has none.** The "No parent linked" page has a Link a parent button: search the families that have a login, pick one, link. A student's menu also has Unlink from this family, for a student put under the wrong parent.
  - **The full activity log.** Settings shows the whole log, not just the latest entries: older entries load on request, down to the first one. It can be searched, filtered by person and by part of the business, and downloaded as a CSV. Opening an entry shows what a record was before and after. Routine entries (a report opened, terms accepted) are hidden until a tick box shows them.
  - **Why an invoice did not reach Xero.** When a send to Xero fails for some invoices, the reason now shows beside each one. It used to say only that it failed and point to the classic portal.
- Roll corrections and parent links are written to the activity log, in plain words.
- No backend change. The portal uses Cloud Functions and Firestore rules that were already live.
- Staging can now create logins: its Cloud Functions account was given Firebase Authentication Admin, the same role production's has, with Tom's approval. Accepting an enrolment was then run end to end on staging.

**Why:** After the redesign, three jobs still sent admins back to the classic portal: fixing a past term's roll, linking a parent to a student with no login, and reading the full activity log. Xero failure reasons were a fourth.

**Status:** Live. Nothing in the new portal points to the classic portal for a task. It is still at `/classic`, linked from Settings, as a way back. Run on staging first, except the Xero reasons (staging has no Xero), which are covered by tests.

---

## 2026-12-05 — The term rollover activates a term added after the last one ended (TP-51)

**What changed**
- The nightly rollover (`rolloverTermData`) used to switch to the next term only on the night after a term ended. Now, whenever no term is active, it activates the next term that hasn't ended and generates that term's attendance for every class. Usually that's still the night after a term ends. If next year's terms are added later, it's the first night after they exist.
- It never activates a term while another one is active. It also catches up if a run was missed: a term still marked active after its end date gets closed.
- Attendance now comes from the same generator the admin portal uses, and documents that already exist are never overwritten. The old rollover overwrote them. If one class has a bad day or start time, the error is logged and the other classes still get attendance.
- The shared attendance generator (also used by class creation and the portal's Attendance page) now counts weeks from the Monday of the term's first week. Before, a term starting mid-week would have shifted every class onto the wrong weekday, and lesson reminders would have skipped those sessions. Every term so far has started on a Monday, so no existing dates change.
- The logic moved to `backend/firebase/functions/src/terms/termRollover.js`, with unit tests.

**Why:** 2026 Term 4 ended on 4 December. The 2027 terms were added the next afternoon, after that night's run had already logged "No new term found", so 2027 Term 1 would never have activated and its attendance would never have been generated. 2026 had the same problem: an admin generated Term 1 attendance by hand on 1 January 2026.

**Status:** Live. The Functions change was deployed to production after merge.

---

## 2026-12-05 — The admin portal sends reminders, term invoices and emails itself (AWP-35)

**What changed**
- Eight things the new portal had hidden now work, each through its own admin-only Cloud Function:
  - **Invoice reminders on demand.** One family or everyone overdue, by app notification and email. The invoice then shows how many reminders have gone out and when the last one was.
  - **The term invoice run.** Money shows every family's invoice for next term before anything is sent: classes, weeks, sibling and second-hour discounts, referral rewards, and Year 11 at its own price ($130 a class, $100 for Extension 1). Families can be left out. Sending asks first, and a term that has been invoiced cannot be invoiced twice. A family whose referral rewards cover the whole term gets a $0 invoice that is already paid, so the rewards are used up.
  - **Marking a pay week paid**, and undoing it.
  - **Reminding a tutor to write feedback**, and reminding families who hold unused tokens.
  - **Telling people about a session change.** Cancelling or restoring a session tells the families and tutors of that class; handing a shift to someone tells the tutor covering it.
  - **Adding a student to a waitlist** from the class.
  - **An announcement can also go to parents by email**, not only the app.
  - **The email to parents is written in the new portal.** The composer has the same blocks as before (text, announcement, heading, button, links, sign-off), saves as you type (and says so if a save fails, then saves again on the next edit or on leaving), shows the real email beside it, sends a test, and will not send while something is missing. The classic portal is no longer needed for it.
- Every message says who it reached. If a family has no phone with the app and no usable email, the portal says "no reminder went out" and tells the admin to contact them. It never reports a send that did not happen.
- Settings has a Health tab with checks the portal can make from its own records: enquiry emails, Xero, emails to parents, parent addresses that cannot be emailed, this week's rolls and next term's setup.
- The activity log now records taking a tutor off a shift, time off and cover, family notes and check-ins, and enrolment follow-ups, and describes each in plain words.
- New Firestore rule: admins can read pay weeks; only the Cloud Function writes them.
- A button on the Families page that reminded token holders was broken (it did nothing). Found on staging, fixed, and covered by a test.

**Why:** The redesigned portal went live on 4 December with these features hidden, because the backend could not do them. Admins still had to chase invoices by hand, run term invoices outside the portal and open the classic portal to write the email to parents.

**Status:** Live. The Cloud Functions and the Firestore rule were deployed to production, then the portal. Everything was run on staging first, except sending the email to parents (the send function is deliberately not on staging) and session-change messages (staging is in the holidays, so there were no sessions to cancel); both are covered by tests.

**Next steps**
- Four panels stay hidden because they need PostHog data the backend cannot read yet: when a family last opened the app, what a family did with an unpaid invoice, how an enquiry found the website, and website visits to enrolments (AWP-36). Needs a PostHog key with read access saved as a Functions secret, then about a day.

---

## 2026-12-04 — The admin portal is redesigned and runs on the live data (AWP-33, AWP-34)

**What changed**
- The admin portal has a new look and a new layout, built around what an admin does in a day. Nine pages: Today (what needs doing now), New families (enquiries, enrolment forms, referrals, Year 11 interest), Families, Classes (the week as a timetable), Money, Roster and pay, Announcements, Reports and Settings. Search with Cmd-K finds any family, student, class or invoice. It works on a phone and has a dark theme.
- It reads and writes the live data through the Cloud Functions and Firestore rules that were already there. Nothing in the backend changed. Enrolling, swapping and removing students, marking away, one-off lessons, cancelling a session, invoices (draft, send, mark paid, delete), tokens, notes, tutors on a class, time off and cover, terms and rolls, announcements and the New families queue all save from the new pages.
- Things the old portal could not do: add next year's terms and their rolls in one step, record a tutor's day off and hand their shifts to someone, see who opened an announcement, keep notes on a family, record why a student left a class or why an enquiry did not go ahead, and download any report as a spreadsheet.
- Anything the backend cannot do yet is hidden, not faked: sending an invoice reminder on demand, the term invoice run, marking a pay week paid, reminding a tutor to write feedback, emailing an announcement, adding to a waitlist from the portal, and the website-funnel and app-activity panels. Each is one flag in `apps/admin-portal/src/next/live/capabilities.js`.
- The old portal is still there at `/classic`, linked from Settings. It keeps the weekly email composer, rolls from past terms, people with no login and the full activity log. Old bookmarks go to the matching new page.
- Removing a student or tutor, deleting anything, accepting an enrolment and sending an announcement all ask first.
- Marking an invoice paid from the portal now records the date it was paid, so income by paid date is right.
- Tests draw every page on live-shaped data and click every button on it, in term and in the holidays. They fail if a page shows a blank or broken value, or if a page action has no backend call behind it.
- `npm run dev:next` in `apps/admin-portal` opens the same pages on made-up data, with every hidden feature switched on, for design work.

**Why:** The old portal was a set of tables, one per collection. Admins had to know where each record lived, and the daily jobs (who is away, which class needs a tutor, who owes money, which enquiry is waiting) were spread over many pages.

**Status:** Live. The portal deploys to production when merged. Admins who have the old portal open see a notice that a new version is ready and get the new one when they reload. Every flow was run against staging before the merge, except the three that create a login (a new family, a new team member, accepting an enrolment): the staging service account is not allowed to create logins, so those were checked against the functions' own validation instead.

**Next steps**
- Build the backend for the hidden features and switch them on (AWP-35). Several days of work.
---

## 2026-12-04 — Registration offers "None of these times suit" (WEB-19)

**What changed**
- The class-time step of the registration form has a "None of these times suit?" link. It opens a short form: the days that would work, the times if the family wants to say, and a name, phone and email. Sending it saves a lead in the admin portal and emails the Tenacity inbox, and the family is told they will get a call. They do not have to finish registering.
- When a year and subject has no class times left, that form opens by itself instead of showing a dead end.
- Pressing Continue without enough class times now says what to do, in a red box next to the button: how many more times to tap, and that the new link is there if none suit. Before, the button was greyed out and said nothing.
- The form has the same bot check as the enquiry form.

**Why:** The class-time step loses more families than any other. The three visits behind "pressed Next 47 times" were read event by event (no recordings were kept for them): all three families had chosen Maths and English, picked one class time, and pressed Continue 8, 16 and 23 times because two were needed. Two worked it out and finished; one left. Since then four more families reached the step and left without tapping a time, with no way to say why. This is proposal 14 of the "Software for growth" proposal in Confluence.

**Status:** Live. The website deploys to production when merged.

---

## 2026-12-04 — Every website enquiry is saved as a lead (AWP-29)

**What changed**
- The website now saves every enquiry to a `leads` list before it sends the email. If the email fails, the enquiry is still there. The family only sees an error if both the save and the email fail.
- The admin portal has a Leads page (admins only), under Operations. It lists every lead with a status: New, Called, Trial booked, Enrolled or Not going ahead. Opening a lead shows what the family sent, and lets an admin change the status and keep a note. Three counts at the top show enquiries, trials booked and enrolled.
- When an enquiry email fails, two things happen. The lead is marked "Email not sent" and the Leads page shows a red banner until it is dealt with. PostHog also records `lead_delivery_failed`, and a PostHog alert on that event emails Tom. The alert does not go through SendGrid, because SendGrid is the thing most likely to be broken.
- Spam stopped by the bot check or the hidden field is never saved.
- New Firestore rules: admins can read leads and change only the status and note. Nobody can create, delete or edit what a family sent from a browser.

**Why:** Enquiries were only emailed. The enquiry form failed for a month on a missing setting and nothing sent in that time could be recovered, and there was no count of enquiries, trials and enrolments. This is proposal 12 of the "Software for growth" proposal in Confluence.

**Status:** Live. The website and portal deploy to production when merged; the Firestore rules were deployed to staging and then production straight after.

---

## 2026-12-03 — Website has a page for each nearby suburb (WEB-21)

**What changed**
- Five new pages: tutoring in Narwee, and near Beverly Hills, Riverwood, Peakhurst and Kingsgrove, at `/tutoring/<suburb>`. Each says how far the centre is from that suburb, how to get there by train, on foot or by car, and which schools are close by, then shows the fees, a map and four questions.
- The local detail is different on every page. For example, Narwee station is a six-minute walk, Riverwood is one train stop away, Kingsgrove is two, and Peakhurst has no station so the page leads with the drive.
- The pages name the schools nearest each suburb and say students from any school are welcome. They do not say which schools Tenacity's students attend, because that is not recorded yet.
- The footer of every main page now links to the five pages, and they are in the sitemap and `llms.txt`. Each carries its questions and answers as structured data.
- Tests fail if two suburb pages share their local copy, or if a suburb is missing from the sitemap. `apps/website/docs/seo.md` says how to add a suburb.

**Why:** Parents search for tutoring by suburb, and the site had one page that only mentioned Narwee. A nearby competitor has 45 suburb pages. This is proposal 16 of the "Software for growth" proposal in Confluence.

**Status:** Live. The website deploys to production when merged.

**Next steps**
- Once the registration form records each student's school (WEB-18), add the schools Tenacity's students attend to each page. About an hour.

---

## 2026-12-03 — Xero "Pay now" payments mark invoices paid again (TP-50)

**What changed**
- The Stripe webhook now recognises both labels Xero uses for the invoice
  number on a "Pay now" payment: the old `Invoice number` and the newer
  `invoice`. Payments with either are matched to their invoice and marked
  paid, as before.
- Unit tests cover both shapes.

**Why:** Around 22 October Xero started sending the invoice number as
`invoice: "INV-448"`. The webhook only knew the old label, so five payments
(invoices 421, 429, 431, 436 and 448) were recorded as unmatched and their
invoices stayed unpaid in the app. Four were marked paid by hand; Tom is
marking 436 paid.

**Status:** Live. Functions deployed to production 2026-12-03. App payments
and one-off bookings are unchanged; no app release needed.

---

## 2026-12-03 — A saved email address can be corrected or removed (RES-147)

**What changed**
- In the resource generator's **Send to** list, choosing an address saved for
  a student now shows **Edit** and **Remove** under it. This works in the
  Email form on a finished resource and on the request form.
- **Edit** opens the address and name in place. Saving replaces the saved
  address; it does not add another. Nothing can be sent while an address is
  being corrected.
- **Remove** takes the address off the student's list at once, with **Undo**
  beside it until the tutor chooses someone else. Undo puts it back where it
  was.
- Parents, tutors and admins in the list are unchanged: their addresses come
  from their own records.
- A wrong address typed for one student on 2 December was removed from that
  student's saved list by hand.

**Why:** A mistyped address stayed in a student's list after the right one
was typed, and the only way to push it out was to add five more.

**Status:** Live. Merged, with Functions and the resource portal deployed on
3 December 2026.

---

## 2026-12-02 — Long Custom resources, topic booklets, study guides and diagnostic tests finish: written in sections (RES-145)

**What changed**
- A long Custom resource, topic booklet, study guide or diagnostic test is
  now outlined first and then written one section at a time. Each section is
  saved as it finishes and is never written again. A section that runs out of
  time is written as two halves.
- A request counts as long when it states more than three hours of work,
  gives its size in weeks, days or sessions ("six weeks of work"), asks for
  more than 30 questions, or is worded as a holiday booklet.
- A normal-sized request for one of these types is still written in one go.
  If that runs out of time, it moves to sections after the first timeout
  instead of being sent twice more, so a size worded in a way the check does
  not read still finishes.
- Each section is checked with the document build's own rules as it is
  written. One with an empty block or question is written again by itself,
  told what was wrong; it used to surface only at the build, after everything
  else was done.
- A long topic booklet's answers are written per sub-topic and its quiz
  separately, so neither has to fit one call.
- The portal shows "Writing sections · 3 of 20" while such a resource is
  written.
- Essay scaffolds and annotation tasks hold one essay or one passage, so they
  are still written in one call. Their size refusal now reads weeks, days and
  sessions as well as hours, and points to Custom, Topic booklet or Mixed
  review for a longer booklet.

**Why:** On 2 December a tutor's Year 10 English Custom booklet asking for
"roughly six weeks of work" failed after 18 minutes with nothing saved.
RES-140 had moved mixed reviews to batches; the other types were still one
call, and its size check read amounts given in hours only.

**Status:** Live. Merged, with Functions and the resource portal deployed on
2 December 2026. The request that failed was run against the live models
before release and completed with no retries: 36 sections and 110 tasks, a
163-page booklet, written in 41 minutes. The production PDF converter printed
it in 16 seconds.

---

## 2026-12-02 — A general AI repair behind the document build and the print check (RES-144)

**What changed**
- When the document build or the check of the printed pages refuses a
  booklet, and none of the existing repairs settles it, one general AI repair
  now gets up to three rounds before the booklet fails. Until now each kind of
  failure needed its own hand-built repair, and anything nobody had planned
  for failed the booklet.
- The repair is given the failure (its code, the builder's message, the field
  or question it names), the fields of the booklet it concerns, and what
  earlier rounds tried. It can set a field, have a maths question written
  afresh, leave a diagram out, or leave a question out. The booklet is then
  built and checked again, so nothing it does can get past the build or the
  print check.
- It runs for a document check, maths that cannot be typeset, an error thrown
  while a question is being set out, and code still printed after the print
  repair's three rounds. It never runs for a timeout, a provider or storage
  fault, or a diagram, which has its own repair.
- Limits: a text quoted from its source and a diagram's own data are never
  shown to it or changed; subject, year and resource type cannot be changed;
  a text cannot be emptied or rewritten wholesale; a question is left out
  only where the build already could, and only after the repair's rounds.
- The tutor gets a warning for each change ("Question 12 was changed by the
  automatic repair so the booklet could be made. Check it before printing.").
  Each round is logged as `document.auto_fix` with counts only.
- If the repair itself fails, the first failure stands with its own code.
  `RESOURCE_AI_FIXER_ENABLED=false` turns it off.
- Maths reported in the wrong place no longer costs a sound question. A title
  printed above the answers was reported as the last answer, so that question
  could be replaced for a fault it did not have. A question is now blamed only
  when the reported text is found nowhere outside it.

**Why:** A booklet should only fail for something the generator cannot put
right. The 2 December failure (RES-143) came down to one answer, and no
repair was able to look at it.

**Status:** Live. Functions deployed after the merge.

**Next steps**
- RES-142: Retry after a content failure replays the saved content.
- Timeouts and "recovery limit" failures are not covered; they need the
  request split or shrunk, not repaired.

---

## 2026-12-02 — Valid maths no longer holds a booklet back; one unfixable question is replaced (RES-143)

**What changed**
- A maths command written straight before `\text{}` stays a command. The
  document builder used to join the words onto it:
  `\mid\text{at least one black}` became `\midat least one black`, which it
  then refused as notation it did not know. The same held for
  `\times\text{cm}` and the other font wrappers.
- The AI maths repair now runs when it cannot find the reported text in the
  booklet: it rewrites the question or answer the fault names. Before, it gave
  up without calling the model.
- Maths in a numbered question or answer that still cannot be typeset after
  the repair no longer fails the booklet. The question is replaced by a new
  one on the same skill and marks, and failing that it is left out with a
  warning. This is the RES-134 safety net, which had left maths faults out.
- Maths that names no question (a section heading) still holds the booklet
  back.

**Why:** A Year 10 topic booklet failed on 2 December on one answer, reported
as "Answer Q12 black\midat". The answer was valid. Our own builder broke it,
and the repair searched the booklet for text that existed only in the
builder's output, so it found nothing to fix.

**Status:** Live. Functions deployed after the merge.

**Next steps**
- RES-142: Retry after a maths failure replays the saved content, so it fails
  the same way.

---

## 2026-12-02 — Finished resources can be emailed (RES-141)

**What changed**
- The resource generator can email a finished booklet to a student, a parent,
  a tutor or an admin. It is sent from `resources@tenacitytutoring.com` in the
  tutor's name, and replies go to the tutor. The tutor can add a short note.
- **Email** on any finished resource (the row in History and its details)
  opens a short form: who to send it to, and an optional note. The address
  used last time for that student is offered first, then the student's
  parents and the staff, or any address can be typed.
- The checked PDF is attached. A resource from before December 2026, which
  has no checked PDF, sends its Word file, the same file the portal offers to
  download.
- A resource's row shows what happened to its email: who it went to and when,
  that it is still to come, or that it was not sent and why. Its details list
  every send.
- The request form asks who the finished resource should be emailed to: no
  one (the default), an address used before for that student, a parent, a
  tutor or admin, or a typed address. It is sent as soon as the resource
  finishes, warnings or not, and the tutor gets an email saying it went, with
  any warnings listed.
- **Email me when it's done** on the form is on by default. A tutor who turns
  it off is not asked again on that device.
- If the resource fails, or stops to ask a question, the tutor is emailed the
  reason. A Retry that finishes still sends the booklet, and so does the new
  version made when the tutor answers the question. Generating a finished
  resource again does not email its recipient a second time.
- Any tutor or admin can email any finished resource, up to 30 a day each.
  Every send is recorded on the resource.
- A parent or staff member is looked up from their record, and a parent must
  belong to that student. A typed address is remembered for the student and
  offered next time.

**Why:** A long booklet can take 45 minutes to generate (RES-140). Tutors
should not have to keep the portal open, and the booklet usually needs to
reach the student.

**Status:** Live. Merged, with Functions and the resource portal deployed on
2 December 2026.

---

## 2026-12-02 — Long mixed reviews finish: written in batches, not one call (RES-140)

**What changed**
- A mixed review is now planned first and then written in small saved
  batches, the way worksheets and practice papers already are. A batch that
  runs out of time is split in two instead of being sent again, and finished
  batches are kept.
- A tutor can size a mixed review by the work it should hold ("8 hours
  worth", "30 minutes a day for two weeks"). The planner works out the total
  and plans about that much. If the finished booklet runs long or short, the
  job shows a warning; extra holiday work is never cut.
- With no size in the request, a mixed review is still 3–5 topic groups of
  4–6 questions, and prints the same layout as before.
- The types still written in one call (topic booklet, study guide,
  diagnostic test, essay scaffold, annotation task, custom) refuse a request
  for more than three hours of work straight away, and say to ask for less or
  use a mixed review, worksheet or practice paper.
- When a one-call resource runs out of time on every attempt, the failure
  now says the request was too large to write in one go and what to change.
  It used to say "reduce the request".

**Why:** On 1 December two tutors asked for a maths mixed review with "8 hours
worth" of holiday work. Both failed after 18 and 36 minutes with nothing
saved: one model call could not write that much inside the six-minute stage
limit, and the retry and the backup model were sent the same call.

**Status:** Live. Merged and Functions deployed on 2 December 2026. The
Year 10 request that failed was run against the live models before release
and completed: 54 questions in 9 topic groups, about 8 hours of work, in 45
minutes.

---

## 2026-12-01 — Weekly health check of the live resource generator

**What changed**
- New `scripts/resourceHealthCheck.js` submits five fixed requests to the
  production resource generator, as a tutor would, waits for them and reports
  how each went: finished or failed (with the code and stage), warnings,
  replaced questions, bank use, time, and whether the DOCX and PDF exist.
- The five cover both subjects and the main kinds of work: a Year 7 diagram
  worksheet, a Year 9 trigonometry paper, a Year 10 quadratics booklet, a
  Year 9 English reading paper and a Year 9 visual-text worksheet.
- These jobs are flagged `healthCheck: true` and name a placeholder student
  with no record. The resource portal never shows them (queue, history,
  suggestions), and the ETA, the Gaps tab and print health leave them out.
  Their log events carry the flag, so reports count tutors' work on its own.
- A scheduled task on Tom's Mac runs it every Monday and reports with the
  week's tutor numbers.

**Why:** Over the school holidays no resources are generated, so a deploy,
provider or settings change that broke the generator would go unnoticed until
term starts.

**Status:** Live. Merged; the resource portal and Functions deployed, and the
first run was made on 1 December.

---

## 2026-12-01 — Every resource failure is named, and one bad question no longer fails a booklet (RES-134)

**What changed**
- Every failed stage and every failed job now logs a specific code, never
  UNCLASSIFIED. An error that names itself keeps its name; any other is named
  from what it is: a document check (`SCHEMA_INVALID`), the model's answer
  (`MALFORMED_OUTPUT`, `TOKEN_TRUNCATION`, `REFUSAL`), the provider
  (`PROVIDER_BUSY`, `PROVIDER_SERVER`), storage or the database
  (`STORAGE_NOT_FOUND`, `FIRESTORE_ABORTED`), or a bug in our own code
  (`DOCUMENT_BUILD_FAILED`, `INTERNAL_ERROR`).
- Each failure also logs a reason that is safe to keep: the rule a check
  refused ("must not be empty"), the field it was on
  (`worksheet.questions[3].stem`), the question ("Question 4"), or for a bug
  the kind of error and the line that threw it. None of it is content: a
  check's message can quote the text it refused, so the message is never
  logged.
- The failed job's final log entry says which stage broke. The job record's
  error code is always filled in (it was empty for any error without a code of
  its own), with the stage beside it.
- One question the document build refuses no longer fails the resource. For
  maths the question is replaced by a new one on the same skill and marks
  (RES-131). Otherwise it is left out with its answers, the marks total is
  brought down, and the job warns: "Question 3 couldn't be set out and was
  left out. Check the numbering and the marks total, or use Revise to add a
  question in its place." The other questions keep their numbers.
- Leaving a question out is the last resort. A resource written in one call
  still has the whole-document repair behind it, which can put the question
  right, so that repair gets it first. At most three questions are handled
  this way in one build, and never the only question in a section; past that
  the build fails with its code.
- The alert "Resource generator: a booklet failed or lost a diagram" now also
  fires when a question is replaced or left out at the build. Its email shows
  what happened, the code, the reason, the stage, the question and the job,
  with the code in the subject line.

**Why:** Six jobs in November ended with the code UNCLASSIFIED, so their
causes could not be read from the logs or counted. Looking back: four were the
document checks fixed on 7 November (a photo's bytes turned into a list of
numbers, a placeholder option), one was the 30 November revision fixed by
RES-129, and the 23 November one, in the diagram step, cannot be recovered
because nothing about it was logged. All five known ones were a single
question or field stopping a finished resource.

**Status:** Live. Functions deployed after the merge and the alert updated.
`test/unit/resourceFailureCases.test.js` holds a case for each named cause.

---

## 2026-12-01 — A question that needs a diagram that can't be made is replaced (RES-131)

**What changed**
- When a diagram cannot be made and the question cannot be reworded to stand
  without it, the question is now replaced instead of being delivered with a
  warning for the tutor to fix by hand.
- The question bank is asked first, for a textbook question on the same skill
  with its own diagram, unless the bank already had a full look at that
  question in this run. A revision never asked the bank before, so its first
  look is here.
- Otherwise a new question is written on the same skill and difficulty that
  needs no diagram, and kept only when a second, independent solve reaches the
  same answer. It gets two attempts; the second is told why the first was not
  used.
- The question keeps its number and marks, so numbering, the marks total and
  the timing do not move. A question with parts is replaced as one question
  worth the sum of its parts. Its answer is rewritten with it and goes through
  the usual answer check.
- This happens in generation, in a revision and in a repair. The warning
  ("Question 4 needs a diagram that couldn't be made") is shown only if the
  replacement fails too.
- A resource's details have a new **Questions replaced** row saying which
  question was replaced, with what and why.

**Why:** RES-129 stopped a diagram that cannot be drawn from failing the
booklet, but left the tutor with a question that could not be answered and a
warning to fix it by hand.

**Status:** Live. Functions deployed after the merge; the resource portal
deployed with it. Tested on 1 December with the real models and the real
question bank, writing nothing to production. The 32 diagram questions that
production had drawn since 12 November were each replaced as if their diagram
had failed: all 32 got a written replacement whose answer the second solve
confirmed (31 on the first attempt), and of 11 offered to the bank, 10 took a
textbook question with its diagram and one, a Year 5 number line the bank does
not hold, was written. All 43 were read by hand: on the skill, at the marks
asked, with correct answers. Two faults seen in the first live answers were
fixed before the run: lettered parts and marks written into one question, and
a part repeating its own letter. Two real requests were then generated end to
end with every drawn diagram made to fail. Left alone, the rewording step
settled all 13 questions and nothing needed replacing. With rewording ruled
out, all 13 were replaced by textbook questions (12 in a Year 9 circles
worksheet, 1 in the 30 November tangent worksheet), across several workers,
and both booklets finished with no warning.

**Next steps**
- RES-139: a textbook question written for a multi-part question can carry
  "(a) … (2 marks)" inside one question. Seen once in the end-to-end test.

---

## 2026-12-01 — Graph point labels find a place instead of failing the diagram (RES-129)

**What changed**
- A point label on a graph that has no clear place beside its point is tried
  further out in the same eight directions, but never where a curve runs
  between the label and its point.
- If the full label still will not fit, it is shortened to the point's name:
  "P(4, 14)" becomes "P".
- A label that only repeats the point's coordinates, which the axes already
  give, is left off; the dot is still drawn.
- A name with nowhere to go still sends the graph to repair, because a point
  that needs its name to be told apart must not print without it.

**Why:** This was the one item of RES-129 not done. An unplaceable label
raised "point label cannot be placed safely" and failed the whole diagram, and
the repair then swapped one unplaceable label for another. It was the error
behind the 30 November booklet.

**Status:** Live. Functions deployed after the merge. Across 6,000 generated
graphs the old placement failed on 61% and the new one on 10%, and no label
that already had room moved.

**Next steps**
- RES-130: graph labels never overlap each other.

---

## 2026-12-01 — Maths bank diagrams: a fairer fit check, and every worked solution read before it prints (RES-138, RES-137)

**What changed**
- The check that a textbook diagram fits its question is fairer. It used to
  reject a diagram for anything a student could read off it (a point on a
  grid, a drawn tangent), for printing no values when a stated fact gives them
  (an angle in a semicircle), for a curve not labelled y = f(x) when the
  question gives f(x), and for the other angles of the same triangle. Its
  rules now say what they meant. It still rejects a diagram that prints the
  very thing asked for, carries stray page content or answer boxes, or is
  cluttered with another question's markings, and now also a question with
  leftover drafting in it ("… is not needed. Find …").
- The writer is told to use the diagram's own letters and not to ask for
  anything the diagram prints, so a graph that labels its intersection gets a
  question about something else.
- The kind-of-diagram search reads further down the bank's ranking (the 48
  nearest of 480, was 16 of 320).
- A model call that is refused twice, or fails, now costs one look at the
  bank, not the question: the question looks at other diagrams.
- Every bank question's worked solution is read before it prints. Working that
  thinks aloud, changes its mind, trails off or ends at a different result is
  replaced by another solve's working, or the diagram is not used. An answer
  line must be a plain statement: one that says "see working" or argues with
  itself is rewritten from the working, or the diagram is not used. Resources
  made without working skip this.

**Why:** After RES-136 the fit check was the main reason a diagram was still
drawn: in two live runs it rejected 24 of 62 diagrams, about a third of them
wrongly. Separately, a bank question's answer was checked but its worked
solution was not, and muddled working and answers had reached print.

**Status:** Live. Functions deployed after the merge. Tested on 1 December
with the real models and bank, writing nothing to production. The 20 diagram
questions production drew were re-run: 15 and 16 came from the bank before,
17 to 19 after (six runs). The 19 November Year 9 circles request, generated
end to end, took 10 of 12 diagrams from the bank before and 12 to 14 of 14
after; the 30 November calculus request took 2 of 2 (0 of 2 in production).
One run's 19 questions were checked by hand: 17 good, 2 weak, both from two
poor Year 5 textbook crops, which were then hidden in the bank. The bank step
makes about 15% more model calls.

**Next steps**
- RES-135: number lines for primary years are not in the bank at all.

---

## 2026-12-01 — Maths diagrams: any bank diagram of the right kind is used before one is drawn (RES-136)

**What changed**
- A maths question that needs a diagram no longer gives up on the question
  bank after one look. It used to be shown four textbook diagrams once; if
  none suited, or the answer check disagreed, the diagram was drawn from
  scratch. It now looks at diagrams it has not seen, up to four looks.
- Each question also searches the bank for its own kind of diagram (any
  parabola for a parabola, any circle-geometry figure for an angle in a
  circle), not only for the nearest wording. The kind is worked out from the
  diagram the question asked for, its skill and the resource's topic.
- When no diagram can carry the exact skill ("corresponding angles on parallel
  chords"), the next look may write the question on the closest skill in the
  resource's topic. The question, answer and working are rewritten to fit the
  textbook diagram and go through the same answer and fit checks as before.
- A diagram is still drawn exactly as asked when the tutor's own request names
  an exact function or measurement ("graph y = x² + 2x + 3").
- Each question's record now says whether its diagram was found by the
  kind-of-diagram search, how many looks it took and whether the nearest skill
  was allowed. The Gaps tab counts "the tutor named the diagram" as its own
  reason.

**Why:** A resource needs a kind of diagram, not a particular one. Drawn
diagrams cause most diagram failures and look different from textbook ones.
Since 13 November, 16 of 83 diagram questions were drawn: mostly because the
four diagrams shown did not suit (7) or the answer check disagreed (5), with
nothing else tried.

**Status:** Live. Functions deployed after the merge. Tested on 1 December
with the real models and the real bank, writing nothing to production. The 20
diagram questions production had drawn were re-run through both versions: the
old code took 13 and 15 from the bank (two runs), the new code 16. One real
request generated end to end took 8 of 12 from the bank with the old code and
10 of 12 with the new. Results move by about two questions between runs. The
five newly filled questions were checked by hand: three good, one correct but
on a harder skill than asked, one with a poor answer line (RES-137). The bank
step makes about a quarter more model calls.

**Next steps**
- RES-135: find the kinds of diagram the bank lacks and collect them. Number
  lines, for one, are not in the bank at all.
- RES-137: a bank question's worked solution is not checked against its
  answer; one came out muddled in testing.
- RES-138: the diagram-fit check is now the main reason a diagram is drawn;
  review where it is too strict.

---

## 2026-12-01 — One bad question, plan or diagram no longer fails a booklet (RES-129)

**What changed**
- A diagram that cannot be made no longer fails the resource, even when the
  question needs it. The diagram is left out, the question is reworded to stand
  without it where that is safe, and otherwise the job carries a warning naming
  the question ("Question 4 needs a diagram that couldn't be made. Add one by
  hand or use Revise."). This holds when the diagram is first drawn, when it is
  repaired and when the document is built.
- The diagram repair is shown every earlier attempt with the reason it was
  rejected. It used to see the original diagram with only the latest reason, so
  it fixed one mistake by making the previous one again, and its third attempt
  was an exact repeat of its first. It now gets four attempts, and the backup
  model takes two of them.
- Formula graphs written in a form the plotter does not take are put right
  without an AI call: the wrong field names ("custom" with "expression"), a
  formula in everyday or LaTeX notation ("2x", "√x", "-x^2"), a curve's
  equation hung on a point, and a guide drawn as a column of dots. The prompt
  now shows the format.
- A formula the plotter cannot evaluate is refused and repaired. "2x" and
  "-x^2" used to pass every check and print empty axes.
- Function plots can draw a dashed guide between two places (a point dropped to
  the axis). A graph much taller than it is wide, or the reverse, now gets its
  own scale on each axis and says so, instead of being drawn as a thin strip
  with its labels on top of each other.
- A revision draws the diagrams it left out. A revised question that named a
  diagram and carried none used to fail the whole revision.
- A plan's obvious faults are fixed instead of sent back: numbering, a missing
  section name, marks outside 1 to 30, a section split in two, repeated topics,
  a missing title or sitting time. A question count that still disagrees on the
  last attempt is accepted, with a warning giving both numbers.
- When planning runs out of attempts the job shows **Needs your input** and
  asks which topics and how many questions (or, after timeouts, to narrow the
  request). It used to end as Failed with "reduce the request".
- New alert, "Resource generator: a booklet failed or lost a diagram": an email
  to admin@tenacitytutoring.com when a job fails or a booklet is delivered
  without a diagram it needed. `scripts/applyFailedJobAlert.js` creates it.
- `test/unit/resourceFailureCases.test.js` keeps each production request that
  once failed as a test, with the content that broke it where it was saved.

**Why:** On 30 November two booklets for the same student failed, both on one
diagram: a tangent graph the repair could not fix, and a revision that returned
a question marked as needing a diagram it did not have. In November about one
request in five ended as Failed (five at the document build, four at planning,
three on a diagram). None of the requests was unreasonable. A tutor should only
ever see Ready, Ready with warnings, or Needs your input.

**Status:** Live. Functions deployed after the merge and the alert applied.
Both failed booklets were rebuilt from their saved content through the new code
without an AI call: the tangent graph draws, and the revision builds with a
warning on each of its two questions. The repair, the keep-what-you-can fill
and the backup model were tested with stand-in AI answers and the real plotter
and builder, not with a live model (no usable model key outside production), so
the first live booklets with a difficult diagram exercise them.

**Next steps**
- RES-130: graph labels never overlap each other.
- RES-132: drawn diagrams look consistent with each other and with bank
  diagrams (greyscale, one label style).
- RES-133: make "Needs your input" questions easy for tutors to find and
  answer. Neither question asked in November was answered through the form.
- RES-131 and RES-134 were done on 1 December (entries above).

---

## 2026-11-30 — Booklets print from a checked PDF and repair themselves (RES-128)

**What changed**
- The PDF is now the booklet. It is laid out as a web page and printed by
  Chromium, with every equation typeset by MathJax (a standard maths
  typesetter) and drawn as vector outlines. Word's and LibreOffice's own
  equation rendering are no longer in the print path. The page is made from the
  same .docx as before, so there is still one description of a booklet.
- The portal's main download is that PDF ("PDF"), the file whose pages were
  checked. The Word file is still there as an editable copy ("Word"). The PDF
  contents page now has page numbers.
- Every finished booklet gets two checks: a plain scan of the pages' text for
  code (LaTeX commands, carets, dollar-wrapped maths, Markdown and HTML
  markers, LibreOffice's "¿"), which uses no AI, and Claude's look at the
  layout as before.
- Faults are repaired in a loop: the fix is applied, the booklet is rebuilt and
  printed again, and the new pages are checked again, for up to three rounds. A
  fault counts as fixed only when the rebuilt pages no longer show it. Text
  that printed as code is sent back for a rewrite, found from the printed
  characters or from the question the fault names. English is covered too.
- A booklet whose final pages still print code the scan can see is held back
  with the page and the text named, and Retry tries the repair again. It is
  never marked ready. A booklet with no PDF at all stops the same way. Layout
  opinions from the AI look (answer space, a sparse page) stay warnings.
- An expression the builder's own maths parser cannot read is now given to
  MathJax's LaTeX parser before anything is reported. What MathJax can read is
  placed as a picture. Only what neither can read goes to the AI rewrite.
- `$ 22 + 21 = 43$` and `$8$` are read as maths. Both used to print with their
  dollar signs. A dollar sign left closing an expression is reported for the
  rewrite instead of printing.
- A long equation cut into pieces so it can wrap no longer prints "¿" in the
  LibreOffice path: each piece now opens with an invisible operand.
- When the page typesetter meets something it was not written for, or Chromium
  fails twice, the booklet is printed through LibreOffice instead, the event is
  logged, and the same checks read that PDF. `RESOURCE_PRINT_ENGINE=libreoffice`
  puts every booklet back on the old path without a code change.
- A daily check (`checkResourcePrintHealth`, 5am Sydney) prints a canary
  booklet through the real converter by both paths, prints again the booklets
  that passed the check (every booklet the check once repaired stays on that
  list), and counts the week's held-back and fallback prints. Problems are
  emailed through a new Cloud Monitoring alert. `scripts/checkPrintCanary.js`
  runs the canary by hand.

**Why:** A Year 10 differentiation worksheet printed "¿" for "=" in fourteen
equations on 30 November. The page check saw it but could not repair it: the
repair could only rewrite question text, looked for the printed characters in
the source (they were never there), ran once and was never re-checked. Since
the page check went live on 23 November, fifteen raw-code faults had been
flagged and none repaired. The check also read a LibreOffice PDF while tutors
downloaded the .docx, so the checked file was not the printed file.

**Status:** Live. Functions and the resource portal deployed straight after
the merge, and the alert applied. Before merging, 64 past booklets of every
resource type were printed through the new path on the production converter:
all 64 typeset, 1,317 pages against LibreOffice's 1,318, and the scan found two
booklets that had shipped with code in them unnoticed (a `</br>` tag and
"sqrt(k)" as text). The AI rewrite could not be run with a real model before
the deploy (no usable model key outside production), so it was tested with
stand-ins; the first live booklets with a fault exercise it, and a rewrite that
fails holds the booklet back, never ships it.

**Next steps**
- Have the AI mark every expression explicitly, so the builder never has to
  work out where maths starts in a sentence. Marks are honoured today when the
  AI uses them, but the prompt still asks for none. The change touches every
  generation, so it needs live generations to test (about a day).

---

## 2026-11-28 — Website asks who to thank, shows the Google rating and links its social icons (WEB-17)

**What changed**
- The home page shows "5.0 on Google" beside the stars at the top, linking to the Google listing, and a "Read our Google reviews" link under the reviews. No review count is shown.
- On the registration form, "How did you hear about us?" gains two choices: "Google ad" and "AI assistant (ChatGPT, Gemini)". When a family picks a friend or a current family, the follow-up question is now "Who can we thank?" with "Their name" as a hint. It can still be skipped.
- The Facebook and Instagram icons in the footer of every page now open Tenacity's pages. They went nowhere before.
- Website events sent from the server now carry the `environment` label (production or staging), as the browser events already do, so staging tests can be filtered out.
- In PostHog, the "filter out internal and test users" switch now also leaves out bots and overseas visits to the website. Payment, app and report events are untouched.

**Why:** Only about one enrolment in four records where the family came from, and the referral question was rarely answered. The Google rating is the strongest proof the site was not showing. This is proposals 8, 10 and 13 of the "Software for growth" proposal in Confluence.

**Status:** Live. The website deploys to production when merged. It went out after the admin portal and the enrolment-edit Function learnt the two new choices (TP-48).

---

## 2026-11-28 — Admin portal and enrolment edits accept two new "how did you hear" choices (TP-48)

**What changed**
- "How did you hear about us?" has two new choices in the admin portal: "Google ad" and "AI assistant (ChatGPT, Gemini)". They show when viewing or editing an enrolment.
- The Function that saves an enrolment edit accepts the two new choices.

**Why:** The website registration form is about to offer these choices (WEB-17). The portal and the Function must know them first, or editing an enrolment that used one would fail.

**Status:** Live. The admin portal deploys when merged; the Function was deployed to production after the merge.

---

## 2026-11-27 — Website gives search engines and AI assistants the basics to read (WEB-5)

**What changed**
- The website now has a `robots.txt`, a `sitemap.xml` and an `llms.txt`. The robots file allows every public page, names the sitemap, and lists the AI crawlers (ChatGPT, Claude, Perplexity, Gemini, Apple) as welcome.
- Every page carries its full canonical address and a full address for the share image, so the picture shows when the site is shared in a message. The thank-you, unsubscribe and parent feedback pages are kept out of search.
- Every page carries machine-readable business details: name, address, phone, class hours (Monday to Thursday, 4pm to 8pm), price range and links to Instagram, Facebook and the Google listing. The home page adds its four questions and answers, and the Subjects page adds each fee.
- The home page's main heading is now "Maths & English tutoring in Narwee, NSW · Years 5 to HSC", the small line above the tagline. The page looks the same.
- The facts live in one file, and tests fail if the sitemap, fees, FAQ or contact details stop matching the pages. `apps/website/docs/seo.md` says what to update when a fact changes.

**Why:** The live site had none of these. All five nearby competitor sites checked have a robots file and three have structured business data. This is proposals 1 to 4 and 7 of the "Software for growth" proposal in Confluence.

**Status:** Live. The website deploys to production when merged.

**Next steps**
- Tom takes down the old Google Sites website and corrects two directory listings (GRO-30). About 30 minutes.
- Set up Google Search Console and Bing Webmaster Tools, submit the sitemap, and make the redirect to www permanent in Vercel (GRO-31). About 30 minutes with Tom signed in.

---

## 2026-11-27 — Names on the website forms saved in normal case, not all capitals (WEB-16)

**What changed**
- The registration and Year 11 interest forms now tidy names before saving them. Names typed all in capitals or all in lower case are saved in title case, including after hyphens and apostrophes ("MARY-JANE O'BRIEN" becomes "Mary-Jane O'Brien").
- Names that mix capitals and lower case are kept exactly as typed, so "McDonald" and "van der Berg" stay as they are. Extra spaces are removed.
- One family's records that had come through in capitals (their enrolment, parent account, student record and sign-in name) were corrected by hand in production.

**Why:** Names typed in capitals were carried unchanged into the parent and student records, and from there into the app and emails.

**Status:** Live. The website deploys to production when merged. Enrolments submitted before this change keep the casing they were typed in.

---

## 2026-11-26 — Resource portal: one calmer, clearer look across every page (RES-85)

**What changed**
- The whole resource portal (sign-in, Resources, Question bank, Stimulus library, Gaps) now shares one look: the device's own system font, softer cards with larger corners, quieter borders and one set of button, input and tab styles.
- The header stays at the top as a light, see-through bar. The page links are a segmented switch, and on a phone they sit on their own row.
- Resources page: the form is on the left; on the right the order is now In progress, then the assistant, then History, so a tutor sees their running job first. The Submit bar stays in view while the form scrolls.
- Plainer words: "Live queue" is "In progress", "Staged jobs" is "Ready to submit", and messages say what happens next ("It will appear under In progress in a moment.").
- History search box is full width and styled like every other input (it was an unstyled browser box).
- Gaps tab shows plain names ("2D shapes", "Right-angled triangles") instead of internal diagram codes.
- Sign-in page is a single short form. Pressing Enter signs in. The three decorative chips that looked like buttons are gone.
- Buttons respond the moment they are pressed. Windows and side panels blur and dim the page behind them. People who ask their device for less motion, less transparency or more contrast get that.
- Checked at phone, tablet and desktop widths with no sideways scrolling.
- The no-login preview (`apps/resource-portal/harness`) gained sample jobs, a tutor view (`?role=tutor`) and a signed-out view (`?role=none`).

**Why:** The portal had grown page by page and looked heavier and busier than the work needs. Tutors mostly do two things: ask for a resource and collect it. Those now come first.

**Status:** Live. Deployed to the resource portal with the stimulus library (RES-68) and Gaps tab (RES-74).

---

## 2026-11-26 — Stimulus library: tutors can browse the English stimuli (RES-68)

**What changed**
- Tutors have a "Stimulus library" in the resource portal's top bar. It is the
  admin Question bank page (RES-104) in a read-only form: the English stimuli
  only, live ones only, with nothing to hide, restore or edit.
- Filters: text type, year, technique, length and theme.
- Opening a stimulus shows its text or image, author and publication, its
  techniques, and its questions with their marking guides.
- "Open the file in Drive" links to the source file, for tutors and admins,
  with the page to turn to. Drive has no link to a page inside a file.
- The server enforces the same limits: a tutor can read the live stimuli and
  their live questions and guides, and nothing else. Hidden records, the other
  banks, history, flags and every change stay admin only.

**Why:** The stimuli extracted for the English bank (RES-66) could only be
browsed by admins. Tutors pick reading texts by hand and had to search Drive.

**Status:** Live. Functions deployed (`manageQuestionBank`); the portal
deployed on merge. The tutor's calls were run against production data,
read-only: 2,788 live stimuli, each filter returns results, and browsing
another bank, hidden stimuli or hiding one is refused.
## 2026-11-26 — Bank gaps: an admin tab showing where maths diagrams are drawn instead of taken from the bank (RES-74)

**What changed**
- The Question bank page has a "Gaps" tab for admins:
  - **Gaps:** each year and bank category where diagrams were drawn, most
    often first, with why (nothing found, none suited, answer check, crop
    unusable, question couldn't be swapped, step failed) and the likely fix
    (add Drive material, extract more pages, answer check problem).
  - **Demand:** what resources asked for in the last 90 days, how much came
    from the bank and how much was drawn.
  - **Supply:** live bank questions by diagram type and year, or by skill
    within a type, with cells under 10 questions highlighted.
- Every bank slot on a new resource now records the skill the question
  tested, the diagram it asked for and the bank category it fell in, whether a
  bank diagram was used or one was drawn. Older resources are read from their
  saved content, so the tab has 90 days of history from day one.
- A nightly GitHub Actions job (`question-bank-gaps-daily.yml`, 03:30 Sydney)
  reads the bank and recent resources and writes one summary document,
  `resourceCapabilities/bankGaps`. The page reads only that document.
- The portal has a no-login preview with sample data for design work
  (`npx vite --config vite.harness.config.js` in `apps/resource-portal`). It is
  not part of the production build.

**Why:** Since RES-71 a maths diagram is drawn only when the bank can't supply
one. Nothing showed where that happens or why, so there was no way to tell
which drawn diagrams are unavoidable and which Drive material would close a
gap.

**Status:** Live. Functions deployed and the first summary written. At launch:
86,712 live bank questions; 27 maths resources and 232 diagram questions in 90
days, 175 from the bank (75%) and 57 drawn. The 57 were drawn because the
question couldn't be swapped (19), none suited (18), the answer check (16),
nothing was found (2), the crop (1) and a failed step (1).

**Next steps**
- Seed the tab with about 30 representative requests once model API access is
  back (RES-127).
## 2026-11-26 — Generation ETA measured from logged reports; finishing time added (RES-93, partly)

**What changed**
- Measured the ETA tutors were shown against when each resource really
  finished, from the `progress.reported` events of 29 completed production
  runs (3 to 25 November). Median error for the first / middle / last third of
  a run:

  | Runs | First | Middle | Last |
  | --- | --- | --- | --- |
  | All 29 | 39% | 57% | 66% |
  | Maths (22) | 56% | 63% | 57% |
  | English (7) | 33% | 44% | 128% |
  | Since 13 November (10) | 36% | 48% | 63% |

- The ETA now includes a learnt finishing time. After the last question is
  written or the last diagram question settled, a run still verifies answers,
  builds the document and checks its pages. That took 15–30 seconds at the
  median and 1–3 minutes at the long end, while the ETA showed 3–15 seconds.
  Each completed run records how long this took; the median of the last ten
  for that kind of resource (at most three minutes) is added to the ETA and
  counted down once the finishing work starts.
- Applied to the logged ETAs of the ten runs since 13 November, in the order
  they happened, this gives 35% / 41% / 54% (from 36% / 48% / 63%).
- Each progress report now also logs the model's inputs (worker and real time,
  expected total, the step start times, the model's own figure and the
  allowance), so the next calibration can replay the model exactly.
- New script `scripts/measureEtaAccuracy.js` prints the table above from Cloud
  Logging at any time.

**Why:** RES-84 made the ETA steady but not accurate. This is the calibration
the ticket planned once about 20 runs had logged their reports.

**Status:** Live. Functions deployed. The ticket's target (under 25% in the
last third) is **not met**, so RES-93 stays open. Three findings explain why:
- The ETA mostly runs low: in the diagram step it showed 45% of the time
  really left (runs since 13 November).
- Runs before 13 November queued behind each other (up to 53 minutes, 163
  seconds queued at the median), which no estimate could foresee. Since the
  two-job change they take 6 minutes at the median.
- Per-step corrections learnt from earlier runs did not help when tried on the
  logged ETAs (last third 66% → 68–83%): the error is spread from run to run,
  not a constant factor. Tuning step shares and pace needs the model replayed
  on real inputs, which the old reports did not log.

**Next steps**
- Once about 20 runs have completed with the new log fields (three to four
  weeks at the current rate), replay the model on them, tune the diagram
  step's projection and the step shares, and re-measure with
  `scripts/measureEtaAccuracy.js --since=2026-11-26` (RES-93, about a day).
## 2026-11-26 — Question bank sources ready for the Year → Topic Drive layout (RES-121)

**What changed**
- English bank: the stimulus folders (Past Papers, Practice Papers,
  Comprehension, Creative) are now recognised at any depth, and `Creative
  Writing` counts too. `English/Year 12/Advanced/Past Papers/…` is in scope as
  `English/Past Papers/…` is today.
- Maths bank: everything under `Maths/Primary (K–4)/` is below Year 5 and
  skipped. The `Mathletics/K–04` rule stays until the move is finished.
- A renamed or moved file is no longer extracted again. Drive stamps a new
  last-modified time on a rename, and that time is half of a source's version.
  While a file's checksum is unchanged, the sync keeps the version it was
  extracted at.
- Drive shortcuts: a shortcut to a file the bank already reads is skipped
  (reason `shortcut`), so a multi-year book with shortcuts in several Year
  folders is extracted once. A shortcut to a book kept under Primary, or to a
  file outside the folder, is still read, once. A shortcut is judged by the
  file it points to, so one without `.pdf` in its name still counts.
- The LitCharts for the set-text bank are found under `English/Texts/` as well
  as `English/LitCharts/`.

**Why:** TP-47 moves Drive to Subject → Year → Topic and renames every file.
Under the old rules the English bank would have dropped all 628 of its sources
(none would be in a top-level stimulus folder), 42 primary files would have
been extracted, and the renames would have had 2,946 maths and 628 English
sources extracted again.

**Status:** Live. The weekly bank job runs these rules from the repository
(GitHub Actions), so no Functions deploy was needed. Checked on the real Drive listing, read-only (10,116 maths and
3,679 English files): on today's layout every file is decided as before, and
on a simulated new layout the in-scope and skipped counts are identical to
today's. A rename test on a private copy confirmed Drive changes the
last-modified time. Results are recorded on TP-47.

**Next steps**
- TP-47 can start moving files. Renaming the two shortcuts and the one Google
  Doc among the maths sources would extract those three again (they have no
  checksum); leave their names, or accept three re-extractions.

---
## 2026-11-26 — No near-blank pages; answer lines stay with their question; diagram label and spacing fixes (RES-40)

**What changed**
- A question's answer lines stay on its page. Up to 12 lines move with the
  question as one block. A longer block may run on to the next page, but the
  first four lines stay with the question and the last ten stay together, so
  one or two lines are never printed alone at the top of a page.
- Blank working space (graphs, sketches) is cut off at the foot of a page
  instead of running on to the next one. Its first six lines' worth always
  prints with the question.
- A page break before a section is now part of the section's heading. As a
  paragraph of its own, it could move to the next page and leave that page
  blank.
- Questions with a diagram beside them are no longer chained to the next
  question. A run of them had to fit one page together, so the first one left
  page 1 and took the "Questions" heading with it.
- A contents list is left out when a resource has three or fewer sections
  (was: fewer than three entries). An English worksheet with a stimulus
  booklet, questions and a marking guide no longer opens with one.
- After the document is converted for the preview, its pages are read. Where a
  page holds six lines or fewer and the next page opens with a new section
  (for example a reading text that runs three lines over, before Section A),
  the resource is rebuilt with that section following on the same page. The
  rebuild is kept only when it saves a page. Answers and marking guides always
  start their own page. No model is involved.
- Punctuation straight after an equation is set inside the equation. In the
  preview a full stop used to sit above the last digit, so "19." read like
  "19·".
- A rebuild after the page check (this one, or the visual check's) keeps the
  first build's warning that a diagram was left out. The rebuild starts from
  the resource without that diagram, so it could not raise the warning again.
- Diagram labels with a combining mark (x̄, a recurring decimal's dot) print
  correctly on the server. DejaVu Sans now ships with the functions and is used
  for those labels only; before, the bar printed beside the x and the dot was
  lost. Set symbols and Greek letters were already correct.
- Three diagram types reviewed and fixed: a dot plot's title sits just above
  its dots and a pictograph's key under its last row (both left a wide empty
  band), and a clock's minute hand stops short of the numerals.
- New script `scripts/rerenderSavedResources.js` rebuilds saved resources with
  the current builder, converts them and reports near-blank pages, with no
  model calls. `docs/operations/resource-diagram-fonts.md` records how to
  check label fonts on the Functions image.

**Why:** Near-blank pages appeared in most of the 20 benchmark resources
(RES-113 baseline, 18 November), and layout was the weakest criterion
(3.20/5).

**Status:** Live. Functions deployed. Rebuilding the 19 baseline resources that
still validate and converting them with the production converter gives 211
pages with no near-blank page; the baseline run had 8 in 223 pages. Label fonts
were checked on the Cloud Functions image. Decisions recorded on RES-40:
fractions in diagram labels stay inline (1/2), and the preview's raised full
stop is fixed, not accepted.

**Next steps**
- Re-run the RES-113 benchmark with `--compare
  scripts/qualityBenchmark/baselines/2026-11-18.json` once Claude API access is
  restored, to record the new layout score (RES-125, about 1.5 hours, grader
  spend only).
- Drawn chart diagrams (tree, Venn, bar graph, histogram, function plot) print
  with labels of about 4 pt in the side column, function-plot labels overlap
  their curves, and some drawn labels show unrounded values (RES-126).

---

## 2026-11-26 — Contents page shows in the PDF preview (RES-124)

**What changed**
- The contents page of a booklet or study guide now shows its entries and page
  numbers in the portal's PDF preview. The downloaded Word file was already
  correct.
- The entries are set in the document font with dotted leaders to the page
  number.

**Why:** The preview is made by LibreOffice, which rebuilds the contents list
from the headings' outline levels. The headings had none (Word reads the style
names instead), so the rebuilt list was empty and the page showed only its
"Contents" heading. Tutors print from the preview.

**Status:** Live. Functions deployed. A 25-page production-style booklet
converted by the production converter lists all nine entries with the right
page numbers. Previews made before 2026-11-26 keep their empty contents page
until the resource is regenerated.

---

## 2026-11-24 — Resource assistant: the planning chat recommends what to make and knows what the generator can do (RES-102)

**What changed**
- The "Discuss with AI" drawer is now the **Resource assistant**, a pane above the queue that sits beside the job builder whenever the page is open. Tutors can use it as soon as they pick a student, before choosing a year or type. It makes no model call until the tutor asks something.
- It proposes the whole job, not just the custom prompt: resource type, sections, answer section, marks and brief. Each proposal shows as a card listing what it would change on the form (old → new). **Apply to form** fills it in, a banner offers **Undo**, and changed fields are marked "from assistant" until the tutor edits them. It can recommend a different type from the one picked.
- It knows what the generator can do. A short overview (about 700 tokens, capped at 1,500 by a test) sits in its prompt. For detail it calls four lookups, each read from the code: every type's sections (`builder/descriptors.js`, which a test checks against each type's response schema), maths diagram types (`diagramRegistry.js`), bank coverage, and English stimulus sources with the year rule. Asked for something unsupported (slides, Year 12, copyrighted texts, interactive quizzes), it says so and offers the closest thing it can make. Short "Checked …" lines under each reply show what it looked at.
- Changing the year, subject or type no longer closes the conversation; the assistant reads the form on every turn. A new student, a submitted job or **New chat** starts afresh.
- The weekly question bank job now writes a summary of what both banks hold (maths questions by category and year, English stimuli by text type) to `resourceCapabilities/bankCoverage`, for the coverage lookup. Until the first run, the assistant says it can't quote numbers.
- The chat runs on Claude Sonnet 5.5 through an Anthropic tool loop (at most 5 rounds a turn; thinking `between_tools`, effort low). The OpenAI path is gone for this chat; file summaries are unchanged.
- `scripts/resourceAssistantEval.js` runs 5 unsupported requests and 5 sample chats per subject against live Claude (production key). It passed 20/20 twice; the report is in [`docs/res-102-assistant-eval.md`](docs/res-102-assistant-eval.md).
- New PostHog events: `resource_assistant_proposal_applied` and `resource_assistant_proposal_undone`.
- Review follow-ups: `between_tools` thinking is sent only to Sonnet 5.5 (another chat model set in `config/resourceModels` keeps its default thinking instead of failing), and a proposal with an empty brief clears the custom prompt.

**Why:** The old chat only drafted a prompt for a form the tutor had already filled in, and didn't know what the generator could produce. Tutors wanted a helper that suggests the right resource and structure.

**Status:** Live. Functions and resource portal deployed.

---

## 2026-11-24 — Photos, scans, PowerPoint, Excel and older Word files as reference files (RES-122)

**What changed**
- Tutors can upload far more kinds of reference file: photos, screenshots and scans (JPG, PNG, HEIC from iPhones, WebP, GIF, BMP, TIFF); PowerPoint (PPTX, PPT, PPSX, PPS); Word (DOC, ODT, RTF alongside DOCX); and Excel (XLSX, XLS, CSV). PDF, DOCX, Markdown and text work as before.
- Scanned pages are now read. Every image, and every PDF page with no text layer, goes to Claude, which transcribes the text, writes maths in LaTeX, turns tables into Markdown tables and describes diagrams with their labels. Text PDFs and DOCX are still read locally and come out exactly as before.
- Other Office files are converted to PDF by the existing Gotenberg service (`resource-pdf-converter`), then read the same way. Each spreadsheet sheet becomes one page. Every slide goes to Claude as a picture, since slides carry diagrams and charts; if Claude is unavailable the slide text is still used, with a warning.
- Files are checked by what they really contain, not by their name. Unsupported, empty, damaged and password-protected files, or a file whose contents don't match its name, fail with a message naming the file and saying what to do. An unrecognised file used to be read as plain text and turned into garbage.
- Limits are stated in the upload panel and enforced: 5 files; 50 MB each (30 MB for Office files, the converter's request limit), also enforced by a storage rule; 100 pages, slides or sheets each. Long animated GIFs are read as 10 frames spread through them.
- Anything that couldn't be read (pages past the limit, illegible pages, parts of a page) becomes a warning on the finished resource, never silently dropped.
- What was converted or read by Claude is cached by file contents (`resources/reference-reads/`), so a resumed stage, the pre-generation chat and a repeat upload don't pay for the same file again. The chat's time limit went from 2 to 9 minutes, because it reads newly attached files.

**Why:** Tutors mostly have photos and scans of past papers, slide decks and spreadsheets, which the generator couldn't read at all.

**Status:** Live. Functions and storage rules deployed.

---

## 2026-11-23 — Worksheet contents and section headings; a missing diagram is asked for again; Retry survives a double-click (RES-123)

**What changed**
- A contents page is left out when it would list fewer than three entries. A
  maths worksheet (Questions, Answers) no longer opens with one; booklets,
  study guides and English worksheets with a stimulus booklet keep theirs.
- Worksheets print each section's heading ("Section C: Points, radii and
  diameters") once, as a heading above its first question. Planned worksheets
  carry each question's section from the plan, and the writer is told not to
  put the heading in the question text. A heading the writer still puts on a
  stem's first line is lifted out, so older resources and revisions print
  correctly too.
- A diagram fill that leaves out a required diagram is rejected before it is
  saved and asked again, told which item was missing, within the stage's usual
  retries (then the backup model). Before, the incomplete response was saved
  and replayed, so one omission failed the whole resource on both attempts.
- Retry claims the job in a transaction. A second request for the same failure
  (a double-click) is answered as queued and does nothing. Deleting saved
  stages ignores files that are already gone. A claim expires after a minute,
  so a retry that stopped part-way never blocks the next one.

**Why:** A Year 10 worksheet opened with a contents page listing only
Questions and Answers, and printed "Section C" twice: the writer wrote the
heading into the question text, and a new writing batch repeated it. The same
day, a Year 5 maths paper failed twice after 12 minutes because one required
diagram was missing from a fill response, and a double-clicked Retry then
showed the tutor two errors ("No such object") before a third press worked.

**Status:** Live. Functions deployed.

---

## 2026-11-23 — Contact form checks for bots (WEB-14)

**What changed**
- The `/contact` enquiry form shows the same Cloudflare Turnstile check as
  registration, and `/api/send-email` rejects a missing or failed token
  with 403. After a failed send the check resets, since each token works
  only once.
- A hidden honeypot field returns a normal success to a bot that fills
  it, but sends nothing.
- Blocked enquiries log the reason only, with no submitted details.
- Removed `/api/send-notification`, which nothing called and which would
  email the admin inbox for any request. Also removed the old pre-redesign
  `modules/home/contact-form`, which nothing rendered.
- New tests cover the missing-token, failed-token and honeypot paths.

**Why:** Occasional spam enquiries were reaching the enquiries inbox.

**Status:** Live on merge: the website deploys to production when merged.
It uses the Turnstile keys that registration already has on Vercel.

---

## 2026-11-19 — Website emails name the missing SendGrid setting (WEB-13)

**What changed**
- The contact form and the admin notifications (Year 11 interest, parent
  feedback, `send-notification`) now log which of `SENDGRID_API_KEY`,
  `SENDER_EMAIL` and `RECIEVER_EMAIL` is unset or blank, by name only. A
  shared `sendGridConfig()` in `src/lib/adminNotification.ts` does the check.
- Tests run the real enquiry route and notification helper with variables
  missing and present.

**Why:** The contact form failed for a month because these settings were
missing on Vercel, and the log only said "Missing SendGrid configuration".
The settings themselves were restored on 18 Nov (see Operational notes).

**Status:** Live on merge: the website deploys to production when merged.

---

## 2026-11-19 — PDF previews show maths equations again; converter pinned to Gotenberg 8.40.0 (RES-118)

**What changed**
- The `resource-pdf-converter` Cloud Run service now runs
  `gotenberg/gotenberg:8.40.0` (revision `resource-pdf-converter-00002-tk9`)
  instead of the floating `:8` tag. All other settings are unchanged.
- New runbook, `docs/operations/resource-pdf-converter.md`, records the
  pinned version, the deploy command and how to check a new version before
  moving to it.

**Why:** Every maths equation was missing from the portal's PDF preview
(for example, "equivalent ratios: ."), although the downloaded DOCX was
fine. The July deploy pulled a Gotenberg 8 image from the range (8.30–8.36)
that left out LibreOffice's maths module, so Word equations were dropped
without any error (gotenberg/gotenberg#1644). The RES-49 visual check will
review this PDF, so it has to be right.

**Status:** Live. Converting a production Year 8 worksheet through the
redeployed service shows every equation, with the maths fonts embedded.
Previews made before 2026-11-19 still have the equations missing.

---

## 2026-11-19 — Visual check of the printed pages before delivery (RES-49)

**What changed**
- After the DOCX is built, it is converted to PDF (the preview converter) and
  Claude reads the pages for layout faults: blank pages, content cut off,
  clipped, oversized, tiny or missing diagrams, broken numbering, raw LaTeX,
  and answer space that doesn't fit the question.
- Faults with a fix are applied once and the document is rebuilt: a diagram
  prints smaller or larger, a question gets more or fewer answer lines, lines
  swap for blank space on drawing questions (maths), and raw notation goes
  through the maths repair. Anything else becomes a tutor warning naming the
  page and question.
- The checked PDF is stored as the preview, so a completed job no longer needs
  a separate conversion. Without a converter, a model or a reply, the resource
  is delivered as before (staging has no converter, so the check is off there).
- The quality benchmark has a `--visual-check` flag that runs the check in its
  replays.

**Why:** Every earlier check read the resource's content, not the printed
page, so layout faults reached tutors unnoticed.

**Status:** Live. Functions deployed on 2026-11-23 (main `90e76954`). In live
tests it caught every seeded fault (blank page, clipped diagram, raw LaTeX,
short answer space), taking 4–8 s and $0.02–0.06 per resource. The RES-113
benchmark was not run.

---

## 2026-11-18 — Flagging a textbook question can take it out of use until an admin reviews it (RES-103)

**What changed**
- The "Flag a problem" form on a resource's textbook questions asks what happens until an admin reviews it: "Keep using this question" (the default, as before) or "Stop using this question".
- "Stop using" hides the question straight away, marked as held by a flag, so the generator won't pick it for new resources.
- In the admin question bank, a held question says it is out of use because of a flag. Hiding it keeps it out for good; editing it, restoring it or dismissing the flag puts it back in use. A question an admin hid is never brought back by a flag decision.

**Why:** Not every flagged diagram is unusable, so taking a question out of use should be the flagger's choice rather than all or nothing.

**Status:** Live. Functions deployed to production; the portal deployed on merge.

---

## 2026-11-18 — Diagram questions don't repeat what the diagram shows (RES-117)

**What changed**
- Each maths question or part with a diagram now carries a `diagramBrief`, never printed: every value, label and position the diagram must show. The stem keeps only the task and what a diagram can't show (context, units, rounding), so "In the diagram, horizontal lines l and m are parallel… 52°… Find x" becomes "Find x. Give a reason."
- The diagram fill, repair and faithfulness check read the brief, and a part is described with its question's stem and brief.
- When a diagram can't be made, the question is rewritten to stand alone from its brief. The safety check accepts numbers from the brief and rejects any that are in neither the stem nor the brief.
- The content review treats brief values as given. Questions written for textbook crops don't repeat what the crop shows, and a crop clears the brief it replaces.
- Sketch, draw and plot questions keep every given in the stem, because their diagram is empty axes.
- Checkpoints: kept at version 1. The new field changes the saved-question key, so questions saved before this are not reused; saved plans, answers and reviews still are.

**Why:** Diagram questions restated everything the diagram showed (RES-115 benchmark, m03 Q4), which made them long for no reason.

**Status:** Live. Functions deployed to production.

---

## 2026-11-18 — Stories inside collections print the right story; a missing named text asks the tutor (RES-101)

**What changed**
- A story named inside a collection is cut from its own heading. A collection named after one of its stories ("The Garden Party, and Other Stories") used to be taken as the story, so the paper printed the book's opening story ("At the Bay") under the named title.
- Headings match despite punctuation and a leading article ("The Garden-Party" for "The Garden Party"). The title page and contents entry are skipped, and the slice stops where the next story starts. If the story can't be found in the book, nothing is printed from it.
- A piece cut from a collection is titled as that piece, never as the book.
- When a text the tutor named can't be found in the English bank or the archives, the job stops before anything is written and shows "Needs your input": choose another real text, write an original, or (for papers) leave it out because students have their own copy. The job waits for the tutor's answer.
- With another text or an original, the writer is told not to name the missing text anywhere, and a resource title that still names it is renamed after the text actually printed.
- Resource portal: this question takes exactly one choice (radio buttons).
- Follow-up from Codex review: a leading article is ignored only when one side has none, so "A Little Boy Lost" is never taken for "The Little Boy Lost". If the tutor chose another real text and none can be verified, the job asks again (an original, or leave it out) instead of quietly writing an original.

**Why:** A Year 10 paper planned on "The Garden Party" printed a different story, then (in the RES-113 benchmark) an invented text under Mansfield's title. Request fit scored 1/5.

**Status:** Live. Functions deployed to production; the portal deployed on merge.

---

## 2026-11-18 — Two resource jobs per account (RES-112)

- Added a production flag that lets all Resource Generator accounts run two jobs at a time. It also covers future accounts.
- The shared provider limits and first-turn reservation still apply. Turning off the flag and clearing the pilot list returns accounts to one job at a time as the extra turns finish.

**Status:** Requires the Functions deploy, then enabling the production flag.

---

## 2026-11-18 — Maths diagrams match their questions (RES-115)

**What changed**
- Parallel-line diagrams mark each angle by line and corner, so any of the
  eight angles can be shown, labels are just the value ("52°", "x"), and a
  numbered angle is drawn at its true size.
- On geometry and shape diagrams, a label that says where it is ("above l
  and to the right of t") or is too long is rejected and the diagram is
  repaired.
- A question that asks students to sketch, draw or plot a graph gets a blank
  number plane, never the finished graph.
- Each textbook crop is checked against its final question before use (same
  labels, every value given, same figure, answer not shown, no extra labels
  or stray page content). A crop that fails is swapped for another, then for
  a drawn diagram. About $0.004 a check.

**Why:** Diagrams were the main cause of the lowest RES-113 scores: an
unsolvable question, a missing length, the answer already drawn, labels
written as sentences.

**Status:** Live. The Functions change ships with the next production Functions deploy.

**Results:** on the four diagram-heavy maths benchmark requests, overall
2.92 → 3.96, diagrams 2.0 → 3.0, major issues 14 → 0.

---

## 2026-11-18 — Internal generator notes kept out of resources (RES-114)

**What changed**
- A textbook question whose printed answer two independent solves can't
  confirm is no longer used with a "Not confirmed… Check before use" note
  in the answers. Its slot tries another textbook diagram, then keeps the
  generated question, and the question is flagged for review in the bank.
- Every resource is checked before it is built: sentences that are notes
  about how it was made (answer checks, "the supplied poem", "the requested
  essay", the question bank or the generator) are removed. The writing rules
  forbid them as well.
- When the tutor names a text and it can't be sourced, another work is no
  longer swapped in (an Ozymandias scaffold had been given Blake's "The
  Tyger"). A stimulus set leaves it out and the tutor is told students need
  their own copy.
- Benchmark follow-up from the Codex review on #371: `--compare` averages
  only the requests graded in both runs, and `--resume` finishes the run's
  own request list.

**Why:** The RES-113 baseline found these notes printed in 3 of 20 resources,
which students would see.

**Status:** Live. The Functions change ships with the next production Functions deploy.

---

## 2026-11-18 — Classic poems source cleanly from Wikisource again (RES-116)

**What changed**
- Poems on Wikisource editions built from scanned books (Ozymandias, for
  example) are now read from the rendered page, so they can be verified and
  printed instead of falling back to another poem or an invented text.
- Formatting codes keep their words: Owen's "Gas! GAS!" had been printed as
  "Gas!" with a gap, in poems that passed as verified.
- Drafts and manuscripts are tried only after every published edition and are
  never treated as verified; a poem that comes out cut short is never
  verified; and a page must match every word of the requested title (the
  Heavy Brigade could otherwise stand in for the Light Brigade).
- Requests to Wikisource are spaced a second apart and wait as long as the
  site asks when it rate-limits.
- `node scripts/checkWikisourcePoems.js` checks six common school poems live.

**Why:** Verified poem sourcing was failing for well-known poems, which led
to an Ozymandias scaffold being given Blake's "The Tyger" (RES-113 baseline).

**Status:** Live. The Functions change ships with the next production Functions deploy.

---

## 2026-11-18 — Quality benchmark for maths and English resources (RES-113)

**What changed**
- New `npm run benchmark:resources` (in `backend/firebase/functions`): 20 fixed
  requests (10 maths, 10 English, Years 5–10, every resource type) are
  generated with the real pipeline, converted to PDF and scored by a Claude
  grader on six criteria: accuracy, year fit, diagrams and stimuli, layout,
  answers, and request fit.
- Each run writes a summary by subject and criterion, lists issues by page,
  and can compare against an earlier run (`--compare`). `--grade-only`
  re-grades an existing run, and `--resume` finishes an interrupted one in
  the same folder.
- The local replay runner accepts preloaded keys so a run reads Secret Manager
  once.
- How to run it and read it: `docs/operations/resource-quality-benchmark.md`.

**Why:** Quality fixes were checked by eye on one or two jobs. A fixed set
scored the same way each time shows whether a change actually helped.

- Baseline recorded on 2026-11-18 (rubric v2): 3.74 overall (maths 3.57,
  English 3.91). Weakest areas are layout (3.20), answers and marking guides
  (3.22), and diagrams and stimuli (3.29). Its summary is kept at
  `scripts/qualityBenchmark/baselines/2026-11-18.json` for `--compare`. The
  run took 112 minutes, $3.19 of grading and about $3 more to re-grade.
- Rubric v2: an English "Marking guide" is written for students and leaves
  the answers out on purpose, so the grader no longer marks that down.
- Findings went into RES-114, RES-115, RES-101 and RES-40.

**Status:** Merged. A local tool only; nothing deployed.

---

## 2026-11-12 — Saved stages survive deploys; two-job pilot ready behind a flag (RES-110, RES-111, RES-112)

**What changed**
- RES-110 measured where generation time goes. In a five-job batch from one
  tutor on 12 November, 61–88% of each job's time was spent waiting for that
  tutor's other jobs, and the last file was ready after 57 minutes. Findings
  are on the ticket.
- Saved planning, question, answer and review stages are now kept across a
  Functions deploy. Before, a prompt edit threw them away mid-job: four jobs
  repeated 22 finished stages (15m36s of model time) on 12 November. Each
  stage now has a version number, and a unit test fails when a stage's prompt
  changes without a decision on that version.
- A tutor can have two jobs running at once when they are listed in
  `config/resourceQueue`, with a shared limit on model calls across all
  workers. Nobody is listed yet, so the queue still runs one job per tutor.
- With the shared limit on, brief provider errors (overload, 5xx, dropped
  connections) are retried inside the call as the SDK did before, so one
  blip no longer fails a stage or turns a paper into a draft.

**Why:** Several papers queued by one tutor each ran at a fraction of full
speed, and every deploy during the day made in-flight jobs redo work.

**Status:** Live. Functions deployed to production on merge. The two-job
pilot is off until `config/resourceQueue` is set.

**Next steps**
- Set `config/resourceQueue` in staging and compare one- and two-job batches
  against the RES-112 targets (at least 25% faster median batch, no worse
  completion, quality, other-tutor wait or cost). About half a day.

---

## 2026-11-12 — No-answers maths resources use the question bank again (RES-109)

**What changed**
- A maths resource made with no answers now gets textbook diagrams from the
  question bank, like resources with answers. Nothing is added to its answers.

**Why:** A resource with no answers still carries an empty answer list. The
bank step counted that as having answers, looked for each question's answer
row, found none and skipped every question, so all diagrams were drawn. This
had happened since 5 November (RES-71). A Year 9 paper today had all 12
diagrams drawn and 3 of them left out.

**Status:** Live. Functions deployed to production on merge.

---

## 2026-11-12 — Question totals come from the planner, not a regex (RES-108)

**What changed**
- The planner now says how many questions the request asks for in total, and
  quotes the words it worked that out from. It adds up counts given per
  section, per difficulty, per topic or per question type, plus any extra
  section such as a final mock exam.
- The plan must match the planner's own total. A plan that drifts from it is
  retried with a reason that says exactly what to fix.
- The old pattern match that pulled a number out of the prompt is now only a
  hint. If it disagrees, a warning is logged and the job carries on.

**Why:** A Year 9 paper asked for "3 Easy, 3 Medium and 2 Hard questions" per
topic plus a mock exam of "10 multiple-choice and 6 short-answer questions".
The pattern match read that as exactly 6 questions, rejected every
48-question plan, and failed the job with a misleading message.

**Status:** Live. Functions deployed to production on merge.

---

## 2026-11-11 — Bank diagrams cleaned to black, white and grey (RES-107)

**What changed**
- New script `questionBankCropCleanup.js` cleans every maths bank diagram crop. Each label and value stays where it was, and the result is black, white and grey only.
- Haiku classifies each crop. The script then removes page tints, re-renders slide crops on white and black so white labels survive, erases stray marks near the edges, and maps colours to distinct greys. A second Haiku pass compares each result with the original.
- Crops that pass are saved as new files beside the originals. Their questions point at the new file, with the old path kept in `originalStoragePath`. Originals are never overwritten.
- The script can hide questions whose crop has handwriting, wrong symbols (such as ξ) or nothing usable, stamping them `hiddenBy: res-107-crop-cleanup` with a `hiddenReason`. Admins can restore them from the question bank page. `--no-hides` skips this step.
- Crops that fail the comparison are left as they are. A gradient background without a source slide is tried rather than hidden. A question that names a colour is hidden only when its crop has colour to lose.
- `--stage=rollback` undoes every change from Firestore alone. The run goes in resumable waves (`--limit`) under a spending cap (`--cap`).
- `questionBankCropCleanupTest.js` (the 505-crop sample) now shares its code with the bank-wide script.

**Why:** Bank diagrams came with coloured page tints, slide backgrounds, stray marks and colour fills that print badly and look inconsistent in resources.

**Status:** Live in production (12 Nov). Of 71,140 crops, 33,373 were cleaned, 32,549 were already clean and 1,260 failed the check and were left as they were. Cost $11.88. The 3,957 crops flagged as unusable were hidden, which hid 5,182 questions. About a third of them looked usable in a sample, and admins can restore those one by one.

**Next steps**
- Newly extracted crops are not cleaned yet. Running the same clean-up inside extraction would keep new sources consistent (about a day).

---

## 2026-11-11 — Mobile 3.5.0 (build 524)

**What changed**
- Bumped the mobile app from `3.4.0+523` to `3.5.0+524` with `scripts/release.sh bump 3.5.0`.
- Ships group chat names, the participants list, adding and removing members, and leaving a group (MOB-70).
- `scripts/release.sh ship` now fills the en-AU "What's new" and answers export compliance itself. Both had to be fixed by hand for 3.4.0.
- "What's new" in both stores:
  > • See who's in a group chat, and leave a group whenever you like.
  > • Tutors and admins can name group chats and add or remove members.

**Status:** Live. Submitted for review on the App Store (released automatically on approval) and sent to Google Play production (released once Google approves it).

---

## 2026-11-11 — Warnings only flag problems in the finished resource (RES-106)

**What changed**
- The content review now knows diagrams are added after it runs, so it stops
  reporting them as missing. Those false reports also no longer trigger
  automatic rewrites of good questions.
- When a diagram can't be made, the question is reworded to stand alone if it
  refers to one. The tutor is warned only if it can't work without the picture.
  Other left-out diagrams are listed in the job's Details.
- Remaining warnings say what's wrong with the resource and what to do, with no
  technical detail. The "couldn't be matched to the request" topic warning is
  gone, because the review already checks scope against the actual questions.

**Why:** Most warnings were false or described the process, which told tutors
to distrust resources that were fine.

**Status:** Live. Functions deployed to production and the resource portal
released on merge.

---

## 2026-11-10 — Files no Function loads no longer force a full deploy (TP-46)

**What changed**
- A changed source file that no deployed Function loads, such as a helper only a
  maintenance script uses, now adds nothing to a production Functions deploy.
- This applies only when the require graph is complete. A deferred or computed
  require keeps the full-deploy fallback, as do deleted files, data files and
  anything else not proven unreachable.

**Why:** The Question bank work (RES-104) changed three helpers used only by
scripts, so the deploy shipped all 105 Functions in 11 batches and took about 25
minutes. Replaying that deploy with this fix selects 11 Functions in 2 batches.

**Status:** Live. Applies to every production Functions deploy from this commit on.

---

## 2026-11-10 — Vague resource requests ask the tutor instead of failing (RES-105)

**What changed**
- The planner now expands a broad topic, such as "non linear" or "measurement",
  into the subtopics taught at the selected year under the NSW syllabus.
- It still stops to ask when there is no topic, a textbook's contents weren't
  supplied, a term can't be interpreted, the subject doesn't match, or
  exclusions can't be worked out.
- A job stopped that way now shows "Needs your input" instead of "Failed", with
  the question, suggested topics to tick and a text box. Continue queues a new
  version with the same settings and the answer added. Retry is hidden on these
  jobs because it would only ask again.

**Why:** A Year 10 worksheet asking for "non linear questions" failed outright,
and the tutor had to start again.

**Status:** Live. Functions deployed to production and the resource portal
released on merge.

---

## 2026-11-10 — Question bank admin page: browse, hide, restore and correct the whole bank (RES-104)

**What changed**
- Admins get a "Question bank" page in the resource portal, covering maths
  questions and English stimuli, questions, marking guides and set texts.
  Each has its own filters, with paged results and live, hidden and all views.
- Opening a record shows its diagram or text, source, linked records and
  history, with Edit, Hide and Restore. Hiding a stimulus also hides its
  questions and guides, unless another stimulus still uses them; restoring it
  brings back only what it took out.
- The "Flagged questions" popup is gone. Flagged maths questions are now a view
  on this page, and repeated flags on a question show once.
- Every hide, restore and edit records who did it and when, in the new
  `questionBankAudit` collection.
- Re-extracting a changed file no longer brings back a hidden record or undoes
  an admin's corrections, and duplicate merging keeps a corrected or restored
  copy. Editing a question's year level now also updates the years that search
  filters on.

**Why:** Admins could only reach a question once a tutor had flagged it, English
records had no admin tools, and a hide could not be undone.

**Status:** Live. Portal and Functions deployed 2026-11-10. The extraction and
dedupe scripts use the new rules on their next run.

---

## 2026-11-09 — Functions deploys ship only what changed (TP-44)

**What changed**
- A production Functions deploy now covers only the Functions changed since the
  last successful deploy, instead of all of them every time.
- Fixed the bug that had made the earlier scoping work (TP-17) select everything:
  each Function was credited to the file that re-exports it, `allFunctions.js`,
  so every Function appeared to depend on every file. It is now credited to the
  file that defines it.
- The comparison is against the last deploy that succeeded, read from GitHub's
  job history, so a failed deploy or several commits between deploys cannot
  leave a Function stale.
- Added a `deploy_all` option for changes a diff cannot see, such as a new
  Secret Manager version. `surfaces: all` on the orchestrator also deploys all.
- Anything the scoping cannot account for, including its own failure or an
  earlier deploy that may have shipped partway, falls back to deploying every
  Function.

**Why:** Every deploy took about 25 minutes however small the change. Replaying
14 recent deploys through the fix selected 10 of about 103 Functions each, which
is one batch and an estimated 5 minutes.

**Status:** Live. Scoped selection was exercised on every fallback path, and a
five-Function deploy to staging changed only those five.

---

## 2026-11-09 — Group chats can be named and their members changed (MOB-70)

**What changed**
- Tapping a group's thread header opens group details, where every member can see who is in the group by full name and can leave it.
- Staff can name a group. The name replaces the member-based label in the thread, the inbox and notifications, and inbox search still finds the group by member name.
- Members can be added and removed. If the group has an admin, only admins can do this. If it has none, any tutor in the group can.
- A removal can take a group down to two people but not one. An add or remove that would duplicate another active group's members is refused. Leaving is never refused, and a group left with one person is retired.
- Renames and member changes appear as a line in the thread and do not send a push. Older app versions show the line as a normal message from the person who made the change.

**Why:** Groups had no name, no way to see who was in them, and fixed members once created.

**Status:** Live. The `updateGroupChat` and `getGroupChatAccess` functions are deployed, and the screens reach users with the next mobile release.

---

## 2026-11-09 — TETAL marking is for analytical tasks only

**What changed**
- A narrative, creative or discursive task is no longer planned or marked with
  a thesis, paragraph theses, ETAs, TETAL or links. Those stay on essays,
  comprehension and analysis of a text or image.
- A model answer for a story worth more than 6 marks is now a plan: central
  idea, the scenes in order with their details, and the ending. At 6 marks or
  fewer the model writes the piece itself.
- Criteria for a story come from Tenacity's creative-writing points (one clear
  idea, show don't tell, start late, a purposeful ending and so on).
- The content review now reports TETAL marking on a narrative as a defect.

**Why:** A Year 9 short story's model answer came out as an essay plan with
"Thesis" and "ETA" lines, because the rule for extended responses had no
exception for creative writing.

**Status:** Live. Merged and Functions deployed to production on 9 Nov 2026.

---

## 2026-11-09 — English texts and images come from the bank first (RES-78)

**What changed**
- For each text or image an English resource needs, the generator now searches
  the English bank first (`englishBankSourcing.js`) and a model picks from up
  to four candidates, or none. A slot the bank can't fill goes to Gutenberg,
  Wikisource and Commons as before, and a Tenacity Original stays the last
  resort. Annotation tasks and the booklet types are both covered.
- Candidates follow the RES-77 year rule, and two of the four are held for
  stimuli within two years of the student where they exist. Passages over the
  RES-89 word limit are rejected rather than cut. Workbook lessons, lists of
  set texts and texts pointing at a page or graph that isn't included are left
  out.
- A text the tutor names skips the bank and is sourced as before.
- A bank text is reprinted as stored, without the paper's own label ("Text 5 –
  Prose fiction extract") or a headline that repeats its title. It prints its
  author, title and publication, or the school or tidied file name when those
  are missing, and never says "Public domain". The sources are used with
  permission.
- Bank images go through the RES-97 image check, which now also rejects
  handwriting and blank boxes.
- The writer is shown the bank's own questions and marking guide for a text as
  examples to restate or adapt.
- The job records each stimulus used and why any slot fell back, shown as
  "English bank" in the resource's details.
- The two English vector indexes were listed in
  `pending-index-deployment-exceptions.json` and deployed. Without that entry
  their RES-77 deploy never happened, so the RES-77 note below was corrected.
  The two maths entries, live since RES-59, were closed.

**Why:** Tutors asked for real exam-style passages instead of only old
public-domain works, and the bank holds 2,788 of them.

**Verification:** Real generations against the real bank, with a Year 5 and a
Year 7 worksheet, Year 9 and Year 10 papers, an annotation task and a named-text
request. Every bank text matched the stored version word for word, the Year 5
resource stayed within the year rule, and documents were rendered and read.

**Status:** Live. Merged, indexes and Functions deployed to production on 9 Nov
2026.

---

## 2026-11-09 — Warnings stay out of the document; papers are repaired to fit the sitting; better English ETA (RES-95, RES-89, RES-93)

**What changed**
- Warnings no longer appear in the document. "Tutor review recommended",
  "DRAFT - tutor review required" and the review notes used to be printed at
  the top of the first page. They now appear only in the portal (the queue row
  and the resource's details), so the DOCX and PDF are ready to hand to a
  student.
- The content review stopped raising false alarms (RES-95). It wasn't told
  that images are added after it runs, that verified texts replace the copy it
  sees, or that marking deliberately expects a thesis and ETAs while questions
  don't mention them, so nearly every English paper said "the content review
  raised concerns". It now knows all three, reports defects only, and names the
  questions and a fix for each. A warning reads "Question 3: …" instead of the
  old generic line.
- What can be fixed is fixed before anyone is warned (RES-95). A paper up to
  15% over its sitting time, or down to 75% of it, now passes. Past that, or
  when the review names a question and a fix, the generator rewrites only the
  questions it must (marks can go down, never up), re-checks, and tries at
  most twice. A warning appears only if the problem survives, and for timing
  it names the longest questions. Each attempt is logged.
- Papers are sized to the sitting (RES-89). Prose texts have a word budget
  from the year level and sitting time (a Year 8 60-minute paper: 450 words a
  text, 1,080 in total; assumptions are in `readingLoad.js`). Fetched extracts
  are cut to it, and a text the generator writes is sent back if it runs over.
  Timing now covers the whole paper: reading, rereading, planning, writing and
  checking, with the first read counted once. Reading time the tutor sets aside
  ("10 minutes reading time") is no longer mistaken for the sitting time or
  counted twice.
- The ETA is better for English (RES-93, partly). Only 6 production runs have
  phase timings, far short of the ~20 the ticket needs per type, so per-type
  calibration has to wait. The data did show clear faults, now fixed: English
  used maths-shaped defaults (it spends 40% of its time finding texts and
  planning and has almost nothing after the review), and a 4-second re-render
  had taught the model that 16% of a paper happens after it is finished. English
  now has measured defaults, runs under 30 seconds are ignored, and learning
  restarts in a clean collection (`resourceTimingStatsV2`).
- Three other fixes found in testing. A model calling the subject "English
  Advanced" made the finished paper fail at the last step, because the builder
  read that as not-English; the job's own subject now always wins. Topic
  evidence built from several quotes no longer warns on every English paper.
  A book's contents list no longer prints at the top of an extract when one of
  its entries has an abbreviation in it (Mansfield's "Mr. and Mrs. Dove").

**Why:** Tom wanted documents free of warnings, with the warnings in the
generator. Every English paper carried timing and content warnings the
generator should have dealt with or that weren't true.

**Verification:** Four real generations with live models and sources. Year 7,
8 and 11 papers (60, 60 and 90 minutes) passed with no warnings at 61.5, 60 and
90 estimated minutes. A deliberately overloaded 30-minute Year 9 paper was repaired
twice (83.5, 49, then 39 minutes) and kept one specific timing warning in the
portal. Every document was rendered and read: none carries a notice. Replaying
real runs, the median ETA error by third of the run fell from 72/76/94% to
26/37/31%; on three runs held out of tuning, from 67/60/52% to 33/28/28%.

**Status:** Live. Merged and Functions deployed to production on 9 Nov 2026.

**Next steps**
- Finish RES-93 once about 20 resources per type have progress data: tune per
  type and re-measure against the under-25% target for the last third of a run.

---

## 2026-11-08 — English images are checked before printing, and print full width (RES-97)

**What changed**
- Candidate images are judged before one is printed. The best four Commons
  matches are shown to Claude with the student's year, the image's purpose
  (writing prompt or visual analysis) and the task. It rejects anything that
  isn't one clear picture (multi-panel sheets, both sides of a document, book
  or newspaper pages), maps, charts, tables and text-heavy documents, words
  that aren't English or are too small to read when printed, and anything
  unsuitable for the year level. It picks the best fit, or none, and writes
  the image's caption and a one-line description for the question writers.
  If none of up to two batches passes, the resource goes ahead without an
  image rather than with a bad one. If the judge can't run, the top-ranked
  image is used as before.
- Before the judge, strips and double-page scans (wider than 2.2:1) and files
  titled as maps, charts, censuses and the like are filtered out. Ranking no
  longer favours the biggest file (which was always an archival scan):
  resolution only counts up to what printing needs, and a printable shape
  scores higher.
- Images print the full text width (about 16 cm), or up to about 17 cm tall,
  from a 1600px Commons rendition, so words in a poster can be read. They used
  to be held to 400px wide (about two-thirds of the width) from a 1200px copy.
- Captions are clean titles: "Ecoregions of New York - (New York State) LOC
  2011587021" would now read "Ecoregions of New York". The credit line under
  the image is unchanged.

**Why:** The 7 Nov Year 7 paper printed "Ecoregions of New York", a scan of
both sides of a dense poster at 4.2 × 1.65 in, as a persuasive-writing image,
and a later test printed an Arabic-language event flyer.

**Verification:** Unit tests cover the filters, ranking, captions, the judge
request (images, year, purpose, task) and its fallbacks. All 2,243 Functions
unit tests pass. Live sourcing for four searches ("environmental
conservation poster", "World War I recruitment poster", "storm at sea
painting", "litter pollution") picked a Save New Zealand forests poster, a WWI
air-raid recruitment poster, Rembrandt's storm at sea and a littered beach, and
rejected a text-heavy flyer. A Year 7 paper was then generated end to end: it
printed a full-width photo of a 1973 jobs rally, captioned "Crowd rallying for
jobs", with its writing task and model plan built on what the photo shows.
Sourcing an image now takes about 20 seconds longer.

**Status:** Live. Merged and Functions deployed to production on 8 Nov 2026.

---

## 2026-11-08 — English DOCX: no stranded booklet page, readable long marking-guide rows (RES-92, RES-99)

**What changed**
- The stimulus booklet no longer leaves page 2 with only its heading
  (RES-92). The passage title inside each text's shaded box was marked "keep
  with next", which LibreOffice (the portal preview) reads as "keep this whole
  box with what follows", so a text longer than the rest of the page moved
  whole onto the next one. Each text is now a box of rows: the title, source
  line and opening paragraph stay together, then the text breaks across pages
  between paragraphs. A poem's stanzas and short paragraphs never split. The
  booklet instruction stays with the first text, with a little space under
  the heading band. Annotation tasks use the same box.
- Long marking-guide rows are readable (RES-92). The header row now repeats
  on every page the guide runs onto (every table built the same way gets
  this). An extended response whose plan or criteria run long is laid out
  full width in rows of a few lines: "Suggested response", then "Marking
  criteria", with "Q9" on the first row and "Q9 cont." on the rest. Before,
  one three-column row ran over three pages with no headings or question
  number. Short answers keep the three columns.
- Stimuli read as stimuli (RES-99). The booklet instruction names what it
  holds ("Examine the following texts and image carefully"). A question batch
  that pastes a passage into a question while the paper has a stimulus
  booklet is sent back to put the text in the booklet. When every part of a
  question opens with the same reference ("(a) In the opening paragraph of
  Text 1, …", "(b) In the opening paragraph of Text 1, …"), it is said once
  in the question ("Refer to the opening paragraph of Text 1.") and the parts
  start at their questions; the generator is also told to write them that
  way. The rest of RES-99
  (titled, boxed texts with a source line, kept out of question stems) was
  done by RES-96 and RES-100.

**Why:** The 6–7 Nov English papers had a near-empty page 2 and a Q6 marking
row spread over pages 18–21 with nothing on the later pages saying which
question it was. Tom asked for the heading spacing and the once-per-question
reference after reviewing the test papers.

**Verification:** New tests check the DOCX itself: one row per paragraph,
no "keep with next" inside a text box, the opening row unsplittable, whole
stanzas, a repeating header, and "Q2 cont." rows spanning the guide. Others
cover the pasted-passage check and moving a shared reference into the
question. All 2,230 Functions unit tests pass. Both
live papers from the RES-96 run were rebuilt with the new layout, and a
fresh Year 7 paper (prose extract, speech, image) was generated end to end.
Every page was rendered in LibreOffice and checked: the booklet starts on
page 2 with Text 1, texts flow across pages, and the marking guide repeats
its headings, with Q9 marked "cont." on each continued row. Not checked in
Word.

**Status:** Live. Merged and Functions deployed to production on 8 Nov 2026.

---

## 2026-11-08 — English papers: texts in the booklet with source lines, task-only questions, real extracts (RES-96, RES-98, RES-100, RES-88, RES-11)

**What changed**
- Reading texts always go in the stimulus booklet (RES-96). When no
  public-domain text could be verified, the generator used to be given no
  stimulus booklet at all, so it wrote the prose extract and the speech
  inside Question 1 and Question 7. Later stages never saw them, and the
  marking guide said the extract "has not been supplied". It now writes those
  texts into the booklet as originals. Every later question and answer batch
  gets the whole booklet, and is now also given each image's archive title
  and description (from Wikimedia Commons), so a model plan can be written
  for an image task.
- The first question batch writes the booklet for the whole paper. It used
  to see only its own questions, so in a test run the speech that Section B
  analysed was never written and its answers said so. It is now shown every
  planned question, a later batch may add a text the booklet lacks, and a
  question naming a text the booklet doesn't have is sent back.
- An answer claiming a text or image "has not been supplied", or that "the
  speech's exact opening is needed to…", is caught and the stage is retried. A question that says "answer
  Questions 1 to 5" is sent back to be rewritten to name its text. Each
  planned question now has its own focus, and later batches are told not to
  reuse earlier questions' evidence.
- Every stimulus has a source line (RES-100). A verified text shows its
  author, where it came from ("Project Gutenberg: The Adventures of Tom
  Sawyer, Complete") and "Public domain". A text the generator wrote shows
  "Tenacity Original" (previously "Original passage"). Any author or source
  the model typed on its own text is removed, so a text can't claim an author
  it wasn't fetched from. An image without a credit fails the build.
- Questions give only the task (RES-98). The English guidance now says so:
  no "Begin with a thesis", no number of ETAs, no TETAL plan, no remarks on
  what isn't being asked. Thesis, ETAs and TETAL stay in the marking criteria
  and model answers. As a backstop, sentences that coach structure are cut
  from questions in papers, worksheets, diagnostic tests and mixed reviews,
  unless the tutor's request is about practising that structure.
- Extracts are body text, from the right chapter (RES-88). Tom Sawyer's
  contents list has one short entry ("CHAPTER XIX. Tom Tells the Truth"),
  which the excerpter took as the first chapter, so "Text 1" was six pages of
  contents. A chapter now counts only when prose follows it, and the extract
  starts at the chapter the planner named ("Chapter 2" gives the
  whitewashing scene). It no longer stops on a paragraph ending in a colon.
  An extract that reads as a contents page, an illustrations list or an
  etext note is rejected and another work is tried. Gutenberg's _italic_
  underscores and old etext notes are removed, and a piece found as its own
  ebook is titled as the piece ("The Gettysburg Address", not the collection
  the planner named). A text no question uses is dropped, and the rest are
  renumbered in every question and answer.
- More texts are found (RES-11). Measured first: in the 45 days to
  7 Nov, 6 of 15 English jobs that needed reading texts got none verified.
  Two causes. Gutendex, the Gutenberg search we use, often answered 503 after
  15 seconds; a failed search now goes to Project Gutenberg's own catalogue
  search, which answered the same queries in about 1.5 seconds. And the
  planner picked stories that only exist inside anthologies; it is now told
  how texts are fetched (prefer a novel and name the chapter, name the
  collection for a speech, choose poems of 12+ lines). Replaying the three
  failed briefs plus two others, 8 of 9 planned texts were verified, against
  0 of 5 for the failed briefs before. The model swap the ticket asked for
  had already been done by RES-39 (Claude Sonnet 5 with structured outputs,
  thinking off, live-configurable).

**Why:** Two test English papers on 6–7 Nov (Year 8 and Year 7) printed a
contents list as Text 1, passages inside question stems with no source line,
"not supplied" model answers and structure coaching in every question.

**Verification:** New regression tests cover the Tom Sawyer contents
layout, a named chapter, unused-text removal and renumbering, source lines,
coaching removal, the Gutenberg catalogue fallback, a later batch adding a
missing text, and the full pipeline writing unverifiable texts as Tenacity
Originals. All 2,214 Functions unit tests pass. Both papers were then
generated end to end with the real models and sources
(`replayResourceLocally.js --pd-sourcing`, which this change adds), with the
same prompts as the 6–7 Nov papers. The Year 8 paper had verified Tom
Sawyer (Chapter 2) and Gettysburg Address texts, the Year 7 paper a Tom
Sawyer extract, a labelled original speech and a Commons poster. Every
question named its text, none coached structure, and every model answer
worked from the text, image description included. The rendered DOCX was
checked page by page.

**Status:** Live. Merged and Functions deployed to production on 8 Nov 2026.

---

## 2026-11-08 — Production Functions deploys ride out Google's "Failed to list functions" (TP-45)

**What changed**
- The production Functions workflow now retries Google's intermittent
  "Failed to list functions for tenacity-tutoring-b8eb2" instead of stopping.
  Every `firebase deploy` (dry run, forced dry run and each real batch) is
  retried up to three times, waiting 30s then 60s, but only when its output
  contains that exact error. Any other deploy failure still stops the run on
  the first attempt.
- Every `firebase functions:list` (before the deploy and after each batch) is
  retried the same way on any failure, since it only reads.
- Batches are 15 seconds apart.
- The retry logic lives in `scripts/ci/firebase-retry.sh`, with tests that
  run it against a fake `firebase`. Inventory checks after each batch and the
  minimum-bill `--force` guard are unchanged.
- There is no staging Functions workflow (staging is deployed from the CLI),
  so only the production workflow changed.

**Why:** The error stopped prod Functions deploys partway on 6 Nov (batch 4)
and twice on 7 Nov (batches 10 and 8), leaving production on mixed versions
until someone reran the job.

**Status:** Live. The next production Functions deploy uses the retries.

---

## 2026-11-07 — Two model slips no longer fail a finished paper (RES-51)

**What changed**
- A grouped question whose choices are on its parts (for example "Question 1,
  parts (a)–(d)") no longer fails when the model gives the question itself a
  single placeholder option. That option is dropped before the document is
  built.
- On English resources, a question marked as needing a diagram is no longer
  rejected. English questions never get diagrams; the model set the flag
  because a writing task used a stimulus image, which is printed in the
  stimulus booklet. Maths still fails when a required diagram is missing.
- The generation prompt now spells out both rules, so the model should make
  these slips less often.

**Why:** A Year 7 English practice paper failed on 7 Nov with "didn't match the
required format" after all six questions were written. It had both problems,
and Retry would have regenerated the whole paper from scratch.

**Status:** Live. Functions deployed with RES-51.

---

## 2026-11-07 — A stopped plan says why, e.g. a subject mismatch (RES-51)

**What changed**
- When the planner can't settle what to generate, the tutor now sees its
  reason (for example "The prompt describes an English paper, but the subject
  is set to Maths…") instead of a generic "clarify the requested topics".
- The planner is told the selected subject, year and resource type, and is
  asked to stop when the prompt clearly belongs to another subject.
- Deliberate stops (scope clarification, size limit) are recorded under their
  own code in the job's failure attempts, not as `MODEL_FAILURE`.

**Why:** A Year 9 English paper submitted with Maths selected failed on
7 Nov with a message that didn't mention the subject, so the cause wasn't
clear.

**Status:** Live. Functions deployed with RES-51.

---

## 2026-11-07 — English papers: answers see every text, options lettered once, clean section headings (RES-91, RES-90, RES-50)

**What changed**
- Answers can see every text in the paper (RES-91). On a planned paper, the
  first question batch writes the stimulus booklet: the sourced texts plus
  any the model writes itself. Only the sourced texts were in the request,
  so the answer stages and later question batches never saw the model's own
  texts. Answers to questions on those texts said "Text 2 is missing". Every
  answer batch, and every question batch after the first, now gets the
  whole booklet, numbered the way the questions refer to it. Later batches
  return no stimulus of their own, so they can't drift from it.
- An answer that says a text is missing is rejected. The stage is retried and
  the model is told which questions did it. The same answer can't be
  delivered again.
- Each multiple-choice option is lettered once (RES-90). When the model
  lettered its own options ("A. Fear"), the document lettered them again and
  printed "A. A. Fear". A leading letter is removed only when it matches the
  option's position, so "A dog barks" or "A-level" is left alone.
- Section headings read as headings (RES-90). The planner sometimes wrote a
  description of each question in the section field ("A, Three
  multiple-choice parts, labelled (a), (c)"). Each question then became its
  own section, with that note printed as its heading. A description like
  that is now cut back to "Section A", and questions that share a letter
  share one heading. Proper names such as "Section B: Writing" are kept, and
  the planner is now told what the field is for.
- A Firestore size refusal is labelled correctly (RES-50). "Value is longer
  than 1048487 bytes" used to be logged as a model failure and handed to the
  backup model, which would save the same size again. It is now
  `STORAGE_LIMIT`. It doesn't fail over, and the tutor is told the resource
  was too large to save. The rest of RES-50 (image bytes in the stored JSON,
  failure writes refused for size, jobs stuck at "processing") was fixed by
  RES-94. Endless continuation loops were fixed by RES-47.

**Why:** A Year 8 English practice paper (job `q15LWKM0uzJ9V6mmLCsQ`) came
back with no usable answers for Q3(a), Q3(b) and Q5(b), options printed as
"A. A.", and planning notes as headings.

**Verification:** Regression tests cover a three-batch English paper with
three texts. Every answer and later question batch gets the full booklet,
and a missing-text answer is retried with the reason. The test fails without
the fix. Other tests cover pre-lettered and unlettered options, section
grouping from per-question descriptions, and the storage-limit
classification. A rendered sample paper shows one letter per option under a
single "Section A" heading. All 2,179 Functions unit tests pass.

**Status:** Live. Merged; Functions deployed to production.

---

## 2026-11-07 — English resources with a photo build again, and a failed build no longer hangs at 99% (RES-94)

**What changed**
- English resources with a sourced photo build again. Before the build, the
  resource is copied so a failed attempt can be retried cleanly. That copy
  went through JSON, which turned the photo's bytes (`image.buffer`) into a
  5 MB array of numbers, and the build rejected it ("image.buffer must be a
  Buffer"). The copy now keeps every Buffer as it is. Bank diagrams were
  already protected.
- The resource stored on the job never includes image bytes, so it stays far
  under Firestore's 1 MiB field limit (24 KB for the paper that failed,
  against 5 MB).
- A failure is always recorded. If a raw response is over the limit, it is
  left off rather than making Firestore refuse the whole write. Before, the
  job was never marked failed: it sat "processing" at 99% until its lease
  ran out, then repeated, up to three times.
- A planned job whose build rejects its content no longer switches to the
  backup model. The backup reuses the same saved stages, so it can only
  rebuild the same content and fail again. The job fails straight away, and
  Retry discards the saved stages and generates afresh. Older jobs still
  fail over.

**Why:** A Year 9 English practice paper with a protest photo hung at 99%
"Building the PDF". The same fault failed an English booklet with a photo on
21 October.

**Verification:** The stuck paper's own saved stages were replayed locally
with no AI calls. Before the fix it failed with the error above. After it,
the paper builds, with the photo embedded in the DOCX. Regression tests
cover the copy, the stored JSON, the oversized failure write and the
failover rule.

**Status:** Live. Merged; Functions deployed to production.

---

## 2026-11-07 — Live queue: steady progress bar, single ETA, no false "Queued" (RES-84)

**What changed**
- The percentage bar never goes backwards within a run. The worker never
  writes a lower figure than its last report, and the portal never shows
  less than it already has. Before, the bar crept up to 8 points ahead of
  the last report and snapped back when the next one landed, which happened
  at nearly every hand-off between workers. A manual Retry still starts the
  bar again.
- The bar no longer freezes in a long step. Writing counts questions with
  their solutions and now moves between batches. Drawing diagrams counts
  diagram questions the question bank has settled ("5 of 12", shown under
  the step). Steps with nothing to count approach their end without
  stopping, instead of sitting at a 90% cap while the ETA grew.
- The ETA is one figure ("About 5 min left"), never a range. Past its
  estimate it reads "Taking a little longer than expected" rather than
  sitting on "Almost done".
- The ETA counts waiting. A tutor's resources take turns and runs hand off
  between workers, so the estimate is remaining work times the recent ratio
  of real time to work time. Before, a long wait counted as slow work, which
  sent the ETA up and down. Steps that count their work project their own
  remaining time from their own rate. Each report is blended with the last:
  drops in the ETA land quickly, rises are eased in.
- A resource between workers shows **Generating** with its steps and bar,
  not a grey **Queued** badge. Stopping it asks for confirmation like any
  generating resource, and the toast says saved progress is kept.
- One spinner: on the current step. The row shows the status icon.
- The date under each resource is the submitted time until it finishes,
  then the finish time. Before, it switched to the latest worker's start
  time at every hand-off.
- Every progress report is logged (`progress.reported`: step, percentage,
  ETA, questions and diagram questions done) so ETA accuracy can be measured
  exactly against when each resource finished.

**Why:** Tutors saw the bar slide back, freeze, and the ETA swing, and a
resource mid-way through drawing diagrams labelled "Queued" (RES-84, which
absorbed RES-86).

**Results** (replay of the 9 production runs completed since RES-73, old vs
new model on the same reconstructed reports and production timing history)

| Measure | Old | New |
| --- | --- | --- |
| Times the displayed bar went back | 113 | **0** |
| ETA swings (a jump of over 25% and a minute beyond the countdown) | 28 | 22 |
| Median ETA error, first / middle / last third of a run | 55% / 59% / 30% | 55% / 56% / 39% |

A local run of a Year 9 maths worksheet with the question bank (real
models) never lowered the bar across 115 reports, and the bar followed
diagram questions settled from 0 to 12.

**Follow-up after the first live run.** A Year 8 English practice paper in
production (11 minutes) never lowered the bar across 23 reports and showed
Generating through its hand-offs, but exposed two estimator bugs, fixed the
same day:
- Finding the reading passage belonged to no step, so the bar sat at 0% for
  nearly six minutes and that time read as slow progress (ETA up to 19 min
  with under 5 left). Work before the first named step now counts as
  planning, and the run's pace is measured only on work after planning.
- English borrowed the all-resource step shares, including 14% for
  diagrams, which English doesn't have, so the ETA still said 2–3 minutes
  when the paper was done. English now gives diagrams no share.

Replayed on that run's recorded reports, the median ETA error falls from
259% (what was shown live) to 36%, and the last report before completion
says 8 seconds instead of 157. ETA accuracy itself barely changed:
history holds only 3 completed runs, and the logs before this change don't
record diagram progress, so the replay approximates it. The new
`progress.reported` events fix the second problem for future measurement.

**Status:** Live. Merged; resource portal deployed on merge, Functions
deployed to production.

**Next steps**
- Calibrate the ETA from `progress.reported` once about 20 resources have
  completed with it (RES-93), about half a day.

---

## 2026-11-06 — Booklet polish: answer space by question type, headings kept with tables, criteria without answers (RES-20, RES-33, RES-48)

**What changed**
- Maths questions now say whether the student works on lines or answers on
  the page itself. Calculations, algebra and explanations keep dotted working
  lines; plotting or sketching a graph, constructions and completing a table
  get blank space of the same height. English keeps ruled lines, and multiple
  choice gets no space in either subject (RES-20).
- Table header rows (definitions, worked examples, answers) now stay with the
  table's first row and repeat on a new page, and worked-example and passage
  titles keep with what follows. A heading such as "Key Terms & Techniques" no
  longer sits at the foot of a page with its table on the next (RES-33).
- English marking criteria now say what earns each mark rather than giving
  the answer: a multiple-choice question gets "1 mark: selects the correct
  answer". The answer itself stays in the model answer when the tutor asks
  for model answers (RES-48).

**Why:** Tutor feedback on printed booklets: graphing and table questions had
lines drawn through the space students draw in, headings were stranded at the
bottom of pages, and criteria printed the answer.

**Status:** Live. Deployed to production Cloud Functions in one deploy.

---

## 2026-11-06 — Textbook questions are no longer dropped over the writer's arithmetic (RES-82)

**What changed**
- When the answer check disagrees with the answer written for a textbook
  question, the check's own answer now goes to a second, independent check,
  and is used if that agrees. Before, a fresh third solve was tried, and it
  usually repeated the writer's kind of slip, so a good textbook diagram was
  thrown away and the question drawn instead.
- A small text-only call reads the final answer from the check's solution and
  says whether it reached one. A question the check finds broken ("the
  conditions are inconsistent") is drawn, never printed with that verdict as
  its answer.
- The question bank writes a complement as A′, the house notation, and the
  document renderer now draws a bar over an expression (`\overline{A \cup B}`)
  and a command written straight before an accent (`A \cap\bar{B}`) correctly.
  Both had blocked probability booklets with "maths couldn't be formatted".

**Why:** A review of the 20 questions the check rejected across three RES-80
replays found the check right in 19: the writer's arithmetic was wrong (a room
painted all over given as 107.2 m² instead of 97.6 m²; P(A ∪ B) given as 19/25
instead of 1). Only one question was genuinely broken.

**Results** (local replays of real production requests, production models and
bank):

| Request | `main` | RES-80 | RES-82, final code |
| --- | --- | --- | --- |
| Year 10 probability booklet, 3 runs | 19% | 62% | **95% (90/95)** |
| Year 7 practice paper, 2 runs | 68% | 71% | **86% (24/28)** |
| Year 9 worksheet, 2 runs | 70% | 60% | **95% (19/20)** |
| All | 44% | 65% | **93% (133/143)** |

No accepted answer said a question could not be answered. Spot-checked
answers against their diagrams were right. Generation time is unchanged or
shorter (worksheet about 3 minutes, paper 5–6, booklet 11–20 by size).

Tried first and reverted: solving the question in its own call and having the
writer state every assumption. Disagreements did not fall, and Sonnet refused
more single-diagram calls. Asking the check to set out its working in a
separate field was refused 13–17 times per booklet, which is why the final
answer is read from its solution in a separate call.

**Status:** Live. Merged; Functions and resource portal deployed.

---

## 2026-11-06 — Textbook diagrams decide the question, not the other way round (RES-80)

**What changed**
- The generator now tags every maths diagram question with a broad skill, the
  way a textbook exercise is headed ("area of composite shapes", "volume of
  cylinders"). Covers every maths resource type: worksheets, practice papers,
  topic booklets, study guides, diagnostic tests, mixed reviews and custom.
- The question bank step finds a textbook diagram for that skill, difficulty
  and marks, then writes the question around the diagram. Before, a diagram had
  to test the same skill as the question already written, in the same way, so
  multi-step questions were nearly always drawn ("no textbook diagram tested
  the same skill"). The generated question is now only the fallback when no
  diagram fits.
- Every slot is searched before any is filled, and no search holds back
  another slot's diagrams (before, the last and hardest slots got the weakest
  ones). Hardest slots go first, in waves of four, worked out the same way on
  every worker so a hand-off replays saved calls. A resource never uses one
  diagram, or two parts of one printed question, twice.
- A refused question bank call (Sonnet "reasoning_extraction", 0–3 per
  resource, at random) is retried once. The durable-stage layer had been
  recording refusals as permanent, so the retry was skipped; it now gives them
  the second attempt a busy provider gets.
- The portal's reasons for a drawn diagram are updated ("no textbook diagram
  fitted the skill", and a new one for a diagram used by another question).
- The local replay runner allows up to 300 calls: a booklet with about 30
  diagram questions makes over 100 bank calls.

**Why:** Tutors want textbook diagrams, and the hardest questions were the ones
being drawn. In a production Year 7 paper all four hard questions were drawn.

**Results** (local replays of real production requests, production models and
bank, `main` vs this branch):

| Request | `main` | RES-80 |
| --- | --- | --- |
| Year 10 probability topic booklet | 5/28 and 7/34 (19%) | **18/29 (62%)** |
| Year 7 practice paper, 3 runs | 23/34 (68%) | 24/34 (71%) |
| Year 9 worksheet, 3 runs | 21/30 (70%) | 18/30 (60%) |
| All | 56/126 (44%) | **60/93 (65%)** |

"No textbook diagram suited" fell from 22–24 per booklet to none. Generation
time is unchanged (booklet about 15 minutes, paper about 5). On papers and
worksheets the gain is cancelled by the answer check: an adapted multi-step
question is more often rejected because two independent solves disagree,
often a genuine ambiguity in how the textbook diagram reads, which is why the
check is not relaxed. Study guide and diagnostic test requests tried had no
diagram questions.

**Status:** Live. Merged; Functions and resource portal deployed.

Papers and worksheets were lifted by RES-82 (above), which stopped the answer
check's disagreements throwing away good textbook diagrams.

---

## 2026-11-06 — Questions with diagrams: diagram beside the question, answer lines alongside (RES-81)

**What changed**
- Maths questions with a diagram are laid out like a printed workbook: the question text on the left, the diagram top-right, and answer lines starting straight under the text and running beside the diagram before continuing at full width. Parts (a), (b)… carry on beside the diagram while there is room.
- Wide, flat diagrams, and questions whose text contains a table, are centred under the question with the lines directly below.
- Diagrams in the side column print at their natural size up to 7 × 5 cm (small question bank crops are raised to 4.5 cm wide); centred ones up to 9 × 6 cm.
- Page breaks: a question's text, diagram and first two answer lines stay together, list lines in a question stay with its diagram, and section headings (now a shaded paragraph rather than a one-cell table) stay with the next question. Marks such as "[3 marks]" no longer wrap.
- Applies to every resource built from questions: practice papers, worksheets, diagnostic tests, mixed reviews, custom resources and booklets.

**Why:** Diagrams sat left-aligned under each question with a blank band beside them and the working space only starting below the picture, and page breaks split questions from their diagrams or stranded section headings at the foot of a page.

**Status:** Live. Checked on the 5 Nov Year 7 paper and the resource fixtures in both the LibreOffice preview and Word (same page breaks in both).

---

## 2026-11-06 — Question bank: textbook questions carry the book's own answers (RES-63)

**What changed**
- 30,100 of the bank's 56,763 numbered questions now carry the answer printed
  in their book (`bookAnswer`), read from 1,820 books for $18: answer sections
  at the back of textbooks (scanned ones too), separate solutions files,
  Mathletics teacher editions and past paper solutions.
- The generator uses the book's answer whenever it restates a textbook
  question as printed (an adapted question is checked as before), solving it
  once to write the working. If the solve
  disagrees, a second solve decides: agreement with the book uses the book;
  two solves agreeing against the book use theirs and flag the question for
  admins; three different answers use the book's, mark the working
  unconfirmed, flag it, and warn on the job.
- `scripts/questionBankAnswers.js` (`plan`, `run`, `write`) pairs each book
  with its answers, reads them with Haiku, links them, and writes them.

**Why:** The book's answer is the authority; the generator's own solve was
the only check before, and could be wrong on a diagram it misread.

**Results**
- Random audit of 100 links: 77 fit, 14 could not be judged, 9 judged wrong,
  of which about 3 were linked to the wrong part. The second solve catches
  those before they print.
- Same three RES-71 requests, local replay with production models and bank
  (main → this branch): Year 9 worksheet 4 → 8 textbook questions, 1 with a
  book answer and 1 unconfirmed (3.3 → 3.0 min); Year 10 paper 4 → 10, none
  restated with a book answer (6.4 → 6.3 min); Year 9 booklet 23 → 17, 3 with
  book answers (6.4 → 7.0 min). Textbook question counts move run to run, so
  the book answers, not the counts, are the change.

**Status:** Live. Answers are written to production; generator change merged
and Functions deployed.

**Next steps**
- Link answers for books the weekly update adds (`run` and `write` on new
  sources), about an hour.
- Scanned books link only 15% of questions; 14 Word solutions files need
  LibreOffice in the run environment.

---

## 2026-11-06 — English bank: embeddings and search, with the stimulus year rule (RES-77)

**What changed**
- `src/englishBank/search.js`: `searchStimuli` finds English bank stimuli
  nearest a free-text brief. It filters by medium, type, technique, theme,
  word count and student year, and can return each stimulus's questions with
  their marking-guide entries. It's what the generator (RES-78) and tutor
  search (RES-68) will use.
- Year rule: a stimulus's year level doesn't limit who can use it. Years 7–12
  can be given any stimulus. Years 5–6 can be given anything up to Year 10,
  which leaves out stimuli tagged only Year 11 or 12. Untagged stimuli are
  open to everyone.
- `englishBankEmbed.js` embeds each live stimulus (type, title, themes,
  techniques and its first 1,500 characters) with `text-embedding-3-small`,
  skipping any whose text hasn't changed. The weekly bank update now runs it
  after the maths steps.
- Two vector indexes on `englishStimuli`: status alone, and status with
  medium.
- All 2,788 production stimuli are embedded ($0.014). A spot check of five
  briefs ranked well: "persuasive speech on climate change" for Year 5
  returned Years 5–7 persuasive texts and nothing Year 12 only.

**Why:** The English bank needs to be searchable before the generator or
tutors can use it.

**Status:** Live. The embeddings are in production. The indexes did not deploy
at the time; they went live with RES-78 on 9 Nov 2026.

---

## 2026-11-06 — English bank: passages, questions, guides and set texts extracted (RES-66, RES-67)

**What changed**
- `englishBankExtract.js` builds the English bank from the RES-65 Drive
  sources through the Batch API on Haiku 5.5: one call per page, a file's
  records written once all its pages are back, and stimulus crops cut from
  a high-resolution render. Passages that run across pages are joined into
  one stimulus. A visual that a published paper blanked out for copyright is
  left out, and a question about one is left unlinked rather than pointed at
  another text. `--local` writes to the work folder for checking. A rerun
  with the same `--work-dir` resumes, and retries any file that failed to
  prepare or to save.
- The production run read 8,082 pages from all 628 files for $3.60: 2,788
  stimuli (293 of them joined across pages), 9,758 questions and 1,273
  marking-guide entries. Every file is marked extracted. One question,
  extracted before the withheld-visual fix, was unlinked by hand.
- 54 pages failed because the API refused to repeat the passage word for
  word ("Output blocked by content filtering policy"). They're mostly Year 12
  trial unseen-text pages. Each file lists its failed pages.
- `englishSetTextsExtract.js` builds `englishSetTexts` (RES-67): one record
  for each of the 37 LitCharts guides, holding themes, characters, symbols
  and key quotes. Any quote not found in the guide is dropped. Cost: $2.79.
- Transcription spot check against the PDFs' own text: half the passages
  match word for word, and 9 in 10 match at least 98% of four-word runs.
  The low scorers are passages printed as pictures, where the PDF has no
  text to compare. One checked by eye was transcribed exactly.

**Why:** The generator and tutors need real exam passages with their
questions and marking guides, reprinted exactly as published.

**Status:** Live in production Firestore and Storage. Nothing uses it yet:
tutor search is RES-68, and the generator needs a ticket of its own.

---

## 2026-11-06 — Question bank matching follows the brief: difficulty, year ±1, restate or adapt (RES-76)

**What changed**
- The generator now labels every maths question and part easy, medium or
  hard, following the tutor's brief (a hard paper, step-ups topic by topic,
  and so on). The label is part of the structured output, so it can't be
  dropped.
- The bank searches the student's year and the years either side, then ranks
  candidates on one scale of year and difficulty: a hard Year 8 question is
  matched with Year 8 hard or Year 9 easy. Anything more than a step away is
  dropped. Position in the resource is used only when a question has no label.
- The choosing model now sees the tutor's brief, the difficulty wanted and the
  year each candidate was printed for. It accepts a question only if its
  content is taught by the student's year.
- The fixed "every third question is rewritten" rule is gone. The model
  decides per question whether to restate the original or adapt it (another
  unknown, working backwards, an extra step to make it harder).
- The job record now shows each bank question's difficulty and printed year.
- Checked live on the production bank: a 5-question Year 8 worksheet filled
  4 slots in 52 s, with easy, medium and hard slots taking Year 7, 8 and 9
  questions, one adapted. The fifth failed the answer check and was drawn.

**Why:** Exact-year search and difficulty by position ignored the brief, and
a booklet that steps up topic by topic was matched as if it got harder only
from start to finish.

**Status:** Live. Merged; Functions deployed to production.

---

## 2026-11-06 — Question bank: THSC Year 11-12 papers (RES-69)

**What changed**
- `thscPastPapers.js` now also downloads THSC Online's Year 11 prelim and
  assessment papers and Year 12 trial and assessment papers for Advanced,
  Extension 1, Extension 2 and Standard, filed as Past Papers/Year N/<kind>/
  <course>. `--since=2019` keeps the current syllabus only: 1,384 of the
  5,472 papers listed, all downloaded.
- The bank run read 45,095 pages from 1,266 files (118 papers were exact
  copies listed under two courses and skipped) and added 19,343 diagram
  questions for $19.37. The copy merge found 738 more copies (questions
  schools reused), leaving 91,895 live questions in the bank.
- Spot check of 60: crops and course tags are right, but about 1 in 10
  crops has handwriting on it, some of it the answer, from papers scanned
  after being worked.

**Why:** Tutors teach Years 11-12 too, and the bank had only the HSC
textbooks for them.

**Status:** Live in production Firestore and Storage. The generator only
offers Years 5-10, so senior questions wait for a generator change.

**Next steps**
- Hide crops with handwriting: a cheap model check over the ~19,000 senior
  crops (about $5), then hide the ones it flags.

---

## 2026-11-05 — Resource portal: progress bar, steps and ETA while generating (RES-73)

**What changed**
- A generating resource now shows a progress bar, five plain steps (Planning,
  Writing questions with "42 of 120", Drawing diagrams for maths, Checking
  quality, Building the PDF) and an ETA such as "About 5 min left". Internal
  messages like "Saving stage 14" are no longer shown; a retry reads "Taking a
  little longer — retrying a step".
- The ETA comes from history plus this run's pace. Every completed resource
  adds its time and question count to a per-kind fit (time = a + b ×
  questions) and records how its time split across the steps
  (`resourceTimingStats` in Firestore, server-only). While a run goes, the
  remaining time is stretched or shrunk by how fast this run has actually
  been, which counts for more the further it gets. A range ("About 4–6 min")
  is shown while the estimate is uncertain and narrows as history agrees.
- The worker writes the estimate with each stage; between stages the portal
  counts down and moves the bar locally.
- `scripts/backfillResourceTiming.js` seeds the history from runs in Cloud
  Logging. Only the current pipeline's runs are used (6 at launch); the 141
  older resources ran on the previous pipeline and would skew it.

**Why:** Long resources (up to ~17 min) gave tutors no idea how far along they
were or when to come back.

**Status:** Live. Merged; resource portal deployed on merge, Functions deployed,
history seeded in production.

---

## 2026-11-05 — Every maths diagram comes from the question bank first (RES-71)

**What changed**
- The "Textbook questions" setting (None / Some / Mostly) is gone from the
  resource portal. Every maths resource now tries the question bank for every
  question or part that needs a diagram. A diagram is drawn only when the bank
  has no matching textbook diagram, or when its answer can't be confirmed.
- The bank step now runs before any diagram is drawn, so no diagram is drawn
  and then thrown away. A question the bank fills is rewritten to fit the
  textbook diagram's own numbers.
- The 8-question cap is gone. Questions with parts (replaced by one question
  worth the same marks), multiple choice (with four textbook options),
  practice paper sections and topic booklets are all covered.
- Searches are saved, so the workers that carry a job on reuse them. The bank's
  AI calls run four at a time, each saved as it finishes.
- When the first two solves of a bank question disagree, a third, independent
  solve is tried, and its answer is used only if a fresh check agrees with it.
  Bank answers no longer go through the general answer checker, which can't
  see the textbook diagram.
- Each resource's details list its textbook questions and every drawn diagram
  with the reason ("no textbook diagram tested the same skill").
- Two Sonnet findings: a prompt that showed the model another solver's answer
  and note, or ran at high effort, was refused ("reasoning_extraction") every
  time; the plain, medium-effort wording went through every time.

**Why:** Tutors want textbook diagrams, which are consistent and drawn by
publishers. Drawing should be a last resort.

**Results** (same requests, local replay with production models and bank):

| Request | Before (Some) | After |
|---|---|---|
| Year 9 worksheet, 10 diagram questions | 1 of 4 tried from bank, 3.8 min | 5 of 10 from bank, 3.2 min |
| Year 10 practice paper | none (papers not covered), 5.3 min | 8 of 11 from bank, 6.3 min |
| Year 9 topic booklet | none (booklets not covered), 4.9 min | 15 of 23 from bank, 5.6 min |

**Status:** Live. Merged; resource portal deployed on merge, Functions deployed.

**Next steps**
- Most diagrams still drawn have no textbook diagram testing the same skill
  (for example inverse-trig angle questions); the bank's coverage outside
  Years 9-10 has not been measured.

---

## 2026-11-05 — Resource generation: topic quotes and labels no longer fail a paper (RES-72)

**What changed**
- When planning a paper, the generator quotes the line of the request or
  uploaded file that puts each topic in scope. A quote it can't find no
  longer rejects the plan. The resource is delivered with a review warning
  naming the topic ("Topic "X" couldn't be matched to the request or uploaded
  files. Check it is in scope.").
- Quote matching now ignores curly vs straight apostrophes and quote marks,
  dash styles and case, and also searches the reference scope the planner
  is given.
- A question labelled with a topic the plan doesn't list is moved to the
  closest planned topic, or added as a topic of its own (which then gets the
  warning), instead of rejecting the plan.

**Why:** A Year 10 practice paper made from a school assessment
notification failed after three rejected plans. The quotes were real lines
of the PDF, but the PDF used curly apostrophes and the model typed straight
ones, so they never matched. The other safeguards (asking for clarification
when the contents are unknown, checking coded references, the content
review) already stop a made-up syllabus, so a failed quote match is now a
note for the tutor, not a failure.

**Status:** Live. Merged and deployed to production Functions.

---

## 2026-11-05 — English bank: stimulus taxonomy, page schema and records (RES-64)

**What changed**
- `src/englishBank/taxonomy.js`: the stimulus types (7 written, 8 visual),
  written and visual techniques, question types and skills the English bank
  tags with. Every list has an "other".
- `src/englishBank/schema.js`: the structured output for one page of an
  English source, built from the taxonomy: its stimuli (verbatim text or a
  visual's description, with a box, techniques with quoted evidence, themes,
  year level and difficulty), its questions (marks, type, skill, the stimuli
  they're about) and any marking-guide entries. Checked against the live
  API on Haiku 5.5.
- `src/englishBank/records.js`: turns a source's page results into
  `englishStimuli`, `englishQuestions` and `englishGuides` records. A passage
  split across pages becomes one stimulus. A technique whose quote isn't in
  the passage, or that doesn't fit its medium, is dropped rather than kept
  as a made-up quote. Questions link to the stimuli they name (or the one on
  their page), and guide entries to the paper's question by label.
- No Firestore rules or indexes change: the new collections are covered by
  the catch-all deny like the maths bank, and search indexes come with
  RES-68.

**Why:** RES-66 extraction needs a fixed shape to extract into, and the
generator must only ever reprint passages exactly as stored.

**Status:** Merged. Nothing to deploy; extraction (RES-66) uses it next.

---

## 2026-11-05 — English bank: which Drive files to extract, with guides paired to papers (RES-65)

**What changed**
- `scripts/englishBankSync.js` lists Resources/English in the shared drive
  and records each file the English bank will extract in a new
  `englishBankSources` collection. It is kept apart from the maths
  `questionBankSources`, which the maths extraction and weekly job read.
- Only Past Papers, Practice Papers, Comprehension and Creative are taken.
  LitCharts (RES-67) and the other folders are left out.
- Each file is a paper, a guide (marking guidelines, sample answers, NESA
  sample writing booklets) or an image (the Creative pictures, used as
  visual stimuli). Each guide is paired with its paper by the words their
  names share, preferring its own folder.
- Copies are skipped as in the maths bank (shared helper `skipCopies`).

**Why:** Extraction (RES-66) needs one list of English sources, and the
marking guides linked to their papers.

**Status:** Live. 635 records on production: 628 to extract (544 papers and
59 guides in Past Papers; 18 papers and 1 guide in Comprehension; 2 PDFs and
4 images in Creative), 5 copies and 2 sources files skipped. All 60 guides
are paired and were checked by eye.

---

## 2026-11-05 — Resource generation: diagrams work on GPT, failures stop repeating (RES-70)

**What changed**
- Every diagram schema now lists all of its fields as required, with optional
  ones accepting null (removed before validation). GPT's strict mode had
  rejected every schema with an optional field before the model ran, so
  triangles, prisms, cones, Venn diagrams, scatter plots and more were dropped
  from GPT-generated resources, and a required one failed the job.
- A failed optional diagram is recorded on the job and not sent again by the
  next worker (a busy provider or timeout gets one more try). Before, every
  worker hand-off re-sent all of them: one worksheet made 191 AI calls, about
  170 of them instant failures.
- Every optional diagram that couldn't be produced is listed in the job's
  warnings, and a timed-out optional diagram is omitted instead of failing
  the resource.
- Optional diagram calls get two minutes, like optional reviews, instead of
  six. Their output limit is sized to the number of diagrams (2,000 tokens
  plus 300 each) instead of 32,000. When a question describes something its
  diagram type can't draw, GPT can stall and pad its answer with blank space:
  one cone call ran 256 seconds before failing. Now a stall fails in about 20
  seconds and gets one retry. Shape units are limited to mm, cm, m, km or
  units, after GPT wrote "cm 脚".
- A practice paper whose request names no sitting time gets one from the
  plan's question estimates instead of failing planning three times. Each
  plan check now has its own reason, which the retry is told to correct, and
  a plan that never validates tells the tutor what to add.
- Retrying an older job (submitted before planned generation) whose single
  generation call ran out of time moves it to planned generation.
- When Claude rejects a schema as too large to compile, the call is sent once
  more without it; the response is still parsed and validated.
- `scripts/sweepDiagramSchemas.js` can now sweep GPT as well as Claude, and a
  unit test checks every schema against GPT's strict-mode rules.
- Checked with real generations (local replay, production keys). A Year 10
  worksheet with 14 diagrams failed on the old code after 34 calls; with the
  fixes it completed in 2.8 minutes with 15 calls and all 14 diagrams. The
  untimed Year 7 poem paper completed in 3.3 minutes. All 38 diagram types
  pass on both GPT and Claude.

**Why:** Resources were slow and hit-or-miss. A read-only look at 31
production jobs traced most of it to rejected diagram schemas and to failed
calls repeating on every hand-off.

**Status:** Live. Merged and Functions deployed.

---

## 2026-11-05 — English bank: THSC and NESA Year 12 English papers in Drive (RES-65)

**What changed**
- `scripts/thscPastPapers.js` takes `--subject=english`, which copies THSC
  Online's English papers into Resources/English/Past Papers/Year 12, one
  folder per listing. THSC only has English for Year 12.
- 489 papers saved: 257 Trial Paper 1, 157 Trial Paper 2 Advanced, 20 Trial
  Paper 2 Standard and 55 Extension 1 trials.
- The script now keeps "(Adv.)" and "(Std.)" in titles, as THSC's viewer
  does. Without them every Paper 2 trial came back missing.
- THSC answers a missing file with a "404 Not Found" PDF, often under the
  paper's own name. The script now recognises it by its bytes and reports
  the paper as missing instead of saving it.
- THSC doesn't have its 97 HSC papers and marking guidelines or its 5
  assessment tasks (its own viewer shows 404 for them), so none were saved.
- `scripts/nesaHscPapers.js` copies the HSC papers from NESA instead: 119
  files from 2014 to 2025 (papers, marking guidelines and sample writing
  booklets for Advanced, Standard and Extension 1) into
  Past Papers/Year 12/HSC Papers, one folder per course. The common Standard
  and Advanced Paper 1 is saved once, under "Standard and Advanced".
  `NESA sources.json` records each file's URL. NESA's site has nothing
  older than 2014.

**Why:** RES-65 needs the past papers in Drive before the English sync and
extraction, as the maths THSC papers were. The HSC papers and their marking
guidelines are the best exam-style stimuli and guides available.

**Status:** Live. The papers are in Drive with `THSC sources.json` and
`NESA sources.json`; the
English sync and extraction (RES-65, RES-66) have not started.

**Next steps**
- Three Maths Year 11 Prelim files saved by an earlier THSC run are the same
  404 placeholder (Blacktown Boys 2023 Advanced, Cheltenham Girls 2024 and
  2025 Standard) and should be deleted from Drive.

---

## 2026-11-05 — Question bank: weekly update from Drive (RES-62)

**What changed**
- A GitHub Actions workflow, `question-bank-weekly.yml`, runs every Sunday
  at 02:00 Sydney time (and on demand, as a dry run by default). It syncs the
  Maths folder, retires the questions of removed files and of changed files
  about to be re-extracted, extracts new and changed files under a $10 cap,
  then embeds them and merges copies. The job summary lists files, pages,
  questions added and cost.
- A retired question never comes back from a search, and the copy merge
  ignores it.

**Why:** New resources dropped into Drive should reach the generator without
anyone running a script.

**Status:** Live. It runs as `tenacity-prod-question-bank` through Workload
Identity, with Firestore, Storage, the two API key secrets and Token Creator
on `question-bank-drive` (granted 2026-11-05). Firebase Admin cannot read
GitHub's keyless credential file, so the scripts give it an
application-default credential and read the API keys from Secret Manager
directly when running under Workload Identity.

---

## 2026-11-05 — Question bank: tutors flag textbook questions, admins fix or hide them (RES-61)

**What changed**
- A resource's details show its textbook questions with their original
  diagrams, each with a "Flag a problem" form: diagram cut off, wording wrong,
  answer wrong, wrong tags, or something else, with an optional note.
- Admins get "Flagged questions" on the resources page: hide the question,
  correct its skill, difficulty, year level or wording, or dismiss the flag.
  Resolving closes every open flag on that question.
- One new callable, `manageQuestionBank`. Staff can flag only questions a
  resource actually used; only admins list and resolve flags. A hidden
  question is never picked again; an edited one is re-embedded on the next
  embed run.

**Why:** The bank goes live without a review queue, so tutors need a quick
way to report a bad question and admins a way to deal with it.

**Status:** Live. The portal ships on merge; `manageQuestionBank` deploys with
the Functions.

---

## 2026-11-05 — Generator: textbook questions with their original diagrams (RES-60)

**What changed**
- Maths resources have a new "Textbook questions" setting: None, Some (about
  a third of the diagram questions) or Mostly (every diagram question with a
  good match). It defaults to Some in the portal; an older portal sends
  nothing and gets None.
- After generation, each chosen question searches the bank for the student's
  year and the difficulty its place in the resource calls for. Sonnet 5.5
  sees three candidate diagrams, picks one that tests the same skill (or
  none), restates the original question or, every third time, asks a new one
  about the same diagram, and solves it. A second, independent solve must
  agree, or the generated question stays. Nothing about the bank can fail a
  resource.
- The diagram is the original crop, placed as printed. Its bytes are loaded
  only to build the DOCX, so stored resources stay small and revisions
  rebuild them.
- Each job records which bank questions it used.
- Tuned on production after launch: choosing and checking run at medium
  effort (one high-effort slot had taken the step to 133 of its 150 seconds;
  medium took 17–31 s with the same choices), and every search is capped at
  20 seconds inside the step's budget, after one Firestore call hung for
  328 seconds.

**Why:** Tutors wanted real textbook questions and diagrams in generated
resources, not only newly drawn ones.

**Status:** Live. The portal ships on merge; the generator deploys with the
Functions, and search needs the two vector indexes deployed with it. A live
check on staging's bank swapped 3 of 6 questions in 39 seconds, declined the
3 it had no same-skill match for, and every answer checked out.

---

## 2026-11-05 — Question bank: production backfill complete, 73,290 live questions

**What changed**
- The full backfill ran overnight on production: 52,599 pages from 1,687
  files (Years 9-10 first, then everything else). 21,300 pages had a target
  diagram. Total model cost $35.35, against the $100 cap.
- Parts printed under another part's diagram (2b and 2c under 2a's figure)
  had been dropped: 38,711 of 90,477 parts. Extraction now gives each such
  part the diagram of the nearest earlier part with the same instruction or
  question number, pointing at that part's crop. Re-saving the backfill's
  pages from the stored batch results recovered 25,623 parts with no model
  calls. The rest had no printed diagram at all and stay out.
- Writes retry, and a page whose write failed is saved again from the stored
  batch results (174 pages after a network change, all recovered).
- Drive shortcuts are followed to their target. Two shortcuts whose targets are
  outside the bank's reach ("Advanced Year 11/12 NSM.pdf" and
  "CMNSW8_2ed_book.pdf") are left out by choice. "Maths Quest Y11 GenMaths chap12.pdf" is
  not a valid PDF.
- Spot check of 200 random questions: 194 crops clean, 5 with a sliver of
  neighbouring text or a logo edge, 1 possibly missing a label. Shared-diagram
  parts read correctly.
- All 85,600 questions are embedded ($0.18). The copy merge found 9,572
  groups and marked 12,310 copies, mostly the same book saved twice (PC and
  Mac PDFs of Connections Year 9, two copies of Cambridge Year 9, revision
  workbooks saved under two names). That leaves 73,290 live questions.

**Why:** RES-54 phase 1: every Maths question with a target diagram, tagged
and searchable, so the generator can use them.

**Status:** Live in production Firestore and Storage.

---

## 2026-11-04 — Question bank: search and duplicates across editions (RES-59)

**What changed**
- Each question gets an OpenAI embedding (text-embedding-3-small, 512
  dimensions) of its topic, description, wording and diagram descriptions,
  and its school years as numbers, so "Year 9", "Years 9-10" and
  "Stage 5.2" all match a Year 9 search. `questionBankEmbed.js` fills both
  in and re-embeds only questions whose text changed.
- `searchQuestions` finds live questions nearest a free-text brief, filtered
  by diagram type, skill, year, context, steps, difficulty and kind. Hidden
  and merged questions never come back.
- Two Firestore vector indexes on `questionBank`. The index deploy checks
  rejected vector fields outright; they now accept a flat vector index as a
  composite index's last field, with `__name__` placed before it as Firestore
  does.
- The two indexes are listed as pending additions in
  `pending-index-deployment-exceptions.json`, as the notifications index was
  in #123; without that, the first production deploy stopped at its
  before-deploy check (nothing was deployed). Close the entries once they
  are live.
- `questionBankDedupe.js` merges copies of one question from different
  files: the copy with the latest year in its path, then the most recently
  modified file, stays live and lists every source; the others are marked
  `duplicate`. Copies must match on type, skill, kind and every number, with
  nearly the same words. Parts that share an instruction must also share a
  label, numberless questions must have similar diagrams, and two parts of
  one file never merge.

**Why:** The generator (RES-60) needs to pull the right bank questions for a
brief, and the same book stored twice should not offer each question twice.

**Status:** Live. Embeddings and merged copies are in production; the two
vector indexes deploy with the next index deploy. Staging: 457 questions
embedded, searches return in 0.3–2.6 s.

---

## 2026-11-04 — Question bank: difficulty ratings, THSC past papers, Years 9-10 first

**What changed**
- Saving a page's questions now retries three times. A network change
  during the backfill failed 124 pages' writes; the next run saves them again
  from Anthropic's stored batch results, without paying twice.
- Each extracted question is now rated easy, medium or hard for its year
  level, so a practice paper can end on hard questions. The rating uses the
  book's own signals first (position in the exercise; Problem solving,
  Reasoning and Challenge sections; marks in a paper). On three Cambridge
  Year 9 pages it rose from easy to hard as expected.
- Added `scripts/thscPastPapers.js`, which copies school past papers from THSC
  Online into Resources/Maths/Past Papers, filed by year and kind. THSC
  Online's maintainers gave permission for Tenacity to store and use them for
  tutoring. It starts with Years 9 and 10: 265 papers, 221 of them with
  solutions. It goes one paper at a time with a pause, resumes if stopped,
  and records each file's source in `THSC sources.json`. File names never say
  "solutions", so the question bank doesn't skip them.
- The extraction script now picks up files synced after a run began, and
  `--priority-only` runs just the Year 9-10 files first: about 290 Drive files
  plus the THSC papers.

**Why:** Tom asked for difficulty so the generator can grade a paper, and for
Year 9-10 material, including the THSC past papers, to go into the bank first.

**Status:** Live. All 265 THSC Year 9-10 papers are in Drive and went
through the production backfill first.

---

## 2026-11-04 — Question bank: a proof-of-concept booklet from original diagrams

**What changed**
- The DOCX builder accepts a `source-image` diagram: a crop from the question
  bank, printed at 1.5 times its original size so labels stay readable. It
  isn't in the diagram registry, so the generator is never offered it.
- Built a Year 9 volume and surface area worksheet on staging from the bank:
  11 original textbook questions with their own diagrams and 3 new questions
  asked about the same diagrams. Claude solved every answer and a second,
  independent solve checked it. It is saved as a finished resource in staging
  (job `831aPU6Kn8MHUT6Q8gXI`).

**Why:** To see a real booklet built from bank diagrams before the production
backfill and RES-60.

- Extraction now stores only the printed wording in `stem` and `text`, so they
  can be reprinted next to the original diagram. A part printed as only a
  letter and a diagram has empty `text`; before this, Haiku filled it with a
  description of the diagram. Rechecked on 5 pages.

**Status:** Proof of concept only, on branch `feat/res-58-quality-check`. The
builder change is tested; nothing is deployed.

**Next steps**
- In RES-60, a bank question goes into a booklet only if the independent
  answer check agrees. Here it caught a crop missing its height label.

---

## 2026-11-04 — Question bank: quality check passed (RES-58)

**What changed**
- Ran the extraction on 226 random Maths pages from 60 files on staging and
  checked every page and crop by eye. 226 of 228 crops were complete (the gate
  was 95%), and no page with a target diagram was missed (the gate was 90%).
  It cost $0.13.
- Fixed the two problems it found. Crop clean-up no longer erases a figure
  that runs up to its box, and answer pages are no longer read as questions.
- Added `scripts/questionBankReview.js`, which turns a run into contact sheets
  for checking by eye.
- Recorded the results in the spec. The full run is estimated at about $27.
- Made `questionBankExtract.js` fit the whole corpus (about 45,000 pages):
  - each PDF is opened once and rendered at the size the model sees;
  - page text lives in its own files and the state is saved every few seconds;
  - files are prepared four at a time;
  - batches are built and submitted one slice at a time, so only one slice of
    page images is in memory.
- Timed a run on 8 random whole files on staging (84 pages). Preparing took 12
  seconds and the run took 8½ minutes in all, mostly waiting on the two
  batches. It wrote 177 questions for $0.045, and every file was marked as
  extracted.

**Why:** RES-58 is the gate before the question bank is built for real.

**Status:** In progress on branch `feat/res-58-quality-check`. The quality
check passed and the script is ready for the full run. The production
backfill hasn't started; it needs Tom's approval.

---

## 2026-11-04 — Question bank: extracting questions and diagrams through the Batch API (RES-57)

**What changed**
- Moved the pilot's extraction into `backend/firebase/functions/src/questionBank/`:
  the 23 diagram types and their skills (`taxonomy.js`), the sorting and
  extraction requests on Haiku 5.5 (`prompts.js`), page rendering, blank-page
  detection and diagram crops (`pages.js`), Message Batches plumbing priced at
  batch rates (`batches.js`), Word/PowerPoint/Google Docs to PDF
  (`sourceFiles.js`), and the question records (`extraction.js`).
- Added `scripts/questionBankExtract.js`. It downloads the pending files,
  skips blank pages, sorts every page by diagram type, extracts only the pages
  with a match, and writes each question to the `questionBank` collection with
  its diagram crops in Storage. It resumes from its work folder, stops at a
  spending cap, can sample pages for the quality check, and is a dry run
  unless given `--commit --yes`.
- Corrected the spec's diagram type count to 23; earlier notes said 24.

**Why:** RES-57 turns the RES-54 pilot into the pipeline that builds the
question bank from the files RES-56 records.

- Tested on staging with 24 random pages from 8 files: 12 had a target
  diagram, giving 85 questions. All 86 diagram crops were complete and the
  skill tags were specific. It cost $0.025 at batch rates and took about 15
  minutes, mostly waiting on the two batches. A page with no year heading takes
  its file's most common year level.

**Status:** In progress on branch `feat/res-57-extraction`. Staging has the 85
test questions; production is untouched. Nothing is deployed.

**Next steps**
- The 200-page quality check and the full backfill are RES-58. At the measured
  $0.001 a page, the full run is about $45, under the $100 cap.

---

## 2026-11-04 — Question bank: which Drive files to extract from (RES-56)

**What changed**
- Added `backend/firebase/functions/src/questionBank/`. `driveSource.js` lists
  every file under Resources/Maths through the Drive API, as a dedicated
  read-only service account that callers impersonate (no key file).
  `sourceRules.js` decides which files the question bank extracts from, and
  `sourceStore.js` records each file in the `questionBankSources` collection.
- Files are skipped when they are not documents, are below Year 5, are answer
  or solution files, are teacher editions with a student edition, are Word
  copies of a PDF, or are exact copies. On the real listing that leaves 1,420
  of 8,576 Maths files, about 44,700 pages.
- Added `scripts/questionBankSync.js` to run the sync (a dry run unless given
  `--commit --yes`), with unit tests for the rules, the Drive client and the
  Firestore writes.

**Why:** The question bank (RES-54) needs its own read-only access to the
Drive resources and a record of which files to extract from, so extraction
(RES-57) and the weekly sync (RES-62) only work on what is new or changed.

- Created the `question-bank-drive` service account in production. Tom's
  login and the Functions' runtime account can impersonate it, and it has
  Viewer access to the shared drive's Resources folder only.
- Ran the sync against Drive into staging: 8,583 Maths files recorded, 1,422
  of them to extract. A second run wrote nothing. Listing the 1,200-plus folders
  takes about a minute and a half.

**Status:** In progress on branch `feat/res-56-drive-source`. Staging has the
source records; production Firestore hasn't been synced yet. Nothing is
deployed.

---

## 2026-11-03 — Sizing the Drive resources and testing extraction on random pages (RES-54)

**What changed**
- Added `backend/firebase/functions/scripts/driveCorpusInventory.js`. It reads
  every file under Resources → Maths and English (Student Docs excluded) and
  records its type, hash, page count and whether it is scanned. It can also
  draw a random page sample for the extraction script.
- The corpus is 4,828 unique documents and 64,907 pages. About 55,000 pages
  are worth a question pass; answer files, teacher editions with a student
  twin, PDF/Word pairs and blank pages can be skipped.
- Ran extraction on 39 random pages: $0.053 a page, accurate transcription,
  and every Maths diagram cropped whole.
- Updated `driveExtractionPilot.js`: the check pass is off by default, Word and
  PowerPoint files are converted with LibreOffice, English passages and
  worked examples have clearer definitions, and decoration (mascots, icons,
  blank answer frames) is no longer boxed as a diagram.
- Narrowed the run to the Maths diagram types the question bank needs (2D
  shapes, 3D solids, triangles, straight-line and curved graphs, number plane)
  and tested it on Haiku 5.5. A cheap sorting call picks the pages that have
  those diagrams, and only those pages are extracted. On the sample, sorting
  matched a check by eye exactly and 30 of 31 crops were complete. The
  estimated cost for the whole corpus fell from about $1,450 to about $35
  (about $17 with the Batch API).
- Findings are in
  [`docs/architecture/res-54-phase-1-corpus.md`](docs/architecture/res-54-phase-1-corpus.md).
- Agreed the question bank spec with Tom: 23 Maths diagram types, questions and
  worked examples only, which sources to include, and the fields stored with
  each question (a fixed skill per type plus a free-text description, context
  and steps), plus the build decisions: how the generator uses the bank,
  answers, review, search, weekly sync, duplicates and a $100 cap. The spec is in
  [`docs/architecture/res-54-question-bank-spec.md`](docs/architecture/res-54-question-bank-spec.md).

**Why:** Phase 0 used hand-picked Maths pages. Before the index is built we
needed the real size of the corpus and evidence that extraction works on
pages nobody chose, English included.

**Status:** In progress. Scripts and findings are on branch
`feat/res-54-phase-1`. Nothing is deployed.

---

## 2026-11-03 — Pilot: lifting questions and diagrams out of the Drive resources (RES-54)

**What changed**
- Added a local pilot script, `backend/firebase/functions/scripts/driveExtractionPilot.js`.
  It renders pages from the shared drive's Resources folder and asks Claude to
  list every question part with its wording, topic and a box around each
  diagram. It then crops each diagram from a high-resolution render and removes
  stray marks from neighbouring questions.
- Ran it on 20 pages from three books: a Cambridge Year 9 textbook, a scanned
  Excel Year 9 revision workbook and Cambridge Year 11 Advanced topic tests.
  It found 340 question parts and 179 diagrams. Every diagram was found and
  cropped whole. The cost was about $0.11 a page.
- Findings and recommendations for the full build are in
  [`docs/architecture/res-54-drive-extraction-pilot.md`](docs/architecture/res-54-drive-extraction-pilot.md).

**Why:** RES-54 asks for an index of the Drive resources, so the generator can
draw on them and build booklets from the original questions and diagrams. The
pilot was to show whether diagrams can be cropped reliably, and what that
costs, before the index is built.

**Status:** In progress. The pilot script is on branch
`feat/res-54-extraction-pilot`. Nothing is deployed, and the generator is
unchanged.

---

## 2026-10-29 — Mobile 3.4.0 (build 523)

**What changed**
- Bumped the mobile app from `3.3.0+521` to `3.4.0+523` with `scripts/release.sh bump 3.4.0`. Build 522 (also 3.4.0, uploaded to App Store Connect on 2026-10-24 but never submitted) was cut before MOB-52 merged, so this release uses a new build from current `main`. It supersedes the unmerged 3.4.0 (522) release PR.
- Ships everything merged for mobile since 3.3.0 (521):
  - Parents can respond to feedback, and reach any child's feedback from Home (MOB-52).
  - Staff can start group chats (MOB-54).
  - Booking a one-off with a lesson token now takes the token (MOB-64).
  - Parents are offered "Book a class", not just a one-off (MOB-56).
  - Invoice PDF failures are recorded, and "Opening payment…" no longer lingers (MOB-66).
  - Booking several children is one call, so it no longer keeps families waiting (MOB-55).
- First release through `scripts/release.sh ship` (MOB-67): built, uploaded and submitted to both stores from `main`. "What's new" in both stores:
  > • Reply to your child's feedback: tap Thanks, ask a question or leave a comment, and the tutor is told.
  > • Open any child's full feedback history with the new "All" link on Home.
  > • Book a regular weekly class from the app, not just a one-off lesson.
  > • Booking for more than one child is quicker.
  > • Lesson tokens are now used correctly when you book a one-off.
  > • Tutors and admins can start group chats.
  > • Fixes for opening invoice PDFs and payments.

**Status:** Submitted for review on the App Store (released automatically on approval) and sent to Google Play production (released once Google approves it).

---

## 2026-10-29 — The app is released to both stores from the command line (MOB-67)

**What changed**
- New `apps/mobile/scripts/release.sh` with fastlane lanes in `apps/mobile/fastlane/`. `status` shows the latest build on App Store Connect and Google Play and the next free build number; `bump <version>` sets `pubspec.yaml` to it; `ship --notes "..."` builds from `main`, uploads to both stores, submits iOS for review (released automatically on approval) and sends Android to production, optionally as a staged rollout.
- `ship` refuses to run off `main`, with uncommitted changes, behind `origin/main`, or with a build number either store already has. `--ios` / `--android` finishes a release that stopped half way: an iOS build already on App Store Connect (an interrupted submit, or `--no-submit`) is submitted without rebuilding. `--build-only` signs both builds without uploading.
- A failed Google Play lookup stops the release instead of counting as "no builds", so it can't hand out a build number Play already has.
- iOS archives and exports with `xcodebuild -allowProvisioningUpdates` and the App Store Connect API key, so no Xcode Organizer step, and the build number is kept as pubspec says (the old "untick Manage Version and Build Number" step).
- Credentials stay outside the repo: the App Store Connect API key in `~/.appstoreconnect/config.env`, and a new `play-release` service account (Google Cloud project `tenacity-tutoring-b8eb2`, release access in Play Console) at `~/.play/tenacity-play.json`.
- README "Mobile releases" now describes this flow instead of the Xcode and Play Console steps.

**Why:** Releases were done by hand in Xcode Organizer and Play Console, with known traps (a stale Xcode version, Organizer renumbering builds).

**Status:** Merged. Not yet used for a real release; `status`, `bump` and a `--build-only` run of both stores were tested.

**Next steps**
- Use it for the next release and confirm the App Store submission and Play upload steps end to end (about 30 minutes alongside that release).

---

## 2026-10-29 — Parents can respond to feedback (MOB-52)

**What changed**
- Under each feedback note, a parent can tap 👍 Thanks, 🙋 Question or 💬 Comment. A question or comment asks for a message of up to 500 characters; a thanks sends in one tap.
- Each parent can respond once per note, and a response can't be changed after it is sent. If a student has two parents, each can respond, and both responses show on the note with the parent's name.
- Parents, tutors and admins all see responses on the note in the feedback history. Only parents get the response buttons.
- The parent home screen's Latest feedback section now has an "All" link to a child's full feedback history, with a child picker for families with more than one child. Before, a parent could only reach the child behind the latest note, so older notes and other children's notes couldn't be responded to.
- The tutor who wrote the note gets a push notification for a question or comment, not for a thanks. Tapping it opens the student's feedback. Admins can see responses but aren't notified.
- Firestore rules let a parent add only their own response, once, and change nothing else on the note. A new Function, `onFeedbackResponded`, sends the push. It is added to the production and staging function inventories.

**Why:** Feedback only went one way. Parents had no way to answer a note without starting a separate chat.

**Status:** Merged. The app change ships with the next mobile release; the rules and `onFeedbackResponded` are deployed to production after the merge, and were tested on staging first.

---

## 2026-10-24 — Parents can open invoice PDFs: Storage rules can read Firestore (TP-41)

**What changed**
- Granted the Cloud Storage for Firebase service agent the **Firebase Rules Firestore Service Agent** role (`roles/firebaserules.firestoreServiceAgent`) in production and staging. No code changed.
- The invoice-PDF Storage rule lets a parent read a PDF only after looking up the invoice in Firestore to check it's theirs. Storage rules need this role for that lookup. Without it the lookup failed, so every parent was refused. Staff skip the lookup, which is why PDFs always opened from the admin portal.
- `firebase deploy` grants the role at a prompt the first time a rule reads Firestore. The CI rules deploy that added this rule (TP-21) never shows the prompt, so it was never granted.

**Why:** A parent's PDF still failed after MOB-66 and TP-39. Their invoices all had a Xero copy, a cached path and a valid PDF in Storage, and the deployed rule matched the repo. That left only the lookup inside the rule. MOB-66 added failure reporting only, and that reporting needs the next app release.

**Status:** Live in production and staging, with no app release needed. The binding is confirmed on both projects. A parent opening a PDF hasn't been seen yet, because a parent sign-in can't be scripted from here.

**Next steps**
- Confirm a parent can open a PDF in the current release, either a staging parent account or the next real attempt (5 min).
- Make the rules drift check fail when this binding is missing, so a re-provisioned project can't lose it silently (TP-41, about 1 hour).

---

## 2026-10-23 — Functions deploys can approve a minimum-bill increase (TP-40)

**What changed**
- The production Functions deploy has a new option, `allow_minimum_bill_increase`, off by default. Tick it only for a change that adds a standing cost, such as a function kept warm with `minInstances`.
- When it's on, only the batches Firebase refuses for that reason are forced, and each is dry-run with the force first. Nothing else changes.
- With it off, such a deploy stops and says which batch and which option.
- The check that bans `--force` in production workflows still applies everywhere else, and now also tests this guard.

**Why:** The MOB-55 deploy failed in its dry run because keeping the booking function warm (about A$8 a month) raises the minimum bill, and the workflow had no way to approve that.

**Status:** Live. MOB-55's Functions deployed with the option on.

---

## 2026-10-23 — Booking a one-off no longer keeps families waiting (MOB-55)

**What changed**
- Each Cloud Function server now loads only the code for the one function it
  serves, instead of all 103. Measured in staging over six alternating
  deploys, server start-up fell from a median 3.95s to 2.3s, and the time
  spent loading our code from 3.4s to 1.7s. This speeds up the first request
  after a quiet spell for every function, not only booking.
  `lib/functionModules.json` maps each function to its file; it is generated
  (`npm run generate:function-modules`) and a unit test fails if it drifts or
  if any function deploys differently when loaded alone.
- The one-off booking function keeps one warm server in production, so a
  booking never waits for one to start. About A$8 a month. Staging keeps none.
- The booking function answers as soon as the seat is written. The admin
  "student added" push now comes from the attendance trigger that already
  sends it for other bookings, rather than inside the call. The payment
  webhook's bookings still send no such push, as before.
- The app books all selected children in one call instead of one after
  another, and no longer reads the roll before booking; the server already
  reports a child who is booked.
- Each function logs `functions_bundle_loaded` with its load time at start-up,
  which is how the change above was measured.
- Booking several children with lesson tokens takes one token per child
  actually added, in the same step as the seats (MOB-64), and records one
  token audit entry listing them. A child already booked or left out because
  the session is full costs nothing.

**Why:** Production logs showed 8 of 9 one-off bookings in the week to 19 Oct
waited 5.4–15.3s, almost all of it a server starting up. A warm booking took
1.3s. Paid bookings hit the same start-up on three functions in a row.

**Status:** Live. Functions deployed; the app's single-call booking ships with
the next mobile release.

---

## 2026-10-22 — A failed generation step no longer loops a resource forever (RES-47)

**What changed**
- When a generation step fails and the resource carries on without it (for example a reading passage that couldn't be sourced), the next step now runs in the same turn. Before, the job handed off to "continue from saved progress" with nothing saved, replayed the same failure, and looped.
- A Stop that lands while a step is handing off now cancels the job. Before, the hand-off put the job back in the queue and the next claim cleared the stop.
- The public-domain source planner's request no longer uses `maxItems` or `minimum`, which Anthropic's structured output rejects. Since 2026-09-23 every planner call to Anthropic had failed with a 400 and only worked because it fell back to OpenAI. The text and visual caps were already applied in code.
- The schema test that checks generation schemas for unsupported keywords now covers the planner schemas too.
- Regression tests cover all of the above.

**Why:** A Year 8 topic booklet showed as pending for a day. Its planner call was rejected, the OpenAI fallback handed off instead of running, and the job looped: about 132,000 claims and 130,000 rejected Anthropic calls, firing the fallback and preview functions each time. Stop couldn't end it. It was cancelled by hand on prod on 2026-10-22.

**Status:** Live. Deployed to Functions.

---

## 2026-10-21 — Admins can send unsynced invoices to Xero from the portal (AWP-27)

**What changed**
- A new admin-only page, `/xero-backfill` ("Send invoices to Xero"), runs the TP-39 backfill. "Check what is left" lists the unpaid invoices that never reached Xero without changing anything.
- A batch (1, 5, 10 or 20) is sent only after a check and a confirmation that says whether Xero will email the parents. Emailing is off unless ticked.
- The page shows the result of each invoice, including failures.
- The portal's call helper accepts a longer timeout for this one call, since a batch can run for minutes.

**Why:** The backfill function needs an admin sign-in, and the portal had no screen for it.

**Status:** Live once merged (merging deploys the portal). The page is not in the navigation; open it by its address.

**Next steps**
- Send one invoice first to confirm the Xero connection, then the rest in batches.
- Remove the page once the backlog is cleared.

---

## 2026-10-21 — Invoice PDF failures are recorded, and "Opening payment…" no longer lingers (MOB-66)

**What changed**
- A failed invoice PDF open now records which step failed (and the error code) instead of vanishing, and shows "This invoice is not ready to view yet" when the server refused to produce the PDF.
- "Opening payment…" now clears as soon as Stripe's payment sheet appears, rather than staying on behind it.
- A new event records how long the payment sheet took to get ready, so a slow start can be told apart from a parent taking their time.

**Why:** A parent's session looked like a 25-second payment stall. The logs showed the payment sheet was open and she closed it; the label and the missing timing made it look like a hang. The PDF error itself was caused by a backend fault (TP-39).

**Status:** Ready on the branch; ships with the next mobile release.

---

## 2026-10-21 — Xero calls work again after the memory fix broke them (TP-39)

**What changed**
- The memory fix (TP-37) loaded the Xero library on first use, but two lines still treated that loader as the Xero client itself, so every Xero call failed with "loadXeroNode is not a constructor". Both lines now build the client correctly.
- A new test fails if any lazily loaded library is used as a constructor in this way again.
- A new admin-only function, `adminBackfillXeroInvoices`, recreates in Xero the unpaid invoices that never got a Xero copy. It only reports by default (dry run); Xero emailing the invoice to the parent is a separate option; it skips any invoice that already exists in Xero under the same number.

**Why:** From 17 Oct no new invoice reached Xero, so 27 unpaid invoices had no Xero copy, were never emailed from Xero, and parents saw "Invoice PDF unavailable" when they tried to open them (MOB-66).

**Status:** Fix and test ready on the branch. Functions deploy is a manual dispatch, and the 27 invoices still need backfilling once it is live.

**Next steps**
- Deploy Functions, then confirm the Xero token refreshes (re-authorise through `xeroAuthStart` if it does not).
- Run the backfill: dry run first, then apply in batches (needs approval, and a decision on whether Xero emails the 27 parents).

---

## 2026-10-21 — Parents are offered "Book a class", not just a one-off (MOB-56)

**What changed**
- The parent dashboard tile and the Timetable tab button now read
  "Book a class" (they said "Book one-off class"), and the empty-timetable
  message says "You can book a class below."
- The browse screen ("Available classes") has a line under its title:
  "Tap a class to enrol for the term or book a single session."
- Booking rules, the class options dialog and its order are unchanged.
- Tests that asserted the old wording are updated, and the browse subtitle is
  covered.

**Why:** Both entry points called the screen a one-off booking, so parents
didn't realise it was also the way to enrol for the rest of the term.

**Status:** Merged. Ships with the next mobile release.

---

## 2026-10-21 — Booking a one-off with a lesson token now uses the token (MOB-64)

**What changed**
- `enrollStudentOneOff` takes the parent's lesson token in the same
  transaction as the seat. With too few tokens the booking is refused before
  anything is written. A student already booked costs nothing, so a retry
  can't charge twice. Admin bookings stay free. Each token taken is recorded
  in the audit log (`user.adjust_lesson_tokens`, reason `one_off_booking`).
- The app no longer writes `lessonTokens`. The one-off path just refreshes
  the balance after booking. The admin token editor goes through
  `adminAdjustLessonTokens`, which writes the audit entry. The permanent
  enrolment path's deduction is removed (see MOB-65).
- `createPaymentIntent` refuses a one-off payment that has no booking
  attached. Only app builds before 3.0.1 send those. They enrol through the
  callable after paying, so they could otherwise be charged and then refused
  a seat for lack of a token.
- New one-off script `scripts/correctOneOffTokenBalances.js` (dry run by
  default) takes back the tokens that bookings kept. It never takes a balance
  below zero. Each correction goes in the audit log, and a parent already
  corrected is skipped.

**Why:** From 22 May 2026, when production Firestore rules stopped parents
writing their own `lessonTokens`, the app's deduction after every token
booking was refused. The booking still went through, so families booked and
kept the token. Before 22 May the rules were fully open and deductions
worked.

**Status:** Live. Functions deployed 2026-10-21. Balances corrected
2026-10-24 with
`npm run correct-one-off-tokens:once -- --projectId=tenacity-tutoring-b8eb2`
(that script writes; `npm run dryrun:correct-one-off-tokens` is the dry run).
It found 33 uncharged token bookings across 12 parents, one of them a test
account. It took back 22 tokens and wrote off 11, because a balance can't go
below zero (Tom approved this). The correction was first recorded here as
done on 2026-10-21, but it had not run. The only booking since the deploy
took its token. The app changes ship with the next mobile release. Older
builds keep attempting their own deduction, which Firestore rules refuse
harmlessly.

---

## 2026-10-20 — Maths that won't format is repaired, or the resource is held back (RES-45)

**What changed**
- Absolute values with powers now render as maths: `|b|^{9}`, including inside
  fractions and roots. Q27 of the 19 Oct worksheet had printed as
  `frac(a^(6))(27|b|^(9))`.
- Before a maths resource becomes Ready, any expression that would print as
  plain text is sent back to the AI on its own for a notation-only fix, and
  the document is rebuilt from the same content. Nothing else is regenerated.
  Two rounds are allowed.
- If the maths still won't format, the job fails with the questions and
  expressions named and the document is never downloadable. Retry keeps the
  generated content and tries the fix again.
- The job now stores the exact JSON the document was built from, after the
  answer check and any fixes, so revisions start from what the tutor saw.

**Why:** A resource with broken maths used to become Ready with only a warning,
and tutors could print it without noticing (RES-19 made it warning-only).

**Status:** Live. Functions deployed 2026-10-20.

---

## 2026-10-20 — Large resources resume from saved stages instead of restarting (RES-44)

**What changed**
- Resource generation saves every completed AI response, so a job that runs
  past one worker's time limit carries on where it stopped. Retry also reuses
  the finished stages instead of starting again.
- Maths worksheets asking for more than 15 questions are written in batches of
  15, and worked answers are checked in batches of 15. Requests for more than
  200 questions are refused straight away with the limit shown.
- Each AI call gives up after six minutes and the job fails with a Retry
  option, rather than showing "Generating" for twenty minutes.
- The every-minute recovery job only requeues abandoned work; it no longer
  generates resources itself, so it can't time out or replace a live attempt.
  It gives up after three automatic attempts.
- Between stages a long job goes to the back of the tutor's queue, so later
  jobs get a turn. The queue panel shows progress ("Writing questions 16–30
  of 180").
- Retry resumes saved progress after a timeout or a busy provider. After a
  content failure (bad JSON, a missing diagram) it starts fresh, because a
  saved response may be what failed.
- Deleting a resource also deletes its saved progress.

**Why:** A 180-question Year 9 worksheet took 22 minutes and 10 attempts on
19 Oct 2026. Each attempt restarted from scratch and finished attempts were
thrown away. Details: `docs/operations/resource-generation-recovery.md`.

**Status:** Live. #269; resource portal deployed on merge, Functions deployed
2026-10-20.

---

## 2026-10-16 — Staff can start group chats (MOB-54)

**What changed**
- Admins and tutors get **New group** in the New message picker. They tick two
  or more people, up to 32 in the group including themselves, and start a
  group. Parents can be members but never see the option, and the new
  `createGroupChat` function refuses them.
- Picking the same people again opens the group they already share rather than
  a second one. A group nobody has written in yet stays out of the other
  members' inboxes until its first message, as in iMessage.
- A group has no name of its own. It is labelled by the other members' first
  names ("Sarah, Tom & 2 others") in the inbox, the thread header and
  notifications. Members' names are stored on the chat, so parents in a group
  see each other's names without being able to read each other's profiles.
- In a group thread, other people's messages show the sender's name above the
  first bubble of a run and their initials beside the last. The typing line
  names who is typing. Receipts say "Delivered" and never "Read".
- Every member except the sender gets a push titled with the group's label,
  reading "Sender: message".
- Security rules: the app can now only create one-to-one chats directly. A
  member can hide a group only from their own inbox and can never delete it
  for everyone.
- A group stays a group if it shrinks to two people; it is never mistaken for
  their one-to-one thread. When a member's account is deleted, the group
  carries on and keeps their name on their old messages.
- The staging seed includes a group of a tutor and two parents.

**Why:** Staff wanted to talk to several families, or several staff, in one
conversation instead of repeating the same message thread by thread.

**Status:** Live. Functions and Firestore rules deployed 2026-10-16. The app
side ships with the next mobile release; older builds show a group under one
member's name and can still send and receive in it.

**Next steps**
- MOB-62: staff add and remove members, staff can leave, with "Tom added
  Sarah" lines in the thread.

---

## 2026-10-16 — Mobile 3.3.0 (build 521)

**What changed**
- Bumped the mobile app from `3.2.0+520` to `3.3.0+521` in
  `apps/mobile/pubspec.yaml`. It is a minor bump because usage reporting and
  session replay are new features, not fixes.
- Ships everything merged for mobile since 3.2.0 (520):
  - The app reports how it's used, with terms that say so (MOB-59).
  - Session replay in the app, with the parent identified by name (MOB-60).
  - A second class's feedback no longer overwrites the first (MOB-61).

**Status:** Live. Submitted to the App Store and Google Play as 3.3.0 (521).

---

## 2026-10-15 — A second class's feedback no longer overwrites the first (MOB-61)

**What changed**
- Session feedback is now saved under an id made from the week, the class and
  the student. Before, the id left out the class, and every class in a week
  shares the week's id.
- A student in two classes in one week (for example, back to back on one day)
  now gets two notes, and the family is notified about each one.
- Two tutors submitting for the same class still produce one note per student.
  Existing notes keep their old ids and are unaffected.

**Why:** Tutors reported that when a student came for two hours in one day, the
second session's feedback replaced the first. Because the second write was an
update rather than a creation, the family wasn't notified, and the first note
was lost for good.

**Status:** Live. Ships to tutors with the next mobile release.

---

## 2026-10-15 — Functions no longer run out of memory at startup (TP-37)

**What changed**
- Every Function now gets 512 MiB by default (`setGlobalOptions` in
  `lib/index.js`, plus `runWith` on the one v1 Function). The few that already
  asked for more keep their own setting.
- The heavy libraries (the Anthropic, OpenAI and PostHog SDKs, Stripe, Xero,
  SendGrid, sharp, pdfkit, pdf-parse, mammoth, xlsx) now load the first time
  they are used instead of at startup, through `src/shared/lazyRequire.js`.
  Loading the bundle dropped from about 225 MiB to about 86 MiB.
- CI fails a pull request if loading the bundle takes more than 160 MiB
  (`scripts/checkStartupMemory.js`), and lists the packages loaded at startup
  so the new one is easy to find. A unit test also fails if any of the
  libraries above is loaded at startup again.
- A Cloud Monitoring alert emails admin@tenacitytutoring.com when any Function
  hits its memory limit. It is kept in code: `scripts/applyMemoryAlert.js`.

**Why:** Every instance loads the whole bundle, whichever Function it serves,
and most Functions ran on the 256 MiB default with almost no headroom. When
RES-42 added the PostHog AI SDK, the one-week swap began failing at startup for
every family (500/503 on every call). Nine Functions, including feedback, audit
logging and attendance notifications, had hit the same limit since 8 Oct
without anyone noticing. TP-22 was the same problem.

**Status:** Live. All Functions redeployed with this change, and the alert was
applied to production on 2026-10-15.

---

## 2026-10-15 — Session replay starts on the portals and in the app

**What changed**
- The resource portal, admin portal and app now load PostHog's project
  settings at start-up. Session replay only begins once those settings (which
  say recording is on) have loaded, and RES-43, AWP-26 and MOB-60 had switched
  that loading off with feature flags, so they sent events but no recordings.
- On the portals, surveys, heatmaps and dead-click capture are pinned off in
  code instead, so a project toggle still can't switch them on. No feature
  flags are defined.

**Why:** Replay was approved for all three, and only the website was
actually recording.

**Status:** Live on the portals after deploy. The app ships it with the next
store release (MOB-60).

---

## 2026-10-15 — The app reports what parents do, with session replay (MOB-60)

**What changed**
- The app sends a typed list of events (`AppEvent` in `analytics_service.dart`;
  an undeclared event doesn't compile), each with an outcome: absence
  reported, swap requested (one-week or permanent), one-off booked, permanent
  enrolment requested, waitlist joined, chat message sent, announcement
  opened, invoice payment started, submitted, cancelled or failed (with the
  Stripe code), notification opened (by type) and terms accepted.
- Signed-in people carry their name, email, role and, for parents, how many
  students they have.
- Session replay is on and unmasked (approved by Tom). PostHog still hides
  password fields, and native screens such as Stripe's payment sheet aren't
  recorded. The app terms no longer say the screen isn't recorded.
- Staging builds now send too, tagged `environment: staging`, which every
  dashboard filters out (TP-36). Production events are tagged `production`.
- A parent enrolling their own child in a class is now written to the audit
  log, so the server's `enrolment_created` (TP-35) counts it. Only admin
  enrolments were counted before.

**Why:** To see what parents do in the app, where actions fail, and to watch
what happened when something goes wrong.

**Status:** Merged. Ships with the next store release.

**Next steps**
- When the release is live, publish terms 1.1.0 to production Remote Config
  with the updated App Analytics paragraph from `public/terms.html` (MOB-59
  step), and update the KB Platform page.

---

## 2026-10-15 — Staging sends to PostHog, filtered out of dashboards (TP-36)

**What changed**
- Staging Functions now send business events to PostHog. The four analytics
  triggers are added to the staging deploy list
  (`inventory/staging-functions.json`). Resource generation still isn't
  deployed to staging, so no AI-call analytics come from there. PostHog's
  free plan allows one project, so staging shares the production project and
  every server event and AI call carries `environment` (`staging` or
  `production`, from the Firebase project ID).
- In PostHog, the project's test-account filter drops `environment =
  staging`, new charts apply it by default, and every existing chart and SQL
  table (including both alerts) now excludes staging.
- The backfill script tags staging runs as staging.

**Why:** So new analytics can be tested in staging before they reach
production, without staging data showing up on the dashboards.

**Status:** Live. Staging Functions pick up the token on their next deploy.
The app, portals and website tag their staging builds in MOB-60, RES-43,
AWP-26 and the website replay work.

---

## 2026-10-15 — Website registration is recorded in session replay (WEB-10)

**What changed**
- PostHog records the registration form, unmasked (approved by Tom), so we
  can watch where families get stuck. Recording starts on `/register` or when
  registration starts after a click-through, and never runs on other pages.
  PostHog still never records password fields.
- Family details stay out of events (`ph-no-capture`), but replay no longer
  blanks those containers.
- Surveys, heatmaps and dead-click capture are pinned off in code. Feature
  flags are back on, because replay only starts once PostHog has loaded the
  project's settings.
- Events carry `environment` (`staging` on Vercel previews, TP-36).
- `/privacy` now says the enrolment form is recorded, and that app sessions
  may be recorded (MOB-60), instead of "we do not record your screen".

**Why:** To see exactly where families drop out of registration.

**Status:** Live. Deployed to the website with the merge.

---

## 2026-10-15 — The admin portal reports errors, with session replay (AWP-26)

**What changed**
- The admin portal sends uncaught errors to PostHog error tracking, with page
  views, clicks and unmasked session replay (approved by Tom), so a broken
  page can be seen as it happened. PostHog still never records password
  fields.
- Admins are identified by Firebase UID and named by the server's person sync
  (TP-35).
- Staging builds are tagged `environment: staging` and filtered out of
  dashboards (TP-36). Local dev sends nothing; `VITE_POSTHOG_DRY_RUN=1` logs
  events to the console instead.
- posthog-js loads after the page, in its own chunk.

**Why:** To know when an admin page breaks, and see what led to it.

**Status:** Live. Deploys with the admin portal.

---

## 2026-10-15 — The resource portal reports tutor usage, with session replay (RES-43)

**What changed**
- The resource portal sends PostHog events: generation submitted, revision
  submitted, chat turn, retry, cancel and delete (each with succeeded or
  failed), resource downloaded, preview opened, and generation finished
  (complete, failed or cancelled, with how long it took) for jobs the tab saw
  finish. Properties are the resource type, subject, year, answer mode,
  model, file count and job ID, never the prompt, chat text or a student's
  name.
- Tutors are identified by Firebase UID, the same ID as their AI calls
  (RES-42) and app use, so usage and cost join on one person, named by the
  server's person sync (TP-35).
- Page views, clicks, page leaves and errors are captured, and session replay
  is on and unmasked (approved by Tom). Surveys and feature flags are off.
- Staging builds are tagged `environment: staging` and filtered out of
  dashboards (TP-36). Local dev sends nothing; `VITE_POSTHOG_DRY_RUN=1` logs
  events to the console instead.
- posthog-js loads after the page, in its own chunk.

**Why:** To see how tutors use the generator, where it fails them, and what
it costs per tutor.

**Status:** Live. Deploys with the resource portal.

---

## 2026-10-15 — PostHog shows what families do, by name (TP-35)

**What changed**
- Firebase Functions send business events to PostHog, each attributed to the
  family's parent account: `enrolment_created` (an intake accepted, or a
  student added to a class), `enrolment_cancelled` (a class dropped or a
  student removed, with whether the student is still in any class, which is
  churn when not), `swap_processed` (one-week or permanent), `payment_received`
  (an invoice paid by any method, or a one-off booking) and `payment_failed`.
- They come from records the platform already keeps, through four triggers:
  the audit log (enrolments, unenrolments and swaps from the app and the
  portal), invoices turning paid, Stripe payment logs, and user docs. No app
  release is needed, and ad blockers or old app versions can't lose them.
- Parents, tutors and admins carry their name, email and role in PostHog, kept
  in sync from their user doc, so dashboards and person pages show names
  rather than IDs. A parent also carries how they heard about us and when they
  first enrolled. Tom confirmed (2026-10-15) that all Firebase production data
  may go to PostHog and the privacy policy needs no change for it.
- `scripts/backfillPostHog.js` sends the same events from existing Firestore
  data: people, every accepted intake and paid invoice, one-off bookings, and
  six months of audit-logged changes. It builds events with the triggers' code
  and the same IDs, so it can be rerun without double-counting. Dry run unless
  `--send`.
- New "Families & revenue" dashboard: revenue per week and this month,
  enrolments against cancellations and churn, swaps, a per-family table (name,
  email, how they heard, total paid, activity), revenue and churn by referral
  source, recent cancellations and failed payments. "AI usage by tutor" now
  shows each tutor's name and email.
- Website dashboards and alerts from the WEB-8 follow-up are built (see
  `apps/website/docs/analytics.md`).
- The Functions' PostHog client moved to `src/shared/posthogClient.js`, shared
  with resource generation (RES-42).

**Why:** So we can see revenue, churn and swaps in one place, and which ways
of hearing about us bring families who stay.

**Status:** Live once the Functions deploy after merge. The production
backfill ran on 2026-10-15: 53 people and 148 events back to December 2025,
including 97 payments (93 invoices, 4 one-off bookings). 29 older invoices never recorded when they were paid,
so they are dated at their due date and flagged `paid_at_estimated`.
Backfilled cancellations say whether the student is in any class now, not at
the time (`still_enrolled_as_of_backfill`).

- The first send stored `source: "server"` over the intake/class-add and
  payment source values (since renamed `enrolment_type` and
  `payment_source`). Those 26 events were resent under the same IDs, which
  PostHog overwrites. A second copy sent under new IDs by mistake was
  overwritten too, without the new fields and marked `superseded`, so the
  Families & revenue charts (which count only events carrying the new fields)
  skip it.
- A paid one-off booking also writes an invoice that is born paid, so the
  first backfill counted 4 bookings twice. Those invoice events were
  overwritten with amount 0 and `superseded`, and the backfill now skips
  such invoices. The live triggers never double-counted them.

---

## 2026-10-14 — The Terms & Conditions are a web page, not a PDF (WEB-9)

**What changed**
- The family enrolment Terms & Conditions are now a page at `/terms`, with the
  same wording as the PDF it replaces. It's styled like `/privacy`, reads well
  on phones, and each section can be linked (for example `/terms#fees`).
- Every T&Cs link points at `/terms`: the footer, registration step 7 (which
  still opens in a new tab so the form isn't lost), the legacy registration
  step and the privacy page. `/T&Cs.pdf` redirects permanently to `/terms`,
  so old links and emails still work, and the PDF is removed.
- `/privacy` and `/terms` share one page frame, `src/modules/legal/LegalPage.tsx`.
- `terms_opened` analytics now fires for links to `/terms`.

**Why:** A PDF is awkward on a phone, can't be linked by section, and is hard
to keep up to date.

**Status:** Live. [#247](https://github.com/tsowmi03/tenacity-platform/pull/247),
the website deployed with the merge.

---

## 2026-10-14 — Resource generation reports every AI call to PostHog (RES-42)

**What changed**
- Every Anthropic and OpenAI call the resource generator makes is reported to
  PostHog LLM analytics as a `$ai_generation` event. Each event carries the
  full prompt and output (approved), tokens, latency and model, and the cost
  where PostHog knows the model's pricing. Events
  are grouped by tutor, by generation attempt, and by job or chat session.
- The project token is a non-secret Functions param, `POSTHOG_PROJECT_TOKEN`,
  set per project. Production carries it in `.env.tenacity-tutoring-b8eb2`.
  Staging leaves it empty, so test generations never reach production
  analytics.
- Analytics can't break a generation. With no token, the plain Anthropic and
  OpenAI clients are used and receive none of the PostHog fields (the
  wizard's version sent them anyway, which the APIs reject). Creating or
  flushing the PostHog client never throws, and each call's events are flushed
  before it returns.
- Passage and stimulus sourcing calls are tagged for PostHog without being
  added to the job's usage totals a second time. Their usage already arrives
  through the planner, and the wizard's version would have double-counted it.
- Replaces the PostHog wizard's setup, which read the key from the untracked
  `.env` that every project loads.

**Why:** To see what resource generation costs, how long it takes and where
it fails, call by call.

**Status:** Live. [#245](https://github.com/tsowmi03/tenacity-platform/pull/245),
production Functions deployed 2026-10-14.

---

## 2026-10-14 — The app reports how it's used, with terms that say so (MOB-59)

**What changed**
- The app sends analytics to PostHog US Cloud through `posthog_flutter`, on
  iOS and Android: app installed, opened and backgrounded, a screen view per
  bottom-navigation tab and the login screen, and Flutter and native errors.
  Signed-in users are identified by Firebase UID, with email and role as person
  properties (approved by Tom). Sign-out resets the identity.
- Only production builds send anything. Staging builds have no project token,
  so test traffic never reaches production analytics. A missing token, or
  PostHog failing to start, leaves analytics off and never crashes the app.
- Session replay, surveys, feature flags and PostHog's push handling are off,
  so the SDK never touches the app's own FCM notification handling.
- Replaces the PostHog wizard's Android-only setup, whose Application class
  sat in the wrong package and would have crashed Android on launch.
- The app terms (`public/terms.html`, and terms 1.1.0 in Remote Config) and the
  website `/privacy` page now describe the app analytics and the email shared
  with PostHog.
- Accepting updated terms no longer means scrolling the whole document again.
  Someone who accepted an earlier version sees "What changed" and can accept
  from there, with the full terms below. First-time acceptance, and an update
  with no changelog entry to summarise, still require reading to the end.
- Long-pressing the terms text on iOS no longer throws. The selectable text
  used iOS's native copy menu, which (on Flutter 3.32) assumes a text field
  and failed an assertion: a red error screen in debug builds. The terms now
  sit in a `SelectionArea`, so they can still be copied and links still open.

**Why:** To see how families and staff use the app. The terms previously
promised no behavioural analytics, so they had to change before capture ships.

**Status:** Merged. [#243](https://github.com/tsowmi03/tenacity-platform/pull/243),
the privacy page update deployed with the merge. App analytics, the summary
acceptance and the iOS fix ship with the next store
release; terms 1.1.0 go to production Remote Config once it is live.

**Next steps**
- Once the release is live in the stores, publish terms 1.1.0 to production
  Remote Config (the staging template is the model), and copy
  `apps/mobile/public/terms.html` over the store-linked
  `apps/admin-portal/public/terms.html` so the public page matches. Every user
  then sees the summary and re-accepts on their next launch (about 15 minutes).

---

## 2026-10-13 — The website reports where families drop out, with a privacy page (WEB-8)

**What changed**
- The website sends analytics to PostHog US Cloud: page views, every CTA,
  phone and email link with where on the page it sits, the enquiry form, and
  each of the 7 registration steps (viewed, completed, blocked and which
  fields stopped it, abandoned). It also covers class slots picked, when no
  class time was available, referral links, Year 11 interest, the parent
  feedback survey and unsubscribes. The full list is in
  `apps/website/docs/analytics.md`.
- A completed registration is also recorded server-side from
  `/api/register`, joined to the visitor's journey, so ad blockers or a closed
  tab can't lose a conversion.
- Nothing identifying is sent: no names, contact details, medical notes,
  typed text, referral codes or unsubscribe tokens. Referral codes and tokens
  are scrubbed from every URL before an event leaves the browser. Session
  replay, surveys and feature flags are off in code.
- New `/privacy` page: a full privacy policy for the website, with an opt-out
  button. It is linked from the footer, registration step 7 and the enquiry
  and Year 11 forms.
- posthog-js loads after the page rather than in the first-load bundle, so
  the site's shared JavaScript stays at 107 kB, not 209 kB.

**Why:** To see where families come from and exactly where they drop out of
enquiry and registration, and to give the app's terms the privacy policy they
already refer to.

**Status:** Live. [#241](https://github.com/tsowmi03/tenacity-platform/pull/241),
the website deployed with the merge. The PostHog US project key was set in
Vercel Production (only) on 2026-10-14.

**Next steps**
- Tom to sign off the `/privacy` wording.

---

## 2026-10-13 — Mobile 3.2.0 (build 520)

**What changed**
- Bumped the mobile app from `3.1.0+519` to `3.2.0+520` in
  `apps/mobile/pubspec.yaml`. It is a minor bump because refer-a-friend is a
  new feature, not a fix.
- Raised Android `minSdk` from 23 to 24 (Android 7.0). Play refused the first
  3.2.0 bundle because its automatic protection needs 24 or higher. Only
  Android 6.0 phones lose updates.
- Ships everything merged for mobile since 3.1.0 (519):
  - Refer a friend (MOB-51): a dashboard card and a Profile button copy the
    parent's link; $100 off their next term for each family they refer.
  - Permanent enrolment no longer reports a failure after it succeeded, and
    the term invoice is created (MOB-57).
  - Cancelled classes are no longer offered when swapping for a week (MOB-58).
  - Admin roster changes show immediately (MOB-53).

**Status:** Live. Submitted to the App Store and Google Play as 3.2.0 (520).

---

## 2026-10-13 — Nobody can be booked or swapped into a cancelled class (MOB-58)

**What changed**
- The server now refuses any new arrival in a week an admin has cancelled:
  one-week swaps, one-off bookings with tokens, and card payments (refused
  before the card is charged). Admins are refused too. The check runs inside
  the booking transaction, so a parent whose screen was opened before the
  cancellation is refused and keeps the class they had.
- A payment that goes through just as the week is cancelled is not given a
  seat or refunded automatically. It is marked as needing an admin, with the
  reason `session_cancelled`, so an admin can offer a refund or another class.
- The app's one-week swap picker no longer offers a cancelled week. Before
  this, it checked only class type, time and free seats.
- Permanent swaps are unchanged. Cancelling a week leaves the permanent
  roster on it, so that "Restore this week" brings back the full roll. A
  student who swaps in permanently joins the cancelled week the same way.
  Invoices don't depend on who is on a week's roll.

**Why:** A student was swapped into a cancelled Wednesday 7pm class. The app
only blocked a cancelled class when its card was tapped, and no server path
looked at the cancelled flag.

**Status:** Live. Functions deployed; the app change ships to parents with
the next mobile release.

---

## 2026-10-12 — A parent's permanent enrolment no longer fails after it succeeds (MOB-57)

**What changed**
- When a parent enrolled a student permanently, the server enrolled them, but
  the app then reloaded the whole class's waitlist. Parents may only read
  their own waitlist entries, so that reload was refused and the app reported
  the enrolment as failed: it showed an error and **never created the term
  invoice**. Joining a waitlist had the same refresh. Both now reload only the
  parent's own entries; admin screens keep the class-wide view.
- Card payments work on staging. The payment sheet always asked for Apple
  Pay, which needs a merchant id registered for the production app only, so
  on staging it failed before opening. Apple Pay is now offered in production
  only, and Google Pay uses Stripe's test mode outside production.

**Why:** Found while testing refer-a-friend (MOB-51) on staging. The
enrolment bug had been live since May 2026: parents who enrolled permanently
were enrolled without being invoiced.

**Status:** Live. [#235](https://github.com/tsowmi03/tenacity-platform/pull/235),
ships to parents with the next mobile release.

---

## 2026-10-09 — Referral links open enrolment with the referrer attached (WEB-7)

**What changed**
- New `/r/<code>` page on the website. It looks the code up server-side and
  sends the family to `/register?ref=<code>`. A code nobody owns goes to plain
  `/register`, never an error page. If the lookup itself fails, a well-formed
  code is kept, because the register API checks it again on submit.
- With a code, the enrolment form starts "How did you hear about us?" on
  Existing Tenacity family and says "You've been referred by a Tenacity family.
  Your first lesson is free." The parent can still pick another answer.
- The register API checks the code against `referralCodes` (TP-33) and stores
  `referralCode` and `referrerParentId` on every enrolment in the submission,
  siblings included. An unknown code enrols normally without a referrer, and a
  failed lookup never blocks the enrolment.

**Why:** Second step of refer-a-friend. The link a parent shares from the app
(MOB-51) has to carry through to enrolment so accepting it records the
referral (TP-33).

**Status:** Live. [#227](https://github.com/tsowmi03/tenacity-platform/pull/227),
the website deployed with the merge.

---

## 2026-10-09 — Admins see who referred whom and tick off rewards (AWP-25)

**What changed**
- New Referrals page in the admin portal (Operations → Referrals, admins only),
  with tabs for Pending, Successful and Rejected. Each row shows who referred,
  the new family (flagged "Existing family" if they were already with us),
  links to each child's enrolment, and the date.
- Pending referrals can be marked successful or rejected. Successful ones show
  "Reward owed" until an admin clicks "Reward applied", and a banner counts the
  rewards still to apply. A referral can go back to pending, but not once its
  reward is applied.
- Changes go through a new `adminUpdateReferral` callable, so each one is in the
  audit log with its before and after ("Rae Referrer → Nina New: status
  pending → successful"). The date the reward was applied is stamped, and
  cleared if it is un-marked. A reward can only be applied to a successful
  referral: the function refuses any change that would leave it on a pending
  or rejected one, even when two admins act from stale pages.
- Enrolment details now show "Referred by" with a link to the referring parent
  when the family came through a referral link.
- Nothing changes an invoice: the referring family's $100 is still applied by
  hand. The new family's reward is their free first lesson.

**Why:** Last admin step of refer-a-friend. Referrals recorded on acceptance
(TP-33) need somewhere to be decided and their rewards tracked.

**Status:** Live. [#228](https://github.com/tsowmi03/tenacity-platform/pull/228),
the admin portal and the `adminUpdateReferral` Function deployed with the merge.

---

## 2026-10-09 — The app asks parents to refer a friend at good moments (MOB-51)

**What changed**
- A "Refer a friend" card is always on the parent dashboard, and there's a
  "Refer a friend" button on Profile. Tapping either copies the parent's link
  (`getReferralLink`, TP-33), with a line about the offer, straight to the
  clipboard. The card's button says "Link copied"; the pop-up and Profile
  button show a snackbar saying to paste it to a friend. The link is fetched in the background when a parent signs in and
  kept on the device, so a tap never waits: the first call to the function
  took about five seconds. The share sheet was dropped, along with `share_plus`.
- The offer is $100 off the parent's next term for every family they refer;
  the new family's first lesson is free (the usual free trial). The $100
  stacks with the other discounts. It changed from $10/hr off for a term for
  both families, to $100 each on 10 Oct 2026, then to this on 12 Oct; the
  Pricing and discounts page in Confluence is updated. The dashboard card is solid brand
  blue so it stands out from the pale cards around it, and leads with the
  parent's own saving: "Get $100 off your fees". The shared message is written
  for the friend: "Enrol through my link and your first lesson is free."
- The app also offers a pop-up at five good moments: the 1st, 3rd, 5th… positive
  feedback note (Ahead or On track) a parent opens, shown once they leave the
  feedback screen; a term invoice paid in the app; a one-off class booked by
  card; a one-off booked with tokens; and enrolling permanently in a class.
  The pop-up is the dashboard card in sheet form (the same blue, headline,
  offer and white "Copy my link" button), so the two read as one offer. It
  scrolls rather than overflowing at large text sizes. After a booking or
  enrolment it opens one second after the confirmation, not four.
- Limits, modelled on Prospa: at most one pop-up per session (a launch, or a
  return after 30 minutes away) and never twice in a day. No pop-ups while an
  invoice is overdue, when offline, or for tutors and admins. A pop-up that
  can't show is dropped, not saved for later. "Not now" just closes it.
- Feedback is counted on each device from the day the update is first opened,
  so a long-standing family's old notes never trigger it, while a new family's
  first good note does.
- Remote Config `referral_prompts_enabled` turns the pop-ups off without a
  release; the card and Profile button stay.
- Staging builds have a "Reset referral pop-ups" row in Settings (parents
  only) that clears the daily and session limits and the feedback count, so
  every moment can be tested in one sitting. Production builds never show it.

**Why:** Referrals from happy families are Tenacity's best source of new
students, and the app is where parents see their child doing well.

**Status:** Live. [#229](https://github.com/tsowmi03/tenacity-platform/pull/229),
ships to parents with the next mobile release.

---

## 2026-10-09 — Parents get a referral link, and accepted referrals are recorded (TP-33)

**What changed**
- New `getReferralLink` callable. A parent gets their own link,
  `tenacitytutoring.com/r/<code>`. The code is issued the first time they ask
  and is the same on every later call, even if several first calls race.
  Codes are six characters with 0/O and 1/I left out, so they survive being
  read aloud. Tutors and admins can't call it.
- The code is stored on the parent (`users/{uid}.referralCode`) and in a new
  `referralCodes/{code}` lookup for the website. Parents can't set their own
  code, and no client can read the lookup.
- Accepting an enrolment that came through a link (`referrerParentId`, set by
  the website in WEB-7) now records a pending referral in `referrals/`, in the
  same transaction as the acceptance. Siblings enrolled through the same link
  share one referral. A self-referral is ignored. A referrer who is no longer
  a parent is skipped and the family is still enrolled. If the new family was
  already a Tenacity family, the referral says so, so the admin can judge.
- Admins can read referrals and change only the decision (pending, successful,
  rejected) and whether the reward has been applied. Nothing applies a
  discount; that stays a manual invoice change.

**Why:** First step of refer-a-friend. The app prompts (MOB-51), the website
link (WEB-7) and the admin referrals page (AWP-25) all build on these codes
and records.

**Status:** Live. [#226](https://github.com/tsowmi03/tenacity-platform/pull/226),
the `getReferralLink` Function and the Firestore rules deployed with the merge.

---

## 2026-10-08 — The README describes the repo as it is today (TP-26)

**What changed**
- Rewrote the root `README.md` as an overview of the repo: what each app,
  the backend, `scripts/` and `docs/` contain (now including the resource
  portal), a diagram of how they share one Firebase project, per-app getting
  started, staging vs production, validation commands, how each surface
  deploys, and a docs index.
- The migration-status sections are gone; the migration records are linked as
  history.
- The live resource smoke test and AI model-switching guide moved to
  `backend/firebase/README.md`.
- Removed the remaining claims that mobile ships from `tsowmi03/Tenacity`
  (backend README, mobile README, production deployment runbook).
- `CLAUDE.md` and `AGENTS.md` now map the resource portal to the Resource
  Generator (`RES`) Jira space rather than Admin Web Portal.

**Why:** The README still read as a migration handoff from July: it said
mobile released from another repo, described per-surface manual deploys, and
did not mention the resource portal.

**Status:** Live. [#225](https://github.com/tsowmi03/tenacity-platform/pull/225),
documentation only, nothing to deploy.

---

## 2026-10-08 — Maths renders as written: money, sets, ratios, accents, worked examples (RES-31)

**What changed**
- Dollar signs for money are kept. Any two `$` in a field used to be read as
  maths delimiters and deleted ("Tom has $15 and Sam has $20" lost both).
- Accents are kept instead of dropped: recurring decimals (0.3̇), the mean (x̄)
  and complements (Ā) no longer turn into different maths. Arcs, `\cancel`
  and `\underbrace` render too.
- Sets keep their braces, `{1, 2, 3}`, instead of becoming round brackets.
- Every LaTeX command the model can send renders, including ⩽ ⩾ ↦ ∁ ⊊ ⋃ ℓ
  and `\colon`. `\sum_`, `\log_` and `\lim_` no longer keep their backslash.
- New structures: ⁿCᵣ (from `\binom` or `^{n}C_{r}`), stacked simultaneous
  equations (`cases`), column vectors (`pmatrix`), `\\` line breaks and blanks.
- Worked-example working keeps one line per step ("24" and "3" used to run
  together as "24 3").
- One expression is one equation. Inline maths detection was rewritten as a
  small grammar, so ratios (`1:2 = 3:6`), π r², P(A ∪ B), ∠ABC, |x − 3|,
  `log₂ 8` and `x = −b/2a` are no longer split into differently styled pieces.
- Units stay upright text next to their number (60 km/h, 25 cm², $4.50/kg)
  instead of italic variables or stacked fractions.
- Equations take their paragraph's size and weight. Titles and coloured
  headings set their maths inline, because the LibreOffice preview ignores
  equation formatting. Function names (sin, log) and words are upright. Long
  equations are cut at operators so they wrap in narrow table cells.
- Tables keep `|x|` inside a cell. `**bold**` works in every field.
- The prompt says how to write money, units, ratios, sets, recurring decimals,
  the mean, ⁿCᵣ, absolute values, simultaneous equations and vectors.
- A 274-line corpus covering all 40 NSW Stage 3–5 maths topics now runs on
  every test run (`test/fixtures/mathRenderingCorpus.js`). It fails on leaked
  LaTeX, raw scripts, lost dollar signs or fallback warnings. Against the old
  code it fails 17 lines. RES-15 (ratios) was merged into RES-31.
- Checked against all 72 production maths jobs (9,164 text fields). Fields
  that lost dollar signs went from 81 to 0, raw scripts from 10 to 0, and
  fallback warnings from 4 to 0. Every job builds the same as before.

**Why:** Booklets were printing different maths from what the model wrote,
mostly with no warning to the tutor: lost dollar signs, dropped accents,
merged working lines, sets as brackets, and LaTeX shown as words.

**Status:** Live. [#224](https://github.com/tsowmi03/tenacity-platform/pull/224),
Functions deployed with the merge. Diagram and layout polish continues in
RES-40.

---

## 2026-10-07 — English resources teach and mark the Tenacity way (RES-37)

**What changed**
- Every English resource prompt now includes how Tenacity teaches English,
  agreed on RES-37: the ETA (evidence, technique, analysis, with the analysis
  coming from the technique), TETAL body paragraphs, thesis-first
  introductions, the default 3 paragraphs × 3 ETAs, conclusions, comparative
  essays, creative writing, discursive writing and reflection statements.
- Questions, marking criteria and model answers are all set from the same
  tables: short answers by marks (1–2 marks is technique and analysis only; 3
  to 6 marks is a thesis plus one to three ETAs), and extended responses
  against Tenacity's own criteria out of 20.
- Model answers above 6 marks are TETAL plans: thesis, each paragraph thesis,
  one line per ETA, and the link.
- Booklet model analysis is written as ETAs (its table's "Effect" column is
  now "Analysis"), exemplar paragraphs follow TETAL, and essay scaffolds are
  laid out in TETAL. Criteria are whole marks only.
- The live smoke script takes `--job english-booklet` or
  `--job english-study-guide`, used to compare output before and after this
  change on GPT-6.1 Sol.
- The guidance lives in one file, `backend/firebase/functions/src/resources/englishGuidance.js`.
  RES-3 was merged into RES-37.

**Why:** English resources were generated from generic rules, so they didn't
teach or mark the way Tenacity does, and marks, criteria and model answers
could drift apart.

**Status:** Live. [#222](https://github.com/tsowmi03/tenacity-platform/pull/222),
Functions deployed with the merge.

---

## 2026-10-07 — Resources move to GPT-6.1 Sol, and models switch without a deploy (RES-39)

**What changed**
- The GPT side of resource generation now runs on GPT-6.1 Sol instead of
  GPT-5.6 Sol. GPT stays the default for new resources; the Claude side
  (Opus 5.5), the chat (Sonnet 5.5) and the source planner are unchanged.
- Every resource model can now be switched from the Firebase console, with no
  deploy: the two generation choices, which one is the default, the chat
  model, and the source planner and its fallback. Each is a field on the
  Firestore doc `config/resourceModels`; a missing field keeps the code
  default. Each function instance re-reads the doc at most once a minute.
- A bad value can't take generation down: a malformed ID, or a Claude choice
  pointed at a GPT model (or the reverse), is ignored and logged, and the
  code default is used. If Firestore can't be read, the models already in use
  stay in use.
- A model's provider is now read from its ID prefix (`claude-` / `gpt-`), so a
  job that recorded an older model, such as `gpt-5.6-sol`, carries on with its
  choice's current model. The hand-kept list of retired models is gone. A
  resource already being generated finishes on the model it started with.
- The README has a "Switching resource AI models" section with the fields and
  defaults.

**Why:** Each model upgrade still needed a code change and a deploy, and a
model that misbehaved in production couldn't be rolled back quickly.

**Status:** Live. [#221](https://github.com/tsowmi03/tenacity-platform/pull/221),
Functions deployed with the merge. No `config/resourceModels` doc exists yet, so production runs on the code
defaults until one is created.

---

## 2026-10-07 — Talk a resource through with AI before generating it (RES-24)

**What changed**
- The resource portal's job builder has a "Discuss with AI" button by the
  custom prompt ("Refine with AI" once there is one). It opens a side drawer,
  so the form stays visible, once a student, year and resource type are set.
- The AI asks clarifying questions, proposes an outline, or just discusses,
  then drafts the custom prompt. "Use this prompt" writes the draft into the
  field, where it stays editable. Suggested replies appear as chips, and
  earlier drafts grey out so only the latest can be used.
- The AI sees the form settings, the attached reference files and the
  student's last ten completed resources. Each file is read and summarised
  once, the first time the chat sees it; the portal keeps the summaries and
  sends them back, so later turns and reopens don't re-read files. A
  "What the AI can see" panel shows all of it.
- The chat always runs on Claude Sonnet 5.5, whatever model is picked for
  generation, since a tutor waits on every turn. Measured live, Sonnet
  answered in about 4.4s against Opus 5.5's 7.2s and Sol's 5.6s, with briefs as
  good as either. GPT-6 Luna was faster but wrote vaguer briefs, and Haiku 4.5
  invented details when summarising files, so neither is used.
  `npm run smoke:chat:live` reruns that comparison.
- Reopening starts from the current prompt. A failed reply keeps the
  conversation and offers Try again.
- Nothing is stored: the transcript lives in the drawer and is gone when it
  closes. The new `chatAboutResource` callable checks the caller is staff and
  only reads reference files they uploaded, or files carried over from a job
  they may build on. Both AI clients now accept a whole conversation, not just
  one message.

**Why:** Tutors had to write the custom prompt cold. Talking it through first,
with the reference files and the student's history in view, gets a better
brief before any generation time is spent.

**Status:** Live. [#219](https://github.com/tsowmi03/tenacity-platform/pull/219),
the `chatAboutResource` Function and the resource portal deployed with the
merge.

---

## 2026-10-07 — Answer modes give what they promise: criteria only, or the full answer (RES-36)

**What changed**
- English "Marking guide": the guide is now marking criteria only. The
  prompt no longer asks for a suggested response, the response schema has no
  field for one, and the Suggested Response column is gone from every
  resource type's table, even when an older job's data still carries one.
- English "Model answers": every question gets the answer itself, not a
  description of one. Up to 6 marks it is written out in full; above 6 marks
  (extended responses) it is a detailed dot-point plan. Length follows the
  marks and there is no filler. A response that opens like "The response
  should…" or "An introduction with…" fails validation and the automatic
  repair rewrites it. On the reported booklet that check caught all nine such
  responses and none of the 22 real answers. Custom resources now get these
  rules too.
- Maths "Answers only": working is never printed, even if the model sends
  some.
- Maths "Answers with working out": every step on its own line, a
  one-sentence reason for each logical leap, and an explanation when an
  answer needs little working. The proof-reading pass keeps those reasons
  instead of stripping them, and an answer with no working fails validation.
- Worksheets and diagnostic tests never printed working at all, so their
  "with working out" copies silently lost it. Both now show it.
- Working out is printed one step per line under a "Working:" label. Every
  answer table ran the steps together into one block, which made topic
  booklet and mixed review working hard to read.

**Why:** A Year 9 English booklet generated with "Marking guide" came back
with a suggested response for every question, several of them directions
("The response should identify…") rather than answers.

**Status:** Live. [#218](https://github.com/tsowmi03/tenacity-platform/pull/218),
Functions deployed with the merge. Fuller English answering guidance follows in
RES-37.

---

## 2026-09-24 — Superscripts and subscripts render everywhere, or the tutor is told (RES-19)

**What changed**
- Maths in resources is now read by one parser (`mathNotation.js`) instead of
  a stack of pattern-matching rules. Word equations, headings, table diagrams
  and every diagram label go through it, so a notation works in all of them or
  is reported in all of them.
- Fixed cases that produced *wrong maths*, not just raw text: `m^3n^4` came out
  as m to the power 3n followed by a literal `^4`, `x^2-4x+3` put the whole
  tail in the exponent, and `2^x+1` became 2 to the power x+1. An unbraced
  power now takes one letter or one whole number, as in LaTeX.
- Subscripts render for the first time (`x_1`, `a_{n}`, `H_2O`); before this
  nothing ever produced one. Degrees (`90^\circ`), the typographic minus
  (`x^−1`) and brackets inside brackets (`((x+1)^2)^3`) also work.
- Graph and diagram labels draw real raised and lowered text, so `y = e^{2x}`
  and point labels like `P_1` render properly. Previously only numeric powers
  on curve labels were converted, and no other label was.
- Section headings, the contents page and the page header show scripts as
  Word superscript formatting, which keeps their colours.
- Anything that still can't be read is shown as readable text (`x^(n+1)`) and
  the job gets a `MATH_FALLBACK` warning naming the question, shown first in
  the portal's job list. A scan of the finished document catches raw notation
  from any path that skips the renderer.
- The generation prompt now asks for braces on every exponent and subscript,
  and for the ° symbol for degrees.

**Why:** Tutors were hand-repairing generated worksheets (the RES-19 example
was a Year 8 index-laws worksheet with seven broken questions), and some of
the breakage changed what the question asked.

**Status:** Live. [#213](https://github.com/tsowmi03/tenacity-platform/pull/213),
Functions deployed 2026-09-26. The portal change (maths warning listed first)
ships with the next resource portal deploy.

---

## 2026-09-24 — Rules reach staging before production, automatically

**What changed**
- New `Sync Firebase rules to staging` workflow: after every merge to `main`
  that touches rules, it deploys Firestore and Storage rules (nothing else) to
  staging and checks that staging now serves them. It does not wait for the
  rehearsal flag.
- The production rules deploy now refuses rules staging isn't already serving.
  It checks the sync workflow's evidence, not staging itself, so production
  workflows still never hold a staging identity.
- The nightly drift check opens a `Firebase rules drift: <target>` issue when
  it finds drift or can't run, and closes the issue once the target is back in
  sync.
- Staging runbook corrected: Storage rules were released in July, not "never".

**Why:** TP-21 changed the Storage rules on 2 Sep. The change reached
production but never staging, because the only way to deploy rules to staging
was the rehearsal workflow, which is switched off between rehearsals. The
drift check failed every night for three weeks, but a failed scheduled run
doesn't notify anyone.

**Status:** Live (#211). The first sync (run 35973311372) brought staging
Storage up to date, and a drift check run by hand straight afterwards
(35973648532) is green for both staging and production.

---

## 2026-09-24 — Vercel stops building previews for non-website pushes

**What changed**
- The website's `vercel.json` gains an `ignoreCommand`, so Vercel's Git
  integration skips any push whose last commit leaves `apps/website/`
  untouched. Website PRs still get preview URLs.
- Production is unaffected: it still deploys only through the workflow, and
  `autoAlias: false` stays.

**Why:** The Vercel project is linked to the whole monorepo, so every branch
push built a website preview, including docs-only branches like the RES-35
deploy record.

**Status:** Merged (#208). Live on Vercel from the merge; no production
deploy needed.

---

## 2026-09-23 — Resources move to Opus 5.5, and model upgrades become one line (RES-35)

**What changed**
- Resources generated on the Anthropic side now run on Claude Opus 5.5
  instead of Opus 5. The OpenAI side (GPT-5.6 Sol) and the Sonnet 5 source
  planner are unchanged. No request changes were needed: every Opus call
  already sets its effort level explicitly and none disables thinking or
  forces a tool call, which are the parts of the API that behave differently
  on Opus 5.5.
- Jobs and the portal now store a model *choice* (`anthropic` or `openai`)
  rather than a model ID. The backend registry (`modelRegistry.js`) is the
  only place a choice is mapped to a real model, so the next upgrade is one
  edit there plus adding the old ID to its retired list. The concrete model
  each job actually ran on is still recorded on the job.
- Old data keeps working. Jobs that stored `claude-opus-5` resolve to the
  Anthropic choice and run on Opus 5.5 when retried or resumed, and a
  fallback does not loop back to a provider the job already tried under the
  old ID. The submission callable also accepts a model ID from a portal build
  cached from before the deploy.
- The portal's hidden model selector now reads "GPT" and "Claude" instead of
  "Sol" and "Opus 5", so it never needs changing on an upgrade. The resubmit
  path reuses the same helper instead of its own hardcoded list.

**Why:** Each new model release meant touching three copies of the model ID
across the backend and portal, and the ID doubled as the stored value on
every job, so a straight find-and-replace would have broken history.

**Status:** Live. [#205](https://github.com/tsowmi03/tenacity-platform/pull/205),
deployed 2026-09-24 — functions then resource portal, in that order.

---

## 2026-09-18 — The generation model is out of the way, and defaults to Sol (RES-27)

**What changed**
- The resource builder no longer names a model anywhere a tutor looks by
  default. The "Generation settings" disclosure is now a quiet line of text
  rather than a filled panel, and collapsed it shows no model name at all —
  just "Changed" when a tutor has picked something other than the default.
- The selector itself is unchanged and still one click away inside that
  disclosure, for the rare case where a tutor wants the other provider. Its
  two options are now labelled just "Sol" and "Opus 5".
- New resources now generate on Sol by default instead of Opus 5, and that
  default is applied consistently: the portal always sends its choice
  explicitly, and the backend submission callable now defaults an omitted
  choice to Sol too, instead of quietly falling back to Opus for any other
  caller. Past jobs are unaffected: a job with no model recorded is still
  inferred as Opus, so history is not relabelled.
- Model names are gone from the queue rows, the staged-jobs list and the job
  details modal. "Switching to GPT-5.6 Sol…" is now "Retrying generation",
  the "Backup model used" badge reads "Retried with backup", and the details
  modal reports that a resource was retried and why, without naming the model
  or the provider that ran it.
- When both providers fail, the error a tutor sees no longer has raw model
  IDs pasted into it — it reads "Both generation attempts failed" and
  summarises each attempt.

**Why:** Which model wrote a worksheet is not a tutor's decision to make or
worry about, and putting it on screen invited second-guessing of resources
that were fine. Keeping the control but hiding the identity leaves an escape
hatch without making the model part of the job.

**Status:** Merged. [#200](https://github.com/tsowmi03/tenacity-platform/pull/200)

---

## 2026-09-18 — A broken diagram gets three attempts before it is dropped (RES-34)

**What changed**
- Every diagram in a generated resource is now checked on its own — validated
  and actually drawn — before the document is assembled, instead of the problem
  first surfacing while the Word file was being built.
- A diagram that fails gets up to three attempts at a corrected version. Each
  attempt asks only for a replacement picture: the question, its answer, its
  marks, its skill and its difficulty are not sent and cannot come back changed.
- A replacement is only accepted once it validates, draws successfully, and
  passes a check that it actually agrees with the question it belongs to. A
  diagram that renders beautifully but shows the wrong measurement is rejected.
- The endings are unchanged. An optional diagram that runs out of attempts is
  dropped with the same warning tutors already see; a required one still fails
  the resource rather than shipping something misleading.
- Repairs are capped per resource as well as per diagram, so one bad generation
  cannot spend the job's whole time budget on pictures.
- What was attempted, why it failed, which model ran it and how it ended is
  written to the logs and summarised on the job record.
- A diagram failure that has already used its attempts no longer falls through
  to the older whole-document repair, which rewrote every question in the
  resource to fix a single picture.

**Why:** A failed diagram had no second chance at all. An optional one was
dropped the moment anything went wrong, and a required one took the whole
resource down, so tutors lost work to problems a single retry would have
fixed. Retrying alone was not enough, though — a diagram that disagrees with
its question is worse for a student than a missing one, because it looks
authoritative, which is why nothing is accepted without the agreement check.

**Status:** Live. [#198](https://github.com/tsowmi03/tenacity-platform/pull/198)
merged into `main` at `6527aa9` on 18 September 2026 and went to production
with the Functions deploys of 23 and 24 September (a Functions deploy ships
every function on `main`, not only the ones a given change touched).

## 2026-09-17 — Booklets open with a contents page and sections keep their formatting (RES-30, RES-32)

**What changed**
- Topic Booklets, Study Guides and Worksheets now open with a labelled
  Contents page. Entries come from the document's real heading structure, so
  the list always matches the sections actually generated, in the order they
  appear. Quiz sections sit underneath the quiz they belong to. No other
  resource type gained one.
- The contents is written both as a live Word field and as plain text, so it
  reads correctly the moment the file opens rather than showing an empty
  placeholder until someone refreshes the field.
- Worksheets now build through the same shared document routine as every
  other resource instead of assembling their own page, header and footer.
- Booklet section explanations are no longer flattened into one block. A
  section can now use several paragraphs, dot points, numbered lists and bold
  or italic text, and each section keeps whichever of those suits its own
  content.
- Maths multiplication written as `2*3*4` is no longer mistaken for italics.

**Why:** These are the longest resources tutors hand out, and they had no way
to navigate them. Separately, every explanation was rendered as a single
paragraph regardless of what it contained, so lists and emphasis written by
the generator arrived as run-on text with stray `**` markers in it.

**Status:** Live. RES-30 merged in
[#194](https://github.com/tsowmi03/tenacity-platform/pull/194) and RES-32 in
[#195](https://github.com/tsowmi03/tenacity-platform/pull/195), deployed to
production on 17 September 2026 from `470b1d52`
([run 35208343488](https://github.com/tsowmi03/tenacity-platform/actions/runs/35208343488),
`surfaces=auto` resolving to `functions=true`).

All 92 Functions were updated across 10 batches, every batch passing its
post-deploy inventory verification, including `processResourceJob` and
`generateResourcePreviewOnComplete` which are what actually build the files.

Verification was done on the exact deployed commit before release: the full
suite (1,186 tests), plus generated DOCX files inspected directly to confirm
the contents entries match the body headings in document order and that the
two changes coexist — a booklet with a contents page whose sections still
render their bold, italics and dot points, with `2*3*4` left as
multiplication. No resource has yet been generated in production itself.

**Next steps**
- Generate one Topic Booklet and one Worksheet from the live resource portal
  and open them in Word, to confirm the contents page and the page numbers it
  resolves look right in the real client. About ten minutes.

---

## 2026-09-14 — The website says Year 5 to the HSC, with Year 11 from 2027 (WEB-3)

**What changed**
- Replaced "Years 5-10" with "Year 5 to the HSC" on the live home, about,
  programs, contact and register pages, in their search descriptions and in
  the site-wide default description. Places that describe today's classes
  (one-hour sessions, current fees, the register year picker) still say
  Years 5-10.
- The Programs page has a new Year 11 section listing Maths and English at
  Standard, Advanced and Extension 1, with the same hours and fees as the
  interest form. It links to the form and has a "Year 12, coming 2028" teaser.
  The fees section gained a Year 11 line, and the home page FAQs mention
  Year 11 fees and session lengths.
- The Year 11 interest form is now linked from the nav, mobile menu, footer,
  home page and Programs page. Until now nothing linked to it.
- The contact form's year dropdown has "Year 11 (from 2027)". Picking Year 11
  in the home page booking card, or opening `/register?year=11`, goes to the
  interest form. The register page's year step has a Year 11 callout pointing
  there too.
- With the extra link, the nav wrapped between 761px and 1000px. Its spacing
  is now tighter below 1100px, and "Send an enquiry" is hidden below 960px
  (Contact in the nav goes to the same page).

**Why:** Year 11 classes start in 2027 and Year 12 in 2028. The site still
presented Tenacity as Years 5-10 only, and families had no way to find the
interest form.

**Status:** Live. Merged in
[#190](https://github.com/tsowmi03/tenacity-platform/pull/190) and deployed
automatically to tenacitytutoring.com on 14 September 2026 from `2b1d3d15`
([run 34820248352](https://github.com/tsowmi03/tenacity-platform/actions/runs/34820248352)).
The new copy, Year 11 section, Year 12 teaser, contact dropdown option and
register callout were all confirmed on the live pages.

---

## 2026-09-11 — Mobile 3.1.0 build 519, raised to iOS 15 and Android API 36

**What changed**
- Bumped the mobile app from `3.1.0+515` to `3.1.0+519` in
  `apps/mobile/pubspec.yaml`.
- Raised the iOS minimum from 12.0 to 15.0 in the Runner project's
  deployment target, `AppFrameworkInfo.plist`, and the `Podfile`. The
  `Podfile.lock` changed only in its checksum.
- Raised Android `targetSdk` from 35 to 36. `minSdk` stays at 23, because
  Play has no minimum-version requirement.

**Why:** App Store Connect already holds builds up to 518, so an archive at
515 would be rejected. Xcode's upload logs from 9 September show two uploads
that went through, although the 3.1.0 entry below says nothing was uploaded:
- 3.0.2 (517), from a stale archive. Build 514 was refused as "must be higher
  than 516", and Xcode's Manage Version and Build Number bumped it to 517.
- 3.1.0 (518). This was archived before MOB-49 merged, so it does not
  include MOB-49.

Every upload also warned that iOS 12.0 is too low: Apple wants 13.0 later
this year and 15.0 from spring 2027. Going straight to 15.0 drops no extra
devices, because every iPhone that runs iOS 13 can also run iOS 15. On
Android, Google Play has required new apps and updates to target API 36
since 31 August 2026, so a bundle built at 35 could not be published.

**Status:** In progress. The changes are on branch
`chore/mobile-3.1.0-build-519`, not merged. `flutter build ios --config-only`
produces 3.1.0 (519). A prod Android bundle built cleanly at
`apps/mobile/build/app/outputs/bundle/prodRelease/app-prod-release.aab`, and
its merged manifest shows 3.1.0 (519), target 36, minimum 23. Nothing has been
archived or uploaded at 519 yet.

**Next steps**
- Archive in Xcode with Manage Version and Build Number unticked, upload
  519, and use 519 rather than 518 for TestFlight and review.
- Smoke-test Android back navigation and screen insets on an Android 16
  device before release. With a target of 36, Android makes predictive back
  the default and removes the opt-out from edge-to-edge layout.
- Upload the prod Android bundle to Play. No Android upload has been made
  since 3.0.1.

---

## 2026-09-10 — Tutors hear about a shift an hour after the admins do (MOB-50)

**What changed**
- The daily reminder sweep was split in two. Parents still get their lesson
  reminder at 9am Sydney, and admins still get the overstaffed-class summary
  at 9am. Tutors now get their shift reminder at 10am.
- The 10am sweep re-reads the day's attendance documents rather than reusing
  what the 9am pass saw, so a tutor stood down in between is told the current
  roster rather than the one from an hour earlier.
- New scheduled Function `dailyTutorShiftReminder`, registered in the
  production deploy inventory and excluded from staging alongside every other
  scheduler.

**Why:** The 9am overstaffed summary tells an admin which classes are carrying
more tutors than they need. Sending the tutors their shift reminder at the
same moment meant the admin was always acting after the fact — the tutor had
already been told to come in. The hour is the window to re-roster before
anyone is notified.

The gap also covers a booking taken just before the cutoff. A payment started
at 8:58 still completes, deliberately, so the roster can gain a student a few
moments after 9am — after a sweep that ran at 9:00:00 had already read it.

**Status:** Live. Merged in
[#184](https://github.com/tsowmi03/tenacity-platform/pull/184) and deployed to
production on 10 September 2026 from `3d7cc4ee`
([run 34462235160](https://github.com/tsowmi03/tenacity-platform/actions/runs/34462235160),
`surfaces=auto` resolving to `functions=true`).

`dailyTutorShiftReminder` was created rather than updated, in batch 5 of 10.
Cloud Scheduler now holds both jobs against Australia/Sydney:
`firebase-schedule-dailyLessonAndShiftReminder-us-central1` at `0 9 * * *` and
`firebase-schedule-dailyTutorShiftReminder-us-central1` at `0 10 * * *`, both
ENABLED. The first split sweep runs on 11 September.

The deploy took all 92 Functions in 10 batches rather than a scoped subset:
the production inventory file counts as a global Function dependency, so
adding a name to it resolves the commit to `mode=all`. Worth expecting on any
change that adds or removes a Function.

**Notes**

The 9am export keeps the name `dailyLessonAndShiftReminder` even though it no
longer sends the shift half. Deploys are scoped to `--only functions:<name>`
and never delete a Function that has been renamed away, so renaming it would
have left the old copy live and still sending tutor reminders at 9am — the
exact behaviour this change removes. Correcting the name needs a manual
delete of the old Function first.

---

## 2026-09-10 — Queued messages stay visible in the inbox and chat (MOB-49)

- The inbox now observes the account's outbox: queued text and attachments
  update the preview, activity time, and conversation order immediately.
- Successful sends retain a display copy until the message snapshot arrives,
  so leaving and reopening the thread during that gap does not hide the message.
  Inbox previews also survive confirmation arriving before the inbox snapshot.
- The conversation history now belongs to the signed-in session rather than a
  chat route. A swipe back and reopen preserves loaded live and older pages
  while Firestore reconnects, rejects late callbacks after account changes or
  deletion, and offers an in-thread retry after a refresh error.
- Rapid consecutive sends keep the latest queued preview even when the earlier
  message receives a later server timestamp. Retries, account isolation, unread
  counts, participant-name loading, and hidden conversations remain covered.
- Self-review completed. Validation from `apps/mobile`: `flutter test --reporter
  expanded` **1,310 passed**; `flutter analyze --no-fatal-infos` passed with the
  existing informational lint in `test/widget_test.dart:54`; `dart format
  --output=none --set-exit-if-changed lib test` clean; `flutter build web` passed.
  Root `git diff --check` passed.

**Status:** Implemented locally, uncommitted on
`fix/mob-49-pending-message-visibility`. Jira In Progress. Mobile client only;
no backend, stored schema, permissions, or deployment changes.
**Next:** Release through the normal mobile pipeline.

---

## 2026-09-09 — Mobile 3.1.0 (build 515) prepared for release

**What changed**
- Bumped the mobile app from `3.0.2+514` to `3.1.0+515` in
  `apps/mobile/pubspec.yaml`. Both platforms read their version from that one
  line — Android through `flutter.versionCode`/`versionName`, iOS through
  `$(FLUTTER_BUILD_NAME)`/`$(FLUTTER_BUILD_NUMBER)` — so nothing else needed
  editing.

**Why:** A minor rather than a patch bump. Fifteen merges have landed since
3.0.2 and several change what a parent can do, rather than fixing what was
already there: choosing when a permanent class swap starts (MOB-39), the
durable chat outbox and paged history (MOB-36/37/40/41/42/43), the overstaffed
class indicator (MOB-8), and the 9am same-day booking cutoff (MOB-48).

**Status:** Superseded. 3.1.0 (518) was in fact uploaded to App Store
Connect that evening, and the release moved to build 519. See the
2026-09-11 entry.

**Next steps**
- Build and upload the iOS archive. Note from the 3.0.2 release: export via
  Xcode Organizer rather than `flutter build ipa`, which fails
  non-interactively because the distribution certificate lives in the
  data-protection keychain.
- Build and upload the Android bundle — still outstanding for 3.0.2 as well,
  so 3.1.0 would be the first Android upload since 3.0.1.

---
## 2026-09-09 — Bookings for a class running today close at 9am (MOB-48)

**What changed**
- Parents can no longer book a one-off place in a class running the same day
  once it is past 9am. Before 9am, today's classes can still be booked as
  before, and classes from tomorrow onwards are unaffected.
- Covers all three ways a family could take a place today: paying by card,
  spending lesson tokens, and moving into a class for a single week.
- Admins are deliberately exempt. An admin can still add a student to a class
  running today, which is how a family who rings up gets a place.
- The class stays on screen with the reason attached — "Bookings for today
  have closed" on the row, and a fuller sentence on the option itself —
  rather than disappearing or failing after the parent has committed.
- Enforced on the server as well as in the app: the payment path refuses
  before a Stripe PaymentIntent exists, so nobody is charged for a booking
  that will be turned down.
- Staging's seeded timetable gained five later sessions — Tuesday 5:30,
  Wednesday 5:00 and 6:00, Friday 4:00 and 5:30. Friday previously had no
  classes at all, and the whole timetable emptied out by mid-afternoon, so
  a rule about "a class running later today" could only be seen before
  3:30pm on a Wednesday.

**Why:** Staffing for the day is settled in the morning. A booking arriving
mid-afternoon lands after the roster it affects has already been decided.

**Status:** Live. Merged in
[#178](https://github.com/tsowmi03/tenacity-platform/pull/178) and deployed to
production on 9 September 2026 from `5f767411`
([run 34321386829](https://github.com/tsowmi03/tenacity-platform/actions/runs/34321386829),
`functions=true`, 30 of 91 Functions affected).

The deploy was dispatched deliberately *before* the follow-up commit landed.
The planner classifies `git diff HEAD^ HEAD`, so had this entry reached `main`
first, an `auto` dispatch would have reported Functions as skipped and shipped
nothing — the trap already recorded against MOB-39. An automated review on
#179 caught that it was about to happen again.

The same deploy shipped MOB-8's Functions half, which had been held since
8 September until a mobile release carried the `OVERSTAFFED` badge. That hold
was released deliberately: admins now receive the 9am overstaffed-class summary
before 3.1.0 reaches their phones, and will see a notification about a badge
their installed app does not draw until they update.

**Notes**

A payment taken before the cutoff still completes. The Stripe webhook and the
reconciliation sweep deliberately do not repeat the check: by the time they
run the money has moved, and refusing there would mean refunding a parent who
did nothing wrong.

The app compares against the device's clock rather than Sydney's, like every
other date it handles. For a phone set outside Sydney the greyed-out option
will use that phone's 9am; the server, which computes 9am in Sydney, is what
makes the rule true regardless. MOB-47 corrects the app's timezone handling
across every screen and will bring the two into line.

## 2026-09-08 — Overstaffed classes say so on the admin timetable (MOB-8)

**What changed**

- A session on the admin timetable now carries a red `OVERSTAFFED` badge when
  two students or fewer are expected *and* two or more tutors are assigned to
  it, so an admin can see at a glance which classes have a tutor to spare.
- Both halves matter. A quiet class already down to one tutor is correctly
  staffed and carries nothing — the badge marks a mismatch to fix, not a
  requirement to read. A quiet class with nobody assigned carries nothing
  either: it is not overstaffed, and an unstaffed class on the day is a larger
  problem than this badge reports.
- The student count is the week's own attendance list, not the standing
  enrolment: a class of eight with six absences is a one-tutor session on the
  day, and the day is when the allocation is made. The tutor count is the
  assigned ids rather than the names on the row, because a tutor whose record
  failed to load is still a tutor standing in the room.
- Cancelled sessions never carry the badge, and it drops off once a session has
  finished — there is nobody left to stand down, and leaving it on would make
  yesterday look undecided.
- The badge sits beside the existing status pill rather than replacing it.
  Folding it into that pill would have hidden `NO ROLL` and `FULL` on exactly
  the classes an admin was being asked to look at.
- Admins also get one push a morning naming the day's overstaffed classes — "2
  classes today only need one tutor: 4:30 pm (2 tutors, 2 students), …". It is
  a single summary rather than one notification per class, and it rides on the
  existing 9am Sydney sweep that already sends the day's tutor and parent
  reminders, so no new scheduled function was deployed.
- The summary is sent last in that sweep and swallows its own failures. The
  reminders have already gone out by then, and a throw would retry the whole
  schedule and send them all again.

**Why:** Tenacity staffs most classes with two tutors. Nobody could tell which
of the day's classes had thinned out enough to release one, so a second tutor
stayed rostered on sessions that did not need them.

**Status:** Merged to `main` as 43e7840 (#175). **Not deployed to production**
— deliberately held so both halves land together. The Functions half (the 9am
summary) is ready to dispatch from this repository; the `OVERSTAFFED` badge is
mobile, and mobile ships from `tsowmi03/Tenacity` to the app stores, not from
here. Deploying the backend alone would push admins a notification about a
timetable that has no badge on it yet.

1278 mobile tests and 1156 Functions unit tests pass, `flutter analyze` clean.
Verified on the staging build in the iOS simulator.

An automated review on the PR caught a real defect before merge: the sweep
normalised a missing or malformed `attendance` array to `[]` before calling the
predicate, so an unreadable document arrived as a genuine count of zero — and
an empty class with two tutors is exactly what this reports. A broken document
would have told an admin to stand a tutor down. Counts now come from the raw
fields through `countIfReadable`, so the unknown case stays unknown.

**Next steps**

- Deploy the Functions surface to production once a mobile release carrying the
  badge is ready, so the push and the badge arrive together. One dispatch of
  `production-deploy.yml` at 43e7840; the orchestrator resolves this commit to
  the Functions surface alone.
- The badge and the sweep each hold their own copy of the two-student ceiling —
  `oneTutorRosterCeiling` in the mobile timetable and `ONE_TUTOR_ROSTER_CEILING`
  in the Functions module. A test on each side pins the number so a one-sided
  change fails loudly, but they still have to be edited together.
- The push's `data.type` is `overstaffed_sessions`, which the app does not route
  on tap yet. It joins the other admin-facing types already in that position;
  closing that gap is its own piece of work.

---

## 2026-09-08 — Staging could not load the admin timetable at all

**What changed**

- Deployed the declared Firestore indexes to staging. The `attendance`
  collection-group index on `termId` + `weekNum` was declared in
  `backend/firebase/indexes/firestore.indexes.json` but had never reached the
  staging project, so every admin timetable load there failed with
  `failed-precondition` and the screen showed "We couldn't load the timetable".
- Nothing else moved: staging went from four attendance indexes to five, and
  the deploy was a straight `firebase deploy --only firestore:indexes`.

**Why:** Found while verifying MOB-8 on a staging build. The admin timetable
had been unusable on staging for anyone, not just for the feature under test.

**Status:** Live on staging. Production was not touched and has not been
checked for the same drift.

**Next steps**

- Add an index-drift check alongside the existing rules-drift check
  (`scripts/firebase/firebase-rules-drift.mjs`, from TP-19). Index state
  tooling already exists in `scripts/firebase/firestore-index-state.mjs`; there
  is just nothing running a comparison. Check production for the same drift as
  part of that work.

---

## 2026-09-07 — Failures stopped blaming the user's wifi (MOB-26)

**What changed**

- Twenty-four places in the app told the user to check their connection
  whenever anything went wrong, without ever checking whether the connection
  was the problem. A parent whose session had expired, and a tutor opening a
  class they were not assigned to, were both sent to look at their wifi. These
  now say what actually happened — offline, no permission, or an unknown
  failure — using the error presenter added in MOB-32.
- The three dashboards were the most visible: parent, tutor and admin all
  showed a cloud-off icon over "Check your connection and try again" for every
  possible failure. The icon asserted the same wrong thing the sentence did, so
  it changed too.
- A payment that timed out was reported as "Payment could not be started. Your
  invoices are unchanged." Neither half is something we can see when the call
  never came back — a charge may have gone through. It now says the status is
  unconfirmed and asks the user to give it a moment, and only promises nothing
  was charged where Stripe told us the payment never started.
- Failing to promote someone off a waitlist replaced the whole sheet with
  "Waitlist could not be loaded", which had not happened. The promotion failure
  is now reported above the list, and the list stays.
- Two sheets held the caught exception itself in their state. Nothing rendered
  it, but it sat one line of code away from being shown; they now hold the
  presented sentence instead.
- Read back every sentence the app can now produce and fixed three that did
  not survive it. Two collided with their own trailing "right now" ("update
  the bookings for this week right now"); a third gave the same tutor list two
  different names depending on which sheet asked for it.
- Announcement writes were reported twice — once by the screen, once by the
  list — and the list's copy sat under "Announcements could not be loaded",
  which a failed create had not made true. The controller now records load
  failures only, and each screen presents its own write failure.
- Presenting inside a `FutureBuilder` logged the same failure once per
  rebuild — a keystroke in the search field above a failed student picker was
  enough — and would have filed a crash report per frame once there is a
  reporter to file to. The six builder sites now present through a small cache
  that keeps one failure to one log entry, while a genuine second failure is
  still recorded.
- Added a test that reads every Dart source in the app and fails if a caught
  error is interpolated into anything but a log line. It carries its own
  proof — a fixture it must flag, and one it must not — so it cannot quietly
  pass by scanning nothing.

**Why:** MOB-32 built the error presenter and MOB-34 applied it to six places.
The rest of the app kept its hand-written messages, so the app had two standards
at once: some failures explained themselves honestly and the rest guessed at a
cause. The guess was wrong often enough to send people to fix a connection that
worked. The new test is what stops this being a fourth ticket on the same
subject.

**Status:** In review — branch `mob-26-no-raw-client-errors`, 1259 tests pass,
`flutter analyze` clean.

**Next steps**

- Messages left unchanged where they were already specific and true: the
  Firebase auth-code mappings on the password and profile screens. Worth a
  look if the wording ever needs to be consistent rather than accurate.

---

## 2026-09-06 — MOB-39 and TP-22 merged; a stale start-week could still be accepted

**What changed**

- `enrollStudentPermanent` now rejects a start week whose session has already
  begun, comparing the attendance document's stored start instant against now
  rather than the Sydney calendar date. Scoped to enrolments that name a start
  week, so admin and waitlist paths keep their existing behaviour.
- [MOB-39](https://tenacitytutoring.atlassian.net/browse/MOB-39) merged as
  [PR #170](https://github.com/tsowmi03/tenacity-platform/pull/170) and
  [TP-22](https://tenacitytutoring.atlassian.net/browse/TP-22) as
  [PR #171](https://github.com/tsowmi03/tenacity-platform/pull/171), both to
  `main`. TP-22 also deployed to production — see that entry below.

**Why:** review on #170 found that the start-week picker only lists sessions
still ahead at the moment it is opened, but a family can sit on the sheet: pick
the 5pm class at 4:59, confirm at 5:10, and the choice made is stale. Every
other check in this feature decides by Sydney calendar date, which cannot tell
a session that began minutes ago from one later the same day — so the server
accepted it anyway, and the student would have been added to a roll for a
class that had already run. That is the same shape of bug MOB-39 exists to
fix: the screen promising one thing and the server doing another.

A second review finding — session dates are computed in the device's
timezone while terms are generated in Australia/Sydney, so a device west of
Sydney can see every week shift by seven days — was not fixed here. It is
app-wide and predates this ticket (the parent timetable, dashboard, admin
classes and tutor classes share the same arithmetic), so patching it inside
one sheet would make that sheet disagree with the screen it opens from.
Deferred to [MOB-47](https://tenacitytutoring.atlassian.net/browse/MOB-47)
with Thomas's agreement. The dangerous outcome — a child added to a roll for a
class that has already run — is blocked by the fix above regardless of what
the device's clock believes, since the guard compares stored instants rather
than any calendar date.

**Status:** Live. Confirmed against deployed staging functions directly: a
start week aged to an hour in the past returns `HTTP 400 FAILED_PRECONDITION`
before any write, and the following week returns `HTTP 200` normally. 1140
backend unit tests and 170 emulator tests pass.

---

## 2026-09-03 — Permanent enrolment was two megabytes over its memory limit

**What changed**

- `enrollStudentPermanent` now asks for 512MiB instead of running on the
  256MiB default, matching `enrollStudentOneOff`, which has always set it.
- The start-week check reads only the `date` field rather than going through
  `futureSessionsFor`. It runs moments before the attendance fan-out reads the
  same subcollection in full, and needs neither the attendance arrays nor the
  document references that the fan-out does.

**Why:** testing MOB-39 against staging turned up a 500 from
`enrollStudentPermanent`: `Memory limit of 256 MiB exceeded with 258 MiB used`,
on the request path. Not a logic error — the function had been sitting just
under a limit it never declared, and the code added since has crossed it.

This is not a staging misconfiguration. Production is on 256MiB too, verified
on the function and on the Cloud Run service behind it, across every revision
back to 24 August. Staging only differs in running newer code: production last
deployed on 31 August, before MOB-38. The next production Functions deploy
would have carried this whether or not MOB-39 merged, because MOB-38 is already
on main — permanent enrolment and every permanent swap returning 500.

Fifteen production functions already run at 512MiB and four at 2GiB, so the
raise follows an established pattern rather than setting a precedent. The
lighter read is worth having on its own and is not offered as the fix.

**Status:** Merged and deployed. Split out to its own branch and shipped as
[PR #171](https://github.com/tsowmi03/tenacity-platform/pull/171) rather than
riding in on MOB-39 — it fixes a production risk MOB-38 already introduced, and
did not need to wait for a feature review. 1136 unit and 170 emulator tests
pass.

Confirmed on staging on 3 September: `enrollStudentPermanent` reports 512MiB,
the 500 is gone, and a two-child deferred swap returns `startWeek=7`,
`firstAttendanceDate=2026-09-17` and `keptWeeks=["2026_T3_W6"]`. The attendance
that swap wrote is the whole feature in one table — week six in the class they
are leaving, week seven onward in the one they are joining, past weeks
untouched, and in every week they are in exactly one class, never both and
never neither.

Deployed to production on 6 September. The first dispatch failed in the
pre-deploy dry-run stage with `Failed to list functions for
tenacity-tutoring-b8eb2` — a transient Cloud Functions API error, not a code
problem: the deploy record and the workflow's own step order confirmed nothing
had reached the real deploy step, so production was untouched. A second
dispatch of the identical SHA deployed all 91 functions with zero failures.
`enrollStudentPermanent` confirmed live at 512MiB (`updateTime` matches the
deploy log to the second).

**Next steps**

- `unenrollStudentPermanent` is the nearest thing to the same edge: still on
  256MiB, and it reads the attendance subcollection three times over. It has
  not failed, so it is not being raised blind, but it is where to look next.

---

## 2026-09-02 — Staging seeds a class holding both of one parent's children

**What changed**

- `seed-class-4` (Wednesday English) now holds both of parent-1's children,
  Sam and Sana. Every seeded class previously held at most one of them.
- Added `seed-class-6` (Thursday English, two of six seats taken) as somewhere
  a two-child swap can actually go. The only other English class is
  deliberately full, so without it the flow stopped at an empty class picker.

**Why:** Any flow that acts on a selection of children could not be driven by
hand on staging — the child picker with more than one option, and the MOB-38
rule that a swap needs a free seat per child. Both were reachable only from
tests, which is how the redundant single-child picker survived to be noticed
in use rather than in review.

**Status:** Merged (#170), 6 September. Verified against the emulator: class 4
holds both children across all ten attendance weeks, and class 6 has four free
seats. Re-seeded to staging and used there to drive the real multi-child picker
and the two-child deferred swap end to end.

**Next steps**

- Re-seed the staging project so the new layout is actually there:
  `node scripts/seedStaging.js --projectId=tenacity-tutoring-staging --commit --yes`
  from `backend/firebase/functions`. Needs current application-default
  credentials.

---

## 2026-09-02 — A run script for the app's flavour, and no picker with one option (MOB-39)

**What changed**

- Added `apps/mobile/scripts/run.sh`. It takes one argument — `staging` or
  `prod` — and sets `--flavor` and `--dart-define=TENACITY_ENV` from it, so the
  two cannot disagree. There is deliberately no default: which Firebase project
  you are about to write to is not a thing to guess on someone's behalf.
- The child picker is skipped when there is only one child to pick. A family
  with a single child in a class was asked "Who is this for?" over a list they
  could only answer one way, and the answer was on the tile they had just
  tapped. Every sheet after it names the child before anything is committed, so
  nothing is lost by not asking.
- That rule now lives in one place and covers every path into the picker. A
  narrower version already existed for one-off and permanent enrolments, but
  swaps returned before reaching it, which is where it was noticed.

**Why:** `AppEnvironment.assertFlavorMatchesEnvironment` told anyone who hit a
flavour mismatch to "use apps/mobile/scripts/run.sh" — a script that had never
existed, so the error pointed at nothing and the flags had to be worked out
from the docs. The picker was found while testing MOB-39 on staging.

**Status:** Merged (#170), 6 September. 1251 Flutter tests pass. Both changes
were confirmed on the staging build running in the simulator.

---

## 2026-09-02 — Parents choose when a permanent class swap starts (MOB-39)

**What changed**

- A permanent swap now asks which week it should start from, listing the new
  class's remaining sessions by date. The first is the next session, which is
  where every swap started before and still starts unless the family says
  otherwise.
- The confirmation names the date — "every week from Thu 17 Sep" — instead of
  "for the rest of the term", which was equally true of a swap starting on
  Thursday and one starting in a month.
- A swap that starts later keeps the child in the class they are leaving until
  then, and the confirmation says so. Weeks kept for that reason are no longer
  reported afterwards as weeks the new class "was already full", which would
  have been false and would have buried the weeks that genuinely were.
- Weeks that have already run are not offered. A session earlier the same day
  counted as future to the backend, so an immediate swap could put a child on
  the roll of a class that had already finished; naming the week explicitly is
  what stops that.
- Admins are told the start date when a swap is deferred. The spot it frees in
  the class being left is not free for those weeks, and promoting somebody off
  the waitlist into it would seat them in a full room.
- The weeks a child stays put are still worked out on the server, and the start
  week is still not one of the inputs. The rule now asks what the destination
  class actually holds that week, which covers both a full week and one the
  swap has not reached yet — and means the two halves of a swap cannot disagree
  and drop a child from both classes.
- A start week past the class's last session is refused before anything is
  written. Without that check it would enrol a student permanently while
  seating them in no week at all, which reads downstream as "keep every week in
  the class you are leaving" — the MOB-38 exploit by another road.

**Why:** Parents kept expecting a permanent swap to take effect from the week
they were looking at. It never did — the displayed week was not sent anywhere,
and the change always applied from the next session — so the result depended on
the day it was tapped. A parent moving Monday to Thursday who swapped on
Tuesday had already attended Monday and was added to that Thursday: two
sessions in one week, with nothing on screen explaining it. There was no way to
ask for a later start at all.

**Status:** Merged (#170) and live, 6 September. 1140 backend unit tests, 170
emulator tests and 1251 Flutter tests pass. Review on the PR found a second gap
after this entry was written — see the next entry — which is fixed and
deployed to both staging and production.

**Next steps**

- A deferred swap releases the old class's permanent spot immediately, so the
  class-level "spots remaining" number is optimistic until the switch. Per-week
  capacity stays correct — occupancy is read from each week's attendance, so a
  promoted student is skipped for the weeks that are full — and admins are now
  told the start date. Making the number itself honest would need the swap to
  be applied by a scheduled job when the week arrives; worth doing only if
  waitlist promotions start landing on weeks they cannot use.
- Plain permanent enrolments (not swaps) still always start at the next
  session. The backend takes a start week on any permanent enrolment, so
  offering the same choice there is a UI change only, roughly half a day.

---

## 2026-09-02 — Permanent swaps could put five students in a room built for four (MOB-38)

**What changed**

- Permanent capacity now accounts for one-off visitors. It was
  `capacity - enrolledStudents.length`, and a visitor holds a real seat for one
  week without ever appearing in `enrolledStudents` — so a class could read as
  having room while a particular week had none.
- Enrolling a student permanently no longer overfills weeks that are already
  full. The fan-out over future sessions skips those and reports them; the
  student joins from the first week with room. The paid visitor keeps the seat
  they bought.
- `enrollStudentPermanent` checks capacity at all. It never did, and the parent
  swap flow calls it, so a family could add children to a class with no spots
  left. Admins are exempt, so a deliberate overfill is still possible.
- Swapping two children now needs two seats. The class picker offered anything
  not already full, then the caller looped over every selected child, so one
  free spot admitted both.
- A swap takes the new place before giving up the old one. That order matters
  now that a full class can refuse: the old way would have left a child in
  neither class. A refused swap leaves them where they were.
- A swap keeps the child in the class they are leaving for any week the new
  class was too full to take, so moving never costs a session they already had.
  This works because attendance documents are keyed `{termId}_W{weekNum}` — the
  same week has the same id in every class.
- Admins are notified which weeks an enrolment could not take, on all three
  permanent paths: parent enrolment, direct enrolment and waitlist promotion.
  Families are told at the end of a swap where their child stays and for how
  long.
- Which weeks a swap keeps is worked out on the server from the destination
  class, not taken from the caller. Review caught that the unenrol endpoint is
  reachable by any parent for their own child, and session ids are guessable —
  so a supplied list would have let somebody free their permanent spot for the
  waitlist while staying booked into every remaining week.
- An admin overfilling a class on purpose now gets the student onto every roll.
  The session-level skip applied to admins too, which put the student on the
  class list and on no roll, quietly undoing the override.

**Why:** A family permanently swapped two children into a class holding two
permanent students and one one-off visitor. Capacity was four; that week ran
with five. Three separate gaps had to line up for it, and each is closed here.

**Status:** Merged — PR #169. 1128 backend unit tests, 167 emulator tests and
1224 Flutter tests passed. The emulator test for the skip was confirmed to fail
without the fix.

**Next steps**

- The parent-facing warning appears after the swap, not before it. The client
  only holds attendance for the displayed week, so a full pre-flight list of
  affected weeks would need the backend to answer a dry-run question. Worth
  doing if families find the after-the-fact message surprising.

---

## 2026-09-02 — Chat attachments had no storage rule at all (TP-21)

**What changed**

- Attachments now upload under the sender's own uid —
  `chatImages/{uid}/{messageId}.jpg` and `chatFiles/{uid}/…` — mirroring the
  convention the resources bucket already uses. The storage rules grant exactly
  that: a signed-in user may write under their own prefix and nobody else's.
- The rules keep accepting the un-prefixed paths the released build writes, so
  deploying them does not stop attachments working for anyone who has not
  updated yet. Both blocks are marked for deletion once that build is retired.
- Invoice PDFs can be opened again. They had no rule either, so every attempt to
  view one — in the app or the admin portal, both of which go through
  `getDownloadURL()`, which these rules govern — was denied alongside the chat
  attachments. A parent may read their own invoice's PDF and staff may read any;
  the rule reads the invoice document to decide, because a financial record
  should not be readable by anyone signed in who knows an id. Writes stay
  closed, since only the Functions put PDFs there and the Admin SDK does not
  consult these rules.
- Storage rules tests cover the new paths: writing under your own prefix, under
  somebody else's, anonymously, reading an attachment somebody else sent, the
  legacy paths, and each invoice-PDF case. Removing the new rules fails three of
  the five attachment tests.
- Compressing an image now falls back to sending the original when the
  compressor throws, not only when it returns nothing. The comment above it
  already claimed that was the behaviour.

**Why:** Sending a photo on staging failed with
`[firebase_storage/unauthorized]`. The rules file has never had an entry for the
paths chat attachments use — it has not been touched since the July extraction —
so every attachment write fell through to the closing deny.

**This is not a staging problem. Sending a photo or a file in chat has been
broken in production since about 23 May 2026.** The deployed production Storage
ruleset was read directly from the Rules API and is byte-identical to the
repository's: the same closing deny, no chat paths. Staging is identical again.
Neither environment has drifted — the rules are consistent everywhere and
consistently wrong.

The bucket dates it. The newest object under `chatImages/` in production is from
19 May 2026 and the newest under `chatFiles/` from 20 May; there are 76 chat
images in total and nothing at all after those dates. The first restrictive
Storage ruleset — `resources/` paths plus a catch-all deny, no chat paths — was
created on 23 May. Before it, production was still running Firebase's default
template, `allow read, write: if true` on every path, which is why attachments
had worked until then: nothing was checking. Tightening that ruleset silently
took chat attachments with it, and for three months nobody saw an error, because
this failure has no user-visible symptom beyond the send not completing.

**Reads are not scoped to the conversation.** Any signed-in user can read any
attachment. The path carries no chat id to check against, and the app shares
attachments as `getDownloadURL()` links, which carry their own token and are
served without consulting these rules at all — so scoping reads properly means
changing both the path and the way attachments are fetched. Worth doing, and
deliberately not done here.

**Also fixed before merge**, from the automated review: granting `write` on the
legacy paths would have let any signed-in user replace or delete somebody else's
attachment, since those paths carry no uid and the path is not secret — it sits
inside the download URL shared in the conversation. Narrowing the grant to
`create`, as suggested, does not close that: re-uploading over an existing
object is evaluated as a create, because every upload writes a new generation.
Requiring `resource == null` is what refuses it, and a test now asserts the
overwrite case so the distinction is not lost later.

**Status:** Live in production, merged in #166. Both rule surfaces were deployed
together — Storage, and the Firestore `lastReadAt` watermark that had been
sitting undeployed as TP-20 — because the pipeline deploys the rules surface as
a unit. Verified against the Rules API: production now matches the repository
byte for byte on both, and the drift check passes for production. 1209 mobile
tests and 46 rules tests passing.

Chat attachments and invoice PDFs work again for everyone on the current
release, without waiting for an app release: the legacy blocks permit exactly
the un-prefixed paths that build already writes.

**Next steps**

- Staging still has the old rules and its drift check still fails. It needs the
  same deploy through the rehearsal workflow.
- The deploy also closed TP-20, since the Firestore surface could not be left
  behind. Worth confirming the read watermark now behaves in production before
  the next mobile release.

**What else 23 May broke.** The whole bucket was surveyed and every Storage path
the clients touch was run against the ruleset actually deployed to production.
Two features broke, not one:

| Path | State | Verdict |
|---|---|---|
| `chatImages/`, `chatFiles/` | Last upload 19–20 May | Broken — sending and viewing |
| `invoices-pdfs/` | 185 objects, still being written | Broken to read — 30 written since 23 May that nobody could open |
| `resources/` | 255 objects, active to 1 Sep | Fine — explicitly permitted |
| `invoices/` | One object from Feb 2025 | Dormant, not a live path |

The invoice PDFs kept being generated the whole time, because the Functions
write them with the Admin SDK, which does not consult these rules. Only opening
one was denied. That is why the bucket looks healthy and the feature is not:
a prefix can be broken for reads and leave no trace at all.

**Correction to the TP-19 entry below:** it records that staging has never had
Storage rules released. Staging has had them since 22 July 2026 — the release
and its ruleset are both readable from the Rules API. The TP-19 next step built
on that premise, and the ticket needs the same correction.

---

## 2026-09-01 — Staging rules drift is now noticed, not remembered (TP-19)

**What changed**

- A new check compares the security rules actually deployed to staging and to
  production against the ones in the repository. It runs every morning, on
  every merge to `main` that touches rules, and on demand. When they differ it
  fails, and the run summary names the surface, the deployed ruleset, and both
  source hashes.
- The check only reads. It asks for a read-only token, never loads the Firebase
  CLI, and cannot deploy anything — which is why, unlike the rehearsal
  workflows, it is not switched off between rehearsal windows. Those are the
  weeks drift went unnoticed.
- It compares using the same code the production deploy uses to prove what it
  deployed, so the check and the deploy cannot disagree about what "matches"
  means.
- That comparison could previously only be made for both surfaces at once,
  which was useless here: staging has never had Storage rules released, and the
  missing surface aborted the comparison before it could say anything about
  Firestore. It can now be asked about one surface at a time. A partial answer
  is still refused everywhere a deploy or rollback needs the complete one.

**Why:** Rules drift is silent. A client writing a field the deployed rules do
not know about has its whole write rejected — no crash, nothing in the logs, the
feature simply does not work. Staging's rules sat six weeks behind, typing
indicators were broken there for a week, and nobody noticed because nothing was
watching.

**Status:** In progress — on `tp-19-staging-drift-detection`, 225 CI tests
passing, not yet merged. The live path is unproven: there are no credentials on
this machine to impersonate the deploy identities, so the first real run will be
the one that happens on merge.

**Next steps**

- Staging's Storage rules have never been released at all, so the staging job
  will keep failing on that surface until they are deployed there once.
- The check reports drift but cannot fix it, and there is still no in-band
  operation that brings a drifted staging project current — the rehearsal
  workflow serves an empty project or an already-current one, and nothing else.
  That is the rest of TP-19.
- Failures reach whoever reads GitHub's notifications. Somebody about to test on
  staging does not necessarily read those, which was the second thing TP-19
  asked for.

---

## 2026-09-01 — Photos and files survive leaving the conversation (MOB-37)

**What changed**

- Sending a photo or a file no longer depends on staying in the conversation.
  The file is copied somewhere the app owns and queued, and the upload happens
  in the queue, so swiping away mid-upload no longer loses it.
- Attachments can now be sent without a connection. They wait and go when one
  comes back, the same as text messages already did.
- A photo that failed partway through is never uploaded twice. If the app is
  killed after the upload but before the message is sent, it sends the copy
  already uploaded — which is also how uploads stop accumulating with nothing
  pointing at them.
- The copy the app keeps is deleted once the message is confirmed.

**Why:** Uploading belonged to the chat screen, so it died with the screen. A
photo abandoned that way was lost, and its half-finished upload stayed in
storage with no message referring to it. File attachments had the same problem
and were included, since it is one mechanism and fixing only half would have
left the same bug next door.

**Also:** a fix from the previous piece of work — a caption never being sent
without the photo it belongs to — now has a test. It could not be tested before
because uploading was tangled into the screen.

**Fixed before merge**, from the automated review: signing out while a photo was
uploading could have sent it under the next person's name, and a file still
waiting to upload could not be opened by tapping it.

**Status:** Merged in #162. Live on `main`; not yet in a released build.

---

## 2026-09-01 — Chat notifications behave the same on iPhone and Android (MOB-46)

**What changed**

- A message arriving while the app is open no longer raises a notification on
  either platform. The inbox badge and unread counts still update immediately,
  as they always have.
- Notifications while the app is closed or in the background are untouched, as
  is tapping one to open the conversation.
- Nothing changes for announcements, lesson and shift reminders, feedback or
  waitlist notifications. This is about chat only.

**Why:** The two platforms did different things and nobody had chosen that.
Android popped up a notification for a message that arrived while you were
using the app; iPhone showed nothing at all, because the code that builds those
notifications only ever built the Android half. Rather than switch iPhone on to
match, we settled on the quieter behaviour iPhone already had.

**Worth knowing:** this is a visible change for Android users, who will stop
seeing those pop-ups. If we ever want them back, it should come with a setting
to turn chat notifications off — there isn't one today, so the only way to
silence them is to silence the whole app.

**Status:** In progress — on `fix/mob-46-foreground-notification-parity`, 1200
mobile tests passing, not yet merged.

---

## 2026-09-01 — Security rules are now tested against what the app writes (TP-18)

**What changed**

- The database security rules are now checked whenever the mobile app changes,
  not only when the rules themselves are edited.
- Added cases covering the writes the app actually makes to a conversation: a
  participant can record their own read position, and cannot move anybody
  else's, or claim somebody else is typing. A write of a field nobody has
  allowed is rejected.

**Why:** The read-position work added a new field the app writes, but the rules
did not permit it. In production that would have meant unread counts never
clearing and read receipts never updating — no crash, nothing in the logs, the
feature simply not working. It was caught by an automated reviewer rather than
by any check we own, and the check that could have caught it does not run on a
change to the app alone, which is exactly the shape this kind of mistake takes.

**Verified:** temporarily removing the rule makes the new test fail, so it
catches the original mistake rather than merely describing the fix.

**Status:** In progress — on `feat/tp-18-firestore-rules-tests`, 35 rules tests
passing against the emulator, not yet merged.

**Next steps**

- The rules suite still describes the rules rather than the app, so it can only
  catch a known write regressing, not a new one arriving unpermitted. Closing
  that properly would mean generating the cases from the client's write shapes
  — worth considering if this class of bug recurs, but a much larger change
  than this.

---

## 2026-09-01 — Opening a conversation no longer downloads all of it (MOB-41/42/43)

**What changed**

- Opening a conversation now loads the most recent messages and fetches older
  ones as you scroll back, instead of downloading and watching every message
  the conversation has ever held.
- Marking a conversation read is now a single write, however long it is. It
  used to read every message and then write to each unread one — which also
  meant a conversation with enough unread messages could fail to open at all,
  because the underlying write batch has a hard limit of 500 operations.
- Read receipts now come from one "read up to here" marker on the conversation
  rather than a stamp on every message.
- Messages written in the same instant now have one defined order rather than
  an arbitrary one, and loading older messages can no longer skip a group of
  them that share a timestamp.

**Why:** Both costs grew with the length of a conversation, so the busiest
threads were the slowest and most expensive to open, and the ones closest to
failing outright.

**Compatibility:** Unread counts are written exactly as before, and the older
per-message read stamps are still written for anyone on the previous release —
but only for the messages on screen, not the whole conversation. A conversation
that has no marker yet falls back to the old stamps, so nobody loses read
receipts during a rollout.

**Status:** Merged in #158. Live on `main`; not yet in a released build.

**Before this ships:** the updated database rules must be deployed before or
alongside the app. The app now writes a "read up to here" marker that the
current rules do not permit, so an app released ahead of them would fail to
clear unread counts or update read receipts at all.

**Next steps**

- Nothing outstanding in the app. The ordering change needed no new database
  index in the end: it matches the ordering the database already applies by
  default.
- A gap this work exposed is tracked separately as TP-18: no test in the
  repository can catch a client write that the security rules would reject,
  which is how the rules gap above reached review in the first place.

---

## 2026-09-01 — A sent message no longer depends on the screen that sent it (MOB-36)

**What changed**

- Tapping send now writes the message to disk before anything touches the
  network, and hands it to a queue that outlives the chat screen. Swiping out
  of a conversation mid-send, or the phone dying, can no longer lose the
  message or produce a second copy of it.
- The reported bug is gone: sending, swiping away, coming back and sending
  again used to post the message twice, because the saved draft still held the
  text and a second send invented a new id the server could not recognise.
- Messages compose offline now. They are accepted, shown as queued, and sent on
  reconnect, instead of being refused with "you need to be online".
- The queue sends one message at a time per conversation so messages arrive in
  the order they were typed, retries with a widening delay, and keeps retrying
  across app restarts until the server confirms.
- A conversation that cannot send no longer holds up the others behind it.
- Drafts went back to meaning only "text typed but never sent". Three pieces of
  bookkeeping that existed to work around the old design were deleted outright.

**Why:** A message the user has sent should not be able to disappear because
they navigated away. The previous design kept in-flight sends in screen state
and reused the draft to hold the text, so disposing the screen lost the record
while leaving the text behind — which is exactly how one message became two.

**Status:** Merged in #156. Live on `main`; not yet in a released build.

**Also fixed before merge**, from four findings raised by the automated review
on the pull request — all four were real, and none had been spotted while
writing the code:

- Queued messages are tied to the account that queued them. The queue is one
  store shared by everyone who signs in on a device, and the server takes the
  sender from whoever is calling — so one person's unsent message could have
  gone out under the next person's name after a sign-out.
- Whether a conversation counts as open now follows what is actually on screen.
  A thread sitting underneath another screen went on hiding its own
  notifications, and a thread revealed by closing the screen above it never
  started again.
- A caption can no longer be sent without the photo it belongs to. Leaving the
  screen mid-upload used to send the words on their own.
- A storage write that the device refuses is no longer treated as a success,
  which had let the composer clear text that was never actually saved.

**Next steps**

- Images still send inline and are still lost if the screen goes away
  mid-upload. Extending the queue to cover them needs the picked file copied
  into app storage first, tracked as MOB-37.
- The caption fix has no test: reaching that path needs the upload service
  injectable, which the image send does not support yet. Worth doing as part of
  MOB-37, roughly an hour on top of that work.

---

## 2026-09-01 — Messages read on screen stayed unread (MOB-40)

**What changed**

- The app now knows which conversation the user is looking at. Nothing tracked
  that before, and three separate problems turned out to share it as their
  cause.
- A message that arrives while you are reading a thread is now marked read
  straight away. Previously reading only happened on the way into a thread, so
  a message that landed while you sat there kept the inbox badge lit until you
  left the thread and came back.
- For the same reason, the sender is now shown "Read" while you are looking at
  their message, instead of being told it was only delivered.
- A message arriving in the thread you already have open no longer raises a
  notification banner announcing something that is on your screen.
- Backgrounding the app gives up the claim, so a message arriving then still
  notifies and stays unread. Coming back marks whatever arrived while you were
  away as read, rather than waiting for the next time you open the thread.

**Why:** Comparing our chat against how established messaging clients work
turned up one structural absence rather than a list of missing features. Every
mature client treats the open conversation as explicit state and hangs
notification suppression and read-on-arrival off it. We had no equivalent
anywhere, and each of the three symptoms had previously looked like an
unrelated bug.

**Status:** Merged in #156. Live on `main`; not yet in a released build.

**Next steps**

- Decide whether iOS should show in-app notifications for messages in *other*
  threads. It currently shows none at all while the app is foregrounded, so the
  banner half of this fix is Android-only in practice. Needs a product call
  before it is worth building; roughly half a day once decided.

---

## 2026-08-31 — Generated questions and passages no longer credit themselves (RES-28)

**What changed**

- Maths scenarios and word problems are no longer tagged with a line saying who
  wrote them. The instruction that produced those tags told the AI to credit
  anything it wrote to "Tenacity Resources" as the author, and applied to every
  subject. Maths resources have nowhere to record an author, so the credit
  ended up inside the question itself.
- The rule now says the opposite: text the AI writes carries no author, and it
  must never write a credit, byline or source line into a question, scenario,
  heading or explanation.
- An English passage the AI wrote is now captioned "Original passage" instead
  of being credited to Tenacity Resources. A genuine public-domain text is
  unaffected and still shows its real author and source, which was always the
  point of the caption.
- A passage that names a source but no author now shows only the source. It
  used to claim an author it did not have.

**Why:** The credit read as a brand stamp on the AI's own work, which is not
what it was for. It was there to keep the AI from inventing fake authors for
text it wrote, and a passage with no author already says that on its own
without printing the business name on every maths word problem.

**Status:** Live. Deployed to production on 2026-08-31 (commit `22a6b74`).
Applies to resources generated from here on; documents already generated keep
their existing wording, since each one is built and stored once at generation
time.

---

## 2026-08-30 — English resources can carry sourced visual stimuli (RES-22)

**What changed**

- English resources can now include images in their stimulus booklet, not just
  reading texts. The stimulus planner decides per resource whether it wants
  texts, images, or a mix, and for what purpose: a visual literacy text the
  student analyses, or a photograph they write from.
- Images are sourced from Wikimedia Commons the same way texts are sourced from
  Gutenberg and Wikisource. The model says what kind of image to look for; the
  backend searches, filters and downloads the actual bytes. The model never
  describes, names or invents a picture.
- Only commercially usable images are accepted, decided in code from the
  licence metadata rather than by the model — Tenacity charges for tutoring, so
  NonCommercial and NoDerivatives material is unusable. Trademarked and
  otherwise restricted files are skipped, as is anything under 800px, which
  would be too coarse for a student to analyse.
- Every image is printed with its creator, date, licence and a Commons URL.
- A resource cannot fill its booklet from one scanned series: each sourced
  image records a near-duplicate key that the next lookup excludes.
- A locale ("Australian") is treated as a preference, not a requirement. If a
  region-qualified search finds nothing usable the same search runs without it,
  because an international poster is a better resource than no poster.
- Fixed a pre-existing bug found while building this: citation URLs were being
  run through the maths parser, which read the "/" in a URL path as a fraction.
  Every sourced resource was shipping a broken link —
  `https://en.wikisource.org/wiki/Ozymandias` rendered as
  `https://en.wikisource./Ozymandias`.

**Why:** `visual literacy` was already a listed English skill, so a tutor could
ask for it and get a resource with nothing visual in it. Image-prompted creative
writing had the same gap.

**Status:** Live — merged as `533fb42` ([#150](https://github.com/tsowmi03/tenacity-platform/pull/150))
and deployed to production Functions on 2026-08-31 (deploy record
[#151](https://github.com/tsowmi03/tenacity-platform/issues/151)).

**Next steps**
- Generate an English practice paper, worksheet and diagnostic test through the
  portal and check the planner asks for visuals where it should, and leaves them
  out of straight comprehension and poetry work. The generation call could not be
  exercised before release: its key is in Secret Manager and resource generation
  is excluded from the staging deploy set, so production is the first place the
  new planner prompt and schema meet a real model call. If planning fails against
  the new schema, sourcing fails closed and affected English resources ship with
  no stimulus at all rather than the previous sourced text.

---

## 2026-08-28 — The Functions deploy redeployed all 91 Functions every time (TP-17)

**What changed**

- Measured where deployment time actually goes. It is almost entirely the
  Functions deploy: a median of 22 minutes against 1.6 for indexes, 3.7 for
  rules, 5 for hosting and 0.2 for the website. Pull request validation was
  never the problem — it finishes in seven minutes at worst.
- Found the cause. The deploy redeploys all 91 managed Functions on every
  dispatch, in ten sequential batches of ten at about 2.1 minutes each. The
  batch selectors were built from the inventory alone and never consulted the
  commit, so a one-line change to one Function cost the same 22 minutes as
  changing all of them.
- Added a resolver that works out which Functions a commit actually needs.
  Rather than parsing the source for `require` calls, it loads the entry point
  the way the inventory check already does and reads Node's own resolved module
  graph: each Function is matched to the module that defines it by object
  identity, and that module's dependencies are the files it is affected by.
- Made every uncertain case widen rather than narrow. The dangerous direction
  here is deploying too little, which would ship nothing and report success.
  Environment files, the manifests, the entry point and the inventory itself
  all force a full deploy, and so does any changed file under the Functions
  directory that the graph cannot account for — a new folder, a rename, a
  module reached in a way the graph did not see.
- That rule was not theoretical. Two earlier commits changed only
  `.env.tenacity-tutoring-b8eb2`, which no module graph can see but which
  changes the runtime configuration of all 91. Without the rule the resolver
  would have deployed nothing at all for them.
- Checked it against every commit that has touched the Functions directory.
  Half of them fit in a single batch, the median commit needs 26 of the 91, and
  a quarter still need all of them. On that history the average deploy would
  fall from 21 minutes to about 8.
- Added a check on the one assumption the scoping rests on. Reading the module
  graph only sees the imports that run when the entry point loads, so a require
  written inside a handler would be invisible to it — and the Function needing
  it would be skipped while its dependency changed underneath. The check reads
  every relative require literal out of the source and asserts each one is an
  edge the loaded graph saw. It currently covers 456 edges across 158 files
  with none missing, and it runs on pull requests, not in the deploy window.
  Injecting a deferred require makes it fail, so it is known to work.

**Why:** Deploying took long enough to discourage deploying, and the cost bore
no relation to the size of the change.

**Status:** In progress. The resolver, the graph check and their tests are on
`tp-17-scope-function-deploys` and the whole CI suite passes. Nothing about how
production deploys yet: the Functions workflow only records the scoped set it
would have used, and cannot fail a deploy while doing it.

Worth knowing for anyone reading the shadow output: it is observation, not
verification. A full deploy reports success for every Function and rewrites
every live inventory record whether or not the source changed, so nothing in
the deploy's own output can say which Functions genuinely needed deploying.
What the shadow runs give is the batch counts — real evidence of the saving
before the deploy changes. The correctness question is answered by the require
graph check at pull request time instead.

**Next steps**

- Let the shadow runs gather batch counts on two or three real deploys, then
  switch the batch loop onto the scoped selectors and restate the inventory
  guard as "everything deployed or proven unchanged".
- Six files under the Functions directory are not reachable from the entry
  point, among them three backfill scripts under `lib/scripts/` and
  `src/resources/diagramPolicy.js`. Changing any of them currently forces a
  full deploy, which is safe but wasteful. Worth confirming whether they are
  dead and deleting them, or moving them where the scoping expects scripts.
- Move the preflight checks out of the production deploy window. Ten of the
  last twenty-one deploys failed, mostly on inventory, dependency and dry-run
  steps that are knowable at pull request time but only run after the
  environment gate has been cleared, so each failure costs a full re-dispatch.

---

## 2026-08-28 — Errors showed users raw Dart stack traces (MOB-32/33/34/35)

**What changed**

- Added a shared error presenter. It turns a caught error into a sentence the
  user can act on, and logs the original where a developer will see it. It
  sorts the error into one of a few cases — offline, no permission, ambiguous,
  or unrecognised — and builds the message around a short phrase naming what
  was being attempted, so the user is told which action failed.
- Applied it to all 46 places across the app that were showing the error
  itself: the chat screen (sending a message or file, opening an image or
  file), the timetable, the booking and enrolment flows, and the admin person
  screen.
- The worst of these was the timetable. A tutor or admin opening their
  timetable while offline, or hitting a permissions error, got the raw
  Firestore error where the timetable should have been — on an ordinary screen
  open, on the two most-used screens in the app.
- A send or save that fails with a code meaning "the app stopped waiting" is no
  longer called a failure. The write may well have gone through, so the app no
  longer claims otherwise and no longer colours the notice red.
- In chat that waiting now has an end. A message whose fate is unknown is left
  alone for fifteen seconds; if the server's copy has not arrived by then it is
  marked "Not delivered" with a retry, and the retry re-sends under the same id
  so a message that did get through is not posted twice. The text is kept in
  the saved draft throughout, and only discarded once the message is confirmed
  — so a send that quietly failed can no longer take the message with it.
- Our own errors can now carry their own wording. The two editing-conflict
  errors needed it: they have to tell the user to reload, where the general
  wording would have said "try again" and had them overwrite the very change
  they had collided with.
- Fixed two related leaks found on the way. Fetching an invoice PDF wrapped
  whatever went wrong in a new error carrying the original's text, which is
  what fed the invoice message on the admin person screen. And the tutor
  assignment error carried its cause inside its own text, so a Firebase failure
  nested a whole stack trace within it.
- Wording follows the offline notice the app already shows elsewhere, so the
  same situation does not get two different sentences depending on which check
  happened to catch it.

**Why:** A failed message send put the error and its entire Dart stack trace on
screen — frames from Flutter's platform channels and the Firebase packages,
shown to parents, in release builds. Firebase errors append their stack trace
when converted to text, and the code was pasting that straight into what the
user read. Looking for the same mistake elsewhere found it in 42 more places.

**Status:** Merged to `main` on 28 August via PR #147. Not yet in anyone's
hands: the mobile app ships through a store release, so this reaches families
with the next build. Mobile suite (1159 tests) passed. Automated review on the
PR found two things worth having: that suppressing the message was only half
an answer, since an ambiguous send that never committed had no way to ever
resolve — which is what the fifteen-second window above now fixes — and that a
failed *read* was being described as though it might still be in flight, when
a read that had worked would simply have returned the data. Waiting is only an
open question for something that could have been written.

**Next steps**

- Still wants a look on a device, before the next release rather than before
  the merge, which it did not get. These are 46 messages that only appear when
  something goes wrong, so the suite proves the exception is gone but not that
  every sentence reads well in place. The timetable is where a user is most
  likely to meet one; turning the network off is enough to see it.
- The undelivered-message window is fifteen seconds, chosen because a committed
  write comes back through the thread's snapshot in well under a second. If
  real conditions turn out to be slower, that constant is the thing to revisit
  — too short and a slow success gets accused of failing.

---

## 2026-08-27 — Sent messages appeared twice for a second (MOB-31)

**What changed**

- The app now picks a message's id itself and sends it with the message, so the
  copy it shows immediately and the copy that comes back from the server are
  recognised as one message instead of two.
- The chat screen decides what to show by comparing the two lists on every
  frame, rather than deleting its own copy when the send finishes. It gives the
  same answer however many times the server re-sends the same thread.
- `sendChatMessage` accepts that id and writes the message at it. A send that
  is retried after it already committed now lands on the same document and
  returns quietly, instead of writing a second message and sending a second
  push notification. Builds already on phones don't send an id and still work
  unchanged.
- The chat screen no longer rebuilds its connection to the thread every time
  anything on the screen changes. It was doing so on every keystroke, every
  send, and every background update, and the thread blanked out for a frame
  each time.
- Sent photos are pre-loaded before the server's copy of the message arrives,
  so the photo no longer blinks back to a grey placeholder at the moment the
  send lands.

**Why:** Sending a message showed it twice for about a second before one copy
disappeared. The app added its own copy straight away, but the server's copy
reached the thread as soon as it was saved — while the send call was still
sending push notifications and had not yet returned — so both were on screen
for that whole window.

**Status:** Merged to `main` on 28 August. Mobile suite (1139 tests) and
backend suites (1023 unit, 161 emulator) all passed.

---

## 2026-08-26 — Firestore index deploys blocked by a new Google API field (TP-15)

**What changed**
- Allowed `enhancedTextSearchQueryMode` through the strict key check in
  `scripts/firebase/firestore-index-state.mjs`. Google began returning it on
  the Admin API's database resource partway through 26 August, and the check
  rejects anything it does not recognise, so every index deploy failed at
  "Capture live indexes before deployment".
- The key is allowed **without** asserting a value. It is absent from the
  published v1, v1beta1 and v1beta2 discovery documents and from the REST
  reference, so it is rolling out ahead of its own schema. Pinning a value
  would reintroduce the same breakage the next time Google changed it.
- Added a test for the half that matters: an unrelated new field must still be
  rejected. The tripwire is still armed.

**Why:** The allowlist is deliberate — it fails closed so a person reviews a new
API field before index deploys carry on. It worked as intended; it just needed
the review.

**Status:** Live. Deployed 2026-08-26; the previously failing step passed and
the full index deploy completed green.

Production reports `ENHANCED_QUERY_MODE_ENABLED` on a STANDARD-edition
database. Worth noting the enum prefix is `ENHANCED_QUERY_MODE_`, not the field
name — a guessed constraint would have been wrong, which is the argument for
tolerating rather than pinning. Each deploy re-records the value in its evidence
snapshot, so it can be pinned later if it starts to matter.

**Next steps**
- If the field reaches the published schema and turns out to affect index
  behaviour on STANDARD databases, pin it the way `databaseEdition` is pinned.
  Until then there is nothing to act on.

---

## 2026-08-26 — The Functions deploy counted its batches from a literal

**What changed**
- The production Functions deploy asserted `[[ "${#selectors[@]}" -eq 9 ]]` on
  the number of deployment batches. Functions deploy ten at a time, and the
  inventory held exactly 90, so the literal was right until the 91st was added.
  The count is now derived from the manifest, the way the unit test already
  derived it.
- The check that literal was standing in for — every managed Function selected
  exactly once, none dropped, none invented — is now made directly, by diffing
  the generated selectors against the policy. Unlike a count, that does not go
  stale.
- A test fails if the literal form comes back.
- Corrected the endpoint counts in the deployment doc. They read 87 managed and
  91 live against a real 90 and 94, stale by three Functions. Now 91 and 95,
  with a note that the manifest is the authority, since the sentence has now
  drifted twice.

**Why:** The assertion sits after the environment gate and before the dry run,
so adding the 91st Function failed a production deploy on a number nobody had a
reason to remember. Nothing deployed, which is the right way to fail, but the
window was spent.

**Status:** Live. Merged as part of the RES-23 deployment and exercised by the
Functions deploy that followed — step 8 derived ten batches and passed.

---

## 2026-08-26 — Tutors can revise a generated resource instead of starting again (RES-23)

**What changed**
- Finished resources now offer **Revise**. The tutor writes the change they
  want in plain English — "replace Q3 with a harder one on quadratics", "drop
  the diagram in Q5" — and gets the same document back with only that change
  made. Everything they were happy with is kept.
- Revise is offered from the history row, the generation details panel, and
  the preview window. The preview is the one that matters most: reading the
  document is where a tutor notices what is wrong with it.
- A revision is a new generation, not an edit in place. The original keeps its
  own .docx and stays downloadable, and the revision goes through the queue
  like any other job.
- The model is given the original's reference files as well as the document, so
  an instruction like "take Q3 from the same past paper" has the source to work
  from.
- History now lists one entry per resource rather than one per generation. A
  resource and everything derived from it — revisions, and regenerations from
  edited inputs — collapse into a version stack showing the newest, with the
  earlier ones one click away and labelled by how each was produced.
- Every revision is checked against the document it started from, question by
  question. What changed is recorded on the job, and a revision that moved more
  than one question says so, so a silent rewrite of a question the tutor liked
  does not go unnoticed.
- The "reuse an existing resource" suggestions now offer one version per
  resource, rather than filling up with three near-identical revisions of the
  same worksheet.

**Also fixed:** an admin using **Edit** or **Regenerate** on another tutor's
resource was refused outright whenever that resource had a reference file
attached. Both actions replay the original's files by storage path, and the
server rejected any path outside the caller's own uploads folder — so the
failure only appeared when a file was involved, which is why it went unnoticed.
A replayed generation now names the job it came from, and the server reads the
reference files off that job after checking the caller may use it. The strict
check still applies to files a tutor attaches directly, so nobody can reach
another user's uploads by guessing a path.

**Why:** [RES-23](https://tenacitytutoring.atlassian.net/browse/RES-23). Retry,
Regenerate and Edit all throw away the whole resource and roll the dice again.
When a worksheet came back with one bad question, there was no way to fix that
question without risking everything else.

**Status:** Live. `submitResourceRevision` deployed to `us-central1` and the
portal build serving Revise is live on resources.tenacitytutoring.com, in that
order, so the button never existed without the callable behind it. Backend and
portal test suites pass (1019 and 114).

Deploying it took four dispatches. The first hit a hard-coded batch count in
the Functions workflow, fixed in its own entry; the second was a no-op because the
orchestrator resolves surfaces from the last commit alone and that commit was
the fix; the third hit an npm registry timeout. The fourth, dispatched per
surface rather than through the orchestrator, worked.

**Next steps**
- Watch the first revisions for how often the "changed more than you asked"
  warning fires. It triggers above one changed question, which is a guess at
  where a targeted instruction stops being targeted — the threshold may want
  tuning once there is real usage to look at.

---

## 2026-08-26 — Mobile release 3.0.2 (build 514)

**What changed**
- Bumped the mobile app from `3.0.1+513` to `3.0.2+514` in `apps/mobile/pubspec.yaml`.
  Both platforms read their version from this one line, so nothing else needed editing.
- Built the production iOS archive at `build/ios/archive/Runner.xcarchive`,
  confirmed carrying 3.0.2 / build 514.
- Plain `flutter build ipa` failed at export again, with the same "No signing
  certificate 'iOS Distribution' found" / "No Accounts" seen on the 3.0.1
  release. That entry framed the App Store Connect API key as the fix; it
  isn't — it's a workaround needed only because `xcodebuild` was run
  non-interactively. The distribution certificate and a valid App Store
  provisioning profile both exist and are current to 2027, just not visible
  to a non-interactive process, since Xcode keeps them in the data-protection
  keychain. Exported and uploaded via Xcode Organizer instead, which runs in
  the logged-in GUI session and reaches that keychain directly.

**Why:** Ships the fixes landed since 3.0.1 — the typing indicator sticking
on or never appearing (MOB-27) and the terms-and-conditions screen flashing
past on the way to the dashboard (MOB-29).

**Status:** iOS build 514 uploaded to App Store Connect via Xcode Organizer,
for TestFlight. Android bundle for this release has not been built.

**Next steps**
- Build and upload the Android production bundle for 3.0.2, a few minutes.

---

## 2026-08-26 — Booting the app flashed the terms and conditions screen (MOB-29)

**What changed**

- Opening the app no longer shows the terms and conditions screen on the way
  to the dashboard. Users who had already accepted the current terms were
  being shown the acceptance screen for as long as it took the app to work
  out that they had — usually a moment, sometimes long enough to read.
- The app now shows a plain Tenacity loading screen while it works out where
  to send you, and only ever shows a real screen once it knows which one
  applies.
- Reopening the app when you are already signed in no longer shows the login
  screen first. Restoring a saved session takes a moment, and during that
  moment the app could not tell "still checking" apart from "signed out".
- The rule the app uses to choose between the login screen, the terms gate
  and the dashboard is now a single named decision with its own tests, rather
  than a chain of conditions inside the screen that renders them.
- A failed session restore no longer leaves the app stuck. The error was
  previously uncaught, which left the loading flags set with nothing left to
  finish them.
- The terms document now starts loading from a place that always runs. It was
  being started from a callback that reads a navigator context, which is
  empty on the frame that callback fires; when that happened the terms never
  loaded and the gate had nothing to open on.

**Why:** The screen that asks you to accept the terms was doubling as the
app's loading screen, so every returning user was shown a legal gate they did
not need before landing on their dashboard. Two separate windows produced it:
one while the app read whether this user had accepted, and one after that
answer arrived but before the current terms document had loaded — because
"which version is current?" being unknown reads the same as "you are out of
date" to the comparison the gate makes. Both are cases of acting on a
question that has not been answered yet, which is why the flash came and went
depending on how quick the network was that morning.

**Status:** Merged to `main`. Ships with the next mobile release; no
deployment of its own, as nothing outside the app changed.

**Next steps**

- MOB-30: the acceptance check re-reads `users/{uid}`, which the session
  restore has just read, and that document already carries the acceptance
  fields. Removing the second read would take a round trip out of every cold
  start. Left out of this fix deliberately — it changes where a legal gate gets
  its answer, which warrants its own review rather than riding along with a
  rendering fix.

---

## 2026-08-25 — The typing indicator in messages was stuck on, or missing (MOB-27)

**What changed**

- "… is typing…" now means somebody is actually typing, and clears itself
  about eight seconds after the last keystroke whether or not their phone
  ever says so. Previously it meant "has text in the compose box", and only
  the sender's device could ever turn it off.
- Leaving a chat, backgrounding the app, or closing it now clears the
  indicator for the other person. None of these did before: the chat screen
  had no teardown code at all, so a half-written message left the other
  participant seeing "is typing…" indefinitely.
- The indicator now appears in chats opened from a push notification or from
  a person's profile. It only ever worked in chats opened from the inbox,
  and failed silently everywhere else.
- Restoring a saved draft no longer breaks the indicator for that chat. It
  used to put the screen and the server permanently out of step, after which
  the other person was never told anything about that conversation again.
- Typing while offline no longer leaves the indicator stuck on once the
  connection returns.
- A participant can no longer make somebody else appear to be typing.
- The heartbeat lives in a new field rather than replacing the old flag's
  type. Both app versions read the same chat documents during a rollout, and
  the previous release treats that field as strictly on/off — a timestamp in
  it would have blanked the whole inbox on any phone that had not updated
  yet, not merely broken the indicator. The old flag is still written for one
  release so those phones keep working.

**Why:** The feature was unreliable in both directions — stuck on when it
should have been off, absent when it should have been on — and the two
complaints turned out to have different causes. The underlying design made
stuck state easy to reach: a plain on/off flag can only be cleared by the
device that set it, so every way of leaving a chat without tidying up was a
way to strand it. It is now a timestamp that expires on its own, which makes
the whole class of problem unreachable rather than merely less likely.

**Status:** Merged to `main` in #132 on 2026-08-25; the branch has been
deleted. Not yet released — the rules note below still applies.

**Next steps**

- Verify on two real devices before merging — the automated tests cover the
  timing rules and the screen's teardown, but not a genuine round trip
  through Firestore.
- Deploy the Firestore rules before releasing the app, not after. The new
  field is rejected by the current rules, so a client that ships first cannot
  write a heartbeat at all.
- Once the previous release is out of circulation, delete the legacy
  `typingStatus` field and the writes that feed it. Small, but it will not
  happen on its own — worth its own ticket.
- The tightened Firestore rule is syntax-checked only. The repo has no
  harness for testing rule behaviour, so nothing asserts that a participant
  is actually blocked from writing another participant's key.
- Nothing guards the service's raw write map against a timestamp being put
  back into the legacy field. `ChatService` builds it untyped and talks to
  `FirebaseFirestore.instance` directly, so covering it needs either a
  Firestore fake or making the service injectable.

---

## 2026-08-25 — Notification hardening is fully deployed

**What changed**
- The production Functions deploy for #118, #119, #120 and #121 (the
  notification ledger, dead-device pruning, event layer, and mobile
  unenrol fan-out fix) completed successfully on 2026-08-24.
- The `notifications` composite index — blocked on its first deploy attempt
  because the indexes pipeline had no mechanism to let a genuinely new index
  through, fixed in #123 — deployed to production on 2026-08-25.
- Closed the `notifications` entry in
  `backend/firebase/inventory/pending-index-deployment-exceptions.json` back
  to empty now that the index is confirmed live, matching the pattern #53 set
  for Functions.

**Why:** The three notification PRs merged on 2026-08-23 but the entries
below still read "in progress, not yet merged" — the actual production
deploy had failed once (at Indexes, before #123) and needed a second,
successful dispatch. This entry closes that gap and corrects those statuses.

**Status:** Live. Functions and the new index are both confirmed deployed to
`tenacity-tutoring-b8eb2`.

---

## 2026-08-23 — Notifications can now be sent by naming what happened

**What changed**
- Added a small event layer: code that changes something says *what happened*
  (`student.unenrolled`, `student.enrolled`) and one dispatcher turns that into
  exactly one notification. Until now every notification was inferred by
  watching for database changes, which is why one action could produce twenty
  alerts — a change-watcher cannot tell one person's decision from the twenty
  records it touches.
- Used it for the first real case: admins now get **one deliberate
  notification when a student is unenrolled**. Previously they got that news
  only as a side effect of the bug fixed in the entry above, so removing the
  bug would otherwise have left them with nothing.
- Deleted the last 566 lines of dead notification code — the two abandoned
  files from the original event experiment. Their notification wording was
  kept; their duplicate, uncached copies of shared helpers were not. That
  completes the 2,784 lines removed over these three changes.
- Dispatch happens in the same function that made the change, rather than
  through a Pub/Sub queue as the abandoned experiment did. The queue would have
  meant a new dependency, a topic to create, two more deployed functions and —
  since there is no local emulator for it — a part of the system with no test
  coverage, in exchange for decoupling nothing here needs.

**Why:** Backlog item 20, and the notification gap left by the unenrol fix.

**Status:** Merged and live. 945 unit tests and 156 emulator tests passed
pre-merge; deployed to production Functions on 2026-08-24.

**Next steps**
- **The change-watching alerts have not been switched off yet.** The plan was
  to retire the two attendance and enrolment watchers in this change, but doing
  so turned out to reach further than expected: nothing else reads the
  suppression markers those watchers depend on, so retiring them orphans that
  whole mechanism across five files and invalidates ten existing tests written
  against it. Left running and unchanged rather than half-removed. See backlog
  item 20 for what finishing it involves.

## 2026-08-23 — Unenrolling a student no longer sends admins twenty notifications

**What changed**
- Fully unenrolling a student from the mobile app sent admins one "Student
  Absent" push for every remaining week of every class the student was in —
  around twenty for a single action. Removed the cause: after asking the
  backend to unenrol the student from a class, the app then looped over that
  same class's future sessions and removed the student again itself.
- That second pass was redundant. The backend call it had just awaited already
  clears the student from every future session, and marks each of those writes
  as one bulk change so the admin alert fires once rather than per week. The
  app's own pass carried no such marking, so every write looked like a
  separate absence.

**Why:** This is the same defect as the class-swap storm fixed on 21 August, on
a path that fix could not reach — it lives in the app rather than the backend,
so no server-side change could have covered it. Found while auditing what still
depended on the admin alert before restructuring it.

**Status:** Merged. Reaches users only with the next app release, since mobile
ships by manual build. Full mobile suite passes (1,086 tests), analyzer clean.

**Next steps**
- No automated regression test. `AuthService` builds its own Firestore handle
  as a field rather than receiving one, and the mobile test setup has no
  Firestore fake, so this path cannot be driven from a test without either
  adding a fake dependency or making the service injectable. Worth doing when
  something else touches that service; roughly half a day.
- Admins now get no notification at all when a student is unenrolled, because
  the twenty were accidental and there was never an intentional one. A single
  deliberate alert is part of the event-layer work in backlog item 20.

## 2026-08-23 — Every notification is now recorded, and dead devices are cleaned up

**What changed**
- Added a `notifications` collection in the database. Every push the system
  sends now writes a row saying who it was for, what it said, where tapping it
  should go, and how many of that person's devices actually received it. Until
  now a push was completely untraceable once handed to Google: nothing recorded
  that it was sent, and nothing could show a parent what they were told last
  week.
- Routed all fourteen notification senders through one shared send path, so
  sending and recording cannot drift apart. Previously each one hand-rolled the
  same call and threw the result away.
- **Dead device tokens are now removed.** When Google reports that a device is
  no longer registered — the app was uninstalled, or the token was rotated —
  that device is deleted from the user's record. Before, dead tokens
  accumulated forever, every later notification re-attempted them, and the
  failure counts never returned to zero, which made a real delivery problem
  indistinguishable from years of accumulated litter. Only permanent errors
  prune; a temporary outage leaves devices alone.
- **Finished the error isolation started in August.** The two admin attendance
  triggers already sent each notification inside its own error boundary. Every
  other sender — announcements, chat, feedback, all three invoice paths, the
  daily reminders, waitlist, permanent-spot, and the payment reconciliation
  alert — now does too, so one bad device can no longer fail a whole handler
  and cause a retry that re-sends what already went out.
- Records survive retries. Each row's identity is derived from the action that
  caused it, so a platform retry updates its own row rather than adding a
  duplicate — including the case where one action legitimately sends several
  different notifications to the same person.
- Rules let a recipient read their own notifications and mark them read, and
  let admins read all. No client can create, delete, or rewrite one; the
  record is what the server actually sent. Added the one database index an
  inbox will need, and a six-month expiry field on every row so retention can
  be switched on later without a backfill.

**Why:** Backlog items 20 and 21. Two related gaps: notifications were
fire-and-forget with no record, and the error-isolation work done for the
August fan-out fix only covered two of the fourteen senders. Both needed
touching every sender, so they were done together. This is also the groundwork
for a notifications inbox in the app and portals.

**Status:** Merged and live. Deployed to production Functions on 2026-08-24;
the `notifications` composite index (blocked by the indexes-pipeline gap
fixed in #123) deployed to production on 2026-08-25. No user-visible change
yet; nothing reads the new collection. 937 unit tests and 156 emulator tests
pass (up from 921 and 151), 31 rules tests pass.

**Next steps**
- Apply the Firestore TTL policy on `notifications.expiresAt`. It is a console
  or `gcloud` operation the deploy pipeline only compares against, so it has
  to be done out of band and recorded in `docs/operations`. Minutes.
- Six of the eight notification domains still infer intent from a database
  diff rather than being told what happened; backlog item 20 covers moving
  attendance and enrolment across first.

---

## 2026-08-22 — Deleted the dead duplicate notification code

**What changed**
- Deleted six unreachable notification files from the Cloud Functions package
  (2,218 lines): the five pre-split superset modules left behind by an earlier
  refactor, plus `lib/notifications.js` — 1,114 lines that nothing has loaded
  since the split, because the entry point requires the `notifications/`
  directory and Node resolves that to the directory, never to the sibling file.
- Between them they redefined eleven currently deployed triggers under the same
  export names as the live versions. Nothing imported them, so they were inert
  — but a single added line in the barrel file would have silently replaced
  live notification handlers with stale copies.
- Deleted the 36 remaining `.js.map` files and the now-dangling
  `//# sourceMappingURL=` comment at the foot of each source file. These were
  left over from a TypeScript build that no longer exists; they pointed at
  `.ts` files that are not in the repository and had not been regenerated
  since the Phase 2 import. The same cleanup was already done for
  `stripe_webhooks.js.map` when that module was retired.
- Corrected three documentation pointers that named the dead
  `invoice_notifications.js` instead of the live `invoices.js` — two in the
  mobile V3 redesign roadmap, one in a Dart source comment. The roadmap entry
  records a product constraint about how the next reminder date is derived, so
  anyone following it would have read the wrong file.

**Why:** The duplicate tree was a standing hazard rather than a live bug, and
it made the notification layer roughly twice as large as it actually is when
read cold. Clearing it first means the event-driven work that follows starts
from a package where every file on disk is a file that runs.

**Status:** In progress — branch `chore/remove-dead-notification-code`, not yet
merged. Pure deletion, no behaviour change: the Functions entry point exports
the same 92 names before and after, the inventory check still reports 89
managed endpoints, and the full suites pass (921 unit, 151 emulator).

**Next steps**
- Two follow-ups from the same audit, in order: a durable `notifications`
  record plus the per-recipient hardening the August fan-out fix did not cover,
  then moving attendance and enrolment notifications onto explicit business
  events. Both are tracked in Open items / backlog.

---

## 2026-08-21 — Stopped a class swap firing twenty admin notifications

**What changed**
- Moving a student to a different class permanently sent admins roughly twenty
  push notifications instead of one. The swap writes to every remaining week's
  attendance record, and each of those writes independently triggered the
  admin notification handler. The existing suppression marker was extended with
  a `bulk_attendance_sync` type so a loop that touches many weeks for one human
  action declares itself and no longer re-triggers per week.
- Covered every path with the same shape, not just the swap: permanent
  enrol and unenrol, waitlist promotion, enrolment acceptance, student
  deletion, and the admin portal's roster overwrite.
- Hardened the two admin notification handlers. Admin device tokens are now
  fetched once and cached briefly, with concurrent lookups sharing a single
  query rather than each re-reading every admin's tokens. Each notification is
  sent inside its own error boundary, so one bad device token can no longer
  fail the whole handler — which previously caused the platform to retry it and
  re-send every notification that had already gone out.
- Added regression coverage asserting exactly one notification per logical
  action, and that an ordinary single change still notifies.

**Why:** [PR #111](https://github.com/tsowmi03/tenacity-platform/pull/111). A
routine admin action buried admins in duplicate alerts, which trains people to
ignore notifications generally.

**Status:** Merged and deployed. Recorded here after the fact — the work
merged on 21 August without a log entry, and was visible only inside the
backlog items it generated.

---

## 2026-08-20 — Chat messages could revert to the compose box or send twice (MOB-21)

**What changed**
- Backend: `sendChatMessage` (Cloud Function) commits the message in a
  Firestore transaction, then calls `sendChatMessageNotification` to push FCM
  alerts. That notification step has two Firestore reads (the sender's
  display name, recipient token lookup) that weren't wrapped in try/catch,
  and nothing in `sendChatMessage` caught around the call either — so a
  transient read failure there threw the whole callable back to the client as
  a failure, even though the message had already been durably written.
  Wrapped the notification call in its own catch so a failure there can never
  surface as a send failure.
- Client (Flutter): the send button had no `_isSending`-based disabled state
  (unlike the neighbouring "+" attachment button), and `_sendMessages()`
  didn't set `_isSending = true` until after an `await` on the connectivity
  check — a real async gap a double-tap could land in. Moved the flag-set
  ahead of that await and disabled the button while a send is in flight.
- Added a widget test that double-taps send while a message is in flight and
  asserts only one `sendMessage` call goes out; confirmed it fails against
  the pre-fix code.

**Why:** [MOB-21](https://tenacitytutoring.atlassian.net/browse/MOB-21) — a
tutor reported a message flashing onto the screen then reverting back into
the compose box unsent, and occasional double-sends. Both symptoms traced to
one root cause on the client (any exception is treated as "unsent, restore
the text") meeting a backend path that could throw *after* the message was
already saved.

**Status:** Merged via [PR #109](https://github.com/tsowmi03/tenacity-platform/pull/109).
Not yet deployed to production.

## 2026-08-20 — Booklets dropped multiple-choice options and collapsed dot points (RES-16)

**What changed**
- Maths multiple-choice was structurally impossible outside diagnostic tests.
  When [AWP-15](#2026-08-15--maths-resources-are-now-generated-against-a-fixed-schema-too)
  constrained resource generation to a JSON schema, `type`/`options` were only
  added to `diagnosticTestSchema()`; the shared `questionSchema()` used by
  worksheet, practice-paper, mixed-review, and topic-booklet questions had
  neither field, so the model could never emit MC options for those types.
  Added the same fields to `questionSchema()` and `questionPartSchemaFor()`
  (and mirrored them into the prompt text), reusing the existing
  `diagnosticTypeEnum` logic as a shared `questionTypeEnum()`.
- That alone wasn't enough for worksheets specifically: `builder/worksheet.js`
  had its own copy of `renderQuestion()` that predated the shared one in
  `builder/common.js` and never called `multipleChoiceOptions()` at all, so
  even a question that did carry `options` would render with no lettered
  choices. Deleted the duplicate and pointed worksheet builds at the shared
  `renderQuestion`.
- English dot points were a separate rendering bug, not a schema gap. A
  question stem or annotation-task instruction is one string field; when the
  model wrote an intro line followed by `- point one\n- point two`,
  `renderStemBlocks()` always ran the *entire* first text block through
  `makeQuestionParagraph()`, which joins on newlines and never checks for
  list markers — so the dot points rendered as one run-on line with literal
  dashes instead of bullets. `annotationTask.js` had the same problem in a
  more direct form, calling `makeQuestionParagraph()` on the raw instruction
  text with no list-aware path at all. Added `renderLeadParagraph()` (shared
  from `builder/common.js`) that keeps the first line on the numbered/labelled
  paragraph but runs every line after it through the same `parseListMarker`
  check `makeParagraphs()` already uses, and pointed both call sites at it.
- A third occurrence of the same defect turned up while running mock JSON
  through the worksheet builder to inspect the fix directly: every
  answers/marking-guide table (`makeAnswerTable`, `makeMarkingGuide`,
  `makeQuestionMarkingGuide`, and anything else going through the shared
  `makeTable()`) split a cell's text on newlines correctly but rendered each
  line with a plain `paragraph()`, so a marking guide's `suggestedResponse`
  with embedded dot points kept its literal `- ` markers instead of becoming
  bullets. `makeTable()`'s cell-building loop now checks `parseListMarker()`
  per line the same way `makeParagraphs()` does.
- Added a schema-level test asserting non-diagnostic question types accept
  `options` the same way diagnostic tests do, a worksheet DOCX render test
  asserting MC options actually appear as `A. / B.` lines, and an English
  formatting render test asserting embedded dot points in a stem, task
  instruction, and marking-guide table cell all render as bullets rather than
  a literal dashed run-on line.

**Why:** [RES-16](https://tenacitytutoring.atlassian.net/browse/RES-16) —
English resources don't handle dot points well, maths resources don't handle
multiple choice.

**Status:** Live. Merged via [PR #105](https://github.com/tsowmi03/tenacity-platform/pull/105)
and deployed to production Functions (`58060889f253a5270ef6f16eb5b90ebc461e2520`).

## 2026-08-20 — Portal Hosting smoke test had no room for propagation lag

**What changed**
- The production deploy of [PR #101](https://github.com/tsowmi03/tenacity-platform/pull/101)
  (blocks + inline preview editing) shipped Functions cleanly but failed on
  Admin Hosting: `firebase hosting:channel:deploy` returned success, and the
  very next `curl --fail` against that channel's preview URL got a 404 on one
  of the three smoke paths. Re-running the same request by hand moments later
  returned 200 on all three — the channel's edge network had not finished
  propagating yet, and the smoke test made exactly one attempt with no room
  for that.
- Because the smoke test runs before promotion, this failed closed: the job
  stopped there and production Admin Hosting was never touched, still serving
  the pre-merge build. No live impact, just a deploy that did not finish.
- Both smoke-test steps in `firebase-hosting-production.yml` — the preview
  channel check before promotion and the live-origin check after it — now
  retry up to five times, five seconds apart, before failing the job. The
  live check gets the same treatment on the theory that the custom domain's
  own DNS/CDN layer can lag the same way.
- Deployed the pending Admin Hosting surface on its own once this landed,
  targeting the original `bce1c2e` commit directly via
  `firebase-hosting-production.yml`'s standalone dispatch, rather than
  re-running the orchestrator (which would have redeployed Functions
  unnecessarily).

**Why:** A transient one-shot smoke test turns an infra hiccup into a failed
production deploy that then needs a human to notice, diagnose and re-dispatch
by hand — exactly what happened here.

**Status:** Merged. Not fixed elsewhere: `firebase-hosting-rollback-production.yml`
and `vercel-production.yml` have the same unguarded `curl --fail` shape and
were left alone, out of scope for this incident.

## 2026-08-20 — Every toast on the weekly update page was throwing instead of showing

**What changed**
- `WeeklyUpdateComposePage` called `toast.push(tone, title, message)` at every
  save, send, test-send and delete. `useToast()` has never exposed a `push`
  method — only `success` / `error` / `warn` / `info` / `persistent` — so each
  of those calls threw `toast.push is not a function` instead of notifying
  anything. Saving, sending a test, sending for real and deleting a draft have
  had no success or failure toast since the page shipped in
  [PR #61](https://github.com/tsowmi03/tenacity-platform/pull/61).
- Fixed by calling the right method on each path, including the one call that
  picked its tone at runtime (test-send reports success or a warning depending
  on the result).
- Added tests against the real `ToastProvider` — not a mock — for save, a
  failed save, test-send and delete, specifically so a regression throws again
  rather than passing silently.

**Why:** Found because CI failed on unrelated work: two new tests for
[inline preview editing](#2026-08-20--the-weekly-update-is-edited-in-its-own-preview)
clicked Save draft and triggered `handleSave`, which is when this first threw
inside a test. Nothing before that had exercised save, send or delete against
the real provider — the existing tests either mocked the API layer without
asserting a toast, or never reached these handlers at all.

**Status:** Merged. No user-facing behaviour changed apart from the toasts now
appearing; the underlying save/send/delete calls were already succeeding, they
just never confirmed or explained failure.

## 2026-08-20 — The weekly update is edited in its own preview

**What changed**
- Copy in the weekly-update preview is now editable where it sits. Click a
  paragraph, heading, button label, link label or signature and type; the edit
  lands in the same draft state the fields below write to, so the field updates
  as you type and Save sends what you are looking at.
- No second renderer was added, which was the thing worth avoiding. The renderer
  tags editable regions with `data-tw-block` / `data-tw-field` / `data-tw-kind`
  under an `annotate` flag that only the preview callable passes, and the
  composer reaches into the frame and makes those regions editable. The preview
  and the send are the same render differing by attributes only — asserted by
  stripping the attributes and comparing the two renders string-for-string, and
  by asserting a real send carries no `data-tw-` at all.
- The frame gained `sandbox="allow-same-origin"`, which is what lets the portal
  reach in. `allow-scripts` stays off, so nothing inside the frame can act on
  the relaxed origin; forms, popups and top-level navigation stay off too.
- Typing deliberately does not re-render. The browser is already showing the new
  text, so a round-trip would only throw the caret away. Structural changes —
  add, reorder, remove — still go through the block list and a refresh.
- Reading an edit back out is `richTextFromDom`, the inverse of the renderer's
  rich-text layer. It is pinned to the renderer by a fixture file both test
  suites read from opposite directions: the Functions suite asserts source
  renders to that HTML, the portal suite asserts that HTML reads back as that
  source. Changing one side alone fails in the other.
- Paste is forced to plain text and drops are refused, because most pasted markup
  has no representation in the stored model — it would be dropped on the next
  read, so the paste would appear to work and then undo itself. Where a browser
  nests marks (bolding a selection that already holds a link), the outermost one
  wins; `[**x**](url)` would otherwise read back as a link labelled `**x**`.
- Announcement title and body render in the preview but are owned by the
  announcement, so they are marked borrowed rather than made editable, and say
  why on hover instead of accepting an edit that would vanish.
- Two things surfaced while wiring this up. The banner headline was editable in
  the preview but `masthead.title` was not in the save whitelist, so the edit
  would have been dropped at the last step with nothing on screen to say so; it
  is now stored, and the composer gained a Banner headline field so an override
  can be cleared to follow the subject again. Separately, the email leaves out a
  block with nothing in it, so a block could sit in the list and be absent from
  the preview — the preview now names which ones and why.

**Why:** The preview was the one place showing the email as parents get it, and
the only place you could not change it. Every edit meant finding the matching
field in a list below and holding the mapping in your head.

**Status:** Merged. 901 Functions tests and 249 portal tests pass, including the
round-trip fixtures, the annotation contract, the mapping from an edited region
to a draft field, and an inline edit reaching the save payload as Markdown.

**Not verified in a browser yet:** jsdom does not parse `srcdoc` — it hands back
an empty document — so the tests write the markup into the frame and dispatch the
load event themselves. Everything either side of that is real, but the browser
behaviour this depends on is not covered: that `contentEditable` works inside a
frame sandboxed with `allow-same-origin` and no `allow-scripts`, and that
listeners attached from the parent document fire for edits inside it. Worth ten
minutes in Chrome and Safari before this is relied on. The production build was
not run to completion either, for the same `vite-plugin-pwa` service-worker
reason as the previous entry; the app bundle itself builds.

## 2026-08-20 — The weekly parent email is built from blocks

**What changed**
- The draft's three fixed slots (`intro`, `announcementIds`, `sections`, always
  rendered in that order) are replaced by an ordered `blocks` array. Nine block
  types: text in three styles, announcement, heading, callout in three tones,
  button, link list, signature, divider and spacer. Each block can be moved,
  duplicated or removed, so a note can now sit after an announcement.
- Bodies take a Markdown subset — `**bold**`, `*italic*`, `[label](url)` and
  `- bullets`. Until now a weekly email could not contain a clickable link at
  all, which is a strange gap in a parent comms channel.
- The copy that was hardcoded in the renderer is now editable: the masthead
  label, both group headings, and the whole closing panel including an optional
  button. Clearing every closing-panel field drops the panel.
- Added a real preview-text field. It used to be derived from the first thing
  with copy in it, and it is the highest-leverage line in the inbox.
- Bodies are stored as the Markdown source, not a parsed tree: a bullet list is
  an array of items each holding an array of spans, and Firestore rejects nested
  arrays. Parsing happens at render time, which is also why plain text — every
  existing draft and every announcement body — renders unchanged.
- URLs are restricted to `http`, `https` and `mailto` in the composer and again
  in the renderer. A rejected URL renders unlinked rather than vanishing, so the
  mistake shows up in the preview, and the send is blocked with a message naming
  the block.
- Pre-block drafts convert to blocks on read, not by a backfill, and a test
  asserts the converted blocks render byte-identically to the old layout — an
  update that has already been sent has to read back as the email that went out.
  Saving is what writes `blocks` and retires `intro` and `sections`;
  `announcementIds` stays as a derived mirror because the reporting views and
  digest helpers key off it.

**Why:** The email was customisable only in the sense that you could type into
three boxes. Order was fixed, half the wording was in code, and there was no way
to add a link, a button or anything that was not an announcement.

**Two behaviour changes on existing content:** an announcement body with lines
starting `- ` now renders as a real bullet list instead of literal hyphens, and
the plain-text part of a converted draft gains the "In this week's update"
heading line the HTML always had.

**Status:** Merged. 885 Functions tests and 210 portal tests pass, including new
coverage for the rich-text parser, every block renderer, the legacy parity, URL
rejection and the composer's reorder/add/remove. No Firestore rules change was
needed — `parentEmailBlasts` is admin-only with no field whitelist. The
production build was not run: it fails in the `vite-plugin-pwa` service-worker
step under a sandboxed shell, unrelated to this work.

**Next steps:** Editing directly in the preview. That needs the renderer
extracted into a module both the Vite app and the Functions runtime import, so
the browser can render as you type, plus a fixture test asserting the client and
server renders are identical so they cannot drift. The block model, rich-text
layer and URL validation are already shared-ready.

## 2026-08-19 — Admin portal installs as a mobile web app

**What changed**
- The admin portal can now be added to a phone's home screen and launches
  full-screen with its own icon, no browser chrome. Added a web manifest, a
  service worker (via `vite-plugin-pwa`), the icon set generated from the
  existing favicon, and the iOS/Android meta tags.
- The service worker asks before updating rather than reloading on its own. A
  deploy that landed mid-form would otherwise have discarded a half-written
  invoice, so a waiting update now surfaces as a toast with a Reload action.
- Added a bottom tab bar on phone-sized screens — Dashboard, Enrolments,
  People, Classes, and a More button that opens the existing navigation
  drawer. The topbar hamburger was removed; More replaces it. The bar is a
  grid row rather than a floating element, so page content ends above it
  instead of scrolling underneath.
- Data tables now render as cards below 760px instead of scrolling sideways.
  This is one change in the shared `Table` component, so all 14 live list
  screens get it. Columns can be annotated `mobile: "title" | "subtitle" |
  "meta" | "hide"`; unannotated tables fall back to sensible defaults, and
  sorting becomes a select above the list.
- Form controls are 44px tall and 16px on mobile. The 16px matters: below it,
  iOS Safari zooms the whole page every time a field is focused.
- Collapsed the page-specific grids that never got a mobile breakpoint, and
  fixed a pre-existing bug where tables in a `.card-body.flush` overhung their
  card border by 16px each side.
- Added `Cache-Control: no-cache` for `/sw.js` and `/manifest.webmanifest` in
  `firebase.json`. Firebase's default hour-long cache on a service worker is
  the classic way to strand users on a stale build.

**Why:** The portal was usable from a phone only in the sense that it loaded.
Every list screen scrolled sideways, every tap on a text field zoomed the page,
and navigation meant reaching for a hamburger in the top corner.

**Status:** In progress — branch `feat/admin-portal-mobile-pwa`, not yet
merged. Full vitest suite passes (178 tests, 10 of them new coverage for the
card rendering) and the production build emits the manifest, service worker
and icons. Verified in the browser at 320px and 375px: no horizontal scroll,
cards render, the tab bar clears the content, the drawer opens from More, and
`/terms.html` and `/reset_password.html` still serve their own pages through
an active service worker — including the password-reset link with its query
string, which the deploy smoke test does not cover.

**Next steps**
- Verify on a real iPhone via `firebase hosting:channel:deploy mobile-preview
  --only admin-portal`. Installability, the status bar under the notch, the
  home-indicator gap and iOS focus-zoom can only be confirmed on device, and
  service workers need real HTTPS. ~30 minutes.

---

## 2026-08-19 — Notified absences now reach the tutor and admin screens

**What changed**

- When a parent notified an absence, the child was removed from that week's
  bookings but every tutor and admin screen added them straight back. One
  shared helper decided who was expected at a session, and it merged the
  permanent class list over the week's bookings, so removals had no effect.
  It now uses the week's bookings when they exist, falling back to the
  permanent list only for a week that has not been generated yet.
- This fixes seven screens at once, not just the roll the bug was reported
  against: the tutor's class list count and roll pill, the admin's class list
  and dashboard counts, and the roll screen itself for both roles.
- Two knock-on effects went with it. A session could never count as fully
  marked, because the absent child could not be marked, so it sat in "needs
  action" forever — and the tutor's "feedback due" prompt, which only appears
  once a roll is complete, never appeared at all for that class.
- The admin's class list also read a class as FULL when an absence had freed
  a seat, while the parent's own booking screen correctly offered it.
- The admin "Edit students" sheet now labels a permanently enrolled child who
  is not booked this week as "Permanent · Not this week", rather than showing
  them identically to everyone attending.

**Why:** MOB-23. A parent was told their absence had been recorded, the lesson
token was awarded, and then the tutor's roll still listed the child as though
nothing had happened.

**Status:** In progress — implemented on `MOB-23-absence-roster`, full mobile
suite green (1084 tests), not yet reviewed or merged.

**Next steps**

- Two pre-existing backend problems found while tracing this, each worth its
  own ticket: the class-update propagation path overwrites a week's bookings
  with the permanent list, wiping recorded absences and one-off visitors; and
  the admin portal's Edit-class screen can leave the two lists diverged on
  purpose via its propagation toggle.

---

## 2026-08-18 — Mobile release 3.0.1 (build 513)

**What changed**
- Bumped the mobile app from `3.0.0+512` to `3.0.1+513` in `apps/mobile/pubspec.yaml`.
  Both platforms read their version from this one line, so nothing else needed editing.
- Built the production Android release bundle
  (`build/app/outputs/bundle/prodRelease/app-prod-release.aab`, 60MB).
- Built the production iOS archive at `build/ios/archive/Runner.xcarchive`,
  confirmed carrying 3.0.1 / build 513.
- Exported and uploaded the iOS build to App Store Connect. Plain
  `flutter build ipa` failed at export ("No signing certificate 'iOS
  Distribution' found", "No Accounts") because the distribution signing
  assets are Xcode-managed and live in the data-protection keychain, which a
  non-interactive `xcodebuild` can't reach — the certificate and provisioning
  profile are otherwise fine. Worked around it with an App Store Connect API
  key (`~/.appstoreconnect/private_keys/`) and
  `xcodebuild -exportArchive -allowProvisioningUpdates
  -authenticationKeyPath/-authenticationKeyID/-authenticationKeyIssuerID`,
  with `destination: upload` in the export options plist so export and
  upload happen in one step. (Correction, 2026-08-26: on the 3.0.2 release
  this was mistaken for evidence the certificate itself was missing — it
  wasn't. Xcode Organizer, run interactively, reaches the same keychain
  without needing the API key at all; see that entry.)

**Why:** Ships the work landed since 3.0.0 — tutors correcting sent feedback
(MOB-19), the chat controller surviving auth notifications (MOB-20), tutors
editing a past resource before regenerating it (AWP-18), and the resource
history heading fix.

**Status:** iOS build 513 uploaded to App Store Connect and processing.
Android bundle is built but **not yet uploaded** to Play Console. Apple also
warned on upload that this app's `MinimumOSVersion` (12.0) needs to reach iOS
13.0 later this year and iOS 15.0 by Spring 2027, or future uploads will be
rejected — not blocking yet, but worth scheduling.

**Next steps**
- Upload `build/app/outputs/bundle/prodRelease/app-prod-release.aab` to Play
  Console (production or a testing track), a few minutes.
- Raise `IPHONEOS_DEPLOYMENT_TARGET` before the iOS 13.0 cutoff later this
  year.

---

## 2026-08-18 — Resource history rows no longer squash the heading

**What changed**
- History and live-queue rows in the resource generator are now stacked: the
  student name and resource type get the full width of the row, the status
  badge sits at the top right, and the actions moved to their own line
  underneath.
- Trimmed the visible action set. **Details** and the primary action (.docx,
  Retry, or Stop) keep their labels; Preview, Edit, Regenerate, and Delete are
  now icon buttons with tooltips. All four are still available with full labels
  from the generation details panel.
- Dropped the old rule that only stacked these rows below a 760px window. It
  never fired in practice, because the queue sits in a column that is narrow
  long before the browser window is.

**Why:** A ready history row carried a badge plus six buttons, and the action
cluster was not allowed to shrink — so the text absorbed all of the lost width
and student names wrapped one word per line.

**Status:** In progress. On `fix/resource-history-row-layout`, not yet merged.
All 90 resource-portal tests pass unchanged, since the icon buttons kept the
same accessible names as the labelled ones they replaced.

---

## 2026-08-18 — Tutors can edit a past resource before generating it again

**What changed**
- Resource history rows now offer **Edit** alongside Retry and Regenerate. It
  loads that resource's inputs back into the builder — student, year, subject,
  resource type, answer mode, marks setting, prompt, and the reference files
  it was generated from — so anything can be changed before submitting.
- The same action is available from the generation details panel, which closes
  as the draft is loaded.
- The builder says where a loaded draft came from and offers "Start fresh" to
  drop it. Submitting creates a new generation; the original resource is never
  touched, and jobs already staged are left alone.
- Reference files carry over by their existing storage location, so editing a
  resource does not mean re-uploading its source material.
- The student field now shows the name recorded on the job when that student is
  no longer on the tutor's roster, instead of appearing blank.
- Editing is limited to the tutor who created the resource, or an admin — the
  same rule that already governs Retry and Regenerate.

**Why:** AWP-18. History only offered Retry (re-run the same job as-is) and
Regenerate (a new run with identical inputs). When a resource came back wrong
because the prompt or the answer mode was wrong, there was no way to correct it
short of rebuilding the whole request by hand.

**Status:** Merged and deployed to production.

---

## 2026-08-18 — Tutors can correct feedback after sending it

**What changed**
- Feedback on the roll stays editable after it has been saved. Until now the
  box turned into read-only text the moment the note went to the family, so a
  typo or a wrong name was permanent.
- The progress marker is editable for the same reason: a mis-tapped pill was
  just as stuck as a typo, and both are entered in the same breath.
- A correction updates the note the family already has rather than sending a
  second one. They keep one note per lesson, in its original place in the
  history, and get no second alert about a fixed typo.
- Families are told when a note has been changed. Their copy now reads
  `Edited · Yesterday` instead of silently showing different words to someone
  who had already read it.
- Feedback that has been sent cannot be emptied. Clearing the box and saving is
  refused with an explanation, rather than quietly keeping the old text and
  leaving the tutor thinking they had deleted something.
- Marking a student away no longer wipes a note the family already has. It
  still discards an unsent draft, which is what that behaviour was for.
- Fixed a pre-existing font error on the same screen, found while testing this.
  An empty feedback box asked for an upright serif the app does not carry — only
  the italic one is bundled, and runtime downloading is off — so marking a
  student present logged a font failure and dropped the box to the default
  typeface. The box now uses the italic serif that feedback is shown in
  everywhere else. It styles typed text only, so nothing looks different.

**Why:** MOB-19. Tutors write feedback in the minutes after a lesson and had no
way to fix anything afterwards — the only options were to leave the mistake or
ask an admin to go into the database.

**Status:** In progress on `feat/mob-19-edit-feedback-after-saving`, not merged.
1077 mobile tests pass (up from 1063), the analyzer is clean and the formatter
finds nothing. Not yet checked on a device against real data.

**Next steps**
- Try it on the phone before merging: edit a note on a real session, confirm the
  family's copy changes in place, shows `Edited`, and that no push arrives.
  Half an hour.

---

## 2026-08-18 — Messages vanished after leaving the inbox and coming back

**What changed**
- The chat controller is now kept for as long as the user is signed in, rather
  than being rebuilt from scratch every time the auth controller announced a
  change. Rebuilding it threw away the loaded conversations and the Firestore
  subscription, so an inbox that was already on screen came back empty.
- The controller is only reset when the signed-in user actually changes.
  Signing out now also stops it listening, which it never used to do.
- Loading the chat list no longer leaves the previous listener attached. Every
  reload used to add another one for the lifetime of the app.
- A failure on the chat stream is now handled: the inbox stops loading and says
  so, instead of the error escaping and the list spinning indefinitely.
- Regression tests cover the reported path — inbox loaded, something unrelated
  updates the signed-in user, conversations still there — plus the listener and
  sign-out behaviour.

**Why:** MOB-20. Anything that touched the user record while the app was open —
opening an announcement marks it read, and a token refresh rewrites the user —
emptied the inbox. It looked like a navigation bug because the tab shell keeps
visited screens alive (see the 2026-08-04 entry below), so the inbox never
reloaded itself on the way back and had nothing left to show.

**Status:** Merged. Ships with the next mobile release.

---

## 2026-08-17 — What the admin console calls "needs action"

**What changed**
- One-off bookings moved out of `NEEDS ACTION` into their own `FOR INFORMATION`
  section. They used to sit under the action heading carrying the subtitle
  `Already booked · no action needed`, directly under a metric reading
  `0 need action` — three things on one screen disagreeing about whether there
  was anything to do.
- The `need action` number and the list beneath it are now the same thing by
  construction: the count is non-zero exactly when the section has rows.
- The one-off row opens a list of who booked, into which class, and when. It
  used to drop the admin on the timetable to work that out for themselves.
  Repeat bookings by the same student are listed separately, on purpose.
- A finished session with no roll is still shown in red, but a class that has
  not started yet is not. At 1pm the console was painting four classes due at
  4, 5, 6 and 7pm as failures.
- `Open` on an outstanding roll now takes the admin to that day of the
  timetable, rather than switching to the Classes tab on whichever day it
  happened to be showing. Tapping a session row opens that session's roll
  screen directly.
- A failed invoice or attendance read now says so and offers a retry, instead
  of being swallowed and rendering as `0 need action`.

**Why:** Reviewing a live admin screen, the header said nothing needed doing
while the section below it listed an item, and that item's own subtitle said no
action was needed. Pulling that thread found the rest: rules that disagreed with
the colours drawn from them, rows that pointed nowhere in particular, and reads
whose failure was indistinguishable from good news.

Outstanding rolls stay scoped to the displayed week. An unmarked roll from a
previous week is still not chased, which is a deliberate choice rather than an
oversight — chasing them meant reading every session of the term to date on
each dashboard load.

Two follow-on gaps surfaced by an automated PR review before merge, both in the
same "don't claim success we don't have" vein as the read-failure fix above:
`loadActiveTerm`/`loadAllClasses` now report success or failure like
`loadAttendanceForWeek` already did, so a failed term lookup is no longer
indistinguishable from a genuinely termless period; and a superseded
attendance load (two refreshes racing) now defers to whatever the request
that replaced it actually reported, instead of unconditionally claiming
success for data it never saw.

**Status:** Merged to `main` via [#85](https://github.com/tsowmi03/tenacity-platform/pull/85)
(MOB-17). Full mobile suite passes (1048 tests). Not yet checked on a device
as a real admin.

**Next steps**
- Visual acceptance on device, as with the other V3 admin screens.

---

## 2026-08-17 — Admin timetable gained a week view and its class lists

**What changed**
- The admin timetable header now carries the same week pager and Monday-to-
  Sunday day strip that parents and tutors already had. It names the week —
  `Week 1 · 13 – 19 Jul` — which it never did before, and marks the days that
  have classes so the shape of the week is visible without paging through it.
- The arrows now move a week at a time rather than a day. The day is chosen
  from the strip instead.
- A class row can be opened to list the students in it, without leaving the
  timetable. Standing students come first, then anyone visiting that week, each
  alphabetical — the same order the enrolments editor uses.
- Tapping the row itself still opens the class options it always did. Looking
  at who is in a class and changing it are separate taps.
- Each student is listed with their year and subject, not just their name. The
  same detail was added to the enrolments editor and to the picker used to add
  a student to a class — that picker previously showed a bare `9` for a Year 9
  student and named no subject at all.

**Why:** Seeing who was in a class meant tapping the row, choosing Enrolments,
and waiting for a fetch per student — a long way round for a question an admin
asks constantly. The week number was not shown anywhere on the screen, and
paging a day at a time made it slow to look across a week. Names on their own
also do not answer much in the `Years 5–10` classes, which are most of them: one
room holds six year groups doing either maths or english.

**Status:** Merged to `main`. Full mobile suite passes (1026 tests). Not yet
checked on a device as a real admin.

**Next steps**
- Visual acceptance on device, as with the other V3 admin screens.

---

## 2026-08-17 — Loading screens now show the shape of what is coming

**What changed**
- Ten screens showed a spinner in the middle of an otherwise blank screen while
  their first load ran: all three dashboards, the home shell, the timetable
  (both the main view and the one-off browse), admin billing, announcement
  detail, and a chat thread. Each now draws the outline of the screen it is
  about to become — the navy header, the tiles, the rows — in flat grey
  placeholder blocks.
- The placeholders reuse the existing skeleton block that the invoices and
  messages screens already use, so the whole app now loads the same way.
- Added a set of shared skeleton layouts, one per screen shape: dashboard,
  timetable, billing, list, article and message thread. A screen picks the one
  matching its shape rather than describing its placeholders inline.
- Placeholders on the navy header needed their own colour — the existing one is
  a pale grey meant for the white sheet and read as a dark smudge up there.

**Why:** A centred spinner tells you something is happening but not what, and
the entire layout jumps into place when the data lands. Drawing the shape up
front means the screen only fills in, it does not rearrange.

**Status:** Merged to `main`. Spinners inside buttons — save, pay, sign out,
send — are unchanged; they mark an action in flight, not a screen loading.

**Next steps**
- The admin person screen dims itself behind a spinner while a save or delete
  runs. That is an action overlay rather than a loading state, so it was left
  alone, but it is the last centred spinner of its kind.

---

## 2026-08-16 — The messages screen no longer calls everyone "Unknown"

**What changed**
- Opening Messages briefly showed every conversation as "Unknown" before the
  real names arrived. A chat record stores participant ids, not names, so each
  name is a separate lookup — and until it came back the screen filled in
  "Unknown" as a placeholder. The inbox now shows a skeleton outline of the
  conversation rows while those lookups run, and only draws a row once it
  knows who it belongs to.
- "Unknown User" is still shown, but now only when it is true: the lookup
  failed, came back empty, or the conversation genuinely has no other
  participant. A failed lookup is also logged rather than silently swallowed.
- The unread count in the header is now read straight from the chat records.
  It was previously derived from the rendered rows, which meant it dropped to
  zero while names were loading, and searching the inbox appeared to clear
  unread messages.
- Name lookups are no longer fired twice for the same conversation, and names
  belonging to conversations that have since been deleted are discarded rather
  than written back to a screen that no longer lists them.

**Why:** Parents opening Messages saw a screen that looked like it had lost
track of who they were talking to. The names were only ever a few hundred
milliseconds away, so the fix is to say nothing until they arrive rather than
to guess.

**Status:** Merged to `main`. The skeleton matches the pattern already used by
the invoices screen.

---

## 2026-08-15 — Maths resources are now generated against a fixed schema too

**What changed**

- Maths resources now get the same guarantee English ones got: the AI's response
  is well-formed and in exactly the shape the document builder expects.
- Maths questions can carry a diagram, of which there are 41 kinds, and the AI
  service will not accept a description that large. So diagrams are now written
  in two stages: the resource is written first, with each question naming the
  kind of diagram it needs, and the diagrams themselves are built straight
  afterwards — one request per kind of diagram used, all running at once.
- 38 of the 41 diagram kinds are covered. The remaining three have shapes the
  service cannot be told about, so they are built the way they always were.
- A resource that needs no diagrams — most algebra and surds worksheets — costs
  no more than it did before, because the diagram stage simply does not run.
- Worked solutions are now enforced rather than requested: when a tutor asks for
  working, every answer must carry it.
- Fixed a diagram labelling problem found while testing: the AI was labelling a
  measured side with its own measurement ("80 cm" on a side already 80 long),
  which hides the number and overflowed the drawing. Labels are now for unknowns
  the student has to find.

**Why:** Completes the work started on English resources. Maths is where the
old repair path was most expensive, because a maths resource is the longest and
most structured thing we generate.

**Status:** Live in production since 2026-08-16 (commit 6ed86ae, deploy run
31931374731). 853 tests pass, plus the Functions emulator suite in CI. Verified
against the live service before release: all 41 diagram kinds checked one by
one, and every maths resource type generated end to end into a finished Word
document with its diagrams drawn.

- Generating every maths resource type end to end turned up three faults, all
  now fixed: topic booklet practice questions were coming back with no answers
  at all (only the quiz was answered); the booklet sometimes grew an extra
  sub-topic that was itself a quiz, duplicating the real one; and worked
  solutions were being requested but not required, so the working could come
  back empty. The last of those was hidden by the answer-checking step, which
  used to rewrite answers wholesale and quietly filled the working back in.
- The answer-checking step now returns only the corrections it wants to make,
  rather than rewriting every answer. Rewriting was discarding the labels that
  say which question an answer belongs to.

**Next steps**

- Generation time is worth watching. A worksheet with four kinds of diagram
  takes about 65 seconds against a nine-minute ceiling, and the heaviest case
  seen — a topic booklet — about 235 seconds. Diagram requests run in parallel,
  which took the worksheet down from 260 seconds.

---

## 2026-08-15 — Resources no longer invent their own reading texts

**What changed**

- English resources that present reading texts now only do so when the system has
  actually found real public-domain texts for them. Previously, if it decided a
  resource needed no reading texts — or found none — the AI was still invited to
  supply some, and would write its own, credited to "Tenacity Resources".
- Topic booklets no longer carry a reading stimulus at all. A booklet is teaching
  material rather than a comprehension task, and it already shows textual
  evidence through each sub-topic's model analysis (quote, technique, effect).
  This also removes a text-finding step from every booklet, so booklets are a
  little faster and cheaper.

**Why:** Tutors want teaching resources built on genuine texts, not AI-written
imitations of them. The system already had a step that decides whether a resource
needs reading texts and finds real ones — but its answer was never passed on to
the step that writes the resource, so a "no texts needed" verdict still ended up
producing invented ones. Two booklets generated during this work each came back
with two AI-written extracts nobody asked for.

**Status:** Live in production since 2026-08-16 (commit 6ed86ae). Verified
against the live service before release: a punctuation worksheet that needs no
reading text now produces none at all, and a topic booklet comes back with no
stimulus.

---

## 2026-08-15 — English resources are now generated against a fixed schema

**What changed**

- English teaching resources are now generated against a declared JSON schema, so
  the AI's response is guaranteed to be well-formed JSON in the exact shape the
  document builder expects. Previously we asked for JSON in the prompt and then
  cleaned up whatever came back.
- All nine resource types are covered. Eight are generated in a single request.
- The topic booklet needed a different approach: it is the largest of the nine,
  and the AI service refuses to enforce a shape that big. It is now written in
  two requests — the teaching content first, then the end-of-topic quiz and
  marking guide, which are given the finished content so the quiz covers what the
  booklet actually taught. The two halves are merged into one document, identical
  in structure to before. Booklets take roughly a minute longer as a result.
- Unknown fields are now rejected outright rather than silently ignored.
- The mark-scheme checking pass is constrained the same way.
- Removed three fields from the sample resources used in testing
  (`responseLines`, `workingLines`, `instructions`) that nothing has read for
  some time, and filled in fields the samples were missing. Confirmed the
  rendered documents are byte-for-byte identical either way.

**Why:** Resource generation carried a repair path for responses that were not
valid JSON — stripping code fences, a second more aggressive extractor, and a
follow-up call asking the AI to fix its own output. Each of those steps spends
money on a response that may still be thrown away. A declared schema removes that
failure entirely for English resources.

**Status:** Live in production since 2026-08-16 (commit 6ed86ae). Sample
documents render unchanged, and all nine types were checked against the live API
before release — four of them generated end to end into finished Word documents,
including a topic booklet through the new two-request path.

**Next steps**

- Maths resources are unchanged and still take the old path. Doing the same for
  maths turns out not to be possible the way the ticket assumed: maths questions
  can carry a diagram, of which there are 41 shapes, and the AI service will only
  accept about one of those shapes at a time — not 41. Measured directly against
  the service rather than estimated. Constraining maths would need a different
  approach, most likely writing the resource first and filling in its diagrams in
  a second step, which is a larger change than this ticket covers and should be
  costed on its own.
- Watch booklet generation time after release. A booklet now takes around three
  minutes against a nine-minute ceiling, so there is room, but it is the slowest
  resource we produce.
- Two supporting AI calls that pick public-domain reading texts are also
  unchanged: they run on Claude Sonnet 4.6, which does not support this feature.
  Moving them to a supported model is a small, separate decision.

---

## 2026-08-14 — Teaching resources now generated by a stronger AI model

**What changed**

- All nine teaching resource types are now generated by Claude Opus 5 instead of
  Claude Sonnet 4.6, with "thinking" switched on so the model reasons through a
  resource before writing it.
- The output size limit went from 24,000 tokens to 96,000, and the mark-scheme
  checking step from 8,000 to 32,000. We are only billed for what is actually
  produced, so a higher limit costs nothing on a normal resource but removes the
  case where a long one was cut off halfway.
- Added a `RESOURCE_LLM_MODEL` setting so the model can be changed or rolled back
  by editing the function environment — no code change and no redeploy.
- A resource queued before this change now picks up the new model when retried,
  instead of retrying on the model that had already failed.
- Fixed prompt caching, which was switched off by an exact match on the old model
  name and would have stayed off after any model change.
- If the AI ever declines a request, tutors now see a message saying so and what
  to do, rather than a confusing internal error.
- Worker memory raised from 1GiB to 2GiB. Cloud Functions ties CPU to memory, so
  this shortens the document-building stage and leaves more of the fixed 9-minute
  budget for the model.
- Removed a stale "sonnet" label attached to each resource type in the portal; it
  was unused and would have been wrong.
- Told the model to honour the tutor's stated quantities. Asked for an
  8-question practice paper, the new model produced 25 — a real Year 10 paper is
  about that long, and it silently scaled the resource to match. The old model
  produced 8. Verified fixed against the live API.
- Preview PDFs are no longer built while the tutor waits. Converting a document
  means calling an external service that is allowed up to 60 seconds, and that
  was happening inside the same fixed 9-minute budget as generation itself. A
  resource is now finished — and downloadable — as soon as the Word document is
  ready, and the preview is produced straight afterwards in its own run. If the
  converter is slow or down, the resource is unaffected; it simply has no
  preview, which is what happened before too.

**Why:** The resource generator carried a lot of machinery to work around the old
model — repairing invalid JSON, and a separate pass to strip the model's own
second-guessing out of worked solutions. Those are the failure modes a stronger
model with reasoning enabled largely removes, and reliability matters more here
than the roughly 1.7× cost per resource.

**Status:** Live in production since 2026-08-14. 821 tests pass, verified end to
end against the live API before release, and the deployed functions confirmed
afterwards.

A Year 10 maths practice paper with worked solutions (the heaviest path, since it
also triggers the mark-scheme checking pass) took **108 seconds** against the
9-minute limit: 79s to write the resource and 29s to check the answers, leaving
over 7 minutes spare. Resource generation is not close to the ceiling.

**To roll back:** set `RESOURCE_LLM_MODEL` to `claude-sonnet-4-6` in the function
environment. It is deployed empty, which means "use the model in the code", so
setting it reverts generation without a redeploy or a code change.

**Next steps**

- Generate one resource of each type in production and check the output reads
  well. The timings and the request path are already proven; this is a quality
  read-through, not a technical check. An hour.

---

## 2026-08-14 — Teaching resources moved to their own portal

**What changed**
- Created `apps/resource-portal`, a standalone application served at
  `resources.tenacitytutoring.com`. Tutors and admins sign in there to generate
  teaching resources.
- Removed the resource generator from the admin portal entirely: no route, no
  navigation item, no student resource-history panel, and no host detection.
  `/resources` on the admin domain now renders the admin 404, which is new —
  unknown admin paths previously fell through to the dashboard.
- Made portal admission explicit on both sides. The admin portal accepts only
  an `admin` role claim; the resource portal accepts `admin` or `tutor`.
  Anyone else is signed out before any protected screen renders, and the login
  page explains why rather than silently looping.
- Turned the production Hosting deploy into one implementation serving two
  surfaces, rather than a second copy of a 330-line protected workflow. The
  same is true of the Hosting rollback. The orchestrator now deploys the
  resource portal before the admin portal.
- Moved the committed exemplar PDFs into the new application and repointed the
  backend script that regenerates them.

**Why:** [AWP-8](https://tenacitytutoring.atlassian.net/browse/AWP-8) asked for
a resource portal genuinely separate from the admin portal. The first attempt
(#70) shipped a single host-aware bundle: one build, one Hosting site, tutors
redirected inside the admin application. That met the URL requirement but not
the separation one — the admin bundle still shipped to tutors, and the two
surfaces could not be deployed or rolled back independently.

**Status:** In progress — implemented and merged to a branch, not yet deployed.
Production still runs the pre-AWP-8 admin portal on both surfaces: the #70
frontend never went live (CI correctly refused to auto-deploy a frontend
alongside a backend change) and its Functions deploy failed on a Cloud Build
flake, so `deleteResourceJob`'s admin-only check is not live either.

**Next steps**
- Create the `tenacity-resources-b8eb2` Hosting site, attach
  `resources.tenacitytutoring.com`, and add **both** that domain and
  `tenacity-resources-b8eb2.web.app` to Firebase Auth's authorised domains.
  Only the project's default site is authorised automatically.
- Set `FIREBASE_RESOURCE_HOSTING_SITE` and `FIREBASE_RESOURCE_HOSTING_TARGET`
  in the protected production environment.
- Confirm which origin the Firebase Auth email action handler points at. A
  tutor who cannot reset their password has no way into the resource portal.
- Retry the Functions deploy against the new `main` SHA before any frontend
  deploy.

---

## 2026-08-13 — Parents could not send messages

**What changed**
- Gave four Cloud Functions more memory: sending a chat message, the chat
  notification trigger, the Xero invoice-paid trigger, and the calendar sync.

**Why:** A parent reported that sending a message failed with an unhelpful
internal error. The function was not broken — it was running out of memory and
being killed, which reaches the app as a generic failure with nothing useful
attached. Three other functions were dying the same way. The invoice one
matters quietly: while it was failing, invoices paid in the app may not have
been marked paid in Xero.

This is the known problem where every function loads the code for all the
others and starts 200MiB heavy, leaving too little room to work in. Four
payment functions were given more memory for the same reason on 6 August. This
is that same patch applied to four more, and it is the first time the problem
has reached something a parent touches.

**Status:** Live in production, deployed 13 August 2026. Verified afterwards
that all four are running with the new limit and the failures stopped.

**Next steps**
- Do the real fix rather than raising memory a function at a time — load each
  function's dependencies only when it needs them. It is the last remaining
  cause here, and it will keep surfacing in whichever function is next to grow.
  Tracked in the backlog.
- Check whether any invoices paid recently are unpaid in Xero, covering the
  period the trigger was being killed.

---

## 2026-08-13 — Chats with deleted accounts no longer haunt the inbox

**What changed**
- Deleting a user now cleans up their conversations, through **both** ways an
  account can be removed. Previously nothing did, so every account ever deleted
  left its threads behind: the other person kept seeing the conversation in
  their inbox, labelled "Unknown User", and could still open it and send
  messages that went nowhere.
- The app's own "remove person" and "delete my account" buttons never went
  near the admin deletion function this was first built into — they use an
  older, separate path. Fixing only that function would have left every
  deletion made through the app still creating orphans. The cleanup now also
  runs in the shared function those two flows call.
- That shared function also had no permission check of any kind: it accepted
  any user id from any caller and destroyed that person's sign-in. It now
  requires you to be an admin, or to be deleting yourself.
- What happens to a thread depends on whose it was. A group conversation
  simply loses the member. A one-to-one conversation with a real person is
  retired — hidden from everyone but kept on disk, so the record of what was
  said to a family survives. A one-to-one conversation with an internal test
  account is deleted outright, messages included.
- The server now refuses new messages into a retired conversation, so an older
  copy of the app already on someone's phone cannot post into one.
- A one-off script cleared the conversations already orphaned by past
  deletions. It is dry-run by default, must be pointed at a project
  explicitly, and stops if it finds no users at all — which would mean it was
  aimed at the wrong place. It hides threads rather than destroying them
  unless explicitly told otherwise, and re-running it does nothing.
- Retiring a conversation also clears its unread count, so nobody is left with
  a message badge they have no way to clear.

**Why:** Parents reported confusion from conversations with accounts that no
longer exist. The accounts in question were created for testing before there
was a staging environment to test in — the wider question of whether test
accounts should exist in production at all is tracked separately.

The script hides rather than deletes because the production dry run showed why
that matters. Of the twelve departed accounts, only one had any record of why
it was removed, and it turned out to be the business's own
`admin@tenacitytutoring.com` identity — the branded "Tenacity Tutoring" account
parents saw in their inbox — not a test account. One of its threads was a real
parent's conversation with the business. Destroying these by default would have
taken that with it. Its removal was since confirmed as deliberate.

**Status:** The one-off cleanup is live in production, applied 13 August 2026:
twenty orphaned threads are now hidden from every inbox with all 188 of their
messages intact; forty-nine active conversations were untouched. One
unreachable document — no fields at all, readable by nobody — was deliberately
left in place. Verified afterwards by reading the data back.

The code that stops new orphans appearing is merged but only partly deployed:
the admin deletion function went out on 13 August, and the fix to the path the
app actually uses is still waiting on a deploy. Tests: 800 backend unit, 146
emulator integration, 967 Flutter, all passing.

An automated reviewer caught the second path on the pull request, after the
first fix had already been reported as complete and deployed. Worth recording,
because the mistake was not in the code: the function was tested, deployed and
verified in isolation, and nobody checked which function the app's delete
buttons actually call. They call a different one.

An internal-account tier (TP-12) was built to make the "delete outright" path
reachable, then deliberately reverted the same day — see the entry below.
There is currently no way to mark an account internal, so every deletion takes
the conservative retire path regardless of who the account belonged to.

**Next steps**
- Deploy the Functions surface so the fix to the app's own deletion path goes
  live. Until then, deleting someone through the app still leaves orphans.
- Consider putting both app deletion flows onto the admin deletion function
  rather than the older one. That would also give them the checks the older
  path lacks: confirming the email before destroying an account, refusing a
  parent who still has students, and a server-side audit record. Half a day,
  and it touches live delete screens, so it wants its own change.

---

## 2026-08-12 — A staging environment for the mobile app

**What changed**
- The Flutter app can now be built for one of two environments. A
  `--dart-define=TENACITY_ENV` selects the Firebase project at compile time,
  Android gained `prod` and `staging` product flavors, and a staging build
  carries its own application id so it installs alongside the real app.
- A seed script builds a whole fake tutoring school in the staging project —
  terms, classes, tutors, parents, students, attendance with marked and
  unmarked rolls, invoices in mixed states, chats, announcements, feedback and
  a waitlist. It refuses to run against production, and can wipe and rebuild
  only the data it created.
- Outbound email from any non-production project is now redirected to a single
  sink address, with the intended recipients kept in a header. If no sink is
  configured it drops the mail rather than sending it.
- Only the 33 functions the mobile app actually needs will be deployed to
  staging. That leaves out all six scheduled jobs, so staging cannot send
  reminder emails or write to the real Google Calendar.
- Removed a hardcoded live Stripe key that any build fell back to whenever
  Remote Config was unavailable.

**Why:** Testing a new version of the app meant pointing it at live families'
data and the live Stripe account. There was no other option — the app had no
concept of environments at all.

**Status:** In progress. The repository work is done and verified: 776 backend
unit tests, 21 new seed integration tests, 959 Flutter tests, `flutter build
web`, and a real `assembleProdDebug` APK all pass. The staging Firebase project
still needs provisioning, and the Xcode project still needs its build
configurations, both of which need owner authorization.

**Next steps**
- Provision the staging project per
  [`docs/operations/mobile-staging-environment.md`](docs/operations/mobile-staging-environment.md):
  client apps, Auth, App Check, APNs key, secrets, budget, a functions-deploy
  identity. Roughly half a day.
- Wire the six iOS build configurations and the staging scheme in Xcode. An
  hour or two, and it must be done in Xcode rather than by hand.

---

## 2026-08-11 — Branded the weekly parent email and gave it a preview

**What changed**

- The weekly parent update now looks like it comes from Tenacity. Navy header
  band with the logo, brand-coloured headings, and a footer carrying the
  contact address and phone number alongside the unsubscribe link.
- Fixed two layout faults that only show up in a real mail client. The 600px
  width was set on a `div`, which Outlook ignores — it rendered edge to edge
  there. And a fixed-width table would not have fixed it: measured on a 375px
  phone, that markup forces a 624px page, so a parent has to pinch and zoom.
  The layout is now fluid up to 600px, with Outlook getting its fixed width
  from a conditional "ghost table". Re-measured at 375px: nothing overflows.
- Added the hidden preview line that email clients show next to the subject in
  the inbox list. It was previously showing "TENACITY TUTORING" on every send;
  it now shows the opening of the update.
- The header image is styled so that when a mail client blocks images — which
  many do by default — the alt text still reads as Tenacity on the navy band.
- Admins can now see the email while composing it, at the bottom of the compose
  page. Sent updates deliberately get no preview: announcements can be edited
  or archived afterwards, so re-rendering one would show something that is not
  what went out.
- The logo is served from the website at `/email/logo-horizontal-white.png`.
  Note for anyone touching these assets: the logo filenames in the website's
  public folder do not match their contents — the file called "Horizontal" is
  the stacked lockup, and the one called "Vertical ... White" is the horizontal
  white one used here.

**Why:** The update went out as plain text with a grey wordmark — it did not
look like it came from the business, and there was no way to see it before
sending short of mailing yourself a test.

**Status:** In progress — three branches, none merged or deployed. Nothing is
live yet.

**Next steps**

- Merge and deploy in order: website (logo asset) first, then backend, then
  portal. The portal's preview calls a Function that must already exist, and
  the pipeline will not auto-deploy a frontend in a merge that also touches the
  backend.
- Send yourself a test once the first two are live and check it in Gmail, Apple
  Mail and Outlook, in light and dark mode and with images blocked. The unit
  tests cover the markup; they cannot cover how a client renders it.

---

## 2026-08-10 — Weekly parent email

**What changed**

- Admins can compose and send a weekly update email to parents from the portal,
  at `/weekly-update`. A draft holds a subject, an intro, any announcements
  picked from a recent-window list, and freeform extra sections.
- Drafts are stored in a new admin-only `parentEmailBlasts` collection and read
  and written directly by the portal. Only sending goes through a Cloud
  Function, because sending is the part with side effects.
- `sendParentEmailBlast` claims the draft inside a transaction before doing any
  work, so a double-click cannot mail the list twice. A draft already `sending`
  or `sent` is refused.
- Recipients are parents who have not opted out and have a usable address,
  deduplicated by address so a family sharing one inbox is mailed once. Each
  parent gets their own request rather than one batched SendGrid call, so
  recipients never see each other, the unsubscribe link can be per-account, and
  one bad address cannot fail the whole send.
- Announcements written for tutors, or archived after the draft was saved, are
  dropped at send time rather than trusting what was selected earlier. What
  actually went out is snapshotted onto the blast, because announcements can be
  edited later and a sent email cannot.
- A test send delivers the same rendered email to up to five named addresses
  and deliberately leaves the draft alone, so the real send still has to be
  triggered on purpose.
- Parents get a working unsubscribe: a visible link to a confirmation page on
  the website, plus a one-click `List-Unsubscribe` header target for inbox
  providers. Both carry an HMAC-signed token, so a parent following a link from
  their inbox does not need to be signed in. The page applies the opt-out only
  on an explicit click, so link scanners cannot unsubscribe someone. Mistakes
  are recoverable — the same page offers resubscribe.

**Why:** There was no way to tell parents anything as a group. Announcements
existed in the app but relied on parents opening it.

**Status:** In progress — merged to a branch and awaiting review, not deployed.
Nothing is live.

**Next steps**

- Provision `EMAIL_BLAST_UNSUBSCRIBE_SECRET` in Firebase Secret Manager and the
  Vercel project with the same value, before the Functions deploy. The Function
  binds it via `defineSecret`, so the deploy fails if it does not exist, and a
  mismatch between the two makes every unsubscribe link reject.
- Deploy four surfaces in order — rules, Functions, admin Hosting, website —
  each through its own gated workflow window.

---

## 2026-08-06 — One-off bookings no longer depend on the phone

**What changed**

- A one-off PaymentIntent now carries what it is for: the class, the week and
  the students, in its Stripe metadata. It previously recorded only the parent
  and the amount, which is why the booking lost earlier that day could not be
  reconstructed from anything we hold.
- `handlePaymentSuccess` completes the booking itself. The webhook enrols the
  students and raises the paid invoice; the app no longer writes either. That
  deletion is the fix — everything else supports it.
- `verifyPaymentStatus` runs the same fulfilment as a fast path, so a parent
  still gets an immediate confirmation instead of waiting on webhook delivery,
  and both callers now run identical code.
- Fulfilment is idempotent by construction. A claim in `oneOffFulfilments`
  decides who does the work, with a 60-second lease so a process that dies
  mid-way cannot wedge a booking forever. Enrolment uses `arrayUnion` behind a
  shared capacity check, and the invoice reuses the existing
  `createInvoiceOnce` de-duplication with `requesterId` pinned to the parent on
  every path — the webhook using `"stripe"` and the client using the parent's
  uid would have produced two invoices for one payment on every booking.
- The parent-facing enrolment callable, the webhook and the sweep now share one
  capacity check, so no two paths can disagree about whether a seat is free.
- A session that fills up between starting a payment and the card clearing is
  refunded automatically and an alert raised. A partial fit enrols who fits and
  refunds the difference. A refund that fails, or a class whose date has already
  passed, is left for a human and never retried into a loop.
- New nightly `reconcileOneOffPayments` (03:00 Sydney) finds paid one-offs that
  nothing completed, and either completes them or alerts. Payments from app
  builds without booking context can only be alerted on — which is what surfaces
  the three from 23 May and the $70 from this morning. Alerts go to admin
  devices by push, not just to the logs: a sweep whose findings land only in
  Cloud Logging reproduces the very problem it exists to solve.
- The sweep reads the fulfilment claims as well as the ledger, so a payment
  whose fulfilment crashed before its ledger entry was written is still
  reachable. The webhook also records the payment *before* attempting the
  booking, for the same reason.
- A refund checks Stripe for one that already exists rather than relying on the
  idempotency key alone, which Stripe keeps for only about 24 hours — long
  enough for a nightly sweep to fall outside it and refund twice.
- `createPaymentIntent` now prices a booking from `config/pricing` rather than
  trusting the client. It previously accepted whatever `amount` the app sent on
  the one-off path, checking only that it was a positive number, so a modified
  client could book a $70 class for 50c.
- Every student in a booking must be one of the paying parent's own children,
  checked before the PaymentIntent is created and again during fulfilment. This
  was a hole opened by moving enrolment server-side: fulfilment enrols as the
  system, so it bypassed the parent check the old client-driven callable did.
  Without it a parent could pay to enrol another family's child — student ids
  are visible on attendance rosters — and receive an invoice carrying that
  child's name.
- `verifyPaymentStatus` still writes the payment ledger for a one-off when the
  webhook has not, rather than skipping it unconditionally. The ledger is the
  only record the payment happened, and the nightly sweep reads nothing else.
- The app reads the server's fulfilment state rather than counting enrolled
  students. A booking still completing, or one already refunded, both come back
  with no enrolled students; treating that as zero bookings told the parent
  their booking had failed and to contact support.
- Seats can be held while a parent is at the card sheet, so another family
  cannot take them mid-payment. **Off by default** — a hold outliving an
  abandoned payment costs someone else a booking, so enabling it is a deliberate
  trade, made by setting `config/pricing.holdSeatsDuringPayment`.

**Why:** The morning's fix stopped the app throwing away a booking it had paid
for, but the booking was still written by the phone in the seconds after the
card cleared. Anything that interrupted the app in that window — a crash, a lost
connection, the app being killed — still took the money and left nothing behind.
This moves the work to the server, where a failed attempt is retried rather than
lost.

**Status:** Merged, not yet deployed. 715 backend unit tests, 102 emulator
tests, 942 mobile tests. The fulfilment routine has real integration coverage
against Firestore, including the webhook and app racing each other, webhook
redelivery, partial fits, refunds and the legacy path.

Backward compatible in both directions, which the rollout depends on: a payment
with no booking context takes exactly the old path, so app builds already in the
wild keep working unchanged for as long as they are in use. Deploy the backend
first; the app can follow at its own pace.

**Next steps**

- Create `config/pricing` in Firestore with `oneOffClassCents` before deploying,
  or every one-off payment will be refused. This is the one manual step.
- Keep `holdSeatsDuringPayment` off until there is evidence sessions actually
  fill during payment; the refund path already handles it correctly.

---

## 2026-08-06 — A paid one-off booking was lost when verification crashed

**What changed**

- `verifyPaymentStatus` no longer repeats work the Stripe webhook has already
  done. A new pure `shouldRunVerifyFallback` in `src/payments/paymentLedger.js`
  decides: a one-off booking settles no invoice, so the fallback can never
  achieve anything; an invoice payment already recorded as matched is finished.
  Everything else still runs it, because an invoice left unpaid by a webhook
  that never arrived is exactly what the fallback is for.
- `verifyPaymentStatus` also retrieves the PaymentIntent once instead of twice,
  passing the expanded charge through to the settlement handler.
- Raised `createPaymentIntent`, `verifyPaymentStatus`, `stripeWebhook` and
  `enrollStudentOneOff` from the 256MiB default to 512MiB. `enrollStudentOneOff`
  had no runtime options at all.
- The app no longer treats "we could not reach the server" as "the payment
  failed". `InvoiceService.verifyPaymentStatus` returns a four-state
  `PaymentVerificationResult` (succeeded / pending / notSucceeded /
  unavailable) instead of a bool that swallowed every error, and
  `InvoiceController.verifyPaymentWithRetries` gives a struggling server four
  chances over fifteen seconds.
- A one-off booking now goes ahead unless the server says outright that the
  payment did not succeed. The judgement and all its wording moved into a pure
  `one_off_payment_decision.dart`, so both can be tested; the branch used to
  live inline in a 2,400-line widget where none of it could be.
- Every message a parent can see after their card has been charged now warns
  against paying twice, and is a dialog rather than a snack bar. The old copy
  said "Payment verification failed. Please try again."
- A one-off invoice whose payment could not be confirmed says so in
  `adminNotes`, which is admin-only. Confirmed ones are left alone: the invoice
  already records `stripePaymentIntentId` and reads as paid.
- The invoice screen can now tell a declined card from an unreachable server,
  which it could not before.

**Why:** On 6 August a parent paid $70 for a one-off class, saw an error, and
got no booking. Three defects lined up. `verifyPaymentStatus` cold-started, read
the intent, then re-ran the whole settlement handler — a second expanded Stripe
retrieve — and died: `Memory limit of 256 MiB exceeded with 260 MiB used`, HTTP
500. Requiring `lib/index.js` alone takes RSS to 200MiB across 1,775 modules,
because every function loads the entrypoint's `xero-node`, `pdf-parse`, `xlsx`,
`sharp`, `pdfkit`, `mammoth` and Anthropic SDK, so all 85 functions had about
56MiB of working room. The app read that 500 as a failed payment and returned
before the enrolment step, then told the parent to try again — for a class they
had already paid for. The webhook had recorded the payment correctly four
seconds earlier; nothing else in the system knew a booking had been intended.

**Status:** Merged, not yet deployed. 667 backend unit tests and 945 mobile
tests pass; the Functions inventory check passes unmodified, which is the proof
the memory change is metadata-neutral. Deploy the backend first — it is the half
that stops the recurrence, and it ships in hours rather than through app review.

Note the deliberate trade: the app now books a class when it cannot confirm the
payment, on the grounds that the Stripe sheet closing without throwing is
already the SDK's success signal. A booking granted without confirmed payment
leaves an attendance record and an invoice that can both be reconciled against
Stripe; a payment taken without a booking leaves nothing. Until the Phase 2
sweep exists, the `adminNotes` marker is the only detection, so Stripe one-off
payments should be diffed against one-off invoices weekly.

A third defect was reported during this work — that one-off invoices are never
marked paid — and it was wrong. `src/invoices/invoiceSchemas.js` and
`invoiceFactory.js` do drop `stripePaymentIntentId`, but they serve
`adminCreateInvoice`, the admin portal's manual path, where an invoice
correctly starts unpaid. The callable the app calls is
`lib/notifications/invoices.js`, which reads the field and sets `status: "paid"`
and `paidAt` from it. Nothing is wrong, and no parent has been wrongly chased.

**Next steps**

- Phase 2, in a separate change: carry the booking context (class, students,
  attendance week) in the PaymentIntent metadata so `handlePaymentSuccess` can
  complete the enrolment and the invoice server-side, and the booking stops
  depending on the phone staying alive. Roughly two days, including a
  reconciliation sweep that would close open items 7 and 8.
- The 6 August payment itself is still unresolved: $70 in Stripe, no invoice, no
  booking. The class and child are not recoverable from our systems — the
  `invoice.pay_start` audit entry records only parent, amount and currency — so
  the family has to be asked.

---

## 2026-08-05 — Xero-paid invoices were never recorded as paid

**What changed**

- `handlePaymentSuccess` now recognises payments that originate from Xero's
  Stripe Connect app, not just ones the mobile app started. Xero writes the
  human invoice number (`"Invoice number": "INV-406"`) instead of the
  `invoiceIds` the app writes, so the handler matches back to Firestore
  through `invoices.invoiceNumber`. Live data stores that bare (`"406"`);
  both forms are queried.
- A Xero payment settles its invoice only when exactly one invoice carries
  that number, the amount paid equals the amount due, and the invoice is not
  already settled by a different payment. Anything else is recorded and left
  for a human — clearing a $700 balance off a $50 part-payment is a mistake
  that surfaces nowhere until the money is chased.
- Revived the `paymentLogs` ledger. Every payment now gets an entry keyed on
  its PaymentIntent id, whether or not an invoice was matched, including
  failures and one-off bookings. Previously the only `paymentLogs` writes
  lived in `lib/stripe_webhooks.js`, which nothing imports.
- `paidAt` is taken from the Stripe charge rather than `new Date()`, so a
  replayed event stamps the date the parent paid.
- Deleted `lib/stripe_webhooks.js`. It has been unreachable since
  `payment_functions.js` took over `stripeWebhook`; `lib/index.js` never
  required it. Open item 4 below described a double-payment bug "directly
  from `stripe_webhooks.js`" that could not fire, and is corrected.
- New `src/payments/paymentLedger.js` holds the classification and matching
  rules as pure functions, with 36 unit tests in
  `test/unit/payments/paymentLedger.test.js`.

**Why:** Six payments succeeded in Stripe during Term 3; the app showed two.
Four parents had paid by clicking "Pay now" on a Xero-emailed invoice rather
than through the app. The webhook received all four and discarded each one at
`No invoice IDs found in payment intent metadata`, leaving $3,270 recorded
nowhere but the Cloud Functions log. Nothing was wrong with the endpoint —
every delivery succeeded — and nothing outside those log lines would ever have
shown the money was missing, which is what the ledger now fixes.

**Status:** Live. `stripeWebhook` and `verifyPaymentStatus` deployed
2026-08-05 (revision `stripewebhook-00052-buw`); 659 unit tests pass. The four
affected payments were repaired by resending their Stripe events through the
deployed handler, so the repair exercised the real production path rather than
a one-off script. INV-406, INV-403 and INV-389 are now `paid`, each stamped
with its actual charge time on 31 July rather than the replay date, and each
carrying an `invoice.pay_complete` audit entry with `actorRole: system`.
INV-409 recorded in the ledger as `unmatched`, as intended — it is a one-off
payment with deliberately no invoice. The admin billing console now shows
$4,600 for the term, up from $1,400.

**Notes**

- `paymentLogs` was not empty: five legacy $0.50 entries exist with
  auto-generated ids and no `source`, left over from when `stripe_webhooks.js`
  was still wired up. Harmless, and distinguishable from new entries, which are
  keyed on the PaymentIntent id.
- Idempotency of a repeated resend is proven by construction and unit tests
  (ledger documents are keyed on the PaymentIntent id, and
  `settledByAnotherPayment` returns false for the same payment) but was not
  exercised live — the Stripe CLI key issued by `stripe login` has read access
  only and cannot resend events, so the replay was done from the dashboard.
- A Xero charge with a blank `billing_details.name` stores `stripePayerName`
  as `""` rather than null, because the fallback uses `??`. Cosmetic; INV-403
  is the one affected record. Switch to `||` on the next deploy of this file.

---

## 2026-08-05 — Rules deployment pipeline could not ship a real content change

**What changed**

- `firebase-rules-production.yml`'s pre-deploy check asserted that live
  production already equals the rules file at the commit being deployed —
  true only for a no-op redeploy. Every genuine rules change failed there,
  before the dry run or the actual deploy ever ran.
- Added a required `expected_content_change` boolean dispatch input. Left
  `false`, behavior is unchanged. Set `true`, the pre-deploy equality
  assertion is skipped and the comparison is recorded instead
  (`contentMatches` per surface in the uploaded evidence) rather than
  silently dropped.
- Post-deploy verification is untouched and still unconditionally strict —
  after a real deploy, live content must exactly equal what was pushed, no
  exceptions.

**Why:** Deploying [PR 41](https://github.com/tsowmi03/tenacity-platform/pull/41)'s
`parentSurveyResponses` rule hit this directly — the pipeline had only ever
been exercised as a true no-op (the Phase 4 cutover rehearsal), so this had
never been caught. The rules had to be shipped by hand outside the audited
pipeline instead; recorded in
[issue 42](https://github.com/tsowmi03/tenacity-platform/issues/42).

**Status:** Live. Merged as `bc7d8f9`
([PR 44](https://github.com/tsowmi03/tenacity-platform/pull/44)). Verified by
replaying the actual failed run's production snapshot through the real CLI:
fails identically without the new flag, succeeds with it, and post-deploy
verification against the content that's now actually live still requires
exact equality with no flags at all.

---

## 2026-08-04 — Admin parent feedback results page

**What changed**

- Added `/parent-feedback` to the admin portal: a single page for reading the
  survey results, under Communications in the sidebar and restricted to the
  admin role.
- Headline figures across the top — response count, average satisfaction, net
  promoter score and app usefulness — over whichever responses match the
  current year-group and subject filters, so every number on the page always
  describes the same set.
- A ranked table of the seven rated statements, worst first, with a colour-coded
  score bar, how many parents scored each one at 3 or below, and how many said
  "not sure". This is the part that answers "what do we fix next".
- Distribution bars for overall satisfaction, promoter/passive/detractor split,
  app usage, and the reasons parents give for never opening the app.
- A "parents waiting for a reply" table listing everyone who asked to be
  contacted, with their score and a mailto link.
- Every free-text answer as a scannable card, filterable by which question it
  answered and searchable by content. Clicking any card — or any follow-up row
  — opens the full response.
- Responses can be archived and restored, which takes a test submission or a
  duplicate out of the summary without deleting what a parent wrote.
- CSV export of the filtered responses, matching the Year 11 interest page.
- Added a Firestore rule for `parentSurveyResponses`: admins can read and set
  only `archived`, nobody can create or delete from a client. The collection
  previously had no rule at all, so the portal could not have read it.

**Why:** The survey was writing to Firestore and emailing a copy of each
response, but there was no way to see the shape of the results — which
statement scores worst, whether one year group is unhappier than another, or
what parents actually wrote. Reading them one email at a time does not answer
any of that.

**Status:** Live. Merged as
`100cf349e73a28d7cd3c62e9818e32443b2cca81` ([PR 41](https://github.com/tsowmi03/tenacity-platform/pull/41))
and deployed 5 August 2026 — Firestore rules, then admin Hosting, per cutover
record [issue 42](https://github.com/tsowmi03/tenacity-platform/issues/42). The
deployed bundle was confirmed to contain the page. The page itself was reviewed
against generated sample data rather than real responses, since the portal
points at production.

**Next steps**

- The survey question wording is duplicated in
  `apps/admin-portal/src/backend/parentSurvey.js` and
  `apps/website/src/lib/parentFeedback.ts`. If the survey changes, both need
  editing, and `SURVEY_VERSION` should be bumped on both sides.

---

## 2026-08-04 — Parent feedback survey

**What changed**

- Added a five-step parent feedback survey at `/parent-feedback` (noindex),
  posting to `/api/parent-feedback`, which validates the response, writes it to
  the `parentSurveyResponses` Firestore collection and sends an admin email.
  Responses are anonymous unless the parent asks to be contacted.
- Reworked the survey around an overall-satisfaction question, a single
  app-usefulness rating and a single "main reason" for parents who do not use
  the app, replacing the longer priorities and per-feature app sections.
- Fixed a bug where a double-click on "Continue" advanced a step and then
  immediately validated the step the parent had just landed on, so the red
  "Please check your answers" box appeared on a page they had not filled in
  yet. Step navigation now ignores a second activation for 700ms after a step
  change, which also stops a double-click on "Back" from skipping a step.
- Validation errors are now derived from the live answers, so the error box
  disappears as each problem is fixed instead of waiting for another
  "Continue". Submission failures render as their own message rather than being
  mixed into the validation list.
- Fixed the question boxes on the rating steps: their text was being painted
  into the gap a `<legend>` cuts in its `<fieldset>` border, so every box had a
  broken outline. Floating the legend puts the question inside the box.
- Added keyboard focus rings to every choice, rating and scale control. The
  real inputs are visually hidden, so keyboard users previously had no
  indication of where they were.
- Responsive fixes: year-group and five-point scales now switch to their
  stacked layouts at 820px rather than 620px, where they were squeezing five
  columns of wrapped sentences; rating captions are hidden once they would
  ellipsise into nonsense; the two written questions stack full width so their
  boxes align; the 0-10 recommendation key names its own endpoints so it still
  reads correctly when the scale wraps onto two rows on a phone.
- After each step the page now scrolls to the progress bar rather than the very
  top, so parents are not sent back past the page introduction every time.
- API: `Number()` was turning `null`, `""`, `false` and `[]` into `0`, which is
  a valid point on the 0-10 recommendation scale, so a malformed payload could
  be stored as a genuine score of zero. Only real numbers and numeric strings
  are accepted now.

**Why:** We want an honest read on lessons, communication and the app before
next term, and specific criticism is more useful than a star rating. The survey
has to be short and work properly on a phone, since that is where most parents
will open the link.

Automated review of the pull request also flagged that the endpoint was
unauthenticated: any client could skip the form, omit the honeypot field and
post valid payloads repeatedly, each one writing a document and sending an
email. It now requires a verified Cloudflare Turnstile token before the write,
reusing the pattern already used by `/api/register` — the shared verification
helper was extracted to `apps/website/src/lib/turnstile.ts` rather than
duplicated.

**Status:** Live. Merged as
`100cf349e73a28d7cd3c62e9818e32443b2cca81` ([PR 41](https://github.com/tsowmi03/tenacity-platform/pull/41))
and deployed to Vercel production 5 August 2026, per cutover record
[issue 42](https://github.com/tsowmi03/tenacity-platform/issues/42).

Verified against production after deploy: the page renders and carries
`noindex`; the Turnstile site key is present in the deployed bundle; and a
POST carrying a valid payload with a deliberately invalid Turnstile token
returns 403 rather than 500, which confirms the server-side secret is
configured and that verification gates the Firestore write.

**Next steps**

- Confirm one real end-to-end submission — a genuine response stored in
  Firestore and the admin notification email arriving — before sending the link
  to parents. The probe above deliberately stops short of writing.

---

## 2026-08-04 — Instant tab switching in the mobile app

**What changed**

- The bottom-bar tabs now keep their state. The shell used to swap the body
  widget on every tap, which threw away the outgoing screen and rebuilt the
  incoming one from scratch; visited tabs now live in an `IndexedStack` and
  are built lazily the first time they are opened.
- Screens refresh silently when the user returns to a tab, throttled to 30
  seconds, via a new `TabVisibility` widget and `TabVisibilityAware` mixin.
- The Classes screen no longer covers itself with a spinner while reloading
  data it already has. It only blocks on a genuinely cold start; week paging
  keeps its spinner, because the header moves to the new week immediately.
- The parent, tutor and admin dashboards keep their last good data on screen
  during a background refresh, and a refresh that fails no longer replaces a
  working dashboard with the "Dashboard unavailable" screen.
- A week's attendance is now one collection-group query keyed on
  `termId + weekNum` instead of one document read per class, and the week is
  swapped in only once it has loaded rather than cleared up front.
- Added the Firestore rule that collection-group attendance reads actually
  need (`match /{path=**}/attendance/{id}`), plus a `termId + weekNum`
  collection-group index. Both are deployed.
- Trimmed some incidental work: the eligible-subjects lookup now runs only
  for the browse screen that uses it, and the term and class loads run
  concurrently.

**Why:** Moving between screens showed a loading spinner for about a second
even though the controllers are app-level and still held the data — the shell
was discarding the screen that was showing it.

Two unrelated bugs surfaced while doing this. The collection-group query in
`fetchUpcomingClassForParent` had been failing with permission-denied in
production for as long as it had existed, because a path-scoped rule does not
cover a collection-group query; its error was swallowed and reported to
parents as "No upcoming class". And `setState(() => _future = ...)` in the
dashboards' pull-to-refresh returns a Future, which trips a `setState`
assertion in debug builds. Both are fixed here. A third and more serious one
became its own entry — see the attendance week-number split below.

**Status:** Merged pending review on branch `perf/keep-tab-state-alive`.
Verified on the simulator against production: tab switches are instant, scroll
position and the selected day survive a round trip, and the timetable loads
real data. 913 mobile tests, 623 functions tests and 21 Firestore rules tests
pass.

---

## 2026-08-04 — Attendance sessions were recording the wrong week

**What changed**

- `rolloverTermData` now writes `weekNum` on the attendance documents it
  generates. It wrote `weekNumber`, while the class-creation callable
  (`src/classes/attendanceFactory.js`) wrote `weekNum` — the app and the
  backend's own date-propagation code only read `weekNum`.
- Backfilled 614 production attendance documents with a correct `weekNum`,
  via `scripts/backfillAttendanceWeekNum.js` (`npm run
  dryrun:attendance-week-num` to preview). Every one was recoverable from the
  `weekNumber` the rollover had written; none needed guessing. `weekNumber`
  was left in place, because the admin portal still reads it.
- `Attendance.fromMap` no longer defaults a missing week to `0`. It reads
  either field name and falls back to parsing the document id, which is
  `{termId}_W{week}` under every write path.

**Why:** Two write paths had disagreed on the field name since the attendance
model was introduced, and nothing surfaced it. Of 894 production documents,
466 carried only `weekNumber` — scattered through the current and next term,
not confined to old data, because the split reproduced on every term rollover.

The damage compounded quietly. The mobile model read the missing field as week
`0`, and `toMap()` wrote that `0` straight back on the next admin roster edit,
so 148 documents had ended up *permanently storing* week 0. Separately,
`attendanceGeneration.js` throws `failed-precondition` when `weekNum` is not an
integer, so the admin "propagate class dates" flow had been failing on exactly
these documents.

Found by the pre-flight check written for the timetable work above, which was
expected to return zero.

**Status:** Data repaired and verified — all 894 documents now carry a valid
`weekNum`, confirmed by a re-run of the check. The mobile and script changes
are on `perf/keep-tab-state-alive`.

**Next steps**

- Deploy the `rolloverTermData` function change. Until it ships, the next term
  rollover will reintroduce the split. Not urgent — the function only acts at
  a term boundary — but it must land before the current term ends.

---

## 2026-08-03 — Year 11 information sheet download

**What changed**

- Added the Year 11 parent information sheet to the website as a static asset
  at `apps/website/public/Year-11-Information-Sheet.pdf`, served from
  `/Year-11-Information-Sheet.pdf`.
- Linked it from the bottom of the "How classes run" card on
  `/year-11-interest`, as an outline button below the fees, so it sits away
  from the primary "Register interest" action.
- Added an `.info-sheet-btn` class that goes full width and centres its label
  below 620px. The label is too long to stay on one line on a phone, so
  without this it wrapped ragged against the button's left edge.

**Why:** The sheet is the document handed out to parents, and it points back to
`tenacitytutoring.com/year-11-interest`. Parents who arrive at the page from
somewhere else had no way to get the sheet itself to keep, print or forward.

Hosting it on the site rather than Google Drive keeps the URL on our own
domain, avoids Drive's sharing-permission and sign-in failure modes, and
matches how `T&Cs.pdf` is already served.

**Status:** In progress - built and verified locally on branch
`year-11-info-sheet`, not yet merged or deployed.

**Next steps**

- The sheet duplicates the fees and class structure already written into the
  page. If either changes, the PDF has to be re-exported and re-copied into
  `public/` as well — there is no shared source.

---

## 2026-07-31 — Year 11 interest admin screen

**What changed**

- Added a `Year 11 interest` screen to the admin portal at `/year-11-interest`,
  under Operations, so the form's submissions no longer have to be read in the
  Firestore console.
- Led with a demand summary: student counts per course, plus how many schools
  each count spans, and a separate English-by-school breakdown. English groups
  are formed per school, so a combined English total does not tell you whether
  any one school has a viable class.
- Listed the registrations with search, course and school filters, sibling
  submissions flagged as one family, and a detail view showing the parent's
  notes and contact details.
- Added a New / Contacted / Archived workflow so admins can track who has been
  called. Status changes are written straight to Firestore rather than through
  a callable Cloud Function, which keeps this off the Functions inventory.
- Locked the collection down in `firestore.rules`: only admins can read it,
  admins may only change `status`, `archived` and `statusUpdatedAt`, and no
  client can create or delete. The public form writes through the admin SDK,
  which bypasses rules. Tutors, parents and anonymous visitors cannot read it.
- Added a client-side CSV export of the current filtered view.

**Why:** The interest form exists to decide which Year 11 classes to open, and
that decision needs demand aggregated by course and school - not a raw document
dump. Reading it in the Firestore console also meant no way to track which
families had already been contacted.

**Status:** In progress - built and verified locally on branch
`feat/website/year-11-interest-form`, not yet merged or deployed.

**Next steps**

- Deploy the updated Firestore rules before the screen is usable in production;
  until then the portal cannot read the collection.
- `apps/admin-portal/src/backend/year11Courses.js` duplicates the label maps in
  `apps/website/src/lib/year11Courses.ts`. The two apps share no package, so if
  a course, day or year option changes, both files need the change.

---

## 2026-07-31 — Year 11 class interest form

**What changed:**

- Added a public page at `/year-11-interest` where parents can register
  interest in the new Year 11 Maths and English classes. The page carries the
  content from the Year 11 parent information sheet: how classes run, the
  two-tutor model, and the Year 11 fees.
- Captured, per child, the school, current year, whether the student already
  attends Tenacity, the courses wanted, preferred class days and free-text
  notes, plus one set of parent contact details. Up to three children can be
  submitted together.
- Modelled Maths and English identically: Standard cannot be combined with
  Advanced or Extension 1 within a subject, but Advanced and Extension 1 can be
  selected together, since Extension 1 is a separate one-unit course layered on
  top. The rule lives in one shared helper used by both the form and the API,
  so a direct API call cannot submit a combination the form prevents.
- Offered Monday to Friday as preferred days, matching the intended senior
  class hours (Monday to Thursday from 7pm, Friday from 5pm).
- Added `POST /api/year11-interest`, which validates every field against a
  fixed list of allowed course, day and year codes, writes one document per
  child to a new `year11Interest` Firestore collection, and emails the Tenacity
  inbox. The form is deliberately unprotected by a CAPTCHA — it is a
  low-traffic page and the friction was not judged worthwhile.
- Pulled the SendGrid notification email into a shared helper so the new route
  and the existing `/api/send-notification` route use one code path; the
  notification subject line is now caller-supplied, defaulting to the previous
  wording.

**Why:** The Year 11 classes cannot be timetabled until we know each student's
subject, course level and school. Interest is deliberately kept separate from
the existing `enrolments` collection, because a class is only opened once there
is enough committed demand — an expression of interest is not an enrolment.

**Status:** In progress — built and verified locally on branch
`feat/website/year-11-interest-form`, not yet merged or deployed.

**Next steps**

- Submit one real test registration against the Vercel deployment to confirm
  the Firestore write and the notification email. Firebase and SendGrid
  credentials are not available locally, so the write itself is still
  unverified.
- Link the page from the site navigation or a homepage banner once it is live;
  right now it is only reachable by direct URL.
- Watch for spam. The form has no CAPTCHA, so if junk submissions appear, the
  cheapest fixes are a honeypot field or a per-IP rate limit before
  reconsidering Turnstile.

---

## 2026-07-29 — Firestore rules deployed; New enrol picker and feedback-due row

**What changed**

- Deployed the pending `firestore.rules` change to production
  (`tenacity-tutoring-b8eb2`). This was the release blocker: the deployed
  `validFeedbackCreate()` used `hasOnly()`, so it rejected the `classId`,
  `sessionId` and `progress` keys the tutor roll writes, and every roll
  submission would have failed once the V3 build shipped.
- Re-captured `backend/firebase/inventory/source-baseline.json` against the
  deployed hash, and deleted `docs/operations/pending-rules-deployment.md`,
  which existed only to track this.
- **New enrol** on the admin dashboard now opens a picker instead of routing to
  the Classes tab: student, then class, then enrolment type. The class list is
  annotated against the chosen student, so a class they already belong to is
  shown greyed rather than failing at the write, and remaining seats are
  visible before the choice rather than after.
- Both enrolment entry points — the class-side flow and the dashboard's — now
  share one write. The offline guard, already-enrolled handling and
  post-write reload cannot drift apart between them.
- **Feedback due** now appears on the tutor dashboard. It costs one query per
  week: every class shares that week's attendance document id, so a single
  `sessionId` lookup covers them all.

**Why:** The rules deployment was the one item that would have broken
production. The other two were the last non-cosmetic gaps in A01 and T01.

**Status:** Rules are live and verified. The rest is complete on
`feat/mobile/v3-foundation`, not yet merged. 884 mobile tests pass (15 new),
analysis has no errors or warnings, formatting is clean, and the production web
build succeeds. The 18-test rules suite was run against the emulator before
deploying.

**Design notes**

- Feedback is only "due" once the roll is complete. Before that the session
  already shows as an unmarked roll, and listing it twice would put one class
  in both attention slots.
- Only students marked `here` are counted; an away student is owed nothing.
- The feedback read distinguishes "nothing written yet" from "read failed". An
  empty result means every present student is owed a note; a failure raises no
  row at all, rather than accusing a tutor of owing feedback they may have
  already sent.

---

## 2026-07-29 — Admin V3 screens visually accepted

**What changed**

- Product owner visually verified all six admin reference screens (A01
  dashboard, A02 classes, A04 users, A05 messages, A06 invoices — A03 was
  already accepted) plus the S05, S08 and S09 flows underneath them, inside
  the complete `HomeScreen` shell with bottom navigation in frame.

**Why:** These were the last items blocking Phase 4 sign-off; everything else
in the admin experience was implemented and tested but unconfirmed visually.

**Status:** Accepted. `V3_REDESIGN_ROADMAP.md` updated: A02, A04, A05, S05 and
S08 move to `[x]`; A01 and A06/S09 stay `[-]` for reasons unrelated to
visuals — A01 still needs the direct New enrol picker, and A06/S09 still need
a live invoice PDF smoke test.

**Next steps**
- Deploy the release-blocking Firestore rules change before any build that
  depends on the new feedback keys. *(Done 29 Jul 2026.)*
- Run the live invoice PDF smoke test. *(Done 29 Jul 2026.)*
- Build the New enrol → existing-student picker for A01. *(Done 29 Jul 2026.)*

---

## 2026-07-29 — Last reachable legacy mobile flows moved to V3

**What changed**

- Rebuilt the remaining admin class workflow on V3 sheets: class options,
  roster and weekly bookings, student enrolment, tutor assignment, waitlist
  promotion, feedback, cancellation, and class creation.
- Rebuilt the remaining admin billing workflow on V3 surfaces: invoice console
  and detail, search/filter/sort and bulk actions, due-date selection,
  creation, review, line-item editing, and finalisation.
- Replaced direct confirmation dialogs across announcements, inbox, class
  roll, settings, people, classes, and invoices with one shared V3
  confirmation sheet. The chat attachment chooser now uses the same V3
  sheet and quick actions instead of the last Cupertino action sheet.
- Removed the unused pre-redesign student-search helper and its
  `multi_select_flutter` dependency.
- Hardened the writes behind the new surfaces. Class creation is one backend
  transaction with a stable client id. Invoice creation and feedback reuse
  stable request ids after ambiguous responses. Swap, absence, waitlist,
  person, settings, roll, and invoice actions now lock their full route while
  pending and refresh after ambiguous or partial results.

**Why:** The role-level screens were already redesigned, but an admin could
still cross into the old interface while managing a class or creating an
invoice. Direct Material and Cupertino dialogs also remained in shared flows.
Those were the last reachable visual seams from the pre-redesign app.

**Status:** Complete on `feat/mobile/v3-foundation`, not yet merged. A source
scan finds no Material or Cupertino dialog or action sheet anywhere in
`lib/src` — no `showDialog`, `AlertDialog`, `CupertinoActionSheet` or date/time
picker dialog remains — and the only `showModalBottomSheet` call is the one
inside the shared `AppBottomSheet` helper. (Ordinary page navigation still uses
`MaterialPageRoute`, and two `PopupMenuButton` menus are deliberate V3
affordances in the new admin console and roster.) All 869 mobile tests, 589
backend unit tests, and 84 backend emulator tests pass. Formatting is clean,
analysis has no errors or warnings (3 existing information findings), and the
production web build succeeds.

**Next steps**

- Product-owner visual acceptance of the completed admin flows and a live
  invoice PDF smoke test. These are acceptance checks, not remaining legacy
  code.

---

## 2026-07-29 — Deleted the dead legacy code left by the redesign

**What changed**
- Audited the mobile app for anything left over from the pre-redesign
  interface, then deleted everything that no user could actually reach —
  15 files and about 2,850 lines.
- The old dashboard, the old user list and user detail screen, and the old
  class timetable layout are gone. Each had been kept as a safety net for a
  user whose account type the app did not recognise, but such an account never
  reaches those screens: the app shows it a "contact support" page first. The
  net could not catch anything.
- Payslips are gone — two screens and all their supporting code. The feature
  had no way in from anywhere in the app and no server support behind it,
  though it was still being set up in memory on every app launch.
- Also removed: a developer log viewer with no entry point, an empty file
  checked into a stray folder, and five small unused helpers.
- Updated the redesign roadmap to match, including correcting its claim that
  these screens were still reachable.

**Why:** The redesign has replaced every screen the three account types
actually use, but the old versions were still sitting in the codebase behind
guards that could never fire. Keeping them made the app look less finished
than it is, made the class timetable file nearly twice the size it needed to
be, and left a reader unsure which version was the real one.

**Status:** Complete on the `feat/mobile/v3-foundation` branch, not yet merged.
No behaviour changed: the test suite is 762 tests before and after, and none
of them referenced any deleted code — which is itself the evidence none of it
was reachable. Formatting, analysis and the web build all pass.

**Next steps**
- The two reachable admin clusters named here were completed later on
  29 Jul 2026; see **Last reachable legacy mobile flows moved to V3** above.

---

## 2026-07-29 — Two tutors can now mark one roll

**What changed**

- Most classes are taught by two tutors. They can now each work through their
  half of the class on their own phone, and both sets of marks are kept. Until
  now, whoever saved second wiped the other one's work.
- Marking a student **Away** no longer removes them from the class for that
  week. It used to free their seat, so a parent could book a spot that was not
  really free, and it sent admins a "student removed from class" alert every
  time — neither of which had anything to do with the tutor marking a roll.
- The roll count is now honest while a roll is being marked. It used to show
  "NO ROLL" until the whole class was finished, because the app could not tell
  a roll nobody had started from one where everybody was away. It can now, so a
  half-marked roll reads "ROLL 3/6".
- Two tutors writing feedback about the same student in the same lesson now
  overwrite each other rather than sending the family two separate notes.
- The attendance report was reading the same list, so once absent students
  stopped being removed from it every session would have looked fully attended.
  It now reads the roll properly, and still reads older sessions the old way.
- A one-off script is ready to fill in the roll for sessions that were marked
  before this change. It has not been run yet.

**Why:** All three problems had one cause. A single list on the session was
being used to mean two different things — who is booked in, and who turned up —
so recording the second destroyed the first.

**Status:** Built on `feat/mobile/roll-marks`, not merged. 762 mobile tests and
586 backend tests pass, and the full check passes. Tried on the phone against
real data: marked one student, saved, reopened the roll from scratch and marked
a second — both were still there, and the class still showed 4/4 seats after
the away mark. Two students on the Monday 5:00 Years 5–10 session are now
marked (Elijah here, Ethan away) as a result of that test; the roll is still
listed as needing attention, so it can be corrected when it is marked properly.

**Next steps**

- Run the backfill for already-marked sessions: `npm run dryrun:roll-marks`
  first, then `npm run backfill:roll-marks`. Blocked on local Google
  credentials having expired — needs `gcloud auth application-default login`.
- Decide whether the roll should offer a "mark everyone here" button. Opening a
  roll used to show every student as present by default; it now starts blank,
  which is what makes the counts true but costs a tap per student when the
  whole class turns up.

---

## 2026-07-28 — Admins now use the proper roll screen

**What changed**

- Marking attendance as an admin now opens the same screen tutors use — the one
  drawn in the redesign, with Here/Away, a progress marker and a feedback box
  per student. Admins had still been getting the old dialog.
- The old dialog was doing two different jobs at once: marking the roll, and
  adding or removing students from the class. The redesign treats those
  separately, so the menu now does too — "Mark the roll" and "Enrolments".
- If a class has no session for that week yet, or the week has been cancelled,
  "Mark the roll" is greyed out and says why, rather than looking available.

**Why:** A correction. The redesign already had a screen for marking a roll, and
it was already built for tutors. The previous two entries improved the old admin
dialog when the right answer was to stop using it for this job.

**Status:** Built on `feat/mobile/v3-foundation`, not merged. 745 tests pass
(up from 741) and the full check passes. Checked on the phone: an admin now
opens the proper roll screen, with saving correctly unavailable until the roll
is filled in. Nothing was saved.

**Next steps**

- Still on the old design: adding and removing students from a class, assigning
  tutors, the waitlist, and adding a class.

---

## 2026-07-28 — Removing a student made clearer and shorter

**What changed**

- Removing a student from a class used to be: tap an unlabelled red bin, pick
  the only option offered, then confirm. The middle step was pointless — it
  never had more than one real choice — and the only red text on it was
  "Cancel", so the way out looked more dangerous than the removal.
- It is now one step. The button says what it does, and the confirmation states
  whether the student is being taken off the class from now on, or just for this
  week — which are very different things and previously read almost the same.

**Why:** Found by opening the screen as an admin. Two unlabelled icons sat next
to each student's name with no way to tell what either would do.

**Status:** Built on `feat/mobile/v3-foundation`, not merged. 741 tests pass
(up from 738) and the full check passes. Checked on the phone up to the
confirmation, then backed out without changing anything.

**Next steps**

- The rest of that screen is still on the old design: the attendance
  checkboxes, "Add Student", and the feedback box. So are the tutor,
  waitlist and add-class screens.

---

## 2026-07-28 — Class actions rebuilt; two dangerous ones fixed

**What changed**

- Rebuilt the menu that opens when an admin taps a class. It used to be five
  plain lines of text; each option now says what it will actually do.
- **Fixed a genuinely dangerous pair of buttons.** The menu had "Cancel This
  Session" and, directly beneath it, "Cancel Class" — same red, same first word.
  The first drops one week and can be undone. The second *permanently deletes
  the whole class and unenrols every student in it*, and the only hint was the
  word "(delete)" in the confirmation. Afterwards it said "Class cancelled",
  which is not what happened.
  - It is now "Delete this class", it tells you how many students it will
    unenrol, and it says "Class deleted" when it is done.
- **Fixed the weekly cancellation having no confirmation at all.** It went ahead
  the instant it was tapped, so one mis-tap cancelled that week's class for
  every family booked in. It now asks first, and says plainly that other weeks
  are unaffected.
- The two actions are now clearly different: cancelling a week is amber and
  reversible, deleting a class is red with a bin icon and warns it cannot be
  undone.

**Why:** These were the most damaging buttons in the admin app, sitting side by
side, nearly identically labelled, with the safer one guarded and the
destructive one not.

**Status:** Built on `feat/mobile/v3-foundation`, not merged. 738 tests pass
(up from 726) and the full check passes. Checked on the phone as far as the
confirmation, then backed out without changing anything.

**Next steps**

- Four screens behind this menu are still on the old design: editing students
  and attendance, assigning tutors, the waitlist, and adding a class.

---

## 2026-07-28 — First real admin run-through; four fixes

**What changed**

Went through the four new admin screens signed in as a real admin, on real
data, for the first time. Everything so far had been checked one screen at a
time against made-up examples. Four things were wrong, and all four could only
have shown up this way:

- **The dashboard said "8 need action" but listed three.** The list is capped,
  which is right for a dashboard, but it said nothing about the other five and
  there was no way to reach them. It now ends with "5 more rolls outstanding",
  which opens the timetable.
- **On the class timetable, class rows were cut off mid-word** when two tutors
  were assigned — which is normal here. The seat count is now written more
  compactly, and the line wraps instead of truncating when it still does not fit.
- **A family on the billing screen was listed as "I family".** Their name is
  recorded as "Monica I", and the screen was taking the last word as a surname.
  It now shows the name as recorded when the last word is just an initial.
- **Invoice numbers were showing as bare numbers** — "350" sitting next to
  "$700.00", which reads like a second amount. They now show as "INV-350".

**Why:** Every one of these is a case real records produce and invented examples
do not: a busy day, two tutors on a class, a name recorded with an initial, and
invoice numbers stored without a prefix.

**Status:** Fixed and tested on `feat/mobile/v3-foundation`, not merged. 726
tests pass (up from 719) and the full check passes. Still awaiting sign-off.

**Next steps**

- The tutor dashboard has the same "count says more than the list shows"
  problem. It is tracked separately rather than changed while the admin screens
  are under review.

---

## 2026-07-28 — Admin account screen rebuilt

**What changed**

- Rebuilt the screen an admin sees when they tap a person: contact details, the
  family's lesson credits with an edit button, their children (tap to see which
  classes each is in, and to remove them), the family's invoices, and the
  account-deletion actions.
- **Nothing about what these actions do changed.** Editing credits, removing a
  student, deleting an account and opening an invoice PDF all go through exactly
  the same code as before, still refuse to run with no connection, and still ask
  for confirmation first.
- The warning before deleting an account is now written for the case at hand.
  Deleting a parent says plainly that it also deletes their children; deleting a
  tutor no longer mentions students at all.
- Only this family's invoices are shown. The screen previously drew from a list
  that could still be holding a different family's billing.
- Fixed a layout fault spotted on the phone: every invoice row had an empty gap
  down its left side, left by a component that reserves space for a time.

**Why:** This screen sits directly behind the new admin people directory, so
tapping someone dropped straight from the new design onto the old one.

**Status:** Built on `feat/mobile/v3-foundation`, not merged. 719 tests pass
(up from 707), and the full check passes. Seen on a phone but not signed off.

**Next steps**

- Sign it off along with the four admin screens.
- The class-editing forms and invoice creation/review are the last screens still
  on the old design.

---

## 2026-07-28 — Admin billing console; all screens now redesigned

**What changed**

- Rebuilt the admin billing screen: total outstanding at the top, filters for
  all/overdue/unpaid/paid, a list of overdue families and a list of recent
  payments. Overdue invoices are graded — red once a family is more than a week
  late, amber before that.
- **Replaced the "send reminders" buttons with something true.** The design had
  a button to chase all overdue families, a chase button on each row, and a
  count of how many reminders each family had received. Reminders already go out
  automatically, nothing is recorded when one is sent, and there is no way to
  send one by hand — so all three were dropped. Each overdue row now says when
  the next automatic reminder is due, which is something the app can actually
  work out. Tests pin this to the real schedule, so if the reminder timing ever
  changes they fail first.
- The existing full invoice list — searching, sorting, selecting several at
  once, bulk actions — is untouched and reached through "View all invoices".
  Only the summary screen in front of it is new.
- Fixed a rendering fault caught on the phone: the coloured edge on each overdue
  card was built in a way Flutter refuses to draw at all, which would have
  crashed the screen.

**Why:** This was the last screen in the redesign. With it done, every screen
in the app — for families, tutors and admins — is on the new design.

**Status:** Built on `feat/mobile/v3-foundation`, not merged. 707 tests pass
(up from 677), and the full check passes. Seen on a phone but not signed off.

**Next steps**

- Sign off the four admin screens together. None of them has been seen with the
  row of tabs at the bottom of the screen, so that is worth checking in one go.
- Some deeper screens are still on the old design: the account detail screen,
  the class-editing forms, and invoice creation and review. They are the
  remaining work.

---

## 2026-07-28 — Admin people directory on the V3 design

**What changed**

- Rebuilt the admin list of everyone in the system, with separate tabs for
  parents, students and tutors. Parents show their children and how many lesson
  credits they hold; students show their year and subjects.
- Searching matches a person's details as well as their name, so a parent can
  be found by typing their child's name.
- **The only badge shown is "overdue"**, worked out from a family's own unpaid
  invoices. The original design also had "active" and "trial" badges; nothing in
  the system records either, so they were dropped rather than faked. The design
  also had a button to create a new account, which the app cannot do.
- If the invoice check fails, nobody is marked overdue rather than everybody —
  a wrong accusation about money is worse than a missing badge.
- Tapping someone opens the same account screen as before, so editing credits,
  enrolments, invoices and account deletion all behave exactly as they did,
  including their confirmation prompts.

**Why:** This is how admins find a family when a parent calls. It is also the
last people-facing screen on the old design.

**Status:** Built on `feat/mobile/v3-foundation`, not merged. 677 tests pass
(up from 650), and the full check passes. Seen on a phone but not signed off.

**Next steps**

- Sign it off.
- The account screen behind a person is still on the old design; it is rebuilt
  with the remaining admin work.

---

## 2026-07-28 — Admin class timetable on the V3 design

**What changed**

- Rebuilt the admin class timetable, the last screen still on the old design
  for any of the three roles. It shows one day at a time, with classes grouped
  by the time they start, and marks whichever group is running right now.
- Each class shows its tutor, how many of its seats are taken, and its state:
  running, no roll marked, done, full, seats left, or cancelled. Seats count
  visiting students, not just the regulars.
- **Nothing about how classes are managed changed.** Tapping a class opens the
  same menu as before — students, tutors, waitlist, cancel — and "Add a class"
  opens the same form. Only the screen around them is new, which is deliberate:
  rewriting that behaviour is where a redesign breaks things.
- Added a second way to read the day: by tutor instead of by time, which
  answers "who is teaching what today". This replaces a Rooms view in the
  original design that Tenacity has no use for, since it has one room.
- Checked on a phone, which again caught something the tests did not: in the
  by-tutor view there was no way to tell a class happening right now from one
  that finished earlier that morning, because both are labelled "no roll" and
  that view has no clock times to read from. Live classes are now highlighted
  in both views.

**Why:** The admin timetable is the busiest screen in the app — every class,
every day. Getting it onto the new design finishes the visual work for all
three roles.

**Status:** Built on `feat/mobile/v3-foundation`, not merged. 650 tests pass
(up from 618), and the full check passes. Seen on a phone but not signed off.

**Next steps**

- Sign it off.
- Handling two admins editing the same class at once is still to do; it comes
  with the rest of the class-management work.

---

## 2026-07-28 — Admin dashboard on the V3 design

**What changed**

- Admins now get their own dashboard instead of the old shared one — the last
  role still looking at the pre-redesign home screen. It leads with how many
  classes run today, how many things need action, and how much money is
  outstanding, then lists what needs doing, what is running right now, and the
  three jobs admins start most often.
- **The roll indicator only claims what it can prove.** A class shows a figure
  like "5 of 6 here" once a tutor has actually confirmed the roll. Until then it
  says "no roll" rather than a number, because a session where nobody has been
  marked yet and one where every student was away look identical in the stored
  data — printing "0 of 6" for both would state a guess as a fact.
- A class is only chased for a missing roll once it has finished, so a lesson
  still in progress is never flagged.
- A visiting student can no longer produce a nonsense figure like "7 of 6": the
  total counts everyone the tutor actually saw, not just the regulars.
- Fixed a shared layout component that could only lay out buttons two per row,
  which drew the admin design's row of three as two plus a stray half-width one.
- Checked it on a phone, which caught something the automated tests missed: the
  name of the tutor taking each class was being cut off the end of every row, so
  an admin could not see who was teaching. It now sits on the second line, which
  had spare space. The tests had only checked short, made-up class names.

**Why:** The admin experience is the last of the three to be redesigned, and the
dashboard is where it starts. The roll indicator is called out because it was
the one place the design asked for a number the system cannot honestly produce.

**Status:** Built on `feat/mobile/v3-foundation`, not merged. 618 tests pass
(up from 593), formatting, analysis and the production web build are all clean.
Checked on an iPhone 16 Pro at the exact size the designs were drawn at, but not
yet signed off.

**Next steps**

- Sign it off. Worth deciding one thing while looking: longer class names are
  cut short on the class rows, the same as on the parent and tutor screens.
- Two shortcuts are interim: "Add class" and "New enrol" open the classes screen,
  where both jobs are done today. They get direct entry points when the admin
  classes screen is rebuilt.
- The screen was viewed on its own, so the join between it and the row of tabs
  at the bottom has not been seen yet. Worth a glance when signing off.

---

## 2026-07-28 — Tutor experience accepted; admin phase opened

**What changed**

- The product owner signed off on all six tutor screens. The redesign tracker
  now shows ten of sixteen screens finished: every parent screen, every tutor
  screen, and admin announcements.
- The tutor dashboard is the one screen still marked unfinished, and only for
  a reason nothing on screen shows: it cannot yet tell which classes are still
  owed written feedback, because that needs a query the dashboard does not make.
- Before starting admin work, audited the five open questions the admin designs
  depend on, checking each against what the system actually stores today rather
  than what the design assumes. Four of the five turned out to be designs for
  features that do not exist, and all five are now decided:
  - **Cover for an absent tutor** — an admin can already swap the tutor on a
    single week's class, but there is no way for a tutor to report an absence,
    no request for cover, and nobody notified. *Decision: dropped from the
    redesign.* Swapping a tutor stays exactly as it is; the app simply will not
    claim to manage cover.
  - **One-off booking approval** — there is none. A one-off booking takes effect
    immediately, so the design's approval queue has nothing to queue. *Decision:
    show the count for information only, with nothing to approve.*
  - **Account status** — the design shows pills like active, trial and
    suspended. No such field exists on any account. *Decision: show only whether
    a family is behind on payment, worked out from their invoices. The other
    three are dropped.*
  - **Invoice reminders** — these already go out automatically every morning:
    a week before the due date, on the day, and weekly once overdue. Nothing is
    recorded about them afterwards, and an admin cannot trigger one by hand.
    *Decision: no send button — it could not report whether it worked, and would
    risk chasing a family twice. The screen shows when the next reminder is due
    instead.*
  - **New enrol shortcut** — the app can enrol an existing student into a class,
    but nothing in it creates a new family. *Decision: it enrols an existing
    student. Signing up a new family stays outside this project.*

**Why:** The redesign has a standing rule that a control with no real data
behind it is not shipped — an earlier tutor feature was dropped for exactly this
reason. Checking first means the admin screens get built once, against what the
system can actually support.

**Status:** Tutor phase complete and accepted. Admin phase open and unblocked —
all five questions decided, no admin screens built yet.

**Next steps**

- Build the four remaining admin screens: dashboard, classes, users, invoices.
- Confirm the admin message list needs no work. It shares the design the
  parents and tutors already use, so it is expected to be finished already.

---

## 2026-07-28 — Student details, feedback colour, and bounded navigation

**What changed**

- The student record only showed feedback and classes. It now leads with a
  details section: year, subjects, and the most recent progress a tutor
  recorded. The subjects field was already on the student record and had
  never been shown anywhere; the primary parent is now marked and listed
  first among the family, for the same reason.
- Feedback notes were entirely grey — a wall of cards with no way for the eye
  to land anywhere. The tutor's name is now shown in brand blue, both in the
  full feedback history and on the student record.
- Tapping a student's parent, then that parent's child, and so on, used to
  stack the same two people over and over — a tutor bouncing between a
  student and their parent a few times needed a dozen back-taps to get out.
  Reopening someone already on screen now returns to them instead of adding
  another copy.

**Why:** Direct feedback after the previous release — the student screen was
missing information that was already being loaded and thrown away, the
feedback cards were visually flat, and the back-navigation problem made the
new screens tedious to use in practice.

**Fixed along the way:** the first version of the navigation fix looked
correct but silently did nothing — it checked what was already open using a
method that can only ever see the most recent screen, not the full stack. The
test written for it caught this before it shipped.

**Status:** Complete on `feat/mobile/v3-foundation`, not yet merged. 593 tests
pass. Verified on device: four hops around the student/parent loop, then one
back press returns to the list.

---

## 2026-07-28 — Legacy student, parent and feedback screens replaced

**What changed**

- Tapping a student in the tutor directory used to jump straight to their
  feedback list. It now opens a proper student record — latest feedback
  shown in full, their classes, and their family — with a direct shortcut
  into the full feedback history still available.
- Tapping a parent used to open the old screen shared with admins, which
  included a billing section that could never actually load for a tutor
  (tutors are not allowed to read invoices, so it silently failed every
  time). The new parent screen drops billing entirely and shows contact
  details, children, and a message shortcut.
- The feedback history screen itself was rebuilt to match the rest of the
  app, for every role that uses it — parents, tutors, admins, and the push
  notification that links into it.

**Why:** The last two screens in the tutor experience still on the old
design, and one of them (parent details) was quietly trying to load data
tutors were never allowed to see.

**Fixed while testing:** both new screens loaded their data in a way that
resubscribed every time the screen redrew, which left them stuck showing
placeholders even after the real data had arrived.

**Status:** Complete on `feat/mobile/v3-foundation`, not yet merged. 581 tests
pass. Verified on device against real student and parent records.

---

## 2026-07-28 — Last legacy parent surfaces moved to V3

**What changed**

- Rebuilt the parent booking flow — choosing an action on a class, choosing
  which children it applies to, choosing a class to swap into, and confirming
  what it costs — as four sheets on the V3 design, over a new shared
  `AppBottomSheet`.
- Pulled the booking rules out of the screen into pure functions: which options
  a class offers, and the confirmation wording that turns lesson tokens into
  money. That wording was previously built inline inside the sheet and could
  not be tested at all; it now has 35 tests behind it.
- Reworded the flow. The sheets used to show internal names — "Swap (This
  Week)", "Enrol permanent", "Confirm 'Notify of absence'". Each option now has
  a plain label, a line saying what it commits to, and a confirm button named
  for the action. An unavailable option shows its reason inline instead of
  looking tappable and answering with a pop-up message.
- Rebuilt the "new message" contact picker, which was the last screen a parent
  could reach that still used the old design.
- Replaced the two app-wide offline notices — the red pop-up when an action
  needs a connection, and the brown "offline mode" bar — with brand-styled
  ones, and gave offline empty sections copy that says the data could not be
  reached rather than that there is none.

**Why:** These were the last parts of the parent experience still on the old
design. Every screen and dialog a family can reach now looks like one app.

**Fixed along the way**

- **Parents could not start a conversation at all.** Loading contacts fetched
  the parent list before the staff list in one step, and the security rules
  correctly refuse to let a parent list other parents — so the whole fetch
  failed and the picker was always empty. The two lists now load independently.
  On device this went from 0 contacts to 8.
- A crash when a family opened a class in a week whose attendance record did
  not exist yet.
- The child-selection list refetched every child's name on each tap, flashing
  "Loading..." over the names.
- A swap that failed silently closed its sheet and looked like it had worked.

**Status:** Complete on `feat/mobile/v3-foundation`, not yet merged. 484 tests
pass, analysis has no errors or warnings. Verified on an iPhone 16 Pro
simulator against real bookings; no booking was actually confirmed, since the
test account belongs to the business. Visually accepted 2026-07-28 — see the
entry below.

---

## 2026-07-28 — Tutor experience and the tutor-session contract

**What changed**

- Built the tutor's teaching week: the classes they are assigned to, grouped by
  day, each showing whether its roll still needs marking, with a count of
  outstanding rolls in the header.
- Built the class roll: mark each student here or away, record how they went,
  and write a note home — all in one screen, replacing a shared checkbox sheet.
- Built the tutor's directory. Tutors can look up every student and parent;
  a "This week" tab holds the people they are actually teaching right now and
  opens by default, and in the full lists their own students are marked and
  sorted to the top. Each student row has a shortcut into their feedback.
- Added the data the above needed. Attendance records now say explicitly who
  confirmed a roll and when. Feedback records now say which class and session
  they came from, and how the student went.
- The messages screen needed no work: the tutor design is the same inbox the
  parent rebuild already produced.

**Why:** Tutors were still on the old design for everything except
announcements, and the app had no reliable way to tell whether a roll had
actually been marked.

**Fixed along the way**

- **A roll that failed to save reported success.** The write swallowed its
  error, so a tutor could mark a class, see no complaint, and have nothing
  saved.
- **"Roll marked" was a guess.** It was inferred from who last touched the
  record, so an admin adding a student silently marked the roll done on the
  tutor's behalf — and a tutor who saved a roll unchanged was still chased for
  it.
- Two found on device: student year levels are stored inconsistently and came
  out as "Year Year 7"; and a class row said 2 students while the roll it
  opened showed 3.

**Status:** Complete on `feat/mobile/v3-foundation`, not yet merged. 548 tests
pass, plus the rules suite. Every screen checked on an iPhone 16 Pro against
real data. The roll was driven end to end but never saved — the test account
writes real feedback to real families.

**Next steps**

- **Deploy the Firestore rules before this ships.** Without it every roll a
  tutor saves fails. *(Deployed 29 Jul 2026 — see that day's rules-deployment
  entry.)*
- Product-owner visual sign-off on the six tutor screens.
- The tutor dashboard still cannot show which feedback is outstanding; that
  needs a query it does not yet make.

**Excluded by decision:** the reference design's tutor "Availability" and
"Request a schedule change" controls are not built. Nothing exists behind
them — no availability record, no approver, no notification.

---

## 2026-07-28 — Parent UX accepted; payment card work deferred

**What changed**

- Fixed the new-chat search box: closing the picker reset the visible search
  field but not the filter behind it, so reopening it after searching "mar"
  still showed only that one match instead of the full contact list. The
  filter now lives with the screen instead of on the shared account
  controller, so it cannot outlive the screen or bleed into the admin user
  list.

**Why:** Found while confirming the picker as part of today's full parent
walkthrough.

**Status:** The parent experience — dashboard, timetable, invoices, messages,
booking sheets, login, and the offline states — has been visually verified end
to end and is accepted. Nothing further is scheduled for parent UX except the
payment card work below.

**Decision:** the two outstanding payment/invoicing backend items — adding
card brand and last four digits to payment records (needed for `Visa
····4242` in invoice history) and confirming the amount-due rounding rules —
are deliberately deferred to the end of the redesign rather than done now.
Tracked in `apps/mobile/V3_REDESIGN_ROADMAP.md` §7 as P00.

---

## 2026-07-27 — V3 profile, settings and account forms

**What changed**

- Rebuilt the shared profile and settings routes on the V3 navy-header and
  content-sheet system for parent, tutor and admin accounts.
- Parent profiles now show lesson tokens, expandable students, subjects and
  class enrolments. The external enrolment action remains available even when
  no students are linked. Tutor/admin profiles omit parent-only data.
- Added role-aware notification settings with per-toggle saving states,
  duplicate-write protection and retryable inline failures. Account, password,
  legal and confirmed account-deletion actions remain available.
- Rebuilt edit-profile and password forms with current-value prefilling,
  stronger validation, password visibility controls, disabled duplicate
  submissions, safe Firebase error copy and durable completion states.
- Fenced profile/settings reads by signed-in account and ignored superseded
  async work. Profile loads are scheduled after build, student class requests
  are cached per route visit, and controllers no longer notify after disposal.

**Defects fixed**

- Profile and notification loads could publish into the next signed-in
  account, and failed profile reads could leave the route spinning.
- Parent accounts with no linked children had no path to enrol a student.
- Rebuilding an expanded child refetched the same class list.
- Edit profile initially exposed blank writable fields and could overwrite
  existing data before its background read finished.
- Settings fetched parent notification data for every role and accepted
  duplicate writes for the same toggle.
- Password and profile failures exposed raw backend messages, while successful
  writes disappeared immediately in a transient snackbar.
- Account deletion attempted a second logout after the backend had removed the
  authentication record.

**Status:** S10 complete on `feat/mobile/v3-foundation`. All 385 Flutter tests
pass, including 25 new controller/view/form regressions. Focused analysis is
clean; full analysis has no errors or warnings and 57 remaining info-level
findings. The live iPhone 16 Pro route was verified through profile, student
expansion, settings, edit profile, password, read-only terms and back to
Classes, with no provider build-phase error or layout exception. No profile or
credential data was changed during the Simulator pass.

**Next steps**

- Finish the parent booking dialogs and confirmation/error surfaces in S07.
- Close the signed-out offline-state gap in S01.

---

## 2026-07-27 — V3 parent invoice payment surfaces

**What changed**

- Completed the parent payment half of S09 without changing the callable
  contract: single-invoice and pay-all intents still use the existing Stripe
  Payment Sheet and backend verification path.
- Replaced transient snackbars with V3 inline outcomes for payment received,
  user cancellation, sheet failure and an unconfirmed receipt. An unconfirmed
  invoice cannot be paid again; the parent can check the same intent again
  while PDFs remain available.
- Coalesced PDF prefetch and open requests, added an opening state and made a
  missing or invalid PDF a durable error.
- Made invoice loading retryable. `InvoiceController` now cancels its previous
  parent/admin subscription, ignores stale emissions, reports stream errors
  and cancels the active listener on disposal.
- Scoped asynchronous payment and PDF outcomes to the parent that started them,
  so a slow completion cannot appear after the signed-in account changes.
- Reused the app's existing `AuthController` in `InvoiceController` instead of
  constructing a second auth controller with its own asynchronous load.

**Defects fixed**

- Cancelling the Stripe sheet was reported as `Payment failed`, even though no
  charge was made.
- A failed verification immediately re-enabled Pay now, allowing a parent to
  create another payment while the first receipt could still be settling.
- PDF prefetch ran from `build` and did not track in-flight work, so rebuilds
  could generate or fetch the same document more than once.
- Every visit to an invoice screen added another uncancelled stream listener.
  Parent and admin listeners could then overwrite the same controller state.
- A stream error left the invoice screen loading forever.
- A payment sheet or PDF request that completed after an account change could
  have updated the next parent's screen.

**Status:** Parent payment surfaces complete on
`feat/mobile/v3-foundation`; S09 remains in progress because invoice
creation, line-item review and finalisation are still legacy. All 360 Flutter
tests pass. Focused analysis is clean; full analysis has no errors or warnings
and the same 73 existing info-level findings. The live paid-history route and a
non-persisting unpaid/pay-all/pending preview were verified on iPhone 16 Pro
without a runtime or layout exception. The Simulator was restored to the
normal signed-in app afterward.

**Next steps**

- Continue the remaining parent detail flow with S10 profile and settings.
- Complete S09 creation/review/finalisation with the admin invoice work.

---

## 2026-07-27 — V3 terms acceptance and announcement sign-off

**What changed**

- Rebuilt Terms & Conditions as a V3 reader with a navy header, current-version
  badge, white content sheet, sticky reading progress, markdown styling,
  changelog context and an explicit document-end marker. Settings uses the same
  screen in read-only mode.
- Kept acceptance behind a full-document scroll. Short documents that already
  fit now unlock correctly. The footer blocks duplicate submissions and keeps
  the user at the gate with inline feedback if Firestore rejects the write.
- Added retryable loading and cached-offline Remote Config behaviour. A missing
  or placeholder document fails visibly instead of leaving an indefinite
  spinner.
- Terms status is checked after build for every signed-in account. Acceptance
  state can no longer leak across logout/login, and a slow status response for
  the previous account cannot overwrite the current account.
- Recorded the product owner's visual acceptance of the tutor/admin
  announcement feeds, detail and editor. T04, A03 and S03 are complete in the
  mobile roadmap.

**Defects fixed**

- A terms document shorter than the viewport had a zero scroll extent, so the
  old screen left Accept disabled forever.
- `AuthWrapper` checked terms only once for the lifetime of the widget. Changing
  accounts could reuse the previous user's accepted state.
- Version comparison parsed every dot-separated token with `int.parse`, so a
  labelled or malformed version could crash the changelog panel.
- Acceptance had no in-flight or failure state. Repeated taps could submit more
  than once, and a rejected write had no durable feedback.

**Status:** Complete on `feat/mobile/v3-foundation`. All 348 Flutter tests pass,
including 19 new terms data/controller/widget/lifecycle tests. The production
web build succeeds. `flutter analyze` has no errors or warnings; 73 existing
info-level findings remain. The real Remote Config v1.0.1 document was checked
on iPhone 16 Pro from 0% to 100%, including links and the end marker, with no
runtime exception. A non-persisting gate preview confirmed the disabled
acceptance footer without changing the signed-in account's terms record.

**Next steps**

- Continue the remaining parent detail work with S09 invoice payment surfaces,
  followed by S10 profile and settings.

---

## 2026-07-27 — Defer the Classes auth refresh until after build

**What changed**

- `TimetableScreen` no longer calls `AuthController.refreshCurrentUser()` from
  `initState`. The refresh now starts in the screen's existing post-frame data
  callback.
- `refreshCurrentUser` sets its loading state and notifies synchronously before
  its first `await`. Starting it while the Classes destination's keyed subtree
  was mounting attempted to dirty the Auth Provider mid-build and raised
  Flutter's `setState() or markNeedsBuild() called during build` exception.
- Added a navigation regression test that switches into Classes with auth and
  timetable controllers that deliberately notify listeners synchronously.

**Status:** The route-transition regression test passes. All 329 Flutter tests
pass, the production web build succeeds, and `flutter analyze` reports no
errors or warnings (74 existing info-level findings remain).

---

## 2026-07-27 — Defer dashboard loads until after build

**What changed**

- Parent and tutor dashboards now schedule their initial data load after the
  first frame rather than starting it from `didChangeDependencies`.
- The previous path called `AnnouncementsController.loadAnnouncements` while
  `DashboardRouter` was still building. Its immediate loading notification
  attempted to dirty the Provider scope mid-build and raised Flutter's
  `setState() or markNeedsBuild() called during build` exception.
- Dashboard loads are coalesced so repeated dependency changes within one frame
  do not queue duplicate requests. Account-id changes still start a fresh load,
  and manual pull-to-refresh remains immediate.

**Status:** The parent and tutor regression tests pass with an announcement
controller that deliberately notifies listeners synchronously. All 328 Flutter
tests pass, the production web build succeeds, and `flutter analyze` reports no
errors or warnings (74 existing info-level findings remain).

---

## 2026-07-27 — V3 announcement detail and admin management

**What changed**

- Rebuilt announcement detail as a V3 surface with the complete linkified body,
  audience and archive state, readable date, loading/not-found/retry states,
  and safe external-link failure feedback.
- Rebuilt the admin composer for both create and edit: validated title/body,
  all four stored audiences, explicit publish/archive state, and a stable
  saving state. Admins can edit and archive/restore from the list or detail,
  and permanently delete from either route after confirmation.
- Added audit actions for announcement update, archive and restore. Local list
  state is replaced only after Firestore accepts the mutation, so failed writes
  leave the visible announcement intact.

**Three defects fixed**

- Creating an announcement with the old Archived checkbox still sent the push
  notification to its audience, even though Rules then hid the document from
  them. The shared notification path now suppresses archived creations,
  including legacy direct writes that reach the create trigger.
- Opening a notice updated the user's read ids, but the navigation badge kept
  its old copied boolean until another indicator refresh. The shell now derives
  that badge from current announcements and current read ids, scoped to the
  signed-in role, so it clears as soon as the read write succeeds.
- The old stateless detail scheduled a mark-read write after every build. A
  rebuild before the first request completed could schedule the same write
  again. Detail now makes one attempt per open and retries only after a real
  write failure.

**Contract boundary:** The admin design's aggregate `Read by X / Y` line stays
out. Current data records read announcement ids on each user but has no stored
audience denominator or aggregate receipt query. Edit and archive/restore need
no schema change: the existing fields and admin Firestore Rules already permit
them.

**Status:** Implemented on `feat/mobile/v3-foundation`. All 326 Flutter tests
pass, the production web build succeeds, and `flutter analyze` reports no
errors or warnings (74 existing info-level findings remain). All 576 Functions
unit tests pass. Focused coverage includes detail/editor hierarchy, validation,
reader/admin permissions, actions, narrow layout, large text, the audit
allowlist, and archived-notification suppression.

**Next steps**

- Inspect reader and admin states on device against real announcements.
- Deploy the Functions audit allowlist and archived-notification guard before
  releasing the mobile build that emits the new audit actions.

---

## 2026-07-27 — V3 announcement feeds

**What changed**

- Rebuilt the shared announcement feed on the V3 design. Parents and tutors
  now see unread notices first, followed by earlier notices, with audience
  badges, readable relative dates and pull-to-refresh. Opening a row still uses
  the existing detail and read-state flow.
- Added the admin variant from the reference: audience filters and separate
  published and archived groups, with create and swipe-to-delete kept
  admin-only.
- Made the role and audience rules a pure adapter rather than leaving them
  inside the widget. The screen defensively filters archived or wrong-audience
  records even if its controller cache contains a broader result.

**Three defects fixed**

- The controller previously treated any non-empty cache as suitable for every
  query. After loading one role's active feed it could refuse to load an
  admin's archived records or another role's audience. It now keys the cache
  by active/archive scope and audience.
- A failed load left the controller permanently loading because it never
  cleared the flag on an exception. The feed now distinguishes loading, empty
  and failed states and always leaves loading in a `finally` block.
- Create and delete errors were swallowed. The old screens would close the
  composer or remove a swiped row and announce success even when Firestore had
  rejected the write. The controller now reports the failure and rethrows it;
  deletion happens before the dismissible row is allowed to leave.

**Contract boundary:** The admin reference shows aggregate read counts, but the
stored contract has only each user's `readAnnouncements` ids. There is no
audience denominator or aggregate receipt query. The unsupported count is
omitted until that contract is designed. Existing Firestore fields and Rules
do support edit and archive/restore; those controls land with the V3 composer
and detail screen in the next slice.

**Status:** In progress on `feat/mobile/v3-foundation`. Format clean,
`flutter analyze` has no errors or warnings, all 309 Flutter tests pass, and
`flutter build web` succeeds. Data and widget tests cover both reader roles,
all three admin filters, published/archived grouping, unread grouping, date
degradation, loading/error/empty states, narrow layouts, row opening and
guarded deletion.

**Next steps**

- Rebuild the detail screen and admin composer, then add edit,
  archive/restore and failure-safe action feedback.
- Confirm the reader and admin feeds on device against real announcements.

---

## 2026-07-27 — Login screen on the V3 design

**What changed**

- Rebuilt the sign-in screen: the Tenacity logo and a welcome over a white
  sheet holding the form, matching the rest of the app. The brand steps aside
  when the keyboard opens so the form still fits on a short phone.
- One place now answers "did that work?" — a panel under the fields, green for
  something that succeeded and red for something that failed. Previously the
  same message appeared twice, in a pop-up and as red text.
- The password reset link is offered as soon as a valid email is entered,
  rather than needing a password too. Someone who has forgotten their password
  will not have typed one.
- Validation rules moved into one file. The email pattern had been written out
  twice — once for the field, once for the button — and either copy could have
  been changed on its own.

**Three defects fixed**

- A sent password-reset email was shown to families as a failure. The
  confirmation was being set on the controller's error field, which the screen
  paints red, so "Sent! Please check your inbox" looked like something had gone
  wrong. Success and failure now travel separately.
- Entering an email immediately drew a red "Please enter your password" under a
  field the user had not reached yet. Each field is now checked when it is left,
  not the whole form the moment anything is typed. Found by looking at the real
  screen; the tests were happy.
- A check meant to hide the logo when the keyboard opens could never have
  fired, because the widget it sat in never sees the keyboard. Caught by a test
  before it ever reached a device.

**Why:** Login is the first screen anyone sees, and it was the last one still
in the old design. A parent who had forgotten their password was also being
told, in red, that the email they had just been sent had failed.

**Status:** In progress on `feat/mobile/v3-foundation`. Format clean,
`flutter analyze` with no errors or warnings, 291 tests passing (up from 249),
`flutter build web` succeeds. Checked on device at the reference size: layout,
both feedback states, the enabling of each button, and stale messages clearing
when the form is edited.

**Worth knowing:** the screen was inspected on device without signing out,
using a throwaway entrypoint that renders it against a stub. Signing out of the
test account cannot be undone without the account owner, and a second simulator
is not a way around it — only the first device is registered with Firebase App
Check, so on any other one the app cannot read anything. This is written up in
the mobile roadmap for whoever picks this up next.

**Next steps**

- Visual acceptance by the account owner while genuinely signed out.
- The signed-out offline state: the "you're offline" overlay is still the old
  red banner, on this screen and everywhere else.

---

## 2026-07-27 — Class-browse screen on the V3 design

**What changed**

- Rebuilt the screen behind "Book a one-off class" — the last legacy screen a
  parent could still reach from a redesigned one. It now has the same navy
  header, week pager and day strip as the timetable, over classes grouped by
  day.
- Each class states what a parent can actually do with it, rather than a raw
  count: `BOOKED`, `3 SPOTS`, `WAITLIST` or `CANCELLED`, with a line beneath
  giving the detail — "One-off spot this week", "Class is full", "Opens with 2
  more students".
- Enrolment, swapping and waitlist behaviour is untouched. Every tap still
  opens the existing options dialog; eligibility, capacity and the booking
  windows are all read from where they already lived.

**Two defects fixed along the way**

- The old screen advertised one-off spots that could not be booked. It printed
  the raw capacity remaining, ignoring the rule that a one-off also needs other
  students attending and either a cancelled spot or a session within the next
  week. A parent could tap a class showing free spots and be told no. The new
  row only claims a one-off when the booking would be accepted — confirmed on
  device against a full class, where the row says "Class is full" and the
  dialog correctly greys out the one-off option.
- Tutor names were missing from the parent timetable until a manual refresh.
  Two loads were started at once in `initState`, and the one that needed the
  class list to know which tutors to look up usually won the race against the
  one that fetches it. Being a race, it appeared intermittently.

**Why:** Parents are the largest group of users, and this was the visible seam
in an otherwise redesigned experience — a family browsing for a class dropped
out of the new design and into the old one mid-task.

**Status:** In progress on `feat/mobile/v3-foundation`. Format clean,
`flutter analyze` with no errors or warnings, 249 tests passing (up from 191),
`flutter build web` succeeds. Checked on device signed in as a parent: the
class list, both pill states, the day filter, the empty week, week paging and
the back route all behave correctly, and each row's promise matches the dialog
it opens.

**Next steps**

- The booking dialogs themselves — the options sheet, child selection and
  confirmations — are still legacy Material. They are modals rather than
  screens, so they are less jarring, but they are the last old surface in the
  parent flow.
- Then the remaining parent detail flows: login, terms, announcement detail,
  profile and settings. Login should lead, being the first screen anyone sees.

---

## 2026-07-26 — Chat thread reskin and handoff notes

**What changed:**

- Brought the chat thread onto the V3 palette: a navy header carrying the same
  squircle identity as the inbox row that opens it, blue and pale-blue message
  bubbles, tokenised date separators, read receipts, typing indicator and
  composer. The typing line now names the person — "Jordan is typing…" rather
  than a bare "Typing...".
- Touched presentation only. Text, image and file sending, drafts, pending
  message states, upload progress, link handling and the offline guards are
  exactly as they were.
- Added a "Picking this up in a new session" section to
  `apps/mobile/V3_REDESIGN_ROADMAP.md` so this work can be continued by someone
  with no context: the branch, how to read the design references, the exact
  pre-commit checks, how to get a screen onto the simulator, what the test
  account can and cannot show, and the kinds of defect this work keeps finding.

**Worth knowing:** there is no reference design for the chat thread — the
design files only include the inbox — so this extends the established language
rather than matching a mockup. If a thread design is produced later it should
be revisited.

**Status:** In progress on `feat/mobile/v3-foundation`. Format clean,
`flutter analyze` with no errors or warnings, 191 tests passing.

**Next steps**

- The class-browse layout behind "Book a one-off class" is now the last legacy
  screen reachable from a redesigned parent screen.
- Then the remaining parent detail flows: login, terms, announcement detail,
  profile and settings.

---

## 2026-07-26 — Parent invoices on the V3 design

**What changed:**

- Rebuilt the parent billing screen: a navy header carrying the outstanding
  total, a plain-language due summary and the pay-all button, over unpaid
  cards with Pay now and PDF, then a short payment history with a
  "View all invoices" expander.
- Moved the payment handling into named methods without changing a line of its
  logic. The client-secret caching, in-flight guards, offline guards and Stripe
  verification are exactly as they were — this is real money, so the
  presentation was rebuilt around the existing flow rather than rewritten with
  it.
- Pay-all is now shown only when it would settle more than one invoice. With a
  single invoice it duplicated that invoice's own Pay now button.

**Two deliberate deviations from the design, both recorded in the roadmap:**

- The design sets the outstanding figure in Bricolage ExtraBold, but only Bold
  is bundled. Using ExtraBold would have silently fallen back to a system font,
  so it is set in Bold.
- Payment history omits the card — the design shows "Visa ····4242" — because
  the payment record stores no card brand or last four digits. Inventing one
  was not an option, so the line reads "Paid 20 Jun" until that contract lands.

**Why:** This completes the four parent reference screens. Parents are the
largest group of users and the app's commercial surface, which is why they were
sequenced first.

**Status:** In progress on `feat/mobile/v3-foundation`. Format clean,
`flutter analyze` with no errors or warnings, 191 tests passing (up from 174).
The header, history rows and paid states are confirmed on device. The unpaid
card, Pay now and PDF buttons are covered by tests but have not been seen with
real data, since the test account has nothing outstanding.

**Next steps**

- Visual acceptance of an account with unpaid invoices.
- The two legacy surfaces still reachable from redesigned screens: the chat
  thread, and the class-browse layout behind "Book a one-off class".
- The tutor and admin experiences.

---

## 2026-07-26 — Message inbox on the V3 design

**What changed:**

- Rebuilt the inbox against the reference design: a navy header carrying the
  unread count, a search field and a new-conversation button, over a white
  sheet of conversation rows with squircle avatars, unread emphasis and count
  badges.
- Built it once for every role rather than per role. The parent, tutor and
  admin references all show the same message list, so this covers P03 and most
  of the tutor and admin messages screens in one pass.
- Added a search field and a conversation row to the shared component library,
  and a small pure module for the inbox's ordering, naming and timestamp rules.

**Two things fixed while rewriting it:**

- The old inbox added a listener to the chat controller in `initState` and
  never removed it, so every rebuild of the screen left another one attached.
- Timestamps were always a clock time, so a message from last month read as
  though it had arrived this afternoon. They now degrade from a time, to
  "Yesterday", to a weekday, to a date — and include the year once a
  conversation is more than a year old.

Search, swipe-to-delete with its offline guard, the new-chat route and thread
navigation are unchanged. Searching no longer appears to clear unread messages:
the header counts the whole inbox rather than the filtered view.

**A third defect, found on device and affecting every screen.** Searching for
something with no matches shrank the white content sheet to the width of its
empty-state text, leaving the navy background showing down both sides. The
sheet sized itself to its content whenever that content did not expand, which
is true of every empty state in the app. It went unnoticed until now because
the dashboards fill their sheet with a scroll view, which does expand. The
sheet now always fills the space it is given, and that is regression-tested.

**Status:** In progress on `feat/mobile/v3-foundation`. Format clean,
`flutter analyze` with no errors or warnings, 174 tests passing (up from 148).
Inbox layout, search, the search-specific empty state and the new timestamps
confirmed on device. The chat thread itself is still the legacy design.

**Next steps**

- P04, invoices, completes the parent experience, and still needs the card
  brand and last4 on the payment record.
- The chat thread and the class-browse surface are the two legacy screens still
  reachable from redesigned ones.

---

## 2026-07-25 — Parent timetable on the V3 design

**What changed:**

- Built the parent timetable (`lib/src/ui/timetable/parent/`) against the
  reference design: a per-child filter and week pager in the navy header, a
  Monday-to-Sunday strip that dots the days with classes, and the week's
  bookings grouped by day with confirmed, one-off and cancelled states.
- Added the components it needed to the shared library — a segmented filter, a
  week strip and week pager, a timetable row with a coloured leading edge, and
  a dashed action button — so the tutor and admin timetables can reuse them.
- Left every booking flow exactly where it was. `TimetableScreen` renders the
  new view for parents and routes each session tap straight into the existing
  options dialog, so swap, notify-absence, one-off booking and waitlist
  behaviour is unchanged rather than reimplemented against a 3,932-line file.

**A behaviour gap the design would have introduced.** The reference timetable
lists only classes a family has already booked, but the current screen also
lists every class they could join, and that is how parents enrol. Shipping the
design as drawn would have removed the only route to booking. Browsing now sits
behind the design's own "Book a one-off class" button, which opens the legacy
layout as a pushed screen. That surface keeps the eligibility, capacity and
waitlist rules intact and is recorded as a temporary exception under P02/S07 —
it has not been redesigned.

**Inspected on device with real bookings.** The header, week pager, week strip
and its day dots, day groups, session rows and the booking route all render
correctly, and the empty and day-filtered states behave.

**One defect found and fixed while inspecting.** Comparing a live session
against the options dialog it opens showed the two disagreed about what counts
as a one-off. The timetable treated a session as one-off when *any* attending
child was off the class roster; the dialog does so only when *no* child of that
family is on it. A family with one child permanently enrolled and another
visiting for the week would have seen a ONE-OFF pill sitting above the
permanent swap and enrol actions. The timetable now mirrors the dialog, and
judges status against the whole family so the per-child filter cannot flip it
either. Both cases are regression-tested.

**Status:** In progress on `feat/mobile/v3-foundation`. Passes the CI Mobile
job locally: format clean, `flutter analyze` with 85 informational findings and
no errors or warnings, 148 tests passing (up from 110). New coverage is 19 data
tests and 19 widget tests across three viewports and text scale 1.3.

**Next steps**

- Redesign the browse surface so the legacy exception can be removed.
- P03 (messages) and P04 (invoices) complete the parent experience.

---

## 2026-07-25 — Parent dashboard on the V3 design

**What changed:**

- Built the parent dashboard (`lib/src/ui/dashboard/parent/`) against the
  reference design: a navy header with classes-this-week, unread-messages and
  amount-due metrics, today's classes, a "needs attention" list carrying the
  next unpaid invoice and the newest unread announcement, the most recent
  progress note as a pull quote, and shortcuts to book a one-off class or
  message a tutor. It is composed entirely from the shared component library —
  no new one-off styling.
- Split it into a pure data adapter and a presentational view, the same shape
  as the tutor dashboard, so the whole screen is testable without Firestore.
- Moved the greeting, duration, relative-date, currency and class-type
  formatting into `dashboard_formatting.dart`, shared with the tutor dashboard
  rather than duplicated.
- Added `InvoiceController.fetchInvoicesForParent`. The existing method sets up
  a live stream, which a screen that stays open wants but a dashboard load
  cannot await — reading the list straight after subscribing raced the first
  emission and usually saw nothing.
- Routed parents to the new dashboard. Admin still renders the legacy one.

**Decisions recorded:**

- **Parents keep five tabs.** The reference design gives them four and surfaces
  announcements only as a dashboard row. Rejected: families need to browse
  announcements directly, not just catch whichever one happens to be newest.
  The dashboard row is additive, and it reads the same read-state as the tab
  badge so the two cannot disagree.
- **Feedback attribution uses the existing subject field.** Feedback documents
  still carry no class reference, so a note is attributed as
  `Jordan Lee · Year 9 Maths` from the tutor name and the free-text subject. No
  schema change was needed, and a class reference can supersede it later.

**Why:** Parents are the largest group of users and the commercial surface of
the app, so they were sequenced first. The dashboard is also the screen that
proves the component library works for a second role.

**Status:** In progress on `feat/mobile/v3-foundation`. Passes the CI Mobile
job locally: format clean, `flutter analyze` with 85 informational findings and
no errors or warnings, 108 tests passing (up from 70), `flutter build web`
succeeding. New coverage is 21 data tests and 17 widget tests, the latter
across 320/402/430-wide viewports and at text scale 1.3.

**Verified on device.** Run signed in as a parent on an iPhone 16 Pro, whose
viewport is the same 402x874 the designs were drawn at. Header, metric strip,
content sheet, section labels, empty next-class row, attention list, feedback
quote, quick actions and the five-tab bar all match the reference. This also
settles an earlier doubt: both fonts that had rendered as block glyphs in a
golden-image trial render correctly on device, so that was a test-harness
artifact and no golden baseline was committed. The dashboard's announcement row
and the Notices tab badge were seen agreeing, which was the argument for
keeping five tabs.

**Two defects the widget tests had missed**, both found only by looking at the
real screen with real data, and both now regression-tested:

- The three metric tiles each took their own height, so once the first two
  labels wrapped to two lines the shorter third tile floated centred against
  them. The tests only had fixtures where every label wrapped.
- The latest-feedback card sized to its content, so a one-word note shrank it
  to a fraction of the sheet width. The test fixture used a full sentence.

**Next steps**

- P04 needs the card brand and last4 on the payment record before invoice
  history can show `Visa ····4242`. Still gated on the post-cutover stability
  window.
- P02, the parent timetable, is next and is the largest risk in this phase: the
  behaviour lives in a 3,932-line `timetable_screen.dart` shared by all three
  roles, so the parent presentation should be extracted incrementally rather
  than that file rewritten.

---

## 2026-07-25 — Mobile V3 design system and navigation shell

**What changed:**

- Extended `design_tokens.dart` with semantic status colours, a spacing scale,
  control sizes, motion durations, and the sheet radius and shadow, then added
  `app_theme.dart` to map them onto `ThemeData`. The app previously themed
  itself from `ColorScheme.fromSeed` on a single blue, so Material's own
  defaults showed through anywhere a screen had not hardcoded a brand colour.
- Added a shared component library at `lib/src/ui/components/` — header,
  content sheet, section label, metric tile, ledger row, attention list, status
  pill, pill button, quick-action tile and grid, empty/error/skeleton surfaces,
  and the bottom navigation bar. These were extracted from the private widgets
  inside the tutor dashboard rather than written fresh, and the tutor
  dashboard's existing tests still pass unchanged against them.
- Replaced the bottom navigation's per-role integer index maps with typed
  destinations (`home_navigation.dart`), added a `DashboardRouter` that selects
  a dashboard by role, and made profile a pushed route rather than a tab.
- Removed the `role == 'tutor'` styling conditionals from `home_screen.dart`;
  one styled bar now serves all three roles.

**Why:** Every screen in the redesign is built from the same small set of
repeating parts. Extracting them once, and fixing the navigation shell before
any screen depends on it, avoids re-deriving both fifteen more times.

**Two latent navigation defects removed on the way.** Neither could fire in
production today, but both were correct by coincidence rather than by
construction, and either would have become a real bug on the next change:

- The destination maps sent `profile` to index 5 for both parents and tutors,
  each of which had only five screens. That would have thrown a range error,
  but nothing ever passed the profile destination, so it was unreachable.
- `notification_service.dart` handled invoice reminders with `selectTab(4)`.
  Index 4 is Invoices for a parent but Messages for a tutor or admin. It worked
  only because `invoice_notifications.js` sends that notification type solely
  to parent tokens — retargeting it, or adding a tab, would have broken it.

Both now resolve by name, and a destination a role does not have is a no-op.

**Status:** In progress on `feat/mobile/v3-foundation`. Passes the CI Mobile
job locally: `dart format` clean, `flutter analyze` with 85 informational
findings and no errors or warnings (down from the 87 baseline, having fixed two
pre-existing async-context findings), 70 tests passing (up from 34), and
`flutter build web` succeeding. Parent and admin dashboards still render the
legacy design behind the new router.

**Next steps**

- Build the parent experience (P01–P04), starting with the dashboard.
- Decide whether parents keep an Announcements tab. The reference design gives
  them four tabs and moves announcements onto the dashboard; the live app has
  five. The tab is kept until the redesigned parent dashboard can carry the
  entry point and its unread badge.
- Add search fields, filter controls, and the week/date strip to the component
  library when P02 needs them.

---

## 2026-07-25 — Land the mobile V3 redesign foundation

**What changed:**

- Re-applied the stalled `redesign-v3` work onto current `main` as
  `feat/mobile/v3-foundation`. The 23 changed files are confined to
  `apps/mobile` and do not overlap anything `main` changed since the
  merge-base, so the patch applied with no conflicts. This brings in the brand
  tokens (`lib/src/ui/theme/design_tokens.dart`), the bundled Bricolage
  Grotesque / Plus Jakarta Sans / Newsreader fonts and OFL licence, the white
  vertical logo, and the tutor dashboard (`lib/src/ui/dashboard/`) with its two
  test files.
- Re-sequenced `apps/mobile/V3_REDESIGN_ROADMAP.md` to deliver **parent first**,
  then tutor, then admin — the reverse of the original tutor-first order — and
  recorded that backend contracts are in scope rather than deferred.
- Removed `apps/mobile/TENACITY_PLATFORM_MONOREPO_MIGRATION_PLAN.md`. The
  migration it describes completed with the Phase 4 cutover on 24 July, and the
  records under `docs/migrations/` supersede it.
- Moved `ADR-001 Monorepo and backend ownership` from `apps/mobile/docs/` to
  `docs/architecture/`. It is a platform-wide decision and had no equivalent at
  the repository root.
- Added two newly confirmed data gaps to the roadmap's contract table: the
  payment record stores no card brand or last4 (the design shows these in
  invoice history), and feedback documents have no class or session reference
  (the parent dashboard attributes a feedback quote to a class).

**Why:** The redesign had stalled on a branch that was 26 commits behind `main`,
with a second copy in the old `tsowmi03/Tenacity` repo. Neither could be built
on. Landing it on current `main` gives the redesign one home and a working
baseline, and re-sequencing puts the largest audience — parents — first.

**Status:** In progress. The foundation is on `feat/mobile/v3-foundation` and
passes the full CI Mobile job locally: `dart format` clean across 104 files,
`flutter analyze` with 87 informational findings and no errors or warnings
(these are the pre-existing findings already tracked as backlog item 5), all 34
tests passing, and `flutter build web` succeeding. No screen has been
redesigned yet.

**Next steps**

- Settle mobile release ownership before any redesigned screen ships. Store
  releases still come from `tsowmi03/Tenacity`, so work landing here currently
  has no path to users.
- Build the shared component library and fix the role navigation shell. The
  destination maps in `home_screen.dart` send `profile` to index 5 for both
  parent and tutor against 5-element screen lists, so that destination throws
  if reached.
- Confirm the post-cutover stability window before starting the two parent
  schema changes; `docs/migrations/current-status-and-handoff-2026.md` gates
  product and schema migrations on it.

---

## 2026-07-28 — One-way Google Calendar timetable export

**What changed:**

- Added a scheduled Firebase Function that reconciles this Sydney week's
  Firestore attendance sessions into a dedicated Google Calendar every 15
  minutes.
- Kept the authority boundary one-way: the Function reads Firestore and writes
  Calendar, with no Calendar-to-Firestore writes, webhook, import, or stored
  Calendar state.
- Added private ownership metadata so the exporter can restore edits, recreate
  deleted mirror events, remove duplicates, and delete stale mirror events
  without touching unrelated Calendar events.
- Exported class type, weekly tutor assignments, scheduled student count,
  cancellation state, and class times. Student names and Calendar attendees
  are excluded.
- Added a Firestore activation document, keyless IAM-signed Calendar OAuth,
  unit coverage, an activation/operations runbook, and strict Function
  inventory controls.

**Why:** Staff need Google Calendar as a convenient display of Tenacity's
timetable while Firestore remains the only editing surface and source of
truth.

**Status:** Initial deployment completed; activation remains disabled while the
keyless Calendar OAuth fix is reviewed and deployed.

**Next steps:**

- Enable IAM Service Account Credentials, grant the runtime identity
  self-signing permission, deploy the keyless OAuth fix through the guarded
  workflow, and repeat the first-run verification in
  `docs/integrations/google-calendar-export.md`.

---

## 2026-07-24 — Disconnect automatic Xero payment sync

**What changed:**

- Added a code-default-OFF feature flag `XERO_PAYMENT_SYNC`
  (`backend/firebase/functions/lib/xero_sync_flag.js`) and guarded
  `markInvoicePaidInXero` on it. While off, a payment made in the app is
  recorded in Firestore as before but is no longer pushed to Xero — the
  guard sits at the single function so it covers all four call paths (both
  Stripe webhook branches, the already-paid one-off booking case, and the
  `onInvoiceStatusChanged` trigger that fires on manual admin edits).
- On the skip path the invoice is stamped `xeroPaymentSyncStatus: "manual"`
  (best-effort) so the payments handled by hand during this window can be
  identified later.
- Added `onInvoicePaidNotifyAdmins`, an `onDocumentUpdated` trigger on
  `invoices/{invoiceId}` that fires when status flips to `paid` and notifies
  admins by FCM push and by email to `admin@tenacitytutoring.com`. It hangs
  off the invoice doc (not the Stripe webhook) so it catches every paid path,
  and it is permanent — while the sync is off the copy tells the admin to
  enter the payment in Xero manually; once reconnected that wording drops.
- Reworded the now-inverted admin warning in `updateInvoice.js` (marking a
  Xero-synced invoice paid will NOT reach Xero) and added unit tests for the
  new notification helpers.
- Invoice *creation* → Xero is untouched: new invoices are still pushed to and
  emailed from Xero.

**Why:** Tom wants payments marked off in Xero by hand for now, while keeping
the in-app paid state and giving admins a prompt to action it.

**Status:** In progress — implemented on branch
`feat/disconnect-xero-payment-sync`, all 573 unit tests pass; not yet
committed or deployed.

**Next steps**

- Deploy the affected functions (they all bundle `markInvoicePaidInXero`):
  `firebase deploy --only functions:stripeWebhook,functions:onInvoiceCreated,functions:onInvoiceStatusChanged,functions:onInvoicePaidNotifyAdmins`.
- Before ever re-enabling (`XERO_PAYMENT_SYNC=true`), fix the pre-existing
  double-payment bug (see Open items) or reconnecting will resume
  double-recording payments in Xero.

---

## 2026-07-24 — Phase 4 no-op production cutover complete

**What changed:**

- Deployed all five Firebase and Vercel production surfaces from this monorepo
  for the first time, in a recorded arming window: Firestore indexes
  (run 29907295581), Rules (29908639248), admin portal Hosting (29910053168),
  the public website on Vercel (30054268981), and Functions (30058129547).
  Each was armed, dispatched with its typed confirmation, verified, and the
  arming variable returned to `false`.
- Verified the no-op: the live Function inventory came back at 87, identical to
  the pre-cutover baseline; the index diff was empty; Rules source equality
  held; Hosting and Vercel both promoted and passed live smoke tests.
- Fixed four real defects surfaced only by running against production, none of
  which staging could have caught (three of the five surfaces were never
  rehearsed):
  - `firebase-admin` 12.7.0 cannot parse the federated `external_account`
    credential file, breaking Function export introspection
    ([PR #21](https://github.com/tsowmi03/tenacity-platform/pull/21));
  - the Vercel deploy passed `--cwd apps/website` while the project's Root
    Directory was also `apps/website`, doubling the path
    ([PR #22](https://github.com/tsowmi03/tenacity-platform/pull/22));
  - the Functions identity lacked Secret Manager metadata access, then Firestore
    database metadata access, resolved by adding only the named permissions;
  - the Firestore Admin database call checks `datastore.databases.getMetadata`,
    not `datastore.databases.get` — diagnosed by comparing against the indexes
    identity, which already read the same database successfully.
- Recorded the completed permission set, the concurrency-group lesson, and the
  updated production boundary across the handoff and production runbook.

**Why:** This is the step that makes the monorepo the real production
deployment source rather than just holding the code.

**Status:** Live. All five surfaces deploy from this repository; arming is
`false`. Every failure during the cutover aborted before mutating a provider,
so nothing was ever partially deployed. Mobile releases were never in Phase 4
scope and still ship from `tsowmi03/Tenacity`.

**Next steps:**

- Keep `tsowmi03/tenacity-web-portal` and `tsowmi03/tenacity-tutoring`
  available: the archive gate needs two stable monorepo production deployments
  and this was the first.
- Dispatch one surface at a time in future windows. The shared non-cancelling
  `tenacity-production` concurrency group caused GitHub to cancel three queued
  runs when several were dispatched together.
- Consider a staging Functions rehearsal before relying on that path for a real
  change; its role set was derived by iterating against production.

---

## 2026-07-22 — Activate production workflows (arming disabled)

**What changed:**

- Moved the six production workflows (`functions`, `hosting`, `indexes`,
  `rules`, `rules-rollback`, `vercel`) from `docs/operations/workflow-templates/`
  into `.github/workflows/`, making them discoverable and manually
  dispatchable. Flipped each header from inert to
  `# ACTIVE PRODUCTION WORKFLOW`.
- Added a required `authorization_record` input to every workflow, validated as
  a positive integer in the reject step, so each dispatch is tied to the cutover
  execution record issue.
- Updated `production-workflow-templates.test.mjs` to assert the new location,
  the active header, manual-dispatch-only triggers, and the
  `authorization_record` input/validation; refreshed the runbook, handoff, and
  staging runbook to describe the active-but-arming-disabled boundary and the
  updated stop conditions.

**Why:** This is the activation step of the two-record model — the workflows
must be discoverable to be dispatchable, but arming stays `false` so no
deployment can run until a separately recorded cutover window sets
`TENACITY_PRODUCTION_DEPLOYS_ENABLED=true`.

**Status:** In progress — opened as a **draft** PR. `TENACITY_PRODUCTION_DEPLOYS_ENABLED`
is `false`; merging makes the workflows dispatchable but arms nothing. Per the
two-record model, the reviewed-head SHA is added to readiness record #17 and the
record moved to `ready` only when the PR reaches its final head, before merge.

**Next steps:**

- Move readiness record #17 to `ready` with the final head SHA and validation
  run, merge with arming `false`, then create the `ready-to-arm` cutover
  execution record and run Phase 4 (no-op deploys) in a recorded window.

---

## 2026-07-22 — Production environment and no-op client config

**What changed:**

- Created the `tenacity-production` GitHub environment (protected `main` only)
  with its ten non-secret variables and `TENACITY_PRODUCTION_DEPLOYS_ENABLED=false`,
  via the reviewed, `RUN`-gated `scripts/ci/provision-production-environment.sh`.
  Secrets are set separately by the operator; the script never handles them.
- Verified the current production admin portal's actual build config from its
  deployed bundle. It ships only three populated `VITE_FIREBASE_*` values —
  `API_KEY` (a custom browser key, not the Firebase-canonical one),
  `AUTH_DOMAIN`, `PROJECT_ID` — and leaves `STORAGE_BUCKET`,
  `MESSAGING_SENDER_ID`, and `APP_ID` empty.
- To keep Phase 4 a true no-op, relaxed the hosting production template so it no
  longer requires those three non-empty, documented the exact secret set and
  the custom-key rationale in the production runbook, and added a template test
  asserting the three empties are tolerated while the three populated values
  stay checked.

**Why:** A no-op cutover must reproduce the live client config exactly. The old
build's empty values and custom API key would otherwise conflict with the new
template's stricter assertions, or silently change the deployed config.

**Status:** Live (environment) / merged-pending (template + docs on a PR). The
environment arming stays `false`; nothing is deployed. Populating the three
empty values or adopting the canonical key is deferred to a post-cutover change.

**Next steps:**

- Operator sets the three populated `VITE_FIREBASE_*` secrets plus
  `VERCEL_TOKEN`, initializes the `preparing` readiness record, and rebinds
  Vercel project `tenacity-tutoring-tqi9` to root `apps/website`.

---

## 2026-07-22 — Provision production federation resources

**What changed:**

- Created the keyless workload-identity-federation resources the migrated
  Firebase production templates reference, in the production project
  `tenacity-tutoring-b8eb2` (number `398065992407`): the `github` pool, the
  `tenacity-platform` OIDC provider (issuer
  `token.actions.githubusercontent.com`, condition
  `assertion.repository == 'tsowmi03/tenacity-platform'`, `attribute.environment`
  mapping — mirroring staging exactly), two custom single-permission roles
  (`tenacityProductionProjectGet`, `tenacityProductionRulesetTest`), and four
  least-privilege service accounts (`tenacity-production-{rules,indexes,
  functions,hosting}`). Each identity's `roles/iam.workloadIdentityUser`
  impersonation is bound only to the `tenacity-production` GitHub environment
  (subject principal plus `attribute.environment` principal set).
- Added the reviewed, `RUN`-gated provisioning script
  `scripts/firebase/provision-production-federation.sh` and recorded the
  completed gate in the production runbook, handoff, and staging runbook.

**Why:** These resources are the first production-control preparation gate;
the migrated templates cannot authenticate without them, and the organization
policy blocks the key-based alternative.

**Status:** Live. Provider is ACTIVE and all bindings verified read-only. The
rules and indexes role sets mirror the staging-proven model; the functions and
hosting role sets are provisional and will need the
add-only-the-named-missing-permission loop on their first activated run.
Nothing is armed and no workflow moved into `.github/workflows/`.

**Next steps:**

- Create the `tenacity-production` GitHub environment (protected `main` only)
  with `TENACITY_PRODUCTION_DEPLOYS_ENABLED=false` and the scoped
  variables/secrets, initialize the `preparing` readiness record, and rebind
  Vercel project `tenacity-tutoring-tqi9` to root `apps/website`.

---

## 2026-07-22 — Migrate production templates to federated auth

**What changed:**

- Rewrote the five inert Firebase production workflow templates
  (`functions`, `hosting`, `indexes`, `rules`, `rules-rollback`) under
  `docs/operations/workflow-templates/` to authenticate with keyless workload
  identity federation instead of a `FIREBASE_SERVICE_ACCOUNT_JSON` key secret,
  matching the model the staging rehearsal proved. Each deployment job now
  carries `id-token: write`, mints a short-lived token via the pinned
  `google-github-actions/auth` action against a production-scoped provider
  (project number `398065992407`), threads `GOOGLE_OAUTH_ACCESS_TOKEN` into
  every state-helper call, and cleans up `GOOGLE_GHA_CREDS_PATH`. The four
  surfaces bind four separate least-privilege service accounts.
- Left the Vercel template unchanged: it uses a Vercel platform token, not a
  Google credential.
- Documented the production federation model (pool, provider, four scoped
  service accounts, environment-restricted impersonation) in the production
  deployment runbook, dropped `FIREBASE_SERVICE_ACCOUNT_JSON` from required
  secrets, marked the completed staging/Stage A gates, and refreshed the
  canonical handoff and staging runbook accordingly.
- Added `scripts/ci/test/production-workflow-templates.test.mjs` (14 cases)
  asserting the federated design, per-surface identity isolation, no
  key-based references, and the untouched Vercel token path.

**Why:** The Google Cloud organization blocks service-account key creation, so
the key-based design the production templates previously described could never
run. This is the first production-control preparation gate in the safe
activation sequence; the templates stay inert in `docs/` until the production
federation resources are created under separate authority.

**Status:** Merged via
[PR #14](https://github.com/tsowmi03/tenacity-platform/pull/14) (`1514fbf`);
all checks passed before merge. The templates remain inert. The federation
resources they reference were then provisioned (see the entry above).

---

## 2026-07-22 — Staging bootstrap and full rehearsal matrix

**What changed:**

- Ran the complete Phase 3 staging rehearsal against the real
  `tenacity-tutoring-staging` project through the activated workflows: Rules
  bootstrap, index bootstrap (27 indexes + 1 field override to `READY`),
  Rules no-op, Rules partial failure (deny-all fixture), digest-bound Rules
  rollback restore, and index no-op — all successful with evidence artifacts
  and manifest hashes recorded in the staging runbook.
- Four failed attempts each stopped without touching provider state and
  exposed real defects, now fixed: a federation binding gap (fixed with an
  environment principal-set), the live Firestore Admin API rejecting explicit
  `pageSize` on index listings
  ([PR #11](https://github.com/tsowmi03/tenacity-platform/pull/11)), a
  missing `firebaserules.rulesets.test` permission for index deploys (new
  single-permission custom role), and an unpassable mis-sorted key check in
  the restore gate
  ([PR #12](https://github.com/tsowmi03/tenacity-platform/pull/12)).
- Disarmed `TENACITY_STAGING_REHEARSALS_ENABLED` after the window and
  refreshed the canonical handoff. D05 is closed.

**Why:** The staging rehearsal is the last technical gate before production
activation work; it exists precisely to surface provider-behaviour mismatches
mocked tests cannot, and it did.

**Status:** Complete. Staging ends the day on canonical Rules and fully READY
indexes with source equality proven.

---

## 2026-07-22 — Stage A protection and staging workflow activation

**What changed:**

- Enforced Stage A branch protection on `main` after the GitHub Pro upgrade:
  PR-only (zero approvals, admins included), strict required validation gate,
  linear history, no force pushes or deletions.
- Created the protected `tenacity-staging` GitHub environment (protected
  branches only) with the six reviewed variables and the arming flag `false`.
- Created two least-privilege staging service accounts (Rules and indexes)
  with documented roles and a single-permission custom role instead of the
  data-read-bundling `firebase.viewer`.
- The Google Cloud org forbids service-account keys, so the planned key-based
  workflow credentials were replaced with keyless workload identity
  federation: a GitHub OIDC pool/provider restricted to this repository, with
  impersonation bound to the exact `tenacity-staging` environment subject.
- Reworked the three staging rehearsal workflows for federated auth, added a
  token path to the Firebase state helpers, and activated the workflows by
  moving them into `.github/workflows/`. Production templates stay inert and
  must be migrated to federated auth before their own activation.

**Why:** These were the remaining gates between the merged staging
preparation and the actual staging bootstrap/rehearsal. The federation switch
was forced by the org's key-creation ban and is strictly better security: no
long-lived credential exists anywhere.

**Status:** Merged via
[PR #10](https://github.com/tsowmi03/tenacity-platform/pull/10) (`fc27928`);
all ten checks passed before merge.

---

## 2026-07-22 — Staging foundation and activation preparation

**What changed:**

- Adopted a solo-operator governance model: no second maintainer or reviewer
  is a migration blocker; a documented two-record authorization process
  replaces GitHub environment reviewers for production activation.
- Provisioned the dedicated staging Firebase project
  `tenacity-tutoring-staging` (Firestore in `nam5`, billing linked with an
  AUD 10 monthly budget and alerts, default Storage bucket in `US-CENTRAL1`).
  No production resource was touched.
- Wired staging into the repository: `.firebaserc` alias, deployment-target
  mapping, validator and test coverage, a deny-all partial-failure Rules
  fixture, and three inert staging rehearsal workflow templates.
- Attempted, then deliberately removed, a 1,100-line local rehearsal driver in
  favour of a single protected-GitHub-environment execution path.
- Corrected the canonical handoff and runbooks to match the verified provider
  state, and added the staging rehearsal and solo authorization runbooks.

**Why:** The Phase 3 production-activation gates require a rehearsed Firebase
staging path and an honest governance model for a one-engineer project before
any production workflow can be activated.

**Status:** Merged via
[PR #8](https://github.com/tsowmi03/tenacity-platform/pull/8)
(merge commit `ee01f59`); all ten GitHub checks passed before merge. The
follow-on activation and rehearsal work is covered by the two entries above.

---

## 2026-07-22 — Phase 3 handoff refresh

**What changed:**

- Refreshed the Phase 3 migration handoff after the safeguard merge and
  stabilized its checkpoint labels (PRs #6 and #7).

**Status:** Merged.

---

## 2026-07-21 — Phase 3 Rules and index safeguards

**What changed:**

- Added focused Firebase Rules capture/verify/rollback and Firestore index
  state safeguards with mocked-provider test coverage (PR #5, merged as
  `8b25b8e`).
- All ten GitHub checks passed on the reviewed head before merge.

**Why:** Production Rules and index deployments need capture, verification,
and rollback machinery proven before any workflow that uses them is activated.

**Status:** Merged, not activated — the templates that use these safeguards
remain inert outside `.github/workflows/`.

---

## 2026-07-21 — Phase 3 CI and deployment controls

**What changed:**

- Added the active validation-only workflow, migration CI controls, and the
  six inert production deployment/rollback workflow templates under
  `docs/operations/workflow-templates/` (PR #3).
- Documented current migration status and handoff (PR #4).

**Status:** Merged and active (validation workflow); production templates
inert by design.

---

## 2026-07-21 — Phase 2 Firebase extraction

**What changed:**

- Extracted Firebase source (Functions, rules, indexes) from
  `tsowmi03/tenacity-web-portal` into `backend/firebase/` (PR #2).

**Status:** Merged, not deployed — production deployments still run from the
three original repositories.

---

## 2026-07-21 — Phase 0–1 history import and hardening

**What changed:**

- Captured Phase 0 baselines and rollback tags for Firebase, Hosting, Vercel,
  rules, and indexes.
- Imported full history from the mobile, web-portal, and website repositories
  (672 mapped commits reachable from published refs).
- Completed Phase 1 repository hardening (PR #1).

**Status:** Merged.

---

## Open items / backlog

1. **MOB-8's badge is not in a released app yet** — the 9am overstaffed-class
   summary was deployed on 9 September 2026 alongside MOB-48, releasing the hold
   deliberately rather than waiting. Until 3.1.0 (build 515) reaches admins,
   that notification points at a badge their installed app does not draw.
   Closed by shipping the mobile release.

2. **Version stacks only group what history has loaded** — resource history
   reads the 50 most recent jobs, so a resource revised over a long period can
   have older versions outside that window. Those versions are not grouped, and
   the version numbers shown count only what is loaded. The stack says so when
   it cannot see its own original. Fixing it properly means querying by
   `lineageRootId` and adding the composite index for it. Roughly half a day.

3. **The installed admin portal cannot start offline** — the service worker
   caches the app shell, so it launches instantly, but `AuthProvider` forces a
   token refresh (`getIdTokenResult(true)`) on every auth state change. With no
   connection that call hangs and the app falls through to the login page
   rather than saying it is offline. No screen reads from cache either, by
   design. Making a cold offline launch graceful is its own piece of work.
   Roughly 1–2 days.

4. **Resource generation has a hard 9-minute ceiling** — tracked as AWP-16.
   Generation runs in an event-driven Cloud Function, which Google caps at 540
   seconds, and that cannot be raised while the function is triggered by a
   Firestore write. Pressure on the budget has since been reduced: PDF conversion
   was moved out of it (2026-08-14) and document building measures at 1–5ms, so
   the remaining time is nearly all the AI itself. Only worth acting on if
   measurement shows generation approaching the limit. Several days.

5. **Teaching resources still hand-repair the AI's JSON** — tracked as AWP-15. The generator asks
   the model for JSON as free text and then patches what comes back: stripping
   code fences, repairing LaTeX backslashes, and re-prompting the model when the
   result still will not parse. Current models can be constrained to a schema so
   the response is valid by construction, which would delete most of that
   machinery and remove a whole class of failure. Larger than a model swap and
   deliberately left out of the model upgrade. Roughly 2–3 days.

6. **Test accounts in production** — mostly resolved 2026-08-13. An audit of
   every live account found no tutor or admin test account left — the ones
   parents could actually see and message are gone, most of them already swept
   up by the same day's chat cleanup. One test account remains
   (`test@tenacitytutoring.com`, parent role): kept deliberately as a working
   smoke-test rig with real Stripe history, and invisible to other parents
   under the existing parent-to-parent rule either way. An internal-account
   tier (TP-12) was built to formalise hiding and restricting accounts like it,
   then reverted the same day — not worth the app-adoption risk of the
   Firestore rule it needed for a problem that turned out to already be this
   narrow. Revisit only if a live prod test tutor/admin account becomes
   necessary again before MOB-13 (staging Cloud Functions) lands.
7. **`purgeOldInvoices` dry run never terminates** — the dry-run branch of
   `purgeOldInvoicesImpl` re-runs an unchanged query instead of advancing a
   cursor, so any dataset with more than one page of matching invoices loops
   forever. Only the real-delete path makes progress. An hour, plus a test.
8. **Production template federation migration** — the six inert production
   templates still describe key-based credentials; the org key-creation ban
   means they must move to workload identity federation (production-scoped
   binding) before production activation.
9. **Vercel rebind** — point only project `tenacity-tutoring-tqi9` at
   `apps/website`; leave the duplicate `tenacity-tutoring` project untouched.
10. **Phase 4 no-op cutover, then Phase 5 shared contracts** — after all
   activation gates close.
11. **Rotate legacy credentials** — the old `tenacity-tutoring-2` Function
   metadata exposed plaintext Stripe test and SendGrid credentials; rotate
   both (separate from migration work).
12. **Phantom Firebase app ids in the mobile app** — `firebase apps:list` shows
   production has one Android app (`…android:9687c859…`) and one iOS app
   (`…ios:48ad56f6…`), and no macOS app. `lib/firebase_options.dart` names
   `…android:db66400b…` and `…ios:4276aa2d…`, neither of which exists, and
   `main.dart` passes those options explicitly so they win over the correct
   native config files. App Check and FCM registration are per-app-id. Fix is a
   `flutterfire configure` regeneration in its own PR; expect iOS FCM tokens to
   be reissued. Half a day including a TestFlight sanity check.
13. **Two live Stripe keys from different accounts** — Remote Config serves
   `pk_live_51Svtsi…`; `AndroidManifest.xml` carried `pk_live_51NGMmN…` with a
   leftover "Replace with your actual key" comment. The manifest value is now
   a per-flavor placeholder with production unchanged, but which key is correct
   still needs confirming against the Stripe dashboard. An hour.
14. **`Term.isActive` is always false** — `term_model.dart` reads
   `data['status'] == true` while the backend writes `status` as a string
   (`"active"`). One-line fix, but it changes production behaviour, so it wants
   its own change and a check of every call site.
15. **Inherited advisories** — dependency advisories, two website Hooks
   warnings, and 3 Flutter informational findings remain separate remediation
   work. (Recounted 2026-07-29 after the final legacy-surface pass: zero errors
   or warnings; the remaining findings are two
   `use_build_context_synchronously` notices in chat and one private-test-type
   notice.)
16. **Xero double-payment on paid sync** — `xero_functions.js` explicitly
   skips the duplicate check when marking an invoice paid in Xero. Must be
   reviewed before re-enabling `XERO_PAYMENT_SYNC`; while the flag is off the
   risk is dormant. Check Xero for existing overpaid invoices.
   *Corrected 2026-08-05:* this item previously described
   `markInvoicePaidInXero` firing twice, once "directly from
   `stripe_webhooks.js`". That path could not fire — nothing imported that
   file, and it has since been deleted. Only the `onInvoiceStatusChanged`
   trigger calls it, so the double-fire described here was never real. The
   missing duplicate check is.

17. **Payments with no invoice are invisible in the app** — the `paymentLogs`
   ledger records every payment, but nothing reads it. A payment that matches
   no invoice (a Xero-only charge such as INV-409, or a one-off booking whose
   client-side invoice creation failed) exists in Firestore and cannot be seen
   by an admin. Needs `paymentLogs` readable by admins in Firestore rules, a
   model and service in the mobile app, and ledger entries merged into
   `buildAdminBillingViewData` alongside the invoice-derived ones. Roughly half
   a day. *Updated 2026-08-06:* still open, and it is why the lost $70 booking
   was invisible until a parent reported it — the ledger had the payment all
   along.

18. **One-off bookings have no server-side invoice record** — for a
   `one_off_booking` payment the backend deliberately writes no invoice
   (`payment_functions.js`), leaving `timetable_screen.dart` to create it after
   the card is charged. If the app is killed, loses connection, or the
   enrolment step fails for every student, the money is in Stripe and nothing
   is in Firestore. The `catch` only calls `debugPrint`. Three such payments
   succeeded on 2026-05-23 and should be checked. No reconciliation job exists.
   *Closed 2026-08-06:* the backend now completes a one-off booking itself from
   the PaymentIntent, and `reconcileOneOffPayments` sweeps nightly for any it
   missed. The three payments from 23 May and the one from 6 August predate the
   booking context, so the sweep will alert on them rather than complete them —
   they still need a human, but they will no longer be invisible.

19. **Every Function carries a 200MiB entrypoint** — requiring `lib/index.js`
   takes RSS from 33MiB to 200MiB across 1,775 modules, because it
   top-level-requires `xero-node`, `pdf-parse`, `xlsx`, `sharp`, `pdfkit`,
   `mammoth` and the Anthropic SDK for all 85 functions. At the 256MiB default
   that leaves ~56MiB of working room, which is what killed
   `verifyPaymentStatus` on 6 August; 50 OOMs across six other services in the
   preceding 60 days. Four payment functions were raised to 512MiB as a
   stopgap, and on 13 August four more — `sendChatMessage`, `onMessageReceived`,
   `onInvoiceStatusChanged` and `syncGoogleCalendar` — after the first
   parent-visible failure: a parent could not send a message, and the invoice
   trigger was dying silently while Xero went unsynced. Eight functions are now
   individually bumped, which is the argument for stopping the whack-a-mole.
   The real fix is lazy `require`s inside the handlers that need them, which
   would cut ~150MiB off every function and make the bumps unnecessary.
   Touches every function's startup path, so it needs its own verification pass.

20. **A crash between a token booking and its debit gives a free class** —
    `timetable_screen.dart` enrols the student, then calls `decrementTokens`
    separately. The same defect as the payment one fixed on 6 August, in token
    currency rather than dollars. A `bookOneOffWithTokens` callable doing both
    in one transaction is the fix.

21. **Welcome and enrolment emails still look plain** — those two go out from
    SendGrid dynamic templates set up in the SendGrid dashboard, so the
    branding done for the weekly update on 2026-08-11 did not reach them. A
    parent now gets a designed weekly update and an unstyled welcome from the
    same business. Either restyle the two templates in the dashboard to match,
    or move them into code alongside the weekly-update renderer. Template IDs
    are in `backend/firebase/functions/lib/email_functions.js`.

22. **Notifications are still trigger-driven, not event-driven** — PR #111
    (2026-08-21) stopped the class-swap notification storm with a
    `bulk_attendance_sync` guard on multi-document attendance writes, but the
    underlying model is unchanged: every push still infers intent from a
    Firestore document diff. `lib/events/event_publisher.js` and
    `lib/events/event_handler.js` already sketch the right shape — publish one
    named business event per user action (`student.swapped`, `student.enrolled`,
    etc.) and let a single handler send exactly one notification — but neither
    file is wired into `lib/index.js` and both date to the Phase 2 extraction.
    Add a Firestore `notifications` collection as a durable record so dropped
    pushes are not silently lost and the admin and resource portals have
    something to build an inbox on. Note the sketch routes events through
    Pub/Sub, which is more infrastructure than this needs: the dependency is
    not installed, the topic does not exist, and there is no Pub/Sub emulator,
    so that path would have no test coverage. Every mutation already runs
    through a callable that knows the intent, so the dispatch should be
    in-process. Those two files are the last of the dead notification code
    cleared on 2026-08-22, and come out as part of this item, which replaces
    them. Several days.

23. **Firestore TTL policy for `notifications.expiresAt`** — every row written
    since 2026-08-23 carries a six-month expiry field, but the policy that
    acts on it is not applied. The deploy pipeline compares TTL policies and
    never sets them, so this is a console or `gcloud` operation done out of
    band and recorded in `docs/operations`. Until it is, the collection grows
    without bound. Minutes.

24. **No in-band way to deploy drifted staging rules** — the rehearsal workflow
    has a scenario for a project that has never been deployed to and one for a
    project already current, and nothing for one that has fallen behind, which
    is the only state that actually needs a deploy. The 1 Sep 2026 deploy went
    around it from a laptop for exactly this reason. Part of TP-19; probably a
    fourth scenario with the same evidence and gating. Roughly half a day.

25. **Storage rules have never been released to staging** — the
    `cloud.storage/…firebasestorage.app` release returns 404, so the drift
    check fails on that surface every run until it is deployed once. Nothing
    has needed Storage on staging until now; attachment uploads (MOB-37) do.
    Minutes, plus deciding whether it goes through the rehearsal workflow.
26. **Custom maths resources have no working-out field** — a custom
    resource's maths `answerSection` rows carry only `answer`, so "Answers
    with working out" cannot add working there (RES-36 left it alone). Adding
    `workingOut` grows the largest schema sent (~4.4KB), so it needs a live
    check against the API's grammar-size limit first. About an hour.
27. **Resource faults left from the 11 December 2026 benchmark** — what the
    booklet editor (RES-158) and the early checks (RES-159) did not put
    right. (a) A drawn diagram that fails its look and cannot be redrawn is
    left out, so a worksheet asked for "a diagram for each question" loses
    some: the parallel-lines redraw needs to succeed more often. (b) The
    editor cannot add a diagram that was never there, so a study guide still
    describes a box plot or histogram without drawing one. (c) One repair of
    a weak student marking guide wrote two answers into it, and the second
    read did not catch that. (d) Answer lines still spill onto a near-blank
    page in some booklets. Each is a few hours.




---

## Reference docs

- [`docs/migrations/current-status-and-handoff-2026.md`](docs/migrations/current-status-and-handoff-2026.md)
  — canonical migration status and resume point.
- [`docs/operations/firebase-staging-rehearsal.md`](docs/operations/firebase-staging-rehearsal.md)
  — staging provider state and rehearsal plan.
- [`docs/operations/solo-production-authorization.md`](docs/operations/solo-production-authorization.md)
  — solo two-record production authorization model.
- [`docs/operations/production-deployment-controls.md`](docs/operations/production-deployment-controls.md)
  — production activation gates.
- [`docs/operations/github-branch-protection.md`](docs/operations/github-branch-protection.md)
  — Stage A/B branch-protection plan.

---

## Operational notes

- **2026-12-05 — 2027 term dates added to production.** Tom agreed the
  dates: T1 1 Feb – 9 Apr (10 weeks), T2 3 May – 2 Jul (9), T3 19 Jul –
  24 Sep (10), T4 11 Oct – 3 Dec (8). They were created as `upcoming` with
  `createTermsForYearImpl` (audit actor `claude-code-script`) and copied to
  staging by the term sync workflow. The KB Term calendar page has the
  reasoning (Term 2 starts after Coptic Easter). They were added after that
  morning's rollover, which is what led to the rollover fix entry of the
  same date.

- **2026-11-18 — Website contact form restored (SendGrid config was missing).**
  Every contact-form enquiry since at least 2026-10-23 failed with a 500
  (25 submitted, 0 delivered, 9 families), which fired the PostHog
  "Website failure" alert. Cause: Vercel production (`tenacity-tutoring-tqi9`)
  had no `SENDGRID_API_KEY`, `SENDER_EMAIL` or `RECIEVER_EMAIL`, so
  `/api/send-email` refused to send. The same gap silently skipped the
  admin emails for Year 11 interest, parent feedback and `send-notification`.
  Added all three to production (key copied from the Functions'
  `SENDGRID_API_KEY` secret; sender `no-reply@`, recipient `enquiries@`),
  redeployed main `2baf4b38` and confirmed a test enquiry returns 200. The
  lost enquiries can't be recovered: the form keeps typed details out of
  PostHog.

- **2026-10-12 — Staging Remote Config has a Stripe test key.**
  `stripe_publishable_key` in `tenacity-tutoring-staging` Remote Config was
  empty, so staging builds disabled payments. Set to the Stripe test-mode
  publishable key (`pk_test_51Svts…`, the same account as staging's
  `STRIPE_KEY`). Production Remote Config untouched.

- **2026-07-29 — Firestore rules deployed to production.**
  `backend/firebase/rules/firestore.rules` released to
  `tenacity-tutoring-b8eb2` (rules only; no functions, indexes or hosting).
  Source hash `7abb2680…42022`, matching the re-captured
  `backend/firebase/inventory/source-baseline.json`. The 18-test rules suite
  (`apps/admin-portal`, `npm run test:rules`) passed against the emulator
  beforehand. The change is backward-compatible — the new feedback keys are
  optional — so no client dependency was created by deploying ahead of the app.
  Deployed from this monorepo rather than `tsowmi03/tenacity-web-portal`; see
  the deployment-ownership note in `backend/firebase/README.md`.

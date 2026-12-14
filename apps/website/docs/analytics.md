# Website analytics (PostHog)

The website reports how families move through it to PostHog **US Cloud**
(WEB-8): where they come from, what they look at, and where they drop out of
enquiry and registration. The mobile app and admin portal are not covered,
apart from the list of [platform events](#platform-events-cloud-functions) the
Cloud Functions send.

## How it is wired

| Piece | Where |
| --- | --- |
| Event catalogue, typed | `AnalyticsEvents` in [`src/lib/analytics.ts`](../src/lib/analytics.ts). **This type is the source of truth.** An event or property that isn't declared there won't compile. |
| Browser client | `initAnalytics()` in the same file, called from `_app.tsx` when the module loads. posthog-js is loaded with a dynamic import, so it stays out of the first-load bundle; calls made before it arrives are queued with their original timestamps. |
| Link clicks (every page) | One capture-phase click listener in `analytics.ts` classifies every `<a>` as `cta_clicked`, `contact_clicked`, `outbound_link_clicked`, `terms_opened` or `privacy_opened`, with a `location` (nav, hero, footer, mobile_menu, or the section id). |
| Marketing pages and registration | [`DesignRuntime.tsx`](../src/modules/design/DesignRuntime.tsx). The static design HTML has no tracking attributes. |
| React pages | `parent-feedback`, `unsubscribe` and `privacy` call `track()` directly. |
| Server events | [`src/lib/analyticsServer.ts`](../src/lib/analyticsServer.ts) (posthog-node). `registration_completed` from `/api/register` is the conversion of record, since ad blockers and closed tabs can't lose it. `referral_link_opened` comes from the `/r/<code>` redirect. `lead_delivery_failed` fires when an enquiry or class-time request was not both saved and emailed (AWP-29); a PostHog alert on it emails Tom, so it does not depend on SendGrid. |
| Errors | `capture_exceptions` sends uncaught errors and rejected promises as `$exception`. A page that crashes while rendering never reaches those listeners (Next catches it to show its error page), so `ReportRenderErrors` in `_app.tsx` reports it with `captureError()` and passes it on (TP-42). |
| Proxy | `/ingest/*` rewrites in `next.config.ts` send browser traffic to PostHog US through our own domain, so ad blockers don't drop it. |

## Privacy rules

- **Never send** names, emails, phone numbers, allergy or medical details, any
  free text a family typed, referral codes or unsubscribe tokens. Choices from
  fixed lists (year, subject, referral source code), counts, durations and
  Firestore document IDs are fine.
- `scrubEvent` runs before every event leaves the browser. It replaces `ref`,
  `token`, `code` and `email` query values and `/r/<code>` paths with
  `redacted` in every string property, including `$current_url`, `$referrer`
  and the `$initial_*` properties.
- Containers that render family details carry `ph-no-capture`, so autocapture
  skips them: the enquiry and feedback forms, and the registration
  child list, child chip, extras, summary and confirmation message. Link
  clicks inside them still report their destination, but not their text.
- **Session replay records registration only**, unmasked (approved by Tom,
  2026-10-15): it starts on `/register` or with `registration_started`, never
  on other pages. Replay blocks `ph-no-replay` (unused), not `ph-no-capture`,
  so the registration details above are visible in recordings while staying
  out of events. PostHog still never records password fields.
- Surveys, heatmaps and dead-click capture are off in code, so a toggle in the
  PostHog project settings cannot switch them on. Flags stay on only because
  replay needs the project settings to load.
- Every event carries `environment`: `staging` on Vercel preview and
  development builds, otherwise `production` (TP-36). Server events carry it too (WEB-17).
  Previews have no key
  today, so they send nothing.
- Families can opt out on [`/privacy`](../src/pages/privacy/index.tsx). The
  policy there describes what is collected. Update it if a change here
  collects something new.

## Environment

| Name | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_POSTHOG_KEY` | Vercel **Production only** | The PostHog US project API key (`phc_…`). It is public by design. With no key, every analytics call does nothing, so preview and local builds send nothing. |
| `NEXT_PUBLIC_POSTHOG_DRY_RUN` | Local `.env.local` only | `1` logs each event (after scrubbing) to the browser console as `[analytics]`, and server events to the terminal as `[analytics:server]`. Nothing is sent. Use it with any placeholder key. Events also collect in `window.__analyticsEvents`. |

Local testing setup:

```bash
NEXT_PUBLIC_POSTHOG_KEY=phc_local_dry_run
NEXT_PUBLIC_POSTHOG_DRY_RUN=1
```

## PostHog project settings

Set once in the US project:

- **Billing:** a $0 cap on every product. The site is far below the free
  allowance.
- **Data retention:** set it to match the privacy policy.
- **Internal traffic:** opt out on your own browsers from `/privacy`.
  Opted-out browsers send nothing.
- **Test-account filter:** "Filter out internal and test users" also leaves
  out website visits that PostHog marks as bots or that come from outside
  Australia. The rule applies only to events from `www.tenacitytutoring.com`,
  so server, app and payment events are kept.

## Events

Properties are listed in `AnalyticsEvents`. Grouped by page:

- **Every page:** `$pageview`, `$pageleave` (time on page, scroll depth),
  `$autocapture`, `$exception`, `$web_vitals`, `cta_clicked`,
  `contact_clicked`, `outbound_link_clicked`, `terms_opened`,
  `privacy_opened`, `mobile_menu_opened` / `_closed`, `section_viewed`.
- **Home:** `hero_finder_submitted`, `faq_opened`, `reviews_navigated`.
- **Contact:** `enquiry_form_started` / `_blocked` (missing field ids,
  `turnstile` when the human check isn't done) / `_submitted` /
  `_succeeded` / `_failed`, and `enquiry_turnstile_result`.
- **Referral links:** `referral_link_opened` (server: whether the code was
  valid), `referral_link_landed`.
- **Registration:** `registration_started` (entry: direct, hero_prefill,
  query_prefill, referral_link), `registration_step_viewed` /
  `_completed` (time on step) / `_blocked` (missing field ids), for steps 1–7
  (`year`, `subject`, `class_time`, `student`, `children`, `carer`, `final`),
  `registration_back_clicked`, `registration_year_selected`,
  `registration_subject_toggled`, `registration_class_slots_loaded` /
  `_failed`, `registration_no_slots_available` (unmet demand),
  `registration_time_request_opened` / `_blocked` / `_submitted` (year,
  subjects and days asked for) / `_succeeded` / `_failed` ("None of these
  times suit", WEB-19),
  `registration_class_slot_toggled`, `registration_child_added` / `_edited` /
  `_removed` / `_limit_reached`, `registration_same_as_parent_toggled`,
  `registration_referral_source_selected`, `registration_turnstile_result`
  (on an error it carries `error_code`: Cloudflare's own code,
  `script_not_loaded` or `server_rejected`), `registration_turnstile_retried`
  (the parent pressed Try again, WEB-6),
  `registration_submitted`, `registration_succeeded` / `_failed`,
  `registration_abandoned` (beacon on leaving mid-way),
  `registration_completed` (server). For Year 11, `subjects` holds course
  codes such as `advmath11`. The Year 11 interest form and its
  `year11_interest_*` events were retired in WEB-24; registration replaced it.
- **Parent feedback:** `parent_feedback_step_viewed` / `_completed` /
  `_blocked`, `parent_feedback_submitted` / `_succeeded` / `_failed`. No
  answers or ratings: those are stored with the response.
- **Unsubscribe:** `email_unsubscribe_viewed` (token valid or not),
  `email_unsubscribed`, `email_resubscribed`, `email_unsubscribe_failed`.
- **Privacy:** `analytics_opted_out`.

## Platform events (Cloud Functions)

Not website events, but they land in the same PostHog project. Firebase
Functions build them from records the platform already keeps, so no app
release, ad blocker or closed tab can lose them. Each carries
`source: "server"` and `environment`, and is attributed to the family's parent
UID unless noted. The code is the source of truth:
`backend/firebase/functions/src/analytics/businessEvents.js` and
`operationsEvents.js`. Properties are IDs, fixed choices, counts, amounts and
dates, never names or message text.

- **Enrolments and payments (TP-35):** `enrolment_created`,
  `enrolment_cancelled`, `swap_processed`, `payment_received`,
  `payment_failed`.
- **Attendance (TP-42):** `attendance_marked` (`status` attended or absent,
  one per student per session; a corrected mark replaces the earlier event),
  `session_cancelled` (one per student on the roll).
- **Waitlist (TP-42):** `booking_blocked` (a waitlist entry opened: `reason`
  class_full or class_not_open), `waitlist_spot_offered`,
  `waitlist_spot_taken`, `waitlist_offer_expired` (an admin marked the offer
  expired; nothing expires one automatically).
- **Push (TP-42):** `notification_sent`, one per person per push, attributed
  to whoever received it. `type` matches the app's `notification_opened`.
- **Invoices (TP-42):** `invoice_created`, `invoice_sent` (emailed through
  Xero), `invoice_overdue` (the first day after the due date, from the daily
  reminder run), `invoice_voided` (an invoice deleted; the platform has no
  separate void).
- **Email (TP-42):** `weekly_update_sent`, one per send with recipient and
  failure counts, attributed to the admin who sent it.

Not sent yet: email delivered, opened, clicked and bounced (needs a SendGrid
Event Webhook), and a one-off booking refused because the class is full (the
app reports some of these as `one_off_booked` with `outcome: no_capacity`).

## Dashboards

Built in PostHog (US project 663597):

| Dashboard | What it shows |
| --- | --- |
| Website: Registration | The 7-step funnel, blocked steps and fields, abandonment, time per step, referral source, conversion by device |
| Website: Traffic & enquiries | Visitors, referrers, top pages, CTAs, contact taps, the enquiry funnel, FAQs, devices |
| Demand & referrals | `registration_no_slots_available` by year and subjects (Year 11 by course), the referral link funnel |
| Health & errors | Website `*_failed` events, `$exception` by app, registration failures, Turnstile problems, AI call errors, failed payments, LCP |

Two alerts email Tom daily: any website failure in 24 hours, and AI spend
over $5 in 24 hours. The app, resource generator and server (TP-35)
dashboards are described in the repo `log.md`.

## Adding an event

1. Declare it in `AnalyticsEvents`, using only non-identifying properties.
2. Call `track()` (or `trackBeacon()` right before a navigation).
3. Check it with dry run, then add it to the list above.

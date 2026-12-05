// Reads everything the portal shows from Firestore.
//
// One function per collection, so an action can ask for only what it changed.
// A collection that fails to load is reported and left empty: one broken read
// should not blank the whole portal.
import { listAuditLogsBefore, listRecentAuditLogs } from "../../backend/auditApi";
import { listAnnouncements } from "../../backend/announcementsApi";
import { listClasses } from "../../backend/classesApi";
import { listEnrolments } from "../../backend/enrolmentsApi";
import { limitQuery, listDocuments, orderBy, timestampToIso, where } from "../../backend/firestoreReads";
import { listInvoiceDrafts, listInvoices } from "../../backend/invoicesApi";
import { listLeads } from "../../backend/leadsApi";
import { listParentSurveyResponses } from "../../backend/parentSurveyApi";
import { listPayWeeks } from "../../backend/portalApi";
import { listReferrals } from "../../backend/referralsApi";
import { normalizeAttendance } from "../../backend/schemas";
import { listStudents } from "../../backend/studentsApi";
import { listTerms } from "../../backend/termsApi";
import { listUsers } from "../../backend/usersApi";
import { listWaitlist } from "../../backend/waitlistApi";
import { listWeeklyUpdates } from "../../backend/weeklyUpdateApi";
import { listYear11Interest } from "../../backend/year11InterestApi";
import { clockFor, dayKeyOf } from "./dates";

const feedback = () => listDocuments("feedback", {
  constraints: [orderBy("createdAt", "desc"), limitQuery(600)],
  normalize: (id, data) => ({ id, ...data, createdAtIso: timestampToIso(data.createdAt) }),
});

// The activity log arrives newest first: a first screenful with everything
// else, then a page at a time when an admin asks to go further back.
const AUDIT_FIRST = 80;
export const AUDIT_PAGE = 200;

const READERS = {
  users: () => listUsers(),
  students: () => listStudents(),
  classes: () => listClasses(),
  terms: () => listTerms(),
  invoices: () => listInvoices(),
  drafts: () => listInvoiceDrafts(),
  waitlist: () => listWaitlist(),
  leads: () => listLeads(),
  enrolments: () => listEnrolments(),
  referrals: () => listReferrals(),
  y11: () => listYear11Interest(),
  announcements: () => listAnnouncements(),
  blasts: () => listWeeklyUpdates(),
  survey: () => listParentSurveyResponses(),
  audit: () => listRecentAuditLogs(AUDIT_FIRST),
  payWeeks: () => listPayWeeks(),
  feedback,
};
export const KEYS = Object.keys(READERS);
// Without these there is nothing to show.
const NEEDED = ["users", "students", "classes", "terms"];

/** The terms whose rolls the portal reads: the one running (or next) and the one the week on screen sits in. */
export function rollTermIds(raw, now = new Date()) {
  const classes = raw.classes || [];
  const days = [...new Set(classes.map((c) => dayKeyOf(c.day)))];
  const clock = clockFor(now, raw.terms || [], days.length ? days : undefined);
  return [...new Set([clock.term, clock.weekTerm, clock.pastTerm].filter(Boolean).map((t) => t.id))];
}

/** Every class's rolls for those terms, by class id. */
async function attendance(raw, now) {
  const ids = rollTermIds(raw, now);
  if (!ids.length) return {};
  const lists = await Promise.all((raw.classes || []).map((c) => listDocuments(`classes/${c.id}/attendance`, {
    constraints: [where("termId", "in", ids)],
    normalize: normalizeAttendance,
  }).catch(() => [])));
  return Object.fromEntries((raw.classes || []).map((c, i) => [c.id, lists[i]]));
}

/** Which of the other terms still to finish already have rolls: one small read each, on one class. */
async function termsWithRolls(raw, now) {
  const loaded = rollTermIds(raw, now), first = (raw.classes || [])[0];
  const open = (raw.terms || []).filter((t) => t.endDateIso && new Date(t.endDateIso) >= now && !loaded.includes(t.id));
  if (!first || !open.length) return [];
  const found = await Promise.all(open.map((t) => listDocuments(`classes/${first.id}/attendance`, { constraints: [where("termId", "==", t.id), limitQuery(1)] }).then((docs) => docs.length > 0).catch(() => false)));
  return open.filter((_, i) => found[i]).map((t) => t.id);
}

/**
 * Load the named collections (all of them by default) on top of what is
 * already held. "attendance" is read last, since it depends on the classes and
 * terms.
 */
export async function load(keys = [...KEYS, "attendance"], held = {}, now = new Date()) {
  const wanted = keys.filter((k) => READERS[k]);
  const results = await Promise.allSettled(wanted.map((k) => READERS[k]()));
  const raw = { ...held, failed: { ...(held.failed || {}) } };
  results.forEach((r, i) => {
    const key = wanted[i];
    if (r.status === "fulfilled") {
      raw[key] = r.value; delete raw.failed[key];
      // A first page that came back short is the whole log.
      if (key === "audit") raw.auditShort = r.value.length < AUDIT_FIRST;
      return;
    }
    if (NEEDED.includes(key) && !held[key]) throw r.reason;
    raw.failed[key] = r.reason?.message || "Could not load";
    if (!raw[key]) raw[key] = [];
  });
  if (keys.includes("attendance") || keys.includes("classes") || keys.includes("terms")) [raw.attendance, raw.rollTerms] = await Promise.all([attendance(raw, now), termsWithRolls(raw, now)]);
  return raw;
}

const newestFirst = (a, b) => String(b.createdAtIso || "").localeCompare(String(a.createdAtIso || ""));
const unique = (rows) => [...new Map(rows.map((r) => [r.id, r])).values()].sort(newestFirst);

/**
 * The next page of the activity log, older than everything held. Timestamps
 * are finer than the millisecond the portal keeps, so the page starts a
 * millisecond late and the overlap is dropped: nothing is skipped.
 */
export async function olderAudit(held, size = AUDIT_PAGE) {
  const last = [...held].sort(newestFirst).pop();
  if (!last || !last.createdAtIso) return { rows: [], end: true };
  const page = await listAuditLogsBefore(new Date(Date.parse(last.createdAtIso) + 1), size);
  const have = new Set(held.map((r) => r.id));
  const rows = page.filter((r) => !have.has(r.id));
  return { rows, end: page.length < size || rows.length === 0 };
}

/**
 * What to keep of the older pages after the latest entries are read again.
 * An entry pushed out of the latest screenful joins the older pages, so the
 * log has no hole in it. If so much happened that the two no longer meet, the
 * older pages are dropped and asked for again.
 */
export function keepOlderAudit(before, latest, older) {
  if (!older || !older.length) return [];
  const oldest = [...latest].sort(newestFirst).pop();
  const meets = oldest && before.some((r) => String(r.createdAtIso || "") >= String(oldest.createdAtIso || ""));
  if (!meets) return null;
  const have = new Set(latest.map((r) => r.id));
  return unique([...before, ...older].filter((r) => !have.has(r.id)));
}

/** One class's rolls for one term: how a term that is over is looked back at. */
export const termRolls = (classId, termId) => listDocuments(`classes/${classId}/attendance`, { constraints: [where("termId", "==", termId)], normalize: normalizeAttendance });

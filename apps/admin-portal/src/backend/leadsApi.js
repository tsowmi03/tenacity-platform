import { listDocuments, orderBy } from "./firestoreReads";
import { serverTimestamp, updateDocument } from "./firestoreWrites";
import { normalizeLead } from "./schemas";

const COLLECTION = "leads";

/** The stages a lead moves through, in order (AWP-29). */
export const LEAD_STATUSES = [
  { code: "new", label: "New", tone: "brand" },
  { code: "called", label: "Called", tone: "info" },
  { code: "trial_booked", label: "Trial booked", tone: "warn" },
  { code: "enrolled", label: "Enrolled", tone: "success" },
  { code: "not_going_ahead", label: "Not going ahead", tone: "neutral" },
];

export const LEAD_NOTE_MAX = 2000;

const statusOption = (code) =>
  LEAD_STATUSES.find((option) => option.code === code) || LEAD_STATUSES[0];

export const leadStatusLabel = (code) => statusOption(code).label;
export const leadStatusTone = (code) => statusOption(code).tone;

export const leadSourceLabel = (source) =>
  source === "no_suitable_time" ? "No class time suited" : "Website enquiry";

/**
 * Website leads, newest first.
 *
 * The whole collection is fetched and filtered in the page: a few enquiries
 * a week keeps the row count small.
 */
export function listLeads() {
  return listDocuments(COLLECTION, {
    constraints: [orderBy("createdAt", "desc")],
    normalize: normalizeLead,
  });
}

/**
 * Saves a lead's status and note. What the family submitted is never
 * editable from the portal, and the Firestore rules refuse any other field.
 */
export function updateLead(leadId, { status, note }) {
  if (!LEAD_STATUSES.some((option) => option.code === status)) {
    throw new Error("Choose a status for this lead.");
  }
  return updateDocument(COLLECTION, leadId, {
    status,
    note: String(note ?? "").trim().slice(0, LEAD_NOTE_MAX),
    statusUpdatedAt: serverTimestamp(),
  });
}

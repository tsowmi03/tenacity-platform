import { FieldValue } from "firebase-admin/firestore";
import { captureServerEvent } from "@lib/analyticsServer";
import { getAdminDb } from "@lib/firebaseAdmin";

/**
 * Leads (AWP-29): every enquiry a family sends is saved to the `leads`
 * collection before the email goes out, so a failed email loses nothing. The
 * admin portal lists them and tracks each one to enrolment.
 *
 * Only call this after the bot check has passed. Spam is never saved.
 */

export type LeadSource = "enquiry" | "no_suitable_time";

export type LeadInput = {
  source: LeadSource;
  name: string;
  email: string;
  phone: string;
  /** One line saying what the family asked about. */
  reason: string;
  /** What the family typed, if anything. */
  message: string;
  studentYear?: string;
  subjects?: string[];
  preferredDays?: string[];
};

export const LEAD_YEARS = [
  "Year 5",
  "Year 6",
  "Year 7",
  "Year 8",
  "Year 9",
  "Year 10",
  "Year 11",
] as const;

export const LEAD_SUBJECTS = ["Maths", "English"] as const;

/** The days a family can ask for when no listed class time suits (WEB-19). */
export const LEAD_DAY_OPTIONS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Any day",
] as const;

export const isEmail = (value: string) =>
  /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);

export const cleanText = (value: unknown, maxLength: number) =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : "";

/** Keeps only the allowed values, once each, in the order they are listed. */
export const cleanChoices = (value: unknown, allowed: readonly string[]) => {
  if (!Array.isArray(value)) return [];
  return allowed.filter((option) => value.includes(option));
};

type Cookies = Partial<Record<string, string>>;

/**
 * Saves the lead, then sends the email, and reports which of the two worked.
 *
 * The two are independent: a failed save still sends the email, and a failed
 * email leaves the saved lead marked "failed" for the portal to show. Either
 * failure also raises `lead_delivery_failed` in PostHog, which emails Tom
 * through PostHog rather than through the SendGrid account that may be the
 * thing that is broken.
 */
export const deliverLead = async (
  lead: LeadInput,
  sendEmail: () => Promise<void>,
  cookies: Cookies = {}
) => {
  let ref: FirebaseFirestore.DocumentReference | null = null;
  try {
    ref = getAdminDb().collection("leads").doc();
    await ref.set({
      ...lead,
      status: "new",
      note: "",
      emailStatus: "pending",
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    ref = null;
    console.error("Saving the lead failed:", error);
  }

  let emailed = false;
  try {
    await sendEmail();
    emailed = true;
  } catch (error) {
    console.error("Lead email failed:", error);
  }

  if (ref) {
    try {
      await ref.update({ emailStatus: emailed ? "sent" : "failed" });
    } catch (error) {
      console.error("Recording the lead email result failed:", error);
    }
  }

  const saved = ref !== null;
  if (!saved || !emailed) {
    await captureServerEvent(
      "lead_delivery_failed",
      { source: lead.source, lead_saved: saved, email_sent: emailed },
      { cookies }
    );
  }

  return { saved, emailed };
};

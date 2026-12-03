import type { NextApiRequest, NextApiResponse } from "next";
import { sendAdminNotification } from "@lib/adminNotification";
import {
  LEAD_DAY_OPTIONS,
  LEAD_SUBJECTS,
  LEAD_YEARS,
  cleanChoices,
  cleanText,
  deliverLead,
  isEmail,
} from "@lib/leads";
import { requestIp, verifyTurnstile } from "@lib/turnstile";

/**
 * "None of these times suit" on the registration class-time step (WEB-19).
 * A family that cannot make any listed class leaves the days that would work
 * and a contact, and it is saved as a lead instead of being lost.
 */

type TimeRequestPayload = {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  studentYear?: unknown;
  subjects?: unknown;
  preferredDays?: unknown;
  preferredTimes?: unknown;
  website?: unknown;
  turnstileToken?: unknown;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = (req.body ?? {}) as TimeRequestPayload;

  // Same bot checks as the enquiry form (WEB-14). Blocked logs never include
  // what was submitted.
  if (typeof body.website === "string" && body.website.trim()) {
    console.warn("Class time request blocked: honeypot field filled.");
    return res.status(200).json({ ok: true });
  }

  const { turnstileToken } = body;
  if (typeof turnstileToken !== "string" || !turnstileToken.trim()) {
    console.warn("Class time request blocked: no verification token.");
    return res.status(403).json({ error: "Human verification required" });
  }

  const name = cleanText(body.name, 200);
  const email = cleanText(body.email, 200);
  const phone = cleanText(body.phone, 60);
  const [studentYear = ""] = cleanChoices([body.studentYear], LEAD_YEARS);
  const subjects = cleanChoices(body.subjects, LEAD_SUBJECTS);
  const preferredDays = cleanChoices(body.preferredDays, LEAD_DAY_OPTIONS);
  const preferredTimes = cleanText(body.preferredTimes, 1000);

  if (!name || !phone || !isEmail(email) || preferredDays.length === 0) {
    return res.status(400).json({ error: "Invalid class time request" });
  }

  try {
    const verified = await verifyTurnstile(turnstileToken, requestIp(req));
    if (!verified) {
      console.warn("Class time request blocked: verification failed.");
      return res.status(403).json({ error: "Human verification failed" });
    }
  } catch (error) {
    console.error("Turnstile verification failed for class time request:", error);
    return res.status(500).json({ error: "Failed to send request" });
  }

  const studying = [studentYear, subjects.join(" & ")].filter(Boolean).join(" ");
  const reason = studying
    ? `No class time suits (${studying})`
    : "No class time suits";

  const sendEmail = async () => {
    const sent = await sendAdminNotification({
      subject: `New Tenacity lead: ${reason}`,
      heading: "A family could not find a class time",
      intro:
        "They were registering on the website and none of the class times suited. Call them about a time that works.",
      details: [
        `Name: ${name}`,
        `Phone: ${phone}`,
        `Email: ${email}`,
        `Student: ${studying || "Not given"}`,
        `Days that suit: ${preferredDays.join(", ")}`,
        `Times that suit: ${preferredTimes || "Not given"}`,
      ],
    });
    if (!sent) throw new Error("Email is not configured");
  };

  const { saved, emailed } = await deliverLead(
    {
      source: "no_suitable_time",
      name,
      email,
      phone,
      reason,
      message: preferredTimes,
      studentYear,
      subjects,
      preferredDays,
    },
    sendEmail,
    req.cookies
  );

  if (!saved && !emailed) {
    return res.status(502).json({ error: "Failed to send request" });
  }
  return res.status(200).json({ ok: true });
}

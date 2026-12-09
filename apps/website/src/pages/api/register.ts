import type { NextApiRequest, NextApiResponse } from "next";
import { FieldValue } from "firebase-admin/firestore";
import { captureServerEvent } from "@lib/analyticsServer";
import { getAdminDb } from "@lib/firebaseAdmin";
import { normalisePersonName } from "@lib/personName";
import { lookupReferrer, normaliseReferralCode } from "@lib/referralCodes";
import { isReferralSourceCode } from "@lib/referralSources";
import { hasValidClassSelection } from "@lib/registrationSlots";
import { requestIp, verifyTurnstile } from "@lib/turnstile";

type ClassPayload = {
  id?: unknown;
  type?: unknown;
  courses?: unknown;
  day?: unknown;
  startTime?: unknown;
  endTime?: unknown;
};

type FamilyPayload = {
  carerFirstName?: unknown;
  carerLastName?: unknown;
  carerEmail?: unknown;
  carerPhone?: unknown;
  emergencyContactFirstName?: unknown;
  emergencyContactLastName?: unknown;
  emergencyContactPhone?: unknown;
  emergencyContactRelation?: unknown;
  referralSource?: unknown;
  referralSourceDetail?: unknown;
  referralCode?: unknown;
  termsAccepted?: unknown;
};

type StudentPayload = {
  studentFirstName?: unknown;
  studentLastName?: unknown;
  studentYear?: unknown;
  studentSubjects?: unknown;
  classes?: unknown;
  permissionToLeave?: unknown;
  allergies?: unknown;
  additionalInfo?: unknown;
};

type RegisterRequest = {
  enrolment?: FamilyPayload & StudentPayload;
  family?: FamilyPayload;
  students?: unknown;
  turnstileToken?: unknown;
  // The visitor's PostHog distinct ID, so the server-side conversion joins
  // their website journey. Not stored anywhere else.
  analyticsId?: unknown;
};

const MAX_STUDENTS_PER_REGISTRATION = 5;

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const cleanString = (value: unknown, maxLength = 500) =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : "";

const cleanName = (value: unknown) =>
  normalisePersonName(cleanString(value, 120));

const isEmail = (value: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);

const cleanStringList = (value: unknown, maxItems = 6) => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => cleanString(item, 80))
    .filter(Boolean)
    .slice(0, maxItems);
};

const cleanClasses = (value: unknown) => {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (!isObject(item)) return null;
      const cls = item as ClassPayload;
      const id = cleanString(cls.id, 120);
      if (!id) return null;

      return {
        id,
        type: cleanString(cls.type, 80),
        // The Year 11 courses a shared class covers, as the class lists them.
        courses: cleanStringList(cls.courses).map((code) => code.toLowerCase()),
        day: cleanString(cls.day, 40),
        startTime: cleanString(cls.startTime, 40),
        endTime: cleanString(cls.endTime, 40),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 6);
};

const buildFamily = (payload: unknown) => {
  if (!isObject(payload)) {
    throw new Error("Invalid family payload.");
  }

  const family = payload as FamilyPayload;
  const referralSource = cleanString(family.referralSource, 60);

  if (referralSource && !isReferralSourceCode(referralSource)) {
    throw new Error("Invalid referral source.");
  }

  const cleaned = {
    carerFirstName: cleanName(family.carerFirstName),
    carerLastName: cleanName(family.carerLastName),
    carerEmail: cleanString(family.carerEmail, 180),
    carerPhone: cleanString(family.carerPhone, 60),
    emergencyContactFirstName: cleanName(family.emergencyContactFirstName),
    emergencyContactLastName: cleanName(family.emergencyContactLastName),
    emergencyContactPhone: cleanString(family.emergencyContactPhone, 60),
    emergencyContactRelation: cleanString(family.emergencyContactRelation, 120),
    referralSource,
    referralSourceDetail: referralSource
      ? cleanString(family.referralSourceDetail, 250)
      : "",
    termsAccepted: family.termsAccepted === true,
  };

  if (
    !cleaned.carerFirstName ||
    !cleaned.carerLastName ||
    !isEmail(cleaned.carerEmail) ||
    !cleaned.carerPhone ||
    !cleaned.emergencyContactFirstName ||
    !cleaned.emergencyContactPhone ||
    !cleaned.emergencyContactRelation ||
    !cleaned.termsAccepted
  ) {
    throw new Error("Invalid family payload.");
  }

  return cleaned;
};

const buildStudent = (payload: unknown) => {
  if (!isObject(payload)) {
    throw new Error("Invalid student payload.");
  }

  const student = payload as StudentPayload;
  const studentSubjects = cleanStringList(student.studentSubjects);
  const classes = cleanClasses(student.classes);

  const cleaned = {
    studentFirstName: cleanName(student.studentFirstName),
    studentLastName: cleanName(student.studentLastName),
    studentYear: cleanString(student.studentYear, 40),
    studentSubjects,
    classes,
    permissionToLeave: student.permissionToLeave === true,
    allergies: cleanString(student.allergies, 500),
    additionalInfo: cleanString(student.additionalInfo, 1500),
  };

  if (
    !cleaned.studentFirstName ||
    !cleaned.studentLastName ||
    !cleaned.studentYear ||
    !hasValidClassSelection(
      cleaned.studentYear,
      cleaned.studentSubjects,
      cleaned.classes
    )
  ) {
    throw new Error("Invalid student payload.");
  }

  return cleaned;
};

const buildEnrolmentDocs = (body: RegisterRequest) => {
  // New grouped payload: shared family details plus one entry per student.
  if (body.family !== undefined || body.students !== undefined) {
    if (
      !Array.isArray(body.students) ||
      body.students.length === 0 ||
      body.students.length > MAX_STUDENTS_PER_REGISTRATION
    ) {
      throw new Error("Invalid students payload.");
    }

    const family = buildFamily(body.family);
    return body.students.map((student) => ({
      ...family,
      ...buildStudent(student),
      archived: false,
    }));
  }

  // Legacy single-student payload.
  return [
    {
      ...buildFamily(body.enrolment),
      ...buildStudent(body.enrolment),
      archived: false,
    },
  ];
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = req.body as RegisterRequest;
  const { turnstileToken } = body;
  if (typeof turnstileToken !== "string" || !turnstileToken.trim()) {
    return res.status(403).json({ error: "Human verification required" });
  }

  let enrolmentDocs: ReturnType<typeof buildEnrolmentDocs>;
  try {
    enrolmentDocs = buildEnrolmentDocs(body);
  } catch {
    return res.status(400).json({ error: "Invalid enrolment payload" });
  }

  try {
    const verified = await verifyTurnstile(turnstileToken, requestIp(req));
    if (!verified) {
      return res.status(403).json({ error: "Human verification failed" });
    }

    const db = getAdminDb();

    // A referral link's code, checked here rather than trusted from the
    // client. An unknown code enrols normally; it just carries no referrer.
    // Only the grouped payload (the live form) sends one. A failed lookup
    // never blocks the enrolment itself.
    const referralCode = normaliseReferralCode(body.family?.referralCode);
    let referrerParentId: string | null = null;
    if (referralCode) {
      try {
        referrerParentId = await lookupReferrer(db, referralCode);
      } catch (error) {
        console.error("Referral code lookup failed:", error);
      }
    }
    const referral = referrerParentId
      ? { referralCode, referrerParentId }
      : {};

    const enrolments = db.collection("enrolments");
    const isGroup = enrolmentDocs.length > 1;
    const registrationGroupId = isGroup ? enrolments.doc().id : null;

    const batch = db.batch();
    const refs = enrolmentDocs.map((doc, index) => {
      const ref = enrolments.doc();
      batch.set(ref, {
        ...doc,
        ...referral,
        createdAt: FieldValue.serverTimestamp(),
        ...(isGroup
          ? {
              registrationGroupId,
              registrationGroupIndex: index,
              registrationGroupSize: enrolmentDocs.length,
            }
          : {}),
      });
      return ref;
    });
    await batch.commit();

    await captureServerEvent(
      "registration_completed",
      {
        enrolment_ids: refs.map((ref) => ref.id),
        registration_group_id: registrationGroupId,
        child_count: enrolmentDocs.length,
        years: Array.from(new Set(enrolmentDocs.map((doc) => doc.studentYear))),
        subjects: Array.from(
          new Set(enrolmentDocs.flatMap((doc) => doc.studentSubjects))
        ),
        referral_source: enrolmentDocs[0].referralSource || null,
        referral_code_valid: Boolean(referrerParentId),
      },
      { distinctId: body.analyticsId, cookies: req.cookies }
    );

    return res.status(200).json({
      ok: true,
      enrolmentId: refs[0].id,
      enrolmentIds: refs.map((ref) => ref.id),
      registrationGroupId,
    });
  } catch (error) {
    console.error("Registration submission failed:", error);
    return res.status(500).json({ error: "Failed to submit registration" });
  }
}

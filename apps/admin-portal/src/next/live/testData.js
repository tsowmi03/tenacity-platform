// A small made-up tutoring centre, in the shape Firestore holds it, for tests.
// Every name here is invented. Term 1 2030 runs Monday 4 February to Friday
// 12 April; Term 2 starts Monday 29 April.
import * as S from "../../backend/schemas";

const ts = (iso) => ({ toDate: () => new Date(iso) });
export const IN_TERM = new Date("2030-02-19T03:00:00.000Z"); // Tuesday of week 3, 2pm in Sydney
export const HOLIDAYS = new Date("2030-04-20T03:00:00.000Z"); // the Saturday after Term 1

const users = {
  "admin-1": { firstName: "Avery", lastName: "Admin", role: "admin", email: "avery@example.test", phone: "0400 000 001" },
  "tutor-1": { firstName: "Tessa", lastName: "Tutor", role: "tutor", email: "tessa@example.test", phone: "0400 000 002", timeOff: [] },
  "tutor-2": { firstName: "Theo", lastName: "Teach", role: "tutor", email: "theo@example.test", phone: "" },
  "parent-1": { firstName: "Pia", lastName: "Parker", role: "parent", email: "pia@example.test", phone: "0400 000 010", students: ["student-1", "student-2"], lessonTokens: 2, suburb: "Northfield", createdAt: ts("2029-10-01T00:00:00Z") },
  "parent-2": { firstName: "Quinn", lastName: "Quill", role: "parent", email: "quinn@example.test", phone: "", students: ["student-3"], lessonTokens: 0, createdAt: ts("2030-01-20T00:00:00Z") },
  "parent-3": { firstName: "Rae", lastName: "Rowe", role: "parent", email: "rae@example.test", phone: "0400 000 012", students: [], lessonTokens: 0 },
};
const students = {
  "student-1": { firstName: "Sam", lastName: "Parker", grade: "Year 9", subjects: ["Maths", "English"], parents: ["parent-1"], primaryParentId: "parent-1", school: "Northfield High" },
  "student-2": { firstName: "Sky", lastName: "Parker", grade: "Year 6", subjects: ["Maths"], parents: ["parent-1"], primaryParentId: "parent-1" },
  "student-3": { firstName: "Uma", lastName: "Quill", grade: "Year 11", subjects: ["English"], parents: ["parent-2"], primaryParentId: "parent-2", leftClasses: [{ classId: "class-tue", reason: "Timetable clash", at: "2030-02-12T03:00:00.000Z", year: 11 }] },
  "student-4": { firstName: "Vic", lastName: "Nobody", grade: "", subjects: [], parents: [] },
};
const classes = {
  "class-mon": { type: "5-10", day: "Monday", startTime: "16:00", endTime: "17:00", capacity: 6, enrolledStudents: ["student-1", "student-2"], tutors: ["tutor-1"] },
  "class-tue": { type: "5-10", day: "Tuesday", startTime: "17:00", endTime: "18:00", capacity: 4, enrolledStudents: ["student-1"], tutors: ["tutor-1", "tutor-2"] },
  "class-thu": { type: "adveng11", name: "Year 11 English Advanced", day: "Thursday", startTime: "17:30", endTime: "19:30", capacity: 8, enrolledStudents: ["student-3", "student-gone"], tutors: [] },
};
const terms = {
  "2029_T4": { termNum: 4, year: "2029", weeksNum: 9, startDate: ts("2029-10-07T13:00:00Z"), endDate: ts("2029-12-07T12:00:00Z") },
  "2030_T1": { termNum: 1, year: "2030", weeksNum: 10, startDate: ts("2030-02-03T13:00:00Z"), endDate: ts("2030-04-12T05:00:00Z") },
  "2030_T2": { termNum: 2, year: "2030", weeksNum: 10, startDate: ts("2030-04-28T14:00:00Z"), endDate: ts("2030-07-05T05:00:00Z") },
};
const line = (description, quantity, unitAmount) => ({ description, quantity, unitAmount, lineTotal: quantity * unitAmount });
const invoices = {
  "inv-paid": { parentId: "parent-1", parentName: "Pia Parker", studentIds: ["student-1"], invoiceNumber: "101", amountDue: 700, lineItems: [line("Sam, weekly lessons", 10, 70)], status: "paid", weeks: 10, xeroInvoiceId: "x-1", createdAt: ts("2030-01-28T00:00:00Z"), dueDate: ts("2030-02-04T00:00:00Z"), paidAt: ts("2030-02-02T00:00:00Z"), stripeChargeId: "ch_1" },
  "inv-late": { parentId: "parent-2", parentName: "Quinn Quill", studentIds: ["student-3"], invoiceNumber: "102", amountDue: 1400, lineItems: [line("Uma, Year 11 English", 10, 140)], status: "unpaid", weeks: 10, xeroInvoiceId: null, createdAt: ts("2030-01-29T00:00:00Z"), dueDate: ts("2030-02-05T00:00:00Z") },
  "inv-open": { parentId: "parent-1", parentName: "Pia Parker", studentIds: ["student-2"], invoiceNumber: "103", amountDue: 630, lineItems: [line("Sky, weekly lessons", 10, 70), line("Sibling discount", 10, -7)], status: "unpaid", weeks: 10, xeroInvoiceId: "x-3", createdAt: ts("2030-02-15T00:00:00Z"), dueDate: ts("2030-03-01T00:00:00Z") },
  "inv-orphan": { parentId: "parent-deleted", parentName: "Old Family", studentIds: [], invoiceNumber: "090", amountDue: 280, lineItems: [], status: "paid", createdAt: ts("2029-10-10T00:00:00Z"), paidAt: ts("2029-10-12T00:00:00Z") },
  "inv-bare": { parentId: "parent-3", amountDue: 0, status: "unpaid" },
};
const drafts = { "draft-1": { parentId: "parent-2", parentName: "Quinn Quill", studentIds: ["student-3"], amountDue: 140, lineItems: [line("One-off lesson", 1, 140)], createdAt: ts("2030-02-18T00:00:00Z") } };
const waitlist = { "wait-1": { classId: "class-tue", studentId: "student-2", parentId: "parent-1", status: "active", reason: "class_full", position: 1, createdAt: ts("2030-02-10T00:00:00Z") } };
const leads = {
  "lead-1": { name: "Lee Looker", email: "lee@example.test", phone: "0400 000 020", studentYear: "Year 8", subjects: ["Maths"], preferredDays: ["monday"], message: "Do you have room on Mondays?", status: "new", createdAt: ts("2030-02-18T00:00:00Z") },
  "lead-2": { name: "Nameless", email: "", phone: "", status: "new", source: "no_suitable_time", createdAt: ts("2030-02-01T00:00:00Z") },
};
const enrolments = {
  "enrol-1": { carerFirstName: "Mo", carerLastName: "Maker", carerEmail: "mo@example.test", carerPhone: "0400 000 030", studentFirstName: "Mia", studentLastName: "Maker", studentYear: "Year 7", studentSubjects: ["Maths"], classes: [{ id: "class-mon" }], referralSource: "friend_family", status: "pending", archived: false, createdAt: ts("2030-02-17T00:00:00Z") },
  "enrol-2": { carerFirstName: "Pia", carerLastName: "Parker", carerEmail: "pia@example.test", studentFirstName: "Sam", studentLastName: "Parker", studentYear: "Year 9", studentSubjects: ["Maths", "English"], classes: ["class-mon", "class-missing"], referralSource: "google", status: "accepted", createdParentId: "parent-1", archived: true, createdAt: ts("2029-10-01T00:00:00Z") },
  "enrol-3": { status: "pending", createdAt: ts("2030-02-16T00:00:00Z") },
};
const referrals = { "ref-1": { referrerParentId: "parent-1", refereeName: "Mo Maker", enrolmentIds: ["enrol-1"], status: "pending", createdAt: ts("2030-02-17T00:00:00Z") } };
const y11 = { "y11-1": { parentFirstName: "Rae", parentLastName: "Rowe", parentEmail: "rae@example.test", parentPhone: "0400 000 012", studentFirstName: "Ren", studentLastName: "Rowe", school: "Southgate College", currentYear: "year_10", mathsCourses: ["maths_advanced"], englishCourses: [], preferredDays: [], notes: "", archived: false, createdAt: ts("2030-02-11T00:00:00Z") } };
const announcements = { "ann-1": { title: "Welcome back", body: "Term 1 starts on Monday.", audience: "all", archived: false, createdAt: ts("2030-02-01T00:00:00Z") } };
const blasts = { "blast-1": { subject: "Week 3 at Tenacity", preheader: "What's on", status: "sent", recipientCount: 2, successCount: 2, failureCount: 0, sentAt: ts("2030-02-18T06:00:00Z"), createdAt: ts("2030-02-17T00:00:00Z"), blocks: [] }, "blast-2": { status: "draft", createdAt: ts("2030-02-19T00:00:00Z") } };
const survey = {
  "survey-1": { context: { studentYear: "years_9_10", subjects: ["maths", "english"] }, overallSatisfaction: 5, recommendation: 10, lessons: { comfortable_asking: 5, clear_explanations: 4, school_relevance: "not_sure", individual_attention: 3 }, communication: { progress_feedback: 4, easy_contact: 5, admin_clarity: 2 }, app: { usage: "regularly", usefulness: 4 }, comments: { strengths: "Sam enjoys coming." }, followUp: { requested: true, name: "Pia Parker", email: "pia@example.test" }, createdAt: ts("2030-02-10T00:00:00Z") },
  "survey-2": { context: { studentYear: "years_5_6", subjects: ["maths"] }, app: { usage: "never" }, createdAt: ts("2030-02-11T00:00:00Z") },
};
const audit = {
  "audit-1": { actorUid: "admin-1", actorEmail: "avery@example.test", actorRole: "admin", action: "invoice.create", targetType: "invoice", targetId: "inv-open", targetName: "103", payloadSummary: { parentName: "Pia Parker", amountDue: 630, parentId: "parent-1" }, createdAt: ts("2030-02-15T00:00:00Z") },
  "audit-2": { actorUid: "nobody", action: "something.new", createdAt: ts("2030-02-16T00:00:00Z") },
};
const feedback = { "fb-1": { studentId: "student-1", tutorId: "tutor-1", parentIds: ["parent-1"], subject: "Maths", feedback: "Good work on algebra.", classId: "class-mon", createdAt: ts("2030-02-11T07:00:00Z") } };

const roll = (termId, week, date, more = {}) => [`${termId}_W${week}`, { termId, weekNum: week, date: ts(date), cancelled: false, ...more }];
const attendance = {
  "class-mon": [
    roll("2030_T1", 1, "2030-02-04T05:00:00Z", { attendance: ["student-1", "student-2"], tutors: ["tutor-1"], marks: { "student-1": "here", "student-2": "away" }, rollCompletedAt: ts("2030-02-04T07:00:00Z") }),
    roll("2030_T1", 2, "2030-02-11T05:00:00Z", { attendance: ["student-1", "student-2"], tutors: ["tutor-2"], marks: { "student-1": "here", "student-2": "away" }, rollCompletedAt: ts("2030-02-11T07:00:00Z") }),
    roll("2030_T1", 3, "2030-02-18T05:00:00Z", { attendance: ["student-1"], tutors: ["tutor-1"], marks: {} }),
    roll("2030_T1", 4, "2030-02-25T05:00:00Z", { attendance: ["student-1", "student-2"], tutors: ["tutor-1"] }),
  ],
  "class-tue": [
    roll("2030_T1", 2, "2030-02-12T06:00:00Z", { attendance: [], tutors: ["tutor-1"], cancelled: true }),
    roll("2030_T1", 3, "2030-02-19T06:00:00Z", { attendance: ["student-1", "student-3"], tutors: ["tutor-1", "tutor-2"] }),
  ],
  "class-thu": [],
};

const NORMALISE = {
  users: S.normalizeUser, students: S.normalizeStudent, classes: S.normalizeClass, terms: S.normalizeTerm, invoices: S.normalizeInvoice,
  drafts: (id, d) => S.normalizeInvoice(id, d, { draft: true }), waitlist: S.normalizeWaitlistEntry, leads: S.normalizeLead, enrolments: S.normalizeEnrolment,
  referrals: S.normalizeReferral, y11: S.normalizeYear11Interest, announcements: S.normalizeAnnouncement, blasts: S.normalizeWeeklyUpdate, survey: S.normalizeParentSurveyResponse,
  audit: (id, d) => ({ id, ...d, createdAtIso: d.createdAt.toDate().toISOString() }), feedback: (id, d) => ({ id, ...d, createdAtIso: d.createdAt.toDate().toISOString() }),
};
const DOCS = { users, students, classes, terms, invoices, drafts, waitlist, leads, enrolments, referrals, y11, announcements, blasts, survey, audit, feedback };

/** What `load()` hands the portal, built from the centre above. */
export function rawData() {
  const raw = {};
  Object.entries(DOCS).forEach(([key, docs]) => { raw[key] = Object.entries(docs).map(([id, data]) => NORMALISE[key](id, data)); });
  raw.attendance = Object.fromEntries(Object.entries(attendance).map(([classId, docs]) => [classId, docs.map(([id, data]) => S.normalizeAttendance(id, data))]));
  return raw;
}

/** Monday's rolls from the term before, as the portal reads them when an admin looks back. */
export function oldRolls() {
  const docs = [
    roll("2029_T4", 1, "2029-10-08T05:00:00Z", { attendance: ["student-1", "student-gone"], tutors: ["tutor-1"], marks: { "student-1": "here" }, rollCompletedAt: ts("2029-10-08T07:00:00Z") }),
    roll("2029_T4", 2, "2029-10-15T05:00:00Z", { attendance: ["student-gone"], tutors: ["tutor-1"] }),
    roll("2029_T4", 3, "2029-10-22T05:00:00Z", { attendance: ["student-1"], tutors: ["tutor-1"], marks: { "student-1": "away" } }),
  ];
  return { "class-mon": { "2029_T4": docs.map(([id, data]) => S.normalizeAttendance(id, data)) } };
}

/** An older page of the activity log. The last entry is one the latest page already holds. */
export const olderAudit = () => [
  { id: "audit-old-2", actorUid: "admin-1", actorEmail: "avery@example.test", actorRole: "admin", action: "attendance.mark", targetType: "attendance", targetId: "2030_T1_W1", targetName: "Monday 4:00pm", payloadSummary: { classId: "class-mon", className: "Monday 4:00pm", corrected: true, week: 1 }, before: { "student-2": "away" }, after: { "student-2": "here" }, createdAtIso: "2030-02-05T00:00:00.000Z" },
  { id: "audit-old-1", actorUid: "admin-1", actorRole: "admin", action: "report.export", targetType: "report", targetId: "owing", targetName: "the owing report", payloadSummary: { format: "csv", rowCount: 4 }, createdAtIso: "2030-02-03T00:00:00.000Z" },
  { id: "audit-1", actorUid: "admin-1", action: "invoice.create", createdAtIso: "2030-02-15T00:00:00.000Z" },
];

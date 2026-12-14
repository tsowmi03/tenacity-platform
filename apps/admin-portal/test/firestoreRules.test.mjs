import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

const projectId = "demo-tenacity-rules-test";
let testEnv;

function authedDb(uid, role) {
  return testEnv.authenticatedContext(uid, {
    email: `${uid}@example.com`,
    role,
  }).firestore();
}

function anonDb() {
  return testEnv.unauthenticatedContext().firestore();
}

function validFeedbackPayload(overrides = {}) {
  return {
    studentId: "student-1",
    tutorId: "tutor-1",
    parentIds: ["parent-1"],
    subject: "Great progress",
    feedback: "Good work this week",
    createdAt: serverTimestamp(),
    isUnread: true,
    ...overrides,
  };
}

async function seedFirestore() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(doc(db, "users", "admin-1"), {
      role: "admin",
      firstName: "Ada",
      students: [],
    });
    await setDoc(doc(db, "users", "tutor-1"), {
      role: "tutor",
      firstName: "Tess",
      students: [],
    });
    await setDoc(doc(db, "users", "parent-1"), {
      role: "parent",
      firstName: "Pat",
      students: ["student-1"],
    });
    await setDoc(doc(db, "users", "parent-2"), {
      role: "parent",
      firstName: "Pia",
      students: ["student-2"],
    });

    await setDoc(doc(db, "students", "student-1"), {
      firstName: "Alex",
      lastName: "Parent",
      parents: ["parent-1"],
      primaryParentId: "parent-1",
    });
    await setDoc(doc(db, "students", "student-2"), {
      firstName: "Blair",
      lastName: "Other",
      parents: ["parent-2"],
      primaryParentId: "parent-2",
    });

    await setDoc(doc(db, "classes", "class-1"), {
      type: "Maths",
      day: "Monday",
      enrolledStudents: ["student-1"],
      tutors: ["tutor-1"],
    });
    await setDoc(doc(db, "classes", "class-1", "attendance", "week-1"), {
      attendance: ["student-1"],
      tutors: ["tutor-1"],
      termId: "term-1",
      // The app's week query filters on this, so the fixture carries it.
      weekNum: 1,
      cancelled: false,
    });
    await setDoc(doc(db, "terms", "term-1"), {
      status: "active",
      year: 2026,
    });
    await setDoc(doc(db, "announcements", "announcement-1"), {
      title: "Open",
      archived: false,
    });
    await setDoc(doc(db, "announcements", "announcement-2"), {
      title: "Archived",
      archived: true,
    });

    await setDoc(doc(db, "invoices", "invoice-1"), {
      parentId: "parent-1",
      amountDue: 120,
      status: "unpaid",
    });
    await setDoc(doc(db, "invoices", "invoice-2"), {
      parentId: "parent-2",
      amountDue: 90,
      status: "unpaid",
    });
    await setDoc(doc(db, "payslips", "payslip-1"), {
      tutorId: "tutor-1",
      amount: 250,
    });
    await setDoc(doc(db, "feedback", "feedback-1"), {
      studentId: "student-1",
      tutorId: "tutor-1",
      parentIds: ["parent-1"],
      isUnread: true,
      feedback: "Good work",
    });
    await setDoc(doc(db, "waitlistEntries", "class-1_student-1"), {
      classId: "class-1",
      studentId: "student-1",
      parentId: "parent-1",
      status: "active",
    });
    await setDoc(doc(db, "resourceJobs", "resource-1"), {
      createdBy: "tutor-1",
      studentId: "student-1",
      status: "pending",
      createdAt: 1,
    });
    await setDoc(doc(db, "resourceJobs", "resource-2"), {
      createdBy: "other-tutor",
      studentId: "student-2",
      status: "complete",
      createdAt: 2,
    });
    await setDoc(doc(db, "chats", "chat-1"), {
      participants: ["parent-1", "tutor-1"],
      unreadCounts: { "parent-1": 1, "tutor-1": 0 },
      typingStatus: { "parent-1": false, "tutor-1": false },
      deletedFor: {},
      updatedAt: 1,
    });
    await setDoc(doc(db, "chats", "group-1"), {
      isGroup: true,
      participants: ["tutor-1", "parent-1", "parent-2"],
      unreadCounts: { "tutor-1": 0, "parent-1": 0, "parent-2": 0 },
      deletedFor: {},
      updatedAt: 1,
    });
    await setDoc(doc(db, "chats", "chat-1", "messages", "message-1"), {
      senderId: "tutor-1",
      text: "Hello",
      readBy: {},
      timestamp: 1,
    });
    await setDoc(doc(db, "adminAuditLogs", "audit-1"), {
      action: "seed",
      createdAt: 1,
    });
    await setDoc(doc(db, "notifications", "notification-1"), {
      recipientId: "parent-1",
      recipientRole: "parent",
      type: "invoice",
      title: "Your invoice is ready!",
      body: "Invoice for $100.00",
      data: { type: "invoice", invoiceId: "invoice-1" },
      source: "trigger:invoiceCreatedNotif",
      eventId: "invoiceCreated:invoice-1",
      createdAt: 1,
      readAt: null,
    });
    await setDoc(doc(db, "leads", "lead-1"), {
      source: "enquiry",
      name: "Pat Parent",
      email: "pat@example.com",
      phone: "0400000000",
      reason: "Enquiry Request",
      message: "",
      status: "new",
      note: "",
      emailStatus: "sent",
    });
    await setDoc(doc(db, "year11Interest", "interest-1"), {
      parentFirstName: "Pat",
      parentLastName: "Parent",
      parentEmail: "pat@example.com",
      parentPhone: "0400000000",
      studentFirstName: "Alex",
      studentLastName: "Parent",
      school: "Sydney Technical High School",
      currentYear: "year_10",
      studentStatus: "continuing",
      mathsCourses: ["maths_advanced"],
      englishCourses: [],
      preferredDays: ["tuesday"],
      notes: "",
      status: "new",
      archived: false,
      createdAt: 1,
    });
    await setDoc(doc(db, "parentEmailBlasts", "blast-1"), {
      subject: "Week of 4 August",
      intro: "Hi parents",
      announcementIds: ["announcement-1"],
      sections: [],
      status: "draft",
      createdBy: "admin-1",
    });
    await setDoc(doc(db, "referrals", "parent-2_parent-1"), {
      referrerParentId: "parent-2",
      newParentId: "parent-1",
      enrolmentIds: ["enrolment-1"],
      referralCode: "ABC234",
      newParentExisted: false,
      status: "pending",
      rewardApplied: false,
      rewardAppliedAt: null,
      createdAt: 1,
      createdBy: "admin-1",
      updatedAt: 1,
      updatedBy: "admin-1",
    });
    await setDoc(doc(db, "referralCodes", "ABC234"), {
      parentId: "parent-2",
      createdAt: 1,
    });
    await setDoc(doc(db, "parentSurveyResponses", "survey-1"), {
      surveyVersion: 2,
      context: { studentYear: "years_9_10", subjects: ["maths"] },
      overallSatisfaction: 4,
      lessons: { comfortable_asking: 4 },
      communication: { easy_contact: 4 },
      app: { usage: "regularly", usefulness: 4 },
      recommendation: 9,
      comments: { strengths: "", change: "More written feedback" },
      followUp: { requested: false, name: "", email: "" },
      archived: false,
      createdAt: 1,
    });
  });
}

describe("firestore rules", () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId,
      firestore: {
        host: "127.0.0.1",
        port: 8080,
        rules: readFileSync(
          new URL(
            "../../../backend/firebase/rules/firestore.rules",
            import.meta.url
          ),
          "utf8"
        ),
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it("blocks anonymous access to private collections but keeps public class slots readable", async () => {
    const db = anonDb();

    await assertSucceeds(getDocs(collection(db, "classes")));
    await assertFails(getDoc(doc(db, "users", "parent-1")));
    await assertFails(getDoc(doc(db, "students", "student-1")));
    await assertFails(getDoc(doc(db, "invoices", "invoice-1")));
  });

  it("lets a parent read a tutor's profile so feedback can be attributed", async () => {
    // The parent dashboard resolves feedback.tutorId to a display name through
    // users/{tutorId}. AuthController.resolveTutorNamesByIds swallows any
    // failure into "former tutor", so a denial here is invisible at runtime and
    // shows a real, current tutor as departed.
    const db = authedDb("parent-1", "parent");

    await assertSucceeds(getDoc(doc(db, "users", "tutor-1")));
    await assertSucceeds(getDoc(doc(db, "users", "admin-1")));
  });

  it("still keeps one parent out of another parent's profile", async () => {
    const db = authedDb("parent-1", "parent");

    await assertFails(getDoc(doc(db, "users", "parent-2")));
  });

  it("lets a signed-in user query attendance across classes, and keeps anonymous out", async () => {
    // The mobile timetable loads a whole week in one collection-group query
    // rather than a document per class. A path-scoped rule does not cover
    // that query shape, so this is what proves the wildcard rule is present.
    //
    const weekQuery = (db) =>
      query(
        collectionGroup(db, "attendance"),
        where("termId", "==", "term-1"),
        where("weekNum", "==", 1),
      );

    await assertSucceeds(getDocs(weekQuery(authedDb("parent-1", "parent"))));
    await assertSucceeds(getDocs(weekQuery(authedDb("tutor-1", "tutor"))));
    await assertFails(getDocs(weekQuery(anonDb())));
  });

  it("blocks anonymous enrolment creates now that registration uses the verified API", async () => {
    const db = anonDb();

    await assertFails(
      setDoc(doc(db, "enrolments", "public-1"), {
        carerFirstName: "Pat",
        carerLastName: "Parent",
        carerEmail: "pat@example.com",
        carerPhone: "0400000000",
        studentFirstName: "Alex",
        studentLastName: "Parent",
        studentYear: "Year 7",
        studentSubjects: ["Maths"],
        classes: [{ id: "class-1", type: "Maths" }],
        emergencyContactFirstName: "Casey",
        emergencyContactLastName: "Parent",
        emergencyContactPhone: "0400000001",
        emergencyContactRelation: "Parent",
        permissionToLeave: false,
        allergies: "",
        additionalInfo: "",
        termsAccepted: true,
        archived: false,
      })
    );

    await assertFails(
      setDoc(doc(db, "enrolments", "bad-1"), {
        carerEmail: "pat@example.com",
        studentFirstName: "Alex",
        studentLastName: "Parent",
        termsAccepted: true,
        archived: true,
      })
    );
    await assertFails(
      setDoc(doc(db, "enrolments", "bad-2"), {
        carerEmail: "pat@example.com",
        studentFirstName: "Alex",
        studentLastName: "Parent",
        termsAccepted: true,
        archived: false,
        role: "admin",
      })
    );
  });

  it("allows parents to read their own linked data only", async () => {
    const db = authedDb("parent-1", "parent");

    await assertSucceeds(getDoc(doc(db, "users", "parent-1")));
    await assertSucceeds(getDoc(doc(db, "students", "student-1")));
    await assertSucceeds(getDoc(doc(db, "invoices", "invoice-1")));
    await assertSucceeds(getDoc(doc(db, "chats", "chat-1")));
    await assertSucceeds(getDoc(doc(db, "waitlistEntries", "class-1_student-1")));

    await assertFails(getDoc(doc(db, "students", "student-2")));
    await assertFails(getDoc(doc(db, "invoices", "invoice-2")));
    await assertFails(getDoc(doc(db, "users", "parent-2")));
  });

  it("allows parents to query tutor/admin contacts but not all users", async () => {
    const db = authedDb("parent-1", "parent");

    await assertSucceeds(
      getDocs(query(collection(db, "users"), where("role", "in", ["tutor", "admin"])))
    );
    await assertFails(getDocs(collection(db, "users")));
  });

  it("allows parent profile and feedback read-state updates but blocks invoice payment writes", async () => {
    const db = authedDb("parent-1", "parent");

    await assertSucceeds(
      updateDoc(doc(db, "users", "parent-1"), {
        firstName: "Patrick",
        acceptedTermsVersion: "2026.1",
      })
    );
    await assertSucceeds(updateDoc(doc(db, "students", "student-1"), { firstName: "Alexis" }));
    await assertSucceeds(updateDoc(doc(db, "feedback", "feedback-1"), { isUnread: false }));
    await assertSucceeds(
      updateDoc(doc(db, "invoices", "invoice-1"), {
        xeroInvoicePdfPath: "invoices-pdfs/invoice-1.pdf",
      })
    );

    await assertFails(updateDoc(doc(db, "invoices", "invoice-1"), { status: "paid" }));
    await assertFails(updateDoc(doc(db, "users", "parent-1"), { role: "admin" }));
  });

  it("allows staff to create valid feedback documents", async () => {
    const db = authedDb("tutor-1", "tutor");

    await assertSucceeds(
      setDoc(doc(db, "feedback", "feedback-new"), validFeedbackPayload())
    );
  });

  it("rejects malformed or non-staff feedback creates", async () => {
    const tutorDb = authedDb("tutor-1", "tutor");
    const parentDb = authedDb("parent-1", "parent");

    await assertFails(
      setDoc(doc(parentDb, "feedback", "feedback-parent"), validFeedbackPayload())
    );
    await assertFails(
      setDoc(
        doc(tutorDb, "feedback", "feedback-wrong-tutor"),
        validFeedbackPayload({ tutorId: "admin-1" })
      )
    );
    await assertFails(
      setDoc(doc(tutorDb, "feedback", "feedback-missing"), {
        studentId: "student-1",
        tutorId: "tutor-1",
        subject: "Great progress",
      })
    );
    await assertFails(
      setDoc(
        doc(tutorDb, "feedback", "feedback-empty-subject"),
        validFeedbackPayload({ subject: "" })
      )
    );
    await assertFails(
      setDoc(
        doc(tutorDb, "feedback", "feedback-read"),
        validFeedbackPayload({ isUnread: false })
      )
    );
    await assertFails(
      setDoc(
        doc(tutorDb, "feedback", "feedback-action"),
        validFeedbackPayload({
          notificationAction: { type: "create_feedback" },
        })
      )
    );
  });

  it("allows session-linked feedback from a marked roll", async () => {
    const db = authedDb("tutor-1", "tutor");

    await assertSucceeds(
      setDoc(
        doc(db, "feedback", "feedback-session"),
        validFeedbackPayload({
          classId: "class-1",
          sessionId: "term-3_W2",
          progress: "onTrack",
        })
      )
    );

    // Progress alone is valid: an admin may record it outside a session.
    await assertSucceeds(
      setDoc(
        doc(db, "feedback", "feedback-progress-only"),
        validFeedbackPayload({ progress: "needsSupport" })
      )
    );
  });

  it("rejects malformed session links and progress values", async () => {
    const db = authedDb("tutor-1", "tutor");

    await assertFails(
      setDoc(
        doc(db, "feedback", "feedback-bad-progress"),
        validFeedbackPayload({ progress: "excellent" })
      )
    );
    // A session id naming no class cannot be matched back to a roll.
    await assertFails(
      setDoc(
        doc(db, "feedback", "feedback-orphan-session"),
        validFeedbackPayload({ sessionId: "term-3_W2" })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "feedback", "feedback-orphan-class"),
        validFeedbackPayload({ classId: "class-1" })
      )
    );
    await assertFails(
      setDoc(
        doc(db, "feedback", "feedback-empty-class"),
        validFeedbackPayload({ classId: "", sessionId: "term-3_W2" })
      )
    );
  });

  // MOB-52: a parent's one-off response to a note.
  function parentResponse(overrides = {}) {
    return {
      type: "question",
      text: "Should we practise fractions at home?",
      parentName: "Pat Parent",
      respondedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("lets each parent respond to a note once, under their own uid", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      // A second parent linked to the same student.
      await setDoc(doc(context.firestore(), "users", "parent-3"), {
        role: "parent",
        firstName: "Quinn",
        students: ["student-1"],
      });
    });
    const parentDb = authedDb("parent-1", "parent");
    const secondParentDb = authedDb("parent-3", "parent");
    const ref = (db) => doc(db, "feedback", "feedback-1");

    await assertSucceeds(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse({ type: "thanks", text: "" }),
      })
    );
    // Locked once sent.
    await assertFails(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse(),
      })
    );
    // The other parent responds independently.
    await assertSucceeds(
      updateDoc(ref(secondParentDb), {
        "parentResponses.parent-3": parentResponse({ parentName: "Quinn Parent" }),
      })
    );
  });

  it("rejects parent responses that touch anything but their own new entry", async () => {
    const parentDb = authedDb("parent-1", "parent");
    const otherFamilyDb = authedDb("parent-2", "parent");
    const ref = (db) => doc(db, "feedback", "feedback-1");

    // Someone else's entry.
    await assertFails(
      updateDoc(ref(parentDb), { "parentResponses.parent-3": parentResponse() })
    );
    // Another field alongside it.
    await assertFails(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse(),
        feedback: "Rewritten",
      })
    );
    // Malformed responses.
    await assertFails(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse({ type: "complaint" }),
      })
    );
    await assertFails(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse({ text: "   " }),
      })
    );
    await assertFails(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse({ text: "x".repeat(501) }),
      })
    );
    await assertFails(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse({ parentName: "" }),
      })
    );
    await assertFails(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse({ extra: true }),
      })
    );
    await assertFails(
      updateDoc(ref(parentDb), {
        "parentResponses.parent-1": parentResponse({
          respondedAt: new Date("2020-01-01"),
        }),
      })
    );
    // A parent with no link to the student.
    await assertFails(
      updateDoc(ref(otherFamilyDb), {
        "parentResponses.parent-2": parentResponse(),
      })
    );
  });

  it("allows tutors to use app-required staff surfaces without payment access", async () => {
    const db = authedDb("tutor-1", "tutor");

    await assertSucceeds(getDocs(collection(db, "students")));
    await assertSucceeds(getDocs(collection(db, "users")));
    await assertSucceeds(getDoc(doc(db, "payslips", "payslip-1")));
    await assertSucceeds(
      updateDoc(doc(db, "classes", "class-1", "attendance", "week-1"), {
        cancelled: true,
      })
    );

    await assertFails(getDoc(doc(db, "invoices", "invoice-1")));
    await assertFails(updateDoc(doc(db, "classes", "class-1"), { type: "Science" }));
  });

  it("allows chat participants to read and update participant-safe chat fields", async () => {
    const parentDb = authedDb("parent-1", "parent");
    const otherParentDb = authedDb("parent-2", "parent");

    await assertSucceeds(getDoc(doc(parentDb, "chats", "chat-1", "messages", "message-1")));
    await assertSucceeds(
      updateDoc(doc(parentDb, "chats", "chat-1"), {
        unreadCounts: { "parent-1": 0, "tutor-1": 0 },
      })
    );
    await assertSucceeds(
      updateDoc(doc(parentDb, "chats", "chat-1", "messages", "message-1"), {
        readBy: { "parent-1": 1 },
      })
    );

    await assertFails(getDoc(doc(otherParentDb, "chats", "chat-1")));
    await assertFails(setDoc(doc(parentDb, "chats", "chat-1", "messages", "message-2"), {
      senderId: "parent-1",
      text: "Direct create should use callable",
    }));
  });

  it("lets a participant record their own read watermark, with the unread count", async () => {
    // The write the mobile client actually makes when a thread is opened. It
    // was rejected outright when `lastReadAt` was missing from the update
    // allowlist, which is invisible in the app: unread counts simply never
    // clear and receipts never update.
    const parentDb = authedDb("parent-1", "parent");

    await assertSucceeds(
      setDoc(
        doc(parentDb, "chats", "chat-1"),
        {
          lastReadAt: { "parent-1": 2 },
          unreadCounts: { "parent-1": 0 },
        },
        { merge: true }
      )
    );
  });

  it("stops a participant moving somebody else's read watermark", async () => {
    // A watermark is a claim about what its owner has seen. One participant
    // marking another's messages read would make the sender's receipt lie.
    const parentDb = authedDb("parent-1", "parent");

    await assertFails(
      setDoc(
        doc(parentDb, "chats", "chat-1"),
        { lastReadAt: { "tutor-1": 2 } },
        { merge: true }
      )
    );
    await assertFails(
      setDoc(
        doc(parentDb, "chats", "chat-1"),
        { lastReadAt: { "parent-1": 2, "tutor-1": 2 } },
        { merge: true }
      )
    );
  });

  it("stops a participant claiming somebody else is typing", async () => {
    const parentDb = authedDb("parent-1", "parent");

    await assertSucceeds(
      setDoc(
        doc(parentDb, "chats", "chat-1"),
        {
          typingHeartbeats: { "parent-1": 2 },
          typingStatus: { "parent-1": true },
        },
        { merge: true }
      )
    );

    await assertFails(
      setDoc(
        doc(parentDb, "chats", "chat-1"),
        { typingHeartbeats: { "tutor-1": 2 } },
        { merge: true }
      )
    );
    await assertFails(
      setDoc(
        doc(parentDb, "chats", "chat-1"),
        { typingStatus: { "tutor-1": true } },
        { merge: true }
      )
    );
  });

  it("rejects a chat field that is not on the update allowlist", async () => {
    // The general form of the bug the watermark hit. A client that starts
    // writing a new field gets a silent denial until the rule is widened for
    // it, so the allowlist is worth asserting rather than assuming.
    const parentDb = authedDb("parent-1", "parent");

    await assertFails(
      setDoc(
        doc(parentDb, "chats", "chat-1"),
        { someFieldNobodyAllowlisted: true },
        { merge: true }
      )
    );
    await assertFails(
      setDoc(
        doc(parentDb, "chats", "chat-1"),
        { participants: ["parent-1", "parent-2"] },
        { merge: true }
      )
    );
  });

  it("lets the app create a one-to-one chat but never a group", async () => {
    // Groups come only from the createGroupChat callable, which is where the
    // staff-only check lives (MOB-54). A direct write must not get round it.
    const parentDb = authedDb("parent-1", "parent");
    const tutorDb = authedDb("tutor-1", "tutor");

    await assertSucceeds(
      setDoc(doc(parentDb, "chats", "new-direct"), {
        participants: ["parent-1", "tutor-1"],
      })
    );
    await assertFails(
      setDoc(doc(parentDb, "chats", "new-group"), {
        participants: ["parent-1", "tutor-1", "parent-2"],
      })
    );
    await assertFails(
      setDoc(doc(tutorDb, "chats", "new-group"), {
        participants: ["tutor-1", "parent-1", "parent-2"],
      })
    );
    await assertFails(
      setDoc(doc(tutorDb, "chats", "new-flagged"), {
        participants: ["tutor-1", "parent-1"],
        isGroup: true,
      })
    );
  });

  it("lets a group member hide the group only from their own inbox", async () => {
    const parentDb = authedDb("parent-1", "parent");

    await assertSucceeds(getDoc(doc(authedDb("parent-2", "parent"), "chats", "group-1")));
    await assertSucceeds(
      setDoc(
        doc(parentDb, "chats", "group-1"),
        { deletedFor: { "parent-1": 2 } },
        { merge: true }
      )
    );
    await assertFails(
      setDoc(
        doc(parentDb, "chats", "group-1"),
        { deletedFor: { "parent-2": 2 } },
        { merge: true }
      )
    );
  });

  it("never lets a member delete a group, but still allows deleting a one-to-one chat", async () => {
    const parentDb = authedDb("parent-1", "parent");

    await assertFails(deleteDoc(doc(parentDb, "chats", "group-1")));
    await assertFails(deleteDoc(doc(authedDb("tutor-1", "tutor"), "chats", "group-1")));
    await assertSucceeds(deleteDoc(doc(parentDb, "chats", "chat-1")));
  });

  it("allows admins to manage admin collections but blocks client writes to internal collections", async () => {
    const db = authedDb("admin-1", "admin");

    await assertSucceeds(setDoc(doc(db, "classes", "class-2"), { type: "English" }));
    await assertSucceeds(
      setDoc(doc(db, "enrolments", "admin-created"), {
        carerFirstName: "Pat",
        carerLastName: "Parent",
        carerEmail: "pat@example.com",
        carerPhone: "0400000000",
        studentFirstName: "Alex",
        studentLastName: "Parent",
        studentYear: "Year 7",
        studentSubjects: ["Maths"],
        classes: [{ id: "class-1", type: "Maths" }],
        emergencyContactFirstName: "Casey",
        emergencyContactLastName: "Parent",
        emergencyContactPhone: "0400000001",
        emergencyContactRelation: "Parent",
        permissionToLeave: false,
        allergies: "",
        additionalInfo: "",
        termsAccepted: true,
        archived: false,
      })
    );
    await assertSucceeds(updateDoc(doc(db, "invoices", "invoice-1"), { status: "overdue" }));
    await assertSucceeds(getDocs(collection(db, "announcements")));
    await assertSucceeds(getDocs(collection(db, "users")));
    await assertSucceeds(getDoc(doc(db, "adminAuditLogs", "audit-1")));
    await assertSucceeds(getDocs(collection(db, "resourceJobs")));

    await assertFails(setDoc(doc(db, "adminAuditLogs", "audit-2"), { action: "client-write" }));
    await assertFails(setDoc(doc(db, "resourceJobs", "resource-3"), { createdBy: "admin-1" }));
    await assertFails(setDoc(doc(db, "counters", "invoices"), { current: 1 }));
    await assertFails(setDoc(doc(db, "xeroTokens", "main"), { token: "secret" }));
  });

  it("lets a recipient read their own notifications and mark them read", async () => {
    const db = authedDb("parent-1", "parent");

    await assertSucceeds(getDoc(doc(db, "notifications", "notification-1")));
    await assertSucceeds(
      updateDoc(doc(db, "notifications", "notification-1"), { readAt: 2 })
    );
  });

  it("keeps notifications private to their recipient", async () => {
    const otherParent = authedDb("parent-2", "parent");
    const tutor = authedDb("tutor-1", "tutor");

    await assertFails(getDoc(doc(otherParent, "notifications", "notification-1")));
    await assertFails(getDoc(doc(tutor, "notifications", "notification-1")));
  });

  it("lets an admin read any notification", async () => {
    const db = authedDb("admin-1", "admin");
    await assertSucceeds(getDoc(doc(db, "notifications", "notification-1")));
  });

  it("stops a client inventing or rewriting a notification", async () => {
    // The ledger is a record of what the server actually sent. A client that
    // could write one could fabricate a delivery, and one that could edit the
    // body could rewrite what it was told after the fact.
    const parent = authedDb("parent-1", "parent");
    const admin = authedDb("admin-1", "admin");

    await assertFails(
      setDoc(doc(parent, "notifications", "notification-2"), {
        recipientId: "parent-1",
        type: "invoice",
      })
    );
    await assertFails(
      updateDoc(doc(parent, "notifications", "notification-1"), {
        body: "You owe nothing",
      })
    );
    await assertFails(
      updateDoc(doc(parent, "notifications", "notification-1"), {
        readAt: 2,
        type: "chat_message",
      })
    );
    await assertFails(deleteDoc(doc(parent, "notifications", "notification-1")));
    await assertFails(deleteDoc(doc(admin, "notifications", "notification-1")));
  });

  it("allows staff to read all resource jobs but blocks client writes", async () => {
    const tutorDb = authedDb("tutor-1", "tutor");
    const parentDb = authedDb("parent-1", "parent");

    await assertSucceeds(getDoc(doc(tutorDb, "resourceJobs", "resource-1")));
    await assertSucceeds(getDoc(doc(tutorDb, "resourceJobs", "resource-2")));
    await assertSucceeds(getDocs(collection(tutorDb, "resourceJobs")));
    await assertFails(getDoc(doc(parentDb, "resourceJobs", "resource-1")));
    await assertFails(updateDoc(doc(tutorDb, "resourceJobs", "resource-1"), { status: "failed" }));
  });

  it("allows user-owned notification token and settings writes", async () => {
    const db = authedDb("parent-1", "parent");

    await assertSucceeds(setDoc(doc(db, "userSettings", "parent-1"), { email: true }));
    await assertSucceeds(setDoc(doc(db, "userTokens", "parent-1"), { uid: "parent-1" }));
    await assertSucceeds(
      setDoc(doc(db, "userTokens", "parent-1", "tokens", "token-1"), {
        token: "token-1",
        platform: "ios",
      })
    );

    await assertFails(setDoc(doc(db, "userSettings", "parent-2"), { email: true }));
    await assertFails(deleteDoc(doc(db, "userTokens", "parent-2", "tokens", "token-2")));
  });

  it("keeps weekly parent email drafts admin-only", async () => {
    const adminDb = authedDb("admin-1", "admin");
    const tutorDb = authedDb("tutor-1", "tutor");
    const parentDb = authedDb("parent-1", "parent");

    await assertSucceeds(getDocs(collection(adminDb, "parentEmailBlasts")));
    await assertSucceeds(
      setDoc(doc(adminDb, "parentEmailBlasts", "blast-2"), {
        subject: "Week of 11 August",
        status: "draft",
        createdBy: "admin-1",
      })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb, "parentEmailBlasts", "blast-1"), { intro: "Updated" })
    );
    await assertSucceeds(deleteDoc(doc(adminDb, "parentEmailBlasts", "blast-2")));

    // A draft names the parents about to be emailed; no one else may see it.
    await assertFails(getDoc(doc(tutorDb, "parentEmailBlasts", "blast-1")));
    await assertFails(getDoc(doc(parentDb, "parentEmailBlasts", "blast-1")));
    await assertFails(getDoc(doc(anonDb(), "parentEmailBlasts", "blast-1")));
    await assertFails(
      updateDoc(doc(parentDb, "parentEmailBlasts", "blast-1"), { subject: "Hijacked" })
    );
    await assertFails(
      setDoc(doc(tutorDb, "parentEmailBlasts", "blast-3"), { subject: "Nope" })
    );
  });

  it("freezes a weekly email draft once its send has claimed it", async () => {
    const adminDb = authedDb("admin-1", "admin");

    // A composer open in another tab still shows `draft` and keeps its Delete
    // action live; deleting mid-send would strand a campaign that was actually
    // delivered with no record of what went out.
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, "parentEmailBlasts", "blast-sending"), {
        subject: "In flight",
        status: "sending",
        deliveryStartedAt: 1,
      });
      await setDoc(doc(db, "parentEmailBlasts", "blast-sent"), {
        subject: "Already out",
        status: "sent",
        deliveryStartedAt: 1,
      });
      // Delivery began but finalising failed, so the status reads `failed`
      // while every parent has in fact been emailed.
      await setDoc(doc(db, "parentEmailBlasts", "blast-delivered-failed"), {
        subject: "Delivered then failed",
        status: "failed",
        deliveryStartedAt: 1,
      });
    });

    for (const id of ["blast-sending", "blast-sent", "blast-delivered-failed"]) {
      await assertFails(deleteDoc(doc(adminDb, "parentEmailBlasts", id)));
      await assertFails(
        updateDoc(doc(adminDb, "parentEmailBlasts", id), { subject: "Edited" })
      );
    }
  });

  it("lets admins read and triage Year 11 interest but never create or delete it", async () => {
    const adminDb = authedDb("admin-1", "admin");

    await assertSucceeds(getDocs(collection(adminDb, "year11Interest")));
    await assertSucceeds(
      updateDoc(doc(adminDb, "year11Interest", "interest-1"), {
        status: "contacted",
        statusUpdatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb, "year11Interest", "interest-1"), { archived: true })
    );

    // The public form writes through the admin SDK, so clients never create.
    await assertFails(
      setDoc(doc(adminDb, "year11Interest", "interest-2"), { status: "new" })
    );
    await assertFails(deleteDoc(doc(adminDb, "year11Interest", "interest-1")));

    // Submitted data itself must not be editable from the portal.
    await assertFails(
      updateDoc(doc(adminDb, "year11Interest", "interest-1"), {
        parentEmail: "changed@example.com",
      })
    );
  });

  it("lets admins read pay weeks, and nobody write one", async () => {
    const adminDb = authedDb("admin-1", "admin");

    await assertSucceeds(getDocs(collection(adminDb, "payWeeks")));
    await assertSucceeds(getDoc(doc(adminDb, "payWeeks", "2030-03-11")));
    // Only adminMarkPayWeekPaid writes them, through the admin SDK.
    await assertFails(setDoc(doc(adminDb, "payWeeks", "2030-03-11"), { total: 1 }));
    await assertFails(deleteDoc(doc(adminDb, "payWeeks", "2030-03-11")));
    await assertFails(getDoc(doc(authedDb("tutor-1", "tutor"), "payWeeks", "2030-03-11")));
    await assertFails(getDoc(doc(authedDb("parent-1", "parent"), "payWeeks", "2030-03-11")));
  });

  it("lets admins read leads and set a status and note, and nothing else", async () => {
    const adminDb = authedDb("admin-1", "admin");

    await assertSucceeds(getDocs(collection(adminDb, "leads")));
    await assertSucceeds(
      updateDoc(doc(adminDb, "leads", "lead-1"), {
        status: "trial_booked",
        note: "Trial on Thursday at 5pm.",
        statusUpdatedAt: serverTimestamp(),
      })
    );

    // Only the five stages, and a note of a sensible length.
    await assertFails(updateDoc(doc(adminDb, "leads", "lead-1"), { status: "won" }));
    await assertFails(
      updateDoc(doc(adminDb, "leads", "lead-1"), { note: "x".repeat(2001) })
    );

    // The website writes through the admin SDK, so clients never create.
    await assertFails(setDoc(doc(adminDb, "leads", "lead-2"), { status: "new", note: "" }));
    await assertFails(deleteDoc(doc(adminDb, "leads", "lead-1")));

    // What the family submitted must not be editable from the portal.
    await assertFails(
      updateDoc(doc(adminDb, "leads", "lead-1"), { phone: "0411111111" })
    );
    await assertFails(
      updateDoc(doc(adminDb, "leads", "lead-1"), { emailStatus: "failed" })
    );
  });

  it("hides leads from tutors, parents and anonymous visitors", async () => {
    const tutorDb = authedDb("tutor-1", "tutor");
    const parentDb = authedDb("parent-1", "parent");

    await assertFails(getDoc(doc(tutorDb, "leads", "lead-1")));
    await assertFails(getDoc(doc(parentDb, "leads", "lead-1")));
    await assertFails(getDoc(doc(anonDb(), "leads", "lead-1")));
    await assertFails(
      updateDoc(doc(tutorDb, "leads", "lead-1"), { status: "called", note: "" })
    );
    await assertFails(
      setDoc(doc(anonDb(), "leads", "lead-9"), { name: "Spam", status: "new" })
    );
  });

  it("hides Year 11 interest from tutors, parents and anonymous visitors", async () => {
    const tutorDb = authedDb("tutor-1", "tutor");
    const parentDb = authedDb("parent-1", "parent");

    await assertFails(getDoc(doc(tutorDb, "year11Interest", "interest-1")));
    await assertFails(getDoc(doc(parentDb, "year11Interest", "interest-1")));
    await assertFails(getDoc(doc(anonDb(), "year11Interest", "interest-1")));
    await assertFails(
      updateDoc(doc(tutorDb, "year11Interest", "interest-1"), { status: "contacted" })
    );
  });

  it("lets admins read and archive survey responses but never edit or delete them", async () => {
    const adminDb = authedDb("admin-1", "admin");

    await assertSucceeds(getDocs(collection(adminDb, "parentSurveyResponses")));
    await assertSucceeds(
      updateDoc(doc(adminDb, "parentSurveyResponses", "survey-1"), {
        archived: true,
        statusUpdatedAt: serverTimestamp(),
      })
    );

    // The public survey writes through the admin SDK, so clients never create.
    await assertFails(
      setDoc(doc(adminDb, "parentSurveyResponses", "survey-2"), { archived: false })
    );
    await assertFails(deleteDoc(doc(adminDb, "parentSurveyResponses", "survey-1")));

    // What a parent wrote must not be editable from the portal.
    await assertFails(
      updateDoc(doc(adminDb, "parentSurveyResponses", "survey-1"), {
        comments: { strengths: "", change: "edited" },
      })
    );
    await assertFails(
      updateDoc(doc(adminDb, "parentSurveyResponses", "survey-1"), { recommendation: 1 })
    );
  });

  it("hides survey responses from tutors, parents and anonymous visitors", async () => {
    const tutorDb = authedDb("tutor-1", "tutor");
    const parentDb = authedDb("parent-1", "parent");

    await assertFails(getDoc(doc(tutorDb, "parentSurveyResponses", "survey-1")));
    await assertFails(getDoc(doc(parentDb, "parentSurveyResponses", "survey-1")));
    await assertFails(getDoc(doc(anonDb(), "parentSurveyResponses", "survey-1")));
    await assertFails(
      updateDoc(doc(tutorDb, "parentSurveyResponses", "survey-1"), { archived: true })
    );
  });

  it("lets admins read referrals and record only the decision and reward", async () => {
    const adminDb = authedDb("admin-1", "admin");
    const ref = doc(adminDb, "referrals", "parent-2_parent-1");

    await assertSucceeds(getDocs(collection(adminDb, "referrals")));
    await assertSucceeds(
      updateDoc(ref, {
        status: "successful",
        updatedAt: serverTimestamp(),
        updatedBy: "admin-1",
      })
    );
    await assertSucceeds(
      updateDoc(ref, {
        rewardApplied: true,
        rewardAppliedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: "admin-1",
      })
    );

    // Who referred whom is never editable from a client.
    await assertFails(
      updateDoc(ref, { referrerParentId: "admin-1", updatedBy: "admin-1" })
    );
    await assertFails(updateDoc(ref, { status: "paid", updatedBy: "admin-1" }));
    await assertFails(updateDoc(ref, { rewardApplied: "yes", updatedBy: "admin-1" }));
    await assertFails(updateDoc(ref, { status: "rejected", updatedBy: "someone-else" }));

    // Only adminAcceptEnrolment (admin SDK) creates them, and none are deleted.
    await assertFails(
      setDoc(doc(adminDb, "referrals", "parent-3_parent-4"), { status: "pending" })
    );
    await assertFails(deleteDoc(ref));
  });

  it("hides referrals from tutors, parents and anonymous visitors", async () => {
    const tutorDb = authedDb("tutor-1", "tutor");
    const parentDb = authedDb("parent-1", "parent");

    await assertFails(getDoc(doc(tutorDb, "referrals", "parent-2_parent-1")));
    await assertFails(getDoc(doc(parentDb, "referrals", "parent-2_parent-1")));
    await assertFails(getDoc(doc(anonDb(), "referrals", "parent-2_parent-1")));
    await assertFails(
      updateDoc(doc(parentDb, "referrals", "parent-2_parent-1"), {
        status: "successful",
        updatedBy: "parent-1",
      })
    );
  });

  it("keeps the referral code lookup closed to every client", async () => {
    for (const db of [
      authedDb("admin-1", "admin"),
      authedDb("tutor-1", "tutor"),
      authedDb("parent-2", "parent"),
      anonDb(),
    ]) {
      await assertFails(getDoc(doc(db, "referralCodes", "ABC234")));
      await assertFails(
        setDoc(doc(db, "referralCodes", "ZZZ999"), { parentId: "parent-2" })
      );
    }
  });

  it("does not let a parent set their own referral code", async () => {
    const parentDb = authedDb("parent-1", "parent");
    await assertFails(
      updateDoc(doc(parentDb, "users", "parent-1"), { referralCode: "ABC234" })
    );
  });

  // MOB-72: the Google review card's state on the parent's own user document.
  // These are the two writes the mobile app makes, with the same field paths.
  const reviewShown = () => ({
    "googleReviewCard.shownAt": serverTimestamp(),
  });
  const reviewOutcome = (outcome, overrides = {}) => ({
    "googleReviewCard.outcome": outcome,
    "googleReviewCard.outcomeAt": serverTimestamp(),
    ...overrides,
  });

  it("lets a parent record the Google review card once: shown, then an answer", async () => {
    const ref = doc(authedDb("parent-1", "parent"), "users", "parent-1");

    await assertSucceeds(updateDoc(ref, reviewShown()));
    // The first showing is recorded once and never moved.
    await assertFails(updateDoc(ref, reviewShown()));

    await assertSucceeds(updateDoc(ref, reviewOutcome("dismissed")));
    // An answer is final: not changed, not repeated, not cleared.
    await assertFails(updateDoc(ref, reviewOutcome("tapped")));
    await assertFails(updateDoc(ref, reviewOutcome("dismissed")));
    await assertFails(updateDoc(ref, { "googleReviewCard.outcome": deleteField() }));
    await assertFails(updateDoc(ref, { googleReviewCard: deleteField() }));
    await assertFails(updateDoc(ref, { googleReviewCard: {} }));

    // The rest of the profile still saves once the card is answered.
    await assertSucceeds(updateDoc(ref, { firstName: "Patrick" }));
  });

  it("lets a parent answer a Google review card whose first showing was never saved", async () => {
    const ref = doc(authedDb("parent-1", "parent"), "users", "parent-1");

    await assertSucceeds(updateDoc(ref, reviewOutcome("tapped")));
    await assertFails(updateDoc(ref, reviewOutcome("dismissed")));
    // The showing can still be recorded afterwards, once.
    await assertSucceeds(updateDoc(ref, reviewShown()));
    await assertFails(updateDoc(ref, reviewShown()));
  });

  it("rejects a malformed Google review card", async () => {
    const ref = doc(authedDb("parent-1", "parent"), "users", "parent-1");
    const past = new Date("2020-01-01");

    // Times the client chose rather than the server clock.
    await assertFails(updateDoc(ref, { "googleReviewCard.shownAt": past }));
    await assertFails(
      updateDoc(ref, reviewOutcome("tapped", { "googleReviewCard.outcomeAt": past }))
    );
    // An answer the app does not have.
    await assertFails(updateDoc(ref, reviewOutcome("reviewed")));
    await assertFails(updateDoc(ref, reviewOutcome(true)));
    // An answer and its time travel together.
    await assertFails(updateDoc(ref, { "googleReviewCard.outcome": "tapped" }));
    await assertFails(
      updateDoc(ref, { "googleReviewCard.outcomeAt": serverTimestamp() })
    );
    // Nothing else may ride along inside the field, or in its place.
    await assertFails(
      updateDoc(ref, { ...reviewShown(), "googleReviewCard.rating": 5 })
    );
    await assertFails(updateDoc(ref, { googleReviewCard: "dismissed" }));
    // Nor alongside it, outside the fields a parent may edit.
    await assertFails(updateDoc(ref, { ...reviewShown(), lessonTokens: 99 }));
  });

  it("keeps the Google review card to the parent it belongs to", async () => {
    // Another parent's document.
    await assertFails(
      updateDoc(doc(authedDb("parent-2", "parent"), "users", "parent-1"), reviewShown())
    );
    // Staff are never asked, so a tutor cannot record one on their own profile.
    const tutorRef = doc(authedDb("tutor-1", "tutor"), "users", "tutor-1");
    await assertFails(updateDoc(tutorRef, reviewShown()));
    await assertFails(updateDoc(tutorRef, reviewOutcome("dismissed")));
    await assertFails(
      updateDoc(doc(anonDb(), "users", "parent-1"), reviewOutcome("dismissed"))
    );
  });
});

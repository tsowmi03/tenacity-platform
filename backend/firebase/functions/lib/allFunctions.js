"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Global options and `initializeApp` live in `index.js`, which must run first:
// some options are read at definition time. Load this file through
// `index.js`, never directly.
// Import functions from other files
const emailFunctions = require("./email_functions");
const enrolmentFunctions = require("./enrolment_functions");
const paymentFunctions = require("./payment_functions");
const xeroFunctions = require("./xero_functions");
const timetableFunctions = require("./timetable_functions");
const notificationsFunctions = require("./notifications/index");
const portalOverrides = require("./portal/overrides");
const uidLink_1 = require("./uidLink");
const {
  cancelResourceJob,
  chatAboutResource,
  checkResourcePrintHealth,
  deleteResourceJob,
  generateResourcePreviewOnComplete,
  processResourceJob,
  processResourceFallback,
  recoverStuckResourceJobs,
  retryResourceJob,
  submitResourceJob,
  submitResourceRevision,
} = require("../src/resources");
// RES-141. Emailing a finished resource.
const {
  deliverResourceOnChange,
  editResourceRecipient,
  emailResource,
  listResourceRecipients,
  sweepResourceDeliveries,
} = require("../src/resources/deliveryFunctions");
// RES-61. Flagging and reviewing question bank questions.
const { manageQuestionBank } = require("../src/questionBank/review");

// Phase 2 portal admin functions (user management). Each module exports the
// onCall handler under the canonical function name.
const { adminCreateUser } = require("../src/users/createUser");
const { adminCreateParent } = require("../src/users/createParent");
const { adminUpdateUser } = require("../src/users/updateUser");
const { adminDeleteUser } = require("../src/users/deleteUser");
const {
  adminLinkStudentToParent,
  adminUnlinkStudentFromParent,
} = require("../src/users/linkStudent");
const {
  adminAdjustLessonTokens,
} = require("../src/users/adjustLessonTokens");
const { resetAnnualLessonTokens } = require("../src/users/resetAnnualLessonTokens");
const { adminCreateStudent } = require("../src/students/createStudent");
const { adminUpdateStudent } = require("../src/students/updateStudent");
const { adminDeleteStudent } = require("../src/students/deleteStudent");
const { adminAcceptEnrolment } = require("../src/enrolments/acceptEnrolment");
const { getReferralLink } = require("../src/referrals/getReferralLink");
const { createGroupChat } = require("../src/chats/createGroupChat");
const { getGroupChatAccess, updateGroupChat } = require("../src/chats/updateGroupChat");
const { adminUpdateReferral } = require("../src/referrals/updateReferral");
const {
  adminArchiveEnrolment,
  adminUnarchiveEnrolment,
} = require("../src/enrolments/archiveEnrolment");
const {
  adminDeleteEnrolment,
  adminPurgeEnrolment,
} = require("../src/enrolments/deleteEnrolment");
const { adminUpdateEnrolment } = require("../src/enrolments/updateEnrolment");
const { adminCreateClass } = require("../src/classes/createClass");
const { adminUpdateClass } = require("../src/classes/updateClass");
const { adminDeleteClass } = require("../src/classes/deleteClass");
const {
  adminGenerateAttendanceForClass,
  adminRegenerateAttendanceForTerm,
} = require("../src/classes/attendanceGeneration");
const {
  adminCreateInvoice,
  adminCreateInvoiceDraft,
} = require("../src/invoices/createInvoice");
const { adminUpdateInvoice } = require("../src/invoices/updateInvoice");
const { adminDeleteInvoice } = require("../src/invoices/deleteInvoice");
const { adminGetInvoicePdf } = require("../src/invoices/getInvoicePdf");
const {
  adminBackfillXeroInvoices,
} = require("../src/invoices/backfillXeroInvoices");
const { adminIncomeReport } = require("../src/reports/incomeReport");
const {
  adminInvoiceAgingReport,
} = require("../src/reports/invoiceAgingReport");
const { adminExportReport } = require("../src/reports/exportReport");
const { adminAttendanceReport } = require("../src/reports/attendanceReport");
const {
  adminStudentEnrolmentReport,
} = require("../src/reports/studentEnrolmentReport");
const {
  adminClassUtilisationReport,
} = require("../src/reports/classUtilisationReport");
const {
  adminCreateTermsForYear,
  adminUpdateTerm,
} = require("../src/terms/manageTerms");
const { recordAuditEvent } = require("../src/audit/recordAuditEvent");
// AWP-35. What the redesigned admin portal sends and records.
const { adminSendInvoiceReminders } = require("../src/portal/invoiceReminders");
const { adminXeroStatus } = require("../src/portal/xeroStatus");
const { adminNudgeTutorFeedback } = require("../src/portal/tutorFeedbackNudge");
const { adminJoinWaitlist } = require("../src/portal/adminJoinWaitlist");
const { adminMarkPayWeekPaid } = require("../src/portal/payWeeks");
const {
  adminNotifySessionChange,
  adminNotifyShiftCover,
} = require("../src/portal/sessionNotices");
const { adminRemindTokenHolders } = require("../src/portal/tokenReminders");
const { adminRunTermInvoices } = require("../src/portal/termInvoiceRun");
const { sendParentEmailBlast } = require("../src/email/parentEmailBlast");
const {
  previewParentEmailBlast,
} = require("../src/email/previewParentEmailBlast");
const {
  syncGoogleCalendar,
} = require("../src/calendar/syncGoogleCalendar");
const {
  reconcileOneOffPayments,
} = require("../src/payments/reconcileOneOffPayments");
const {
  onAuditLogAnalytics,
  onInvoicePaidAnalytics,
  onNotificationAnalytics,
  onPaymentLogAnalytics,
  onUserAnalytics,
} = require("../src/analytics/triggers");

// Export all functions so Firebase can recognize them
module.exports = Object.assign(
  Object.assign(
    Object.assign(
      Object.assign(
        Object.assign(
          Object.assign(
            Object.assign(Object.assign({}, emailFunctions), enrolmentFunctions),
            paymentFunctions
          ),
          xeroFunctions
        ),
        timetableFunctions
      ),
      notificationsFunctions
    ),
    portalOverrides
  ),
  {
    linkUsers: uidLink_1.linkUsers,
    adminCreateUser,
    adminCreateParent,
    adminUpdateUser,
    adminDeleteUser,
    adminLinkStudentToParent,
    adminUnlinkStudentFromParent,
    adminAdjustLessonTokens,
    adminCreateStudent,
    adminUpdateStudent,
    adminDeleteStudent,
    adminAcceptEnrolment,
    adminArchiveEnrolment,
    adminUnarchiveEnrolment,
    adminDeleteEnrolment,
    adminPurgeEnrolment,
    adminUpdateEnrolment,
    adminCreateClass,
    adminUpdateClass,
    adminDeleteClass,
    adminGenerateAttendanceForClass,
    adminRegenerateAttendanceForTerm,
    adminCreateInvoice,
    adminCreateInvoiceDraft,
    adminUpdateInvoice,
    adminDeleteInvoice,
    adminGetInvoicePdf,
    adminBackfillXeroInvoices,
    adminIncomeReport,
    adminInvoiceAgingReport,
    adminExportReport,
    adminAttendanceReport,
    adminStudentEnrolmentReport,
    adminClassUtilisationReport,
    adminCreateTermsForYear,
    adminUpdateTerm,
    recordAuditEvent,
    adminSendInvoiceReminders,
    adminXeroStatus,
    adminNudgeTutorFeedback,
    adminJoinWaitlist,
    adminMarkPayWeekPaid,
    adminNotifySessionChange,
    adminNotifyShiftCover,
    adminRemindTokenHolders,
    adminRunTermInvoices,
    sendParentEmailBlast,
    previewParentEmailBlast,
    syncGoogleCalendar,
    reconcileOneOffPayments,
    resetAnnualLessonTokens,
    getReferralLink,
    createGroupChat,
    getGroupChatAccess,
    updateGroupChat,
    adminUpdateReferral,
    onAuditLogAnalytics,
    onInvoicePaidAnalytics,
    onNotificationAnalytics,
    onPaymentLogAnalytics,
    onUserAnalytics,
  }
);
module.exports.submitResourceJob = submitResourceJob;
module.exports.submitResourceRevision = submitResourceRevision;
module.exports.chatAboutResource = chatAboutResource;
module.exports.processResourceJob = processResourceJob;
module.exports.processResourceFallback = processResourceFallback;
module.exports.generateResourcePreviewOnComplete = generateResourcePreviewOnComplete;
module.exports.retryResourceJob = retryResourceJob;
module.exports.deleteResourceJob = deleteResourceJob;
module.exports.cancelResourceJob = cancelResourceJob;
module.exports.manageQuestionBank = manageQuestionBank;
module.exports.recoverStuckResourceJobs = recoverStuckResourceJobs;
module.exports.checkResourcePrintHealth = checkResourcePrintHealth;
module.exports.deliverResourceOnChange = deliverResourceOnChange;
module.exports.editResourceRecipient = editResourceRecipient;
module.exports.emailResource = emailResource;
module.exports.listResourceRecipients = listResourceRecipients;
module.exports.sweepResourceDeliveries = sweepResourceDeliveries;

// The legacy onRequest `acceptPendingEnrolment` defined in
// lib/enrolment_functions.js (and previously overridden by portal/overrides)
// is replaced by the idempotent `adminAcceptEnrolment` callable. Explicitly
// delete it from the export map so the live function URL stays removed.
delete module.exports.acceptPendingEnrolment;

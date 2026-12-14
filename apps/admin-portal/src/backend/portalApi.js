// What the redesigned portal sends and records through its own Cloud
// Functions (AWP-35). Each returns what really happened, per person, so a page
// only says "sent" for a message that went out.
import { callFunction } from "./callable";
import { listDocuments, timestampToIso } from "./firestoreReads";

export const sendInvoiceReminders = (invoiceIds) => callFunction("adminSendInvoiceReminders", { invoiceIds });
export const remindTokenHolders = (parentIds) => callFunction("adminRemindTokenHolders", { parentIds });
export const nudgeTutorFeedback = (studentIds) => callFunction("adminNudgeTutorFeedback", { studentIds });
export const adminJoinWaitlist = (payload) => callFunction("adminJoinWaitlist", payload);
// A big run can take a few minutes: each invoice takes the next number in turn.
export const runTermInvoices = (payload) => callFunction("adminRunTermInvoices", payload, { timeoutMs: 540000 });
export const markPayWeekPaid = (payload) => callFunction("adminMarkPayWeekPaid", payload);
export const notifySessionChange = (payload) => callFunction("adminNotifySessionChange", payload);
export const notifyShiftCover = (payload) => callFunction("adminNotifyShiftCover", payload);
// Whether Xero is still connected, and until when. Dates only, never a token.
export const xeroStatus = () => callFunction("adminXeroStatus", {});

/** The weeks marked as paid, keyed by the Monday they start on. */
export const listPayWeeks = () => listDocuments("payWeeks", {
  normalize: (id, data) => ({ id, ...data, paidAtIso: timestampToIso(data.paidAt) }),
});

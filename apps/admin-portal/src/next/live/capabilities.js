// What the live backend can do today. A panel or button whose flag is false
// stays hidden in the real portal, so nothing on screen is made up or dead.
// The design preview switches everything on.
export const CAN = {
  // Each has a Cloud Function that sends and reports back who it reached (AWP-35).
  remind: true,           // send an invoice reminder now, and remind families holding tokens
  nudgeFeedback: true,    // remind a tutor to write feedback
  sessionNotify: true,    // tell families and tutors when a session is cancelled, restored or covered
  announceEmail: true,    // send an announcement to parents by email as well as the app
  termRun: true,          // preview and send next term's invoices
  payWeek: true,          // mark a pay week as paid
  waitAdd: true,          // put a student on a waitlist from the portal
  emailComposer: true,    // write, test and send the email to parents
  health: true,           // the checks the portal can make from its own records
  appActivity: false,     // when a family last opened the app
  payHints: false,        // what a family did with an unpaid invoice
  journey: false,         // how an enquiry found the website
  funnel: false,          // website visits to enrolments
  // The four above need analytics (PostHog) behind a Cloud Function.
};

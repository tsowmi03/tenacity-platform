// What the live backend can do today. A panel or button whose flag is false
// stays hidden in the real portal, so nothing on screen is made up or dead.
// The design preview switches everything on.
export const CAN = {
  // Needs a Cloud Function that emails and notifies.
  remind: false,          // send an invoice reminder now
  nudgeFeedback: false,   // remind a tutor to write feedback
  announceEmail: false,   // send an announcement by email as well as the app
  sessionNotify: false,   // tell families and tutors when a session is cancelled
  // Needs its own backend.
  termRun: false,         // preview and send next term's invoices
  payWeek: false,         // mark a pay week as paid
  waitAdd: false,         // put a student on a waitlist from the portal
  emailComposer: false,   // write the weekly email here (classic portal has the composer)
  // Needs analytics (PostHog) behind a Cloud Function.
  appActivity: false,     // when a family last opened the app
  payHints: false,        // what a family did with an unpaid invoice
  journey: false,         // how an enquiry found the website
  funnel: false,          // website visits to enrolments
  health: false,          // is everything working
};

"use strict";

const { onCall } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");

const { requireAdminCallable } = require("../auth/requireAdmin");
const { toHttpsError } = require("../shared/errors");
const { sendgridApiKey } = require("../email/sendgridSecret");
const sgMail = require("../email/sendGuard");

/** Send one email through SendGrid, behind the staging guard. */
async function sendEmail(message) {
  const apiKey = sendgridApiKey.value();
  if (!apiKey) throw new Error("Missing SENDGRID_API_KEY secret");
  sgMail.setApiKey(apiKey);
  await sgMail.send(message);
  return true;
}

/**
 * An admin-only callable for the portal: check the caller, validate the
 * payload, then run the implementation with its dependencies handed in, so
 * the implementation can be tested against the emulator with no network.
 *
 * `email: true` binds the SendGrid secret and hands `sendEmail` in.
 */
function portalCallable(name, { validate, run, email = false, options = {} }) {
  return onCall(
    { region: "us-central1", ...(email ? { secrets: [sendgridApiKey] } : {}), ...options },
    async (request) => {
      const actor = requireAdminCallable(request);
      let payload;
      try {
        payload = validate(request.data);
      } catch (err) {
        throw toHttpsError(err);
      }
      try {
        return await run({
          payload,
          actor,
          deps: {
            db: admin.firestore(),
            // Read lazily, as every other sender does, so tests can swap it.
            messaging: require("firebase-admin/messaging").getMessaging(),
            sendEmail: email ? sendEmail : null,
            logger,
          },
        });
      } catch (err) {
        logger.error(`[${name}] failed`, { errorMessage: err?.message });
        throw toHttpsError(err);
      }
    }
  );
}

module.exports = { portalCallable };

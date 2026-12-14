"use strict";

const { validateShape } = require("../shared/validation");
const { portalCallable } = require("./callable");

/**
 * Whether the business's Xero connection still works, for the portal's Money
 * page. The token document is closed to the portal, so this reads it here and
 * returns only dates, never a token.
 *
 * Xero's refresh token lasts 60 days from when it was last used, and every use
 * replaces it, so the document's last write says how long the connection has.
 * Nothing is sent to Xero.
 */
const TOKEN_DOC = ["xeroTokens", "demoCompany"];
const REFRESH_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

function validateXeroStatus(input) {
  return validateShape(input || {}, {});
}

function reconnectUrl(projectId) {
  return projectId ? `https://us-central1-${projectId}.cloudfunctions.net/xeroAuthStart` : null;
}

async function xeroStatusImpl({ deps }) {
  const { db, clock, projectId = process.env.GCLOUD_PROJECT } = deps;
  if (!db) throw new TypeError("xeroStatusImpl requires db");
  const now = clock ? clock() : new Date();
  const snap = await db.collection(TOKEN_DOC[0]).doc(TOKEN_DOC[1]).get();
  const data = snap.exists ? snap.data() || {} : {};
  const base = { reconnectUrl: reconnectUrl(projectId) };
  if (!snap.exists || !data.refresh_token || !data.tenantId) {
    return { ...base, state: "disconnected", lastUsedAt: null, expiresAt: null };
  }
  const lastUsed = snap.updateTime?.toDate?.() || null;
  if (!lastUsed) return { ...base, state: "connected", lastUsedAt: null, expiresAt: null };
  const expires = new Date(lastUsed.getTime() + REFRESH_DAYS * DAY_MS);
  return {
    ...base,
    state: expires <= now ? "expired" : "connected",
    lastUsedAt: lastUsed.toISOString(),
    expiresAt: expires.toISOString(),
  };
}

const adminXeroStatus = portalCallable("adminXeroStatus", {
  validate: validateXeroStatus,
  run: xeroStatusImpl,
});

module.exports = { adminXeroStatus, xeroStatusImpl, validateXeroStatus, REFRESH_DAYS };

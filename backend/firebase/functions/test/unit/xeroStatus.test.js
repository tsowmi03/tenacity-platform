"use strict";

// What the portal is told about the Xero connection.

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { xeroStatusImpl } = require("../../src/portal/xeroStatus");

function fakeDb(doc) {
  return {
    collection: (c) => ({
      doc: (d) => ({
        get: async () => {
          assert.equal(`${c}/${d}`, "xeroTokens/demoCompany");
          if (!doc) return { exists: false, data: () => undefined };
          return { exists: true, data: () => doc.data, updateTime: { toDate: () => new Date(doc.updated) } };
        },
      }),
    }),
  };
}

const token = { refresh_token: "r", access_token: "a", tenantId: "t" };
const run = (doc, now = "2026-12-05T00:00:00Z") =>
  xeroStatusImpl({ payload: {}, actor: { uid: "admin" }, deps: { db: fakeDb(doc), clock: () => new Date(now), projectId: "proj" } });

describe("adminXeroStatus", () => {
  it("is connected for 60 days after the token was last used", async () => {
    const r = await run({ data: token, updated: "2026-12-03T06:28:46Z" });
    assert.equal(r.state, "connected");
    assert.equal(r.lastUsedAt, "2026-12-03T06:28:46.000Z");
    assert.equal(r.expiresAt, "2027-02-01T06:28:46.000Z");
    assert.equal(r.reconnectUrl, "https://us-central1-proj.cloudfunctions.net/xeroAuthStart");
  });

  it("has expired once 60 days pass with no use", async () => {
    const r = await run({ data: token, updated: "2026-10-01T00:00:00Z" });
    assert.equal(r.state, "expired");
  });

  it("is disconnected with no token, no refresh token or no organisation", async () => {
    assert.equal((await run(null)).state, "disconnected");
    assert.equal((await run({ data: { ...token, refresh_token: "" }, updated: "2026-12-03T00:00:00Z" })).state, "disconnected");
    assert.equal((await run({ data: { ...token, tenantId: null }, updated: "2026-12-03T00:00:00Z" })).state, "disconnected");
  });

  it("never returns a token", async () => {
    const r = await run({ data: token, updated: "2026-12-03T00:00:00Z" });
    assert.deepEqual(Object.keys(r).sort(), ["expiresAt", "lastUsedAt", "reconnectUrl", "state"]);
  });
});

import { describe, expect, it } from "vitest";
import { xeroBanner } from "./Money.jsx";

const days = (n) => new Date(Date.now() + n * 864e5).toISOString();

describe("the Xero banner", () => {
  it("says connected, with when it was last used", () => {
    const b = xeroBanner({ state: "connected", lastUsedAt: "2026-12-03T06:28:46Z", expiresAt: days(50) }, false);
    expect(b.title).toBe("Xero is connected");
    expect(b.text).toMatch(/Last used 3 December\./);
    expect(b.off).toBeUndefined();
  });

  it("warns two weeks before Xero signs the portal out", () => {
    const b = xeroBanner({ state: "connected", lastUsedAt: days(-50), expiresAt: days(10) }, false);
    expect(b.pill).toBe("Reconnect soon");
    expect(b.connect).toBe("Reconnect Xero");
    expect(b.off).toBeUndefined();
  });

  it("stops sends and offers a reconnect once it has disconnected", () => {
    expect(xeroBanner({ state: "expired", lastUsedAt: "2026-09-01T00:00:00Z" }, false)).toMatchObject({ title: "Xero has disconnected", off: true, connect: "Reconnect Xero" });
    expect(xeroBanner({ state: "disconnected" }, false)).toMatchObject({ title: "Xero is not connected", off: true, connect: "Connect Xero" });
  });

  it("doesn't claim either way while checking or when the check fails", () => {
    expect(xeroBanner(null, false).pill).toBeUndefined();
    expect(xeroBanner({ state: "unknown" }, false)).toMatchObject({ title: "Couldn't check Xero", retry: true });
  });
});

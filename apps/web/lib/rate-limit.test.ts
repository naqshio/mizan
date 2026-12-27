import { describe, expect, it } from "vitest";
import { clientIp, hashIp } from "./rate-limit";

describe("clientIp", () => {
  it("uses the first X-Forwarded-For hop", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
  });
  it("falls back to X-Real-IP", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
  });
  it("returns 'unknown' when no header is present", () => {
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("hashIp", () => {
  it("is salted and deterministic", async () => {
    const a = await hashIp("203.0.113.7", "salt-one-0123456");
    const b = await hashIp("203.0.113.7", "salt-one-0123456");
    const c = await hashIp("203.0.113.7", "salt-two-0123456");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});

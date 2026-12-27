import { describe, expect, it } from "vitest";
import { lockState } from "./alerts";

const now = Date.parse("2026-01-01T12:00:00Z");

describe("lockState", () => {
  it("is open for pending alerts", () => {
    expect(lockState({ status: "pending", claimed_by: null, claimed_until: null }, "me", now)).toBe("open");
  });
  it("is mine while I hold the lock", () => {
    expect(lockState({ status: "claimed", claimed_by: "me", claimed_until: "2026-01-01T12:10:00Z" }, "me", now)).toBe("mine");
  });
  it("is locked while someone else holds it", () => {
    expect(lockState({ status: "claimed", claimed_by: "other", claimed_until: "2026-01-01T12:10:00Z" }, "me", now)).toBe("locked");
  });
  it("re-opens after the 30 minute lock expires", () => {
    expect(lockState({ status: "claimed", claimed_by: "other", claimed_until: "2026-01-01T11:59:00Z" }, "me", now)).toBe("open");
  });
});

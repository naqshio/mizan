import { describe, expect, it } from "vitest";
import { windowStart } from "./activity";

describe("windowStart", () => {
  const now = Date.parse("2026-01-02T00:00:00Z");
  it("computes the start of each window", () => {
    expect(windowStart("1h", now)).toBe("2026-01-01T23:00:00.000Z");
    expect(windowStart("24h", now)).toBe("2026-01-01T00:00:00.000Z");
  });
  it("returns null for all time", () => {
    expect(windowStart("all", now)).toBeNull();
  });
});

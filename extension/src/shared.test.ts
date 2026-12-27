import { describe, expect, it } from "vitest";
import { isVerifyResult, normalizeOrigin, statusLabel } from "./shared";

describe("extension helpers", () => {
  it("accepts https origins and localhost only", () => {
    expect(normalizeOrigin("https://mizan.example/some/path")).toBe("https://mizan.example");
    expect(normalizeOrigin("http://localhost:3000")).toBe("http://localhost:3000");
    expect(normalizeOrigin("http://mizan.example")).toBeNull();
    expect(normalizeOrigin("javascript:alert(1)")).toBeNull();
  });
  it("validates API responses", () => {
    expect(isVerifyResult({ status: "matched", claim: null, audit: {} })).toBe(true);
    expect(isVerifyResult({ detail: "x" })).toBe(false);
  });
  it("labels statuses", () => {
    expect(statusLabel("not_yet_verified")).toContain("scholars");
  });
});

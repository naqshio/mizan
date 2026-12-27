import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "./cursor";

describe("cursor", () => {
  it("round-trips", () => {
    const c = { publishedAt: "2026-01-02T03:04:05.123456+00:00", id: "11111111-1111-4111-8111-111111111111" };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });
  it("rejects tampered values", () => {
    expect(decodeCursor("not-base64-!!")).toBeNull();
    expect(decodeCursor(Buffer.from("x|y").toString("base64url"))).toBeNull();
    expect(decodeCursor(undefined)).toBeNull();
  });
});

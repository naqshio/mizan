import { describe, expect, it } from "vitest";
import { toXItem } from "./x";

describe("toXItem", () => {
  it("maps status links", () => {
    expect(toXItem({ href: "/someone/status/1234567890", text: "A post", datetime: "2026-01-01T00:00:00.000Z", lang: "en" })).toMatchObject({
      externalId: "1234567890",
      url: "https://x.com/someone/status/1234567890",
      authorHandle: "someone",
      lang: "en",
    });
  });
  it("ignores non-status links and empty text", () => {
    expect(toXItem({ href: "/someone", text: "A post", datetime: null, lang: null })).toBeNull();
    expect(toXItem({ href: "/someone/status/1234567890", text: "  ", datetime: null, lang: null })).toBeNull();
  });
});

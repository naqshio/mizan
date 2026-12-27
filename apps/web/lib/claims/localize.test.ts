import { describe, expect, it } from "vitest";
import { pickText } from "./localize";

describe("pickText", () => {
  it("prefers the requested language", () => {
    expect(pickText({ en: "Hello", ur: "سلام" }, "ur")).toBe("سلام");
  });
  it("falls back to English", () => {
    expect(pickText({ en: "Hello" }, "fr")).toBe("Hello");
  });
  it("handles null", () => {
    expect(pickText(null, "en")).toBe("");
  });
});

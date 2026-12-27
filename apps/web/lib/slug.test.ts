import { describe, expect, it } from "vitest";
import { slugFromText } from "./slug";

describe("slugFromText", () => {
  it("builds a short ASCII slug", () => {
    expect(slugFromText("Islam was spread by the sword, they say! Really?")).toBe("islam-was-spread-by-the-sword-they-say");
  });
  it("returns empty when no latin text is present", () => {
    expect(slugFromText("اسلام")).toBe("");
  });
});

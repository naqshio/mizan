import { describe, expect, it } from "vitest";
import { allVariantPaths, languageAlternates, localizedPath } from "./urls";

describe("language URLs", () => {
  it("adds the lang parameter, keeping existing queries", () => {
    expect(localizedPath("/claims/x", "ur")).toBe("/claims/x?lang=ur");
    expect(localizedPath("/verify?q=a", "ar")).toBe("/verify?q=a&lang=ar");
    expect(localizedPath("/claims/x", null)).toBe("/claims/x");
  });
  it("builds a full hreflang matrix with x-default", () => {
    const alt = languageAlternates("/courses/c", "https://m.example");
    expect(Object.keys(alt)).toEqual(["en", "ur", "ar", "fr", "id", "tr", "x-default"]);
    expect(alt["x-default"]).toBe("https://m.example/courses/c");
    expect(alt.tr).toBe("https://m.example/courses/c?lang=tr");
  });
  it("lists every variant once", () => {
    expect(allVariantPaths("/")).toHaveLength(7);
  });
});

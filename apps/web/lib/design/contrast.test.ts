import { describe, expect, it } from "vitest";
import { contrastRatio, parseHex } from "./contrast";
import { colors, largeTextPairings, nonTextPairings, textPairings } from "./tokens";

describe("contrastRatio", () => {
  it("matches the WCAG reference values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
  });

  it("rejects malformed colours", () => {
    expect(() => parseHex("#FFF")).toThrow();
  });
});

describe("brand token pairings (WCAG 2.2 AA)", () => {
  it.each(textPairings)("%s on %s meets 4.5:1", (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(largeTextPairings)("%s on %s meets 3:1 for large text", (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(3);
  });

  it.each(nonTextPairings)("%s on %s meets 3:1 for UI components", (fg, bg) => {
    expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(3);
  });
});

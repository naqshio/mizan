import { describe, expect, it } from "vitest";
import { formatYear } from "./timeline";

describe("formatYear", () => {
  it("formats CE and AH", () => {
    expect(formatYear(624, 2)).toBe("624 CE · 2 AH");
  });
  it("formats years before the Hijra", () => {
    expect(formatYear(610, -12)).toBe("610 CE · 12 BH");
    expect(formatYear(-500, null)).toBe("500 BCE");
  });
});

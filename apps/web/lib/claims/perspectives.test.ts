import { describe, expect, it } from "vitest";
import { orderBySchool } from "./perspectives";

describe("orderBySchool", () => {
  it("uses the fixed order regardless of insertion order", () => {
    const sorted = orderBySchool([{ school: "shafii" as const }, { school: "ahle_hadith" as const }, { school: "jafari_shia" as const }]);
    expect(sorted.map((s) => s.school)).toEqual(["ahle_hadith", "jafari_shia", "shafii"]);
  });
});

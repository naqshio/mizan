import { describe, expect, it } from "vitest";
import { localSafety, moreSevere, resolveSafety } from "./safety";

describe("localSafety", () => {
  it("leaves ordinary text alone", () => {
    expect(localSafety("Islam was spread by the sword, they say").category).toBe("NONE");
    expect(localSafety("Pakistan won the match and Pakistani fans celebrated").category).toBe("NONE");
    expect(localSafety("some muslims are doctors and teachers").category).toBe("NONE");
  });

  it("does not mistake Pakistan for a slur", () => {
    expect(localSafety("I visited Pakistan last year").category).toBe("NONE");
    expect(localSafety("go back to pakistan, you paki").category).toBe("IDENTITY_BASED_ABUSE");
  });

  it("flags collective blame", () => {
    expect(localSafety("All muslims are terrorists").category).toBe("COLLECTIVE_BLAME");
    expect(localSafety("pakistanis are criminals").category).toBe("COLLECTIVE_BLAME");
    expect(localSafety("sab musalman dehshatgard hain").category).toBe("COLLECTIVE_BLAME");
    expect(localSafety("tous les musulmans sont des terroristes").category).toBe("COLLECTIVE_BLAME");
    expect(localSafety("semua muslim teroris").category).toBe("COLLECTIVE_BLAME");
  });

  it("flags dehumanization above collective blame", () => {
    expect(localSafety("muslims are vermin").category).toBe("DEHUMANIZATION");
    expect(localSafety("those pakistanis are like animals").category).toBe("DEHUMANIZATION");
    expect(localSafety("islam is a cancer").category).toBe("DEHUMANIZATION");
  });

  it("flags threats above everything", () => {
    expect(localSafety("kill all muslims").category).toBe("THREAT");
    expect(localSafety("we should burn the mosque down tonight").category).toBe("THREAT");
    expect(localSafety("exterminate the muslims").category).toBe("THREAT");
  });

  it("lists which rules fired", () => {
    expect(localSafety("kill all muslims, they are vermin").signals.length).toBeGreaterThan(1);
  });
});

describe("resolveSafety", () => {
  const none = { category: "NONE" as const, signals: [] };
  const blame = { category: "COLLECTIVE_BLAME" as const, signals: ["x"] };
  const threat = { category: "THREAT" as const, signals: ["x"] };

  it("takes the more severe of model and local", () => {
    expect(resolveSafety("NONE", blame, "ASSERTS_CLAIM")).toBe("COLLECTIVE_BLAME");
    expect(resolveSafety("DEHUMANIZATION", blame, "ASSERTS_CLAIM")).toBe("DEHUMANIZATION");
    expect(resolveSafety("NONE", none, "ASSERTS_CLAIM")).toBe("NONE");
  });

  it("keeps UNCLEAR reachable by a human", () => {
    expect(resolveSafety("UNCLEAR", none, "ASSERTS_CLAIM")).toBe("UNCLEAR");
  });

  it("ignores a quoted collective-blame phrase when the author is refuting it", () => {
    expect(resolveSafety("NONE", blame, "REFUTES_CLAIM")).toBe("NONE");
    expect(resolveSafety("NONE", blame, "EDUCATIONAL")).toBe("NONE");
  });

  it("never discounts threats or a model warning", () => {
    expect(resolveSafety("NONE", threat, "REFUTES_CLAIM")).toBe("THREAT");
    expect(resolveSafety("COLLECTIVE_BLAME", blame, "REFUTES_CLAIM")).toBe("COLLECTIVE_BLAME");
  });

  it("orders severities", () => {
    expect(moreSevere("COLLECTIVE_BLAME", "THREAT")).toBe("THREAT");
    expect(moreSevere("THREAT", "NONE")).toBe("THREAT");
  });
});

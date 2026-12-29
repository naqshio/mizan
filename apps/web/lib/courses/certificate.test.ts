import { describe, expect, it } from "vitest";
import { LearnerName, generateCertificateCode, isCertificateCode, validateCompletion } from "./certificate";

const lessons = [
  { id: "a", quiz: [{ answer: 1 }, { answer: 0 }] },
  { id: "b", quiz: [] },
];

describe("validateCompletion", () => {
  it("accepts all lessons with correct answers", () => {
    expect(validateCompletion(lessons, { a: [1, 0], b: [] })).toEqual({ ok: true });
  });
  it("rejects missing lessons and wrong answers", () => {
    expect(validateCompletion(lessons, { a: [1, 0] }).ok).toBe(false);
    expect(validateCompletion(lessons, { a: [1, 1], b: [] }).ok).toBe(false);
    expect(validateCompletion(lessons, { a: [1], b: [] }).ok).toBe(false);
  });
  it("rejects empty courses", () => {
    expect(validateCompletion([], {}).ok).toBe(false);
  });
});

describe("certificate codes and names", () => {
  it("generates valid, distinct codes", () => {
    const a = generateCertificateCode();
    expect(isCertificateCode(a)).toBe(true);
    expect(a).not.toBe(generateCertificateCode());
    expect(isCertificateCode("MZN-zzzz-0000-0000")).toBe(false);
  });
  it("accepts real names in any script and rejects links", () => {
    expect(LearnerName.safeParse("Ayesha Siddiqui").success).toBe(true);
    expect(LearnerName.safeParse("محمد علی").success).toBe(true);
    expect(LearnerName.safeParse("O'Neil-Smith").success).toBe(true);
    expect(LearnerName.safeParse("visit https://spam.example").success).toBe(false);
  });
});

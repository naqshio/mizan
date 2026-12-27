import { describe, expect, it } from "vitest";
import { isAlertEligible } from "./eligibility";

describe("isAlertEligible", () => {
  it("accepts a real sentence", () => {
    expect(isAlertEligible("Muslims are commanded to kill all non-believers, says this forward")).toBe(true);
  });
  it("rejects very short input", () => {
    expect(isAlertEligible("is this true")).toBe(false);
  });
  it("rejects repeated filler", () => {
    expect(isAlertEligible("test test test test test test test")).toBe(false);
  });
  it("accepts Urdu text", () => {
    expect(isAlertEligible("یہ حدیث صحیح نہیں ہے اور اس کا حوالہ غلط ہے")).toBe(true);
  });
});

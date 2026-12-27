import { describe, expect, it } from "vitest";
import { extractQuoteCandidates, looksLikeQuote, quoteVerdictFor } from "./quotes";

describe("extractQuoteCandidates", () => {
  it("finds curly-quoted text and the attribution after it", () => {
    const c = extractQuoteCandidates("“The ink of the scholar is holier than the blood of the martyr” — Prophet Muhammad");
    expect(c[0]).toEqual({
      quote: "The ink of the scholar is holier than the blood of the martyr",
      attributedTo: "Prophet Muhammad",
    });
  });

  it("finds dash attributions without quote marks", () => {
    const c = extractQuoteCandidates("Be like a tree that gives shade even to the woodcutter - Rumi");
    expect(c).toContainEqual({ quote: "Be like a tree that gives shade even to the woodcutter", attributedTo: "Rumi" });
  });

  it("finds leading 'X said:' attributions", () => {
    const c = extractQuoteCandidates("Ali ibn Abi Talib said: knowledge is better than wealth because it protects you");
    expect(c).toContainEqual({ quote: "knowledge is better than wealth because it protects you", attributedTo: "Ali ibn Abi Talib" });
  });

  it("always includes the full text as a candidate", () => {
    const c = extractQuoteCandidates("plain forwarded message without attribution");
    expect(c.at(-1)).toEqual({ quote: "plain forwarded message without attribution", attributedTo: null });
    expect(looksLikeQuote("plain forwarded message without attribution")).toBe(false);
  });
});

describe("quoteVerdictFor", () => {
  it("maps claim verdicts onto quote verdicts", () => {
    expect(quoteVerdictFor("fabricated")).toBe("fabricated");
    expect(quoteVerdictFor("distorted")).toBe("out_of_context");
    expect(quoteVerdictFor("unsupported")).toBe("unverified");
  });
});

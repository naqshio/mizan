import { describe, expect, it } from "vitest";
import { PublishClaimInput } from "@mizan/shared";
import { buildPublishPayload, publishErrorProblem } from "./publish-payload";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("buildPublishPayload", () => {
  it("maps an ikhtilafi claim with perspectives", () => {
    const input = PublishClaimInput.parse({
      alertId: null,
      slug: "music-ruling",
      claimText: "Music is categorically forbidden by all scholars",
      claimClass: "ikhtilafi",
      verdict: "distorted",
      verdictSummary: { en: "Scholars differ." },
      commonGround: { en: "All agree that obscene content is impermissible." },
      citations: [{ sourceId: A }, { sourceId: B }],
      perspectives: [
        { school: "hanafi_deobandi", positionText: { en: "p1" }, citationIds: [A] },
        { school: "maliki", positionText: { en: "p2" }, citationIds: [B] },
      ],
      agreeingSchools: ["maliki"],
      quotes: [{ attributedTo: "Someone", quoteText: "a quote here" }],
    });
    const p = buildPublishPayload(input, "f".repeat(64), ["e".repeat(64)]);
    expect(p.perspectives).toHaveLength(2);
    expect(p.agreeing_schools).toEqual([]); // only meaningful for consensus claims
    expect(p.common_ground).toEqual({ en: "All agree that obscene content is impermissible." });
    expect(p.citations.map((c) => c.position)).toEqual([0, 1]);
    expect(p.quotes[0]?.fingerprint).toBe("e".repeat(64));
  });

  it("drops perspectives and common ground for muttafiqa claims", () => {
    const input = PublishClaimInput.parse({
      alertId: null,
      slug: "forced-conversion",
      claimText: "Islam permits forcing people to convert",
      claimClass: "muttafiqa",
      verdict: "fabricated",
      verdictSummary: { en: "There is no compulsion in religion." },
      citations: [{ sourceId: A }],
      agreeingSchools: ["hanafi_deobandi", "jafari_shia"],
    });
    const p = buildPublishPayload(input, "f".repeat(64), []);
    expect(p.perspectives).toEqual([]);
    expect(p.common_ground).toBeNull();
    expect(p.agreeing_schools).toEqual(["hanafi_deobandi", "jafari_shia"]);
  });
});

describe("publishErrorProblem", () => {
  it("maps known database errors", () => {
    expect(publishErrorProblem("23505").problem).toBe("conflict");
    expect(publishErrorProblem("23514").problem).toBe("validation");
    expect(publishErrorProblem("42501").problem).toBe("forbidden");
    expect(publishErrorProblem(undefined).problem).toBe("internal");
  });
});

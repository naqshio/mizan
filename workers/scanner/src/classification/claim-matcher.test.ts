import { describe, expect, it } from "vitest";
import type { MatchDeps } from "@mizan/shared";
import { AiUnavailable } from "@mizan/shared";
import { matchVerifiedClaim, type MatchInput } from "./claim-matcher";
import type { LoadedPattern } from "./lexical-filter";
import { normalizeText } from "./normalize";

const none: MatchDeps = { exact: async () => null, semantic: async () => ({ candidates: [], aiUsed: false }), trigram: async () => [] };
const fp = async (t: string) => `fp:${t}`;
const base = (over: Partial<MatchInput> = {}): MatchInput => ({ text: "Quran 9:5 says kill them", extractedClaim: null, patterns: [], deps: none, fingerprint: fp, ...over });

const phrase = (claimId: string, text: string): LoadedPattern => ({ claimId, type: "phrase", normalized: normalizeText(text), language: "en" });

describe("matchVerifiedClaim", () => {
  it("returns null when nothing matches", async () => {
    expect(await matchVerifiedClaim(base())).toBeNull();
  });

  it("matches an exact fingerprint", async () => {
    const deps: MatchDeps = { ...none, exact: async () => ({ claimId: "c1", slug: "s1", similarity: 1 }) };
    expect(await matchVerifiedClaim(base({ deps }))).toEqual({ claimId: "c1", slug: "s1", source: "exact", score: 1, strength: "strong" });
  });

  it("matches a scholar-reviewed phrase pattern", async () => {
    const m = await matchVerifiedClaim(base({ text: "they say Islam spread by the sword always", patterns: [phrase("c2", "spread by the sword")], slugFor: () => "s2" }));
    expect(m).toMatchObject({ claimId: "c2", source: "pattern", strength: "strong", slug: "s2" });
  });

  it("matches a verse pattern from the post's own reference", async () => {
    const p: LoadedPattern = { claimId: "c3", type: "verse_ref", normalized: "9:5", language: "en" };
    expect((await matchVerifiedClaim(base({ patterns: [p] })))?.claimId).toBe("c3");
  });

  it("uses the extracted claim for semantic matching and keeps similarity bands", async () => {
    let probed = "";
    const semantic = (sim: number): MatchDeps => ({
      ...none,
      semantic: async (t) => {
        probed = t;
        return { candidates: [{ claimId: "c4", slug: "s4", similarity: sim }], aiUsed: true };
      },
    });
    const strong = await matchVerifiedClaim(base({ extractedClaim: "islam spread by force", deps: semantic(0.93) }));
    expect(probed).toBe("islam spread by force");
    expect(strong).toMatchObject({ source: "semantic", strength: "strong" });
    expect(await matchVerifiedClaim(base({ deps: semantic(0.8) }))).toMatchObject({ strength: "possible" });
    expect(await matchVerifiedClaim(base({ deps: semantic(0.6) }))).toBeNull();
  });

  it("still uses patterns when embeddings are unavailable", async () => {
    const deps: MatchDeps = {
      ...none,
      semantic: async () => {
        throw new AiUnavailable();
      },
    };
    const m = await matchVerifiedClaim(base({ text: "Islam spread by the sword", patterns: [phrase("c5", "spread by the sword")], deps }));
    expect(m).toMatchObject({ claimId: "c5", source: "pattern" });
  });

  it("never promotes trigram candidates", async () => {
    const deps: MatchDeps = {
      ...none,
      semantic: async () => {
        throw new AiUnavailable();
      },
      trigram: async () => [{ claimId: "c6", slug: "s6", similarity: 0.99 }],
    };
    expect(await matchVerifiedClaim(base({ deps }))).toBeNull();
  });

  it("downgrades to possible when strong signals disagree", async () => {
    const deps: MatchDeps = { ...none, exact: async () => ({ claimId: "c7", slug: "s7", similarity: 1 }) };
    const m = await matchVerifiedClaim(base({ text: "Islam spread by the sword", patterns: [phrase("c8", "spread by the sword")], deps }));
    expect(m?.claimId).toBe("c7");
    expect(m?.strength).toBe("possible");
  });

  it("rethrows unexpected errors", async () => {
    const deps: MatchDeps = {
      ...none,
      semantic: async () => {
        throw new Error("db down");
      },
    };
    await expect(matchVerifiedClaim(base({ deps }))).rejects.toThrow();
  });
});

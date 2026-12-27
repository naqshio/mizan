import { describe, expect, it, vi } from "vitest";
import { AiUnavailable, classifySimilarity, matchClaim, type Candidate, type MatchDeps } from "./match";

const c = (slug: string, similarity: number): Candidate => ({ claimId: `id-${slug}`, slug, similarity });

function deps(overrides: Partial<MatchDeps> = {}): MatchDeps {
  return {
    exact: vi.fn(async () => null),
    semantic: vi.fn(async () => ({ candidates: [], aiUsed: true })),
    trigram: vi.fn(async () => []),
    ...overrides,
  };
}

describe("classifySimilarity", () => {
  it("applies the 0.90 / 0.75 thresholds", () => {
    expect(classifySimilarity(0.95)).toBe("matched");
    expect(classifySimilarity(0.9)).toBe("matched");
    expect(classifySimilarity(0.8)).toBe("possible_match");
    expect(classifySimilarity(0.5)).toBe("not_yet_verified");
    expect(classifySimilarity(null)).toBe("not_yet_verified");
  });
});

describe("matchClaim", () => {
  it("returns exact matches without calling the AI", async () => {
    const d = deps({ exact: vi.fn(async () => c("a", 1)) });
    const r = await matchClaim(d, "text", "fp");
    expect(r).toMatchObject({ status: "matched", method: "exact", aiUsed: false });
    expect(d.semantic).not.toHaveBeenCalled();
  });

  it("picks the best semantic candidate", async () => {
    const d = deps({ semantic: vi.fn(async () => ({ candidates: [c("low", 0.76), c("high", 0.93)], aiUsed: true })) });
    const r = await matchClaim(d, "text", "fp");
    expect(r.status).toBe("matched");
    expect(r.best?.slug).toBe("high");
  });

  it("reports possible matches between thresholds", async () => {
    const d = deps({ semantic: vi.fn(async () => ({ candidates: [c("mid", 0.8)], aiUsed: false })) });
    expect((await matchClaim(d, "text", "fp")).status).toBe("possible_match");
  });

  it("reports not yet verified when nothing is close", async () => {
    const r = await matchClaim(deps(), "text", "fp");
    expect(r).toMatchObject({ status: "not_yet_verified", method: "none", best: null });
  });

  it("falls back to trigram candidates when AI is unavailable, without a verdict", async () => {
    const d = deps({
      semantic: vi.fn(async () => {
        throw new AiUnavailable();
      }),
      trigram: vi.fn(async () => [c("t", 0.99)]),
    });
    const r = await matchClaim(d, "text", "fp");
    expect(r).toMatchObject({ status: "paused", method: "trigram", best: null });
    expect(r.candidates).toHaveLength(1);
  });

  it("rethrows unexpected errors", async () => {
    const d = deps({
      semantic: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    await expect(matchClaim(d, "text", "fp")).rejects.toThrow("db down");
  });
});

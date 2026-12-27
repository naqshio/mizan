import { describe, expect, it } from "vitest";
import type { MatchOutcome } from "@mizan/shared";
import { decide } from "./engine";

const cand = (similarity: number) => ({ claimId: "c1", slug: "s1", similarity });
const claim = (autoReplyEnabled: boolean) => ({ claimId: "c1", slug: "s1", autoReplyEnabled });

function outcome(partial: Partial<MatchOutcome>): MatchOutcome {
  return { status: "not_yet_verified", method: "none", best: null, candidates: [], aiUsed: false, ...partial };
}

describe("decide", () => {
  it("replies to exact matches cleared for auto-reply", () => {
    expect(decide(outcome({ status: "matched", method: "exact", best: cand(1) }), claim(true))).toMatchObject({ action: "reply", method: "exact" });
  });

  it("replies to semantic matches at or above 0.90 when cleared", () => {
    expect(decide(outcome({ status: "matched", method: "semantic", best: cand(0.9) }), claim(true))).toMatchObject({ action: "reply", method: "semantic" });
  });

  it("does not reply when the scholar has not enabled auto-reply", () => {
    expect(decide(outcome({ status: "matched", method: "exact", best: cand(1) }), claim(false))).toMatchObject({ action: "known_pending" });
  });

  it("alerts scholars for possible matches instead of replying", () => {
    expect(decide(outcome({ status: "possible_match", method: "semantic", best: cand(0.8) }), claim(true))).toEqual({
      action: "alert",
      bestClaimId: "c1",
      score: 0.8,
    });
  });

  it("alerts for unknown claims", () => {
    expect(decide(outcome({}), null)).toEqual({ action: "alert", bestClaimId: null, score: null });
  });

  it("alerts when AI is paused, carrying the trigram candidate for context", () => {
    expect(decide(outcome({ status: "paused", method: "trigram", candidates: [cand(0.6)] }), null)).toEqual({
      action: "alert",
      bestClaimId: "c1",
      score: 0.6,
    });
  });

  it("never replies when the loaded claim does not match the best candidate", () => {
    expect(decide(outcome({ status: "matched", method: "exact", best: cand(1) }), { claimId: "other", slug: "x", autoReplyEnabled: true }).action).toBe("alert");
  });
});

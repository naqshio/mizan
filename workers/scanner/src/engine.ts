import { MATCH_THRESHOLD, type MatchOutcome } from "@mizan/shared";

export interface ClaimReplyInfo {
  claimId: string;
  slug: string;
  autoReplyEnabled: boolean;
}

export type Decision =
  | { action: "reply"; claimId: string; slug: string; method: "exact" | "semantic"; score: number }
  | { action: "known_pending"; claimId: string; method: "exact" | "semantic"; score: number }
  | { action: "alert"; bestClaimId: string | null; score: number | null };

/**
 * Pure decision step (R5.6, R5.8):
 * - a verified match whose claim a scholar cleared for auto-reply -> reply
 * - a verified match without that clearance -> known_pending (no reply, no duplicate alert)
 * - anything else (possible match, unknown, AI paused) -> scholar alert; never an AI guess
 */
export function decide(outcome: MatchOutcome, claim: ClaimReplyInfo | null): Decision {
  const best = outcome.best;
  const verified =
    best !== null &&
    claim !== null &&
    claim.claimId === best.claimId &&
    (outcome.method === "exact" || (outcome.method === "semantic" && best.similarity >= MATCH_THRESHOLD));

  if (verified && best && claim) {
    const method = outcome.method === "exact" ? "exact" : "semantic";
    return claim.autoReplyEnabled
      ? { action: "reply", claimId: claim.claimId, slug: claim.slug, method, score: best.similarity }
      : { action: "known_pending", claimId: claim.claimId, method, score: best.similarity };
  }
  const top = best ?? outcome.candidates[0] ?? null;
  return { action: "alert", bestClaimId: top?.claimId ?? null, score: top ? top.similarity : null };
}

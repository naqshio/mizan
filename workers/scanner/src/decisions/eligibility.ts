import type { ClaimMatch } from "../classification/claim-matcher";
import type { Decision, SafetyCategory, Stance } from "../classification/types";

/** Posts older than this are never answered in public (R5.7). */
export const MAX_REPLY_AGE_HOURS = 72;

export interface GateClaim {
  published: boolean;
  autoReplyEnabled: boolean;
  claimClass: "muttafiqa" | "ikhtilafi";
  highSensitivity: boolean;
}

export interface GateInput {
  /** Final safety category (model and local screen combined). */
  safety: SafetyCategory;
  stance: Stance;
  contextComplete: boolean;
  /** Hours since the post was created; null when the platform did not give a date. */
  postAgeHours: number | null;
  match: Pick<ClaimMatch, "claimId" | "strength"> | null;
  claim: GateClaim | null;
  platform: { allowed: boolean; reason: string };
}

export interface GateOutput {
  decision: Decision;
  reason: string;
}

const NOT_ASSERTING: ReadonlySet<Stance> = new Set(["EDUCATIONAL", "REFUTES_CLAIM", "NEWS_REPORTING", "SATIRE"]);
const ASSERTING: ReadonlySet<Stance> = new Set(["ASSERTS_CLAIM", "ENDORSES_CLAIM"]);

const out = (decision: Decision, reason: string): GateOutput => ({ decision, reason });

/**
 * The reply decision gate. Conditions are checked in this order and the first that applies wins,
 * so a later, more permissive rule can never override an earlier, safer one.
 *
 *  1. SAFETY_REVIEW           any safety category other than NONE (UNCLEAR included)
 *  2. SKIP_PUBLIC_REPLY       post is 72 hours old or older, or its age is unknown
 *  3. SKIP                    the author refutes, teaches, reports or satirises the claim
 *  4. QUESTION_QUEUE          a genuine question
 *  5. SCHOLAR_ALERT           stance unclear, context incomplete, or no strong verified match
 *     (a quote or opinion that is not an assertion is skipped when the verdict is already known)
 *  6. SCHOLAR_REVIEW          the verdict is a legitimate difference (ikhtilaf), high sensitivity,
 *                             or not cleared for automatic replies
 *  7. QUEUE_APPROVED_RESPONSE the author asserts or endorses a claim a scholar has answered, and the
 *                             platform allows a public reply. Otherwise SKIP_PUBLIC_REPLY.
 */
export function decide(i: GateInput): GateOutput {
  if (i.safety !== "NONE") return out("SAFETY_REVIEW", `safety category ${i.safety}`);

  if (i.postAgeHours === null) return out("SKIP_PUBLIC_REPLY", "post age unknown");
  if (i.postAgeHours >= MAX_REPLY_AGE_HOURS) return out("SKIP_PUBLIC_REPLY", `post is ${MAX_REPLY_AGE_HOURS} hours old or older`);

  if (NOT_ASSERTING.has(i.stance)) return out("SKIP", `stance ${i.stance}`);
  if (i.stance === "GENUINE_QUESTION") return out("QUESTION_QUEUE", "genuine question");

  const strongMatch = i.match !== null && i.match.strength === "strong" && i.claim !== null && i.claim.published;
  if (!ASSERTING.has(i.stance)) {
    if (i.stance === "UNCLEAR") return out("SCHOLAR_ALERT", "stance unclear");
    // QUOTING_WITHOUT_ENDORSEMENT and OPINION_OR_CRITICISM: nothing to correct if the verdict exists.
    return strongMatch ? out("SKIP", `stance ${i.stance} and verdict already published`) : out("SCHOLAR_ALERT", `stance ${i.stance}, no published verdict`);
  }

  if (!i.contextComplete) return out("SCHOLAR_ALERT", "context incomplete");
  if (!strongMatch || !i.claim) return out("SCHOLAR_ALERT", i.match === null ? "no matching verified claim" : "match not strong enough or verdict not published");

  if (i.claim.claimClass === "ikhtilafi") return out("SCHOLAR_REVIEW", "legitimate scholarly difference (ikhtilaf)");
  if (i.claim.highSensitivity) return out("SCHOLAR_REVIEW", "high-sensitivity verdict");
  if (!i.claim.autoReplyEnabled) return out("SCHOLAR_REVIEW", "verdict not cleared for automatic replies");

  if (!i.platform.allowed) return out("SKIP_PUBLIC_REPLY", `platform policy: ${i.platform.reason}`);
  return out("QUEUE_APPROVED_RESPONSE", "asserted claim matches a cleared verdict");
}

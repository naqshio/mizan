import "server-only";
import type { NextRequest } from "next/server";
import { fingerprint, normalizeForDisplay, type Language, type VerifyResponse } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { approvalCount, getPublishedClaimById, toVerifiedSummary } from "@/lib/claims/repo";
import { createAnonSupabase } from "@/lib/supabase/server";
import { queueVerifierAlert } from "./alerts";
import { matchText } from "./match";
import { lookupQuote } from "./quote-lookup";

export interface VerifyInput {
  text: string;
  sourceUrl: string | null;
  lang: Language;
}

/**
 * The public verification pipeline (R2.1-R2.6). Never generates a verdict: it only retrieves
 * scholar-published claims, and queues anything unknown for scholar review.
 */
export async function verifyText(req: NextRequest, input: VerifyInput): Promise<VerifyResponse> {
  const supabase = createAnonSupabase();
  if (!supabase) throw new ApiError("not-configured", "Verification database is not configured");

  const text = normalizeForDisplay(input.text);
  const fp = await fingerprint(text);
  const [outcome, quote] = await Promise.all([matchText(supabase, text, fp), lookupQuote(supabase, text)]);

  // A scholar-indexed quotation is an exact match even when the surrounding text differs.
  const claimId =
    quote?.claimId ??
    (outcome.best && (outcome.status === "matched" || outcome.status === "possible_match") ? outcome.best.claimId : null);
  const claim = claimId ? await getPublishedClaimById(supabase, claimId) : null;
  const quoteMatched = Boolean(quote?.claimId) && claim !== null;

  let alertQueued = false;
  if (!quoteMatched && (outcome.status === "not_yet_verified" || outcome.status === "possible_match" || outcome.status === "paused")) {
    alertQueued = await queueVerifierAlert(req, { text, fingerprint: fp, sourceUrl: input.sourceUrl, best: outcome.best });
  }

  return {
    status: quoteMatched ? "matched" : outcome.status,
    method: quoteMatched ? "exact" : outcome.method,
    similarity: quoteMatched ? 1 : outcome.best ? Number(outcome.best.similarity.toFixed(4)) : null,
    claim: claim ? toVerifiedSummary(claim, input.lang) : null,
    candidates: outcome.candidates.slice(0, 5).map((c) => ({ slug: c.slug, similarity: Number(c.similarity.toFixed(4)) })),
    quote: quote ? { verdict: quote.verdict, attributedTo: quote.attributedTo } : null,
    audit: {
      citationCount: claim?.citations.length ?? 0,
      approvals: claim ? approvalCount(claim) : 0,
      lastReviewedAt: claim ? claim.published_at ?? claim.updated_at : null,
      alertQueued,
      aiUsed: outcome.aiUsed,
    },
  };
}

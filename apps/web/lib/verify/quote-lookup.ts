import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { Verdict, fingerprint, type QuoteVerdict } from "@mizan/shared";
import { extractQuoteCandidates, looksLikeQuote, quoteVerdictFor } from "./quotes";

const Row = z.object({
  fingerprint: z.string(),
  attributed_to: z.string(),
  claim_id: z.string().uuid(),
  claim: z.object({ slug: z.string(), verdict: Verdict, status: z.literal("published") }),
});

export interface QuoteLookup {
  verdict: QuoteVerdict;
  attributedTo: string | null;
  claimId: string | null;
}

/**
 * Fake Quote Detector (R2.5). Looks up each extracted quotation in the scholar-maintained
 * quote_attributions index. Returns null when the input does not look like a quote and has no match.
 */
export async function lookupQuote(supabase: SupabaseClient, text: string): Promise<QuoteLookup | null> {
  const candidates = extractQuoteCandidates(text);
  const fps = await Promise.all(candidates.map((c) => fingerprint(c.quote)));

  const { data, error } = await supabase
    .from("quote_attributions")
    .select("fingerprint, attributed_to, claim_id, claim:verified_claims!inner(slug, verdict, status)")
    .in("fingerprint", fps);
  if (error) return null;
  const rows = z.array(Row).catch([]).parse(data);

  for (let i = 0; i < fps.length; i += 1) {
    const row = rows.find((r) => r.fingerprint === fps[i]);
    if (row) return { verdict: quoteVerdictFor(row.claim.verdict), attributedTo: row.attributed_to, claimId: row.claim_id };
  }
  if (!looksLikeQuote(text)) return null;
  const attributed = candidates.find((c) => c.attributedTo !== null);
  return { verdict: "unverified", attributedTo: attributed?.attributedTo ?? null, claimId: null };
}

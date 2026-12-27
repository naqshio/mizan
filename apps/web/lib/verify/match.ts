import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { AiUnavailable, matchClaim, type Candidate, type MatchDeps, type MatchOutcome } from "@mizan/shared";
import { AiPausedError } from "@/lib/ai";
import { getEmbedding } from "@/lib/ai/cache";
import { toVectorLiteral } from "@/lib/ai/cache-core";

const RpcCandidate = z.object({ claim_id: z.string().uuid(), slug: z.string(), similarity: z.coerce.number() });
const toCandidates = (data: unknown): Candidate[] =>
  z
    .array(RpcCandidate)
    .catch([])
    .parse(data)
    .map((r) => ({ claimId: r.claim_id, slug: r.slug, similarity: Math.max(0, Math.min(1, r.similarity)) }));

export function supabaseMatchDeps(supabase: SupabaseClient): MatchDeps {
  return {
    async exact(fp) {
      const { data } = await supabase
        .from("verified_claims")
        .select("id, slug")
        .eq("fingerprint", fp)
        .eq("status", "published")
        .maybeSingle();
      const row = z.object({ id: z.string().uuid(), slug: z.string() }).safeParse(data);
      if (row.success) return { claimId: row.data.id, slug: row.data.slug, similarity: 1 };

      const { data: quote } = await supabase
        .from("quote_attributions")
        .select("claim_id, claim:verified_claims!inner(slug, status)")
        .eq("fingerprint", fp)
        .maybeSingle();
      const q = z
        .object({ claim_id: z.string().uuid(), claim: z.object({ slug: z.string(), status: z.literal("published") }) })
        .safeParse(quote);
      return q.success ? { claimId: q.data.claim_id, slug: q.data.claim.slug, similarity: 1 } : null;
    },
    async semantic(text) {
      let embedding;
      try {
        embedding = await getEmbedding(text);
      } catch (error) {
        if (error instanceof AiPausedError) throw new AiUnavailable(error.message);
        throw error;
      }
      const { data, error } = await supabase.rpc("match_claims", {
        q: toVectorLiteral(embedding.vector),
        k: 5,
        min_sim: 0.5,
      });
      if (error) throw new Error(`match_claims failed: ${error.message}`);
      return { candidates: toCandidates(data), aiUsed: !embedding.cached };
    },
    async trigram(text) {
      const { data } = await supabase.rpc("trigram_claims", { q: text.slice(0, 1000), k: 5 });
      return toCandidates(data);
    },
  };
}

export async function matchText(supabase: SupabaseClient, text: string, fingerprintHex: string): Promise<MatchOutcome> {
  return matchClaim(supabaseMatchDeps(supabase), text, fingerprintHex);
}

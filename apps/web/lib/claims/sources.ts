import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { z } from "zod";
import { Verdict } from "@mizan/shared";
import { createAnonSupabase } from "@/lib/supabase/server";
import { PrimarySourceRow, SOURCE_COLUMNS } from "./repo";

const CitingClaim = z.object({
  claim: z.object({ slug: z.string(), claim_text: z.string(), verdict: Verdict, status: z.literal("published"), published_at: z.string().nullable() }),
});

export interface SourcePage {
  source: PrimarySourceRow;
  claims: { slug: string; claimText: string; verdict: z.infer<typeof Verdict>; publishedAt: string | null }[];
}

async function load(supabase: SupabaseClient, slug: string): Promise<SourcePage | null> {
  const { data } = await supabase.from("primary_sources").select(SOURCE_COLUMNS).eq("slug", slug).maybeSingle();
  const source = PrimarySourceRow.safeParse(data);
  if (!source.success) return null;
  const { data: citing } = await supabase
    .from("claim_citations")
    .select("claim:verified_claims!inner(slug, claim_text, verdict, status, published_at)")
    .eq("source_id", source.data.id)
    .eq("claim.status", "published")
    .limit(100);
  const claims = z
    .array(CitingClaim)
    .catch([])
    .parse(citing)
    .map((c) => ({ slug: c.claim.slug, claimText: c.claim.claim_text, verdict: c.claim.verdict, publishedAt: c.claim.published_at }));
  return { source: source.data, claims };
}

/** A primary source with the published verdicts citing it. Shared by metadata and the page. */
export const getSourcePage = cache(async (slug: string): Promise<SourcePage | null | undefined> => {
  if (!/^[a-z0-9][a-z0-9-]{2,90}$/.test(slug)) return null;
  const supabase = createAnonSupabase();
  return supabase ? load(supabase, slug) : undefined;
});

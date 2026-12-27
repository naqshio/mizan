import "server-only";
import { z } from "zod";
import { createAnonSupabase } from "@/lib/supabase/server";

export const StoryExample = z.object({
  slug: z.string(),
  viralFragment: z.string(),
  sourcePassage: z.string(),
  fragmentStart: z.number().int().nonnegative(),
  fragmentEnd: z.number().int().positive(),
  reference: z.string().nullable(),
});
export type StoryExample = z.infer<typeof StoryExample>;

const Row = z.object({
  slug: z.string(),
  viral_fragment: z.string(),
  source_passage: z.string(),
  fragment_start: z.number(),
  fragment_end: z.number(),
  citations: z.array(z.object({ position: z.number(), source: z.object({ reference: z.string() }).nullable() })),
});

/** Most recent published claim with a recorded fragment range, used by Scene 03. Null when none exists. */
export async function loadStoryExample(): Promise<StoryExample | null> {
  const supabase = createAnonSupabase();
  if (!supabase) return null;
  const { data } = await supabase
    .from("verified_claims")
    .select("slug, viral_fragment, source_passage, fragment_start, fragment_end, citations:claim_citations(position, source:primary_sources(reference))")
    .eq("status", "published")
    .not("fragment_start", "is", null)
    .not("viral_fragment", "is", null)
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const row = Row.safeParse(data);
  if (!row.success) return null;
  const first = [...row.data.citations].sort((a, b) => a.position - b.position)[0];
  return {
    slug: row.data.slug,
    viralFragment: row.data.viral_fragment,
    sourcePassage: row.data.source_passage,
    fragmentStart: row.data.fragment_start,
    fragmentEnd: row.data.fragment_end,
    reference: first?.source?.reference ?? null,
  };
}

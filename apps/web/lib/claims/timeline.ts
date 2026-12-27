import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export const TimelineEvent = z.object({
  id: z.string().uuid(),
  year_ce: z.number(),
  year_ah: z.number().nullable(),
  title: z.record(z.string(), z.string()),
  body: z.record(z.string(), z.string()),
  source: z.object({ id: z.string().uuid(), reference: z.string() }).nullable(),
  claim: z.object({ slug: z.string() }).nullable(),
});
export type TimelineEvent = z.infer<typeof TimelineEvent>;

export async function listTimeline(supabase: SupabaseClient, opts: { claimId?: string; limit?: number } = {}): Promise<TimelineEvent[]> {
  let query = supabase
    .from("timeline_events")
    .select("id, year_ce, year_ah, title, body, source:primary_sources(id, reference), claim:verified_claims(slug)")
    .order("year_ce", { ascending: true })
    .limit(opts.limit ?? 200);
  if (opts.claimId) query = query.eq("claim_id", opts.claimId);
  const { data } = await query;
  return z.array(TimelineEvent).catch([]).parse(data);
}

/** Formats a CE year, including BCE years stored as negative numbers. */
export function formatYear(ce: number, ah: number | null): string {
  const ceText = ce < 0 ? `${Math.abs(ce)} BCE` : `${ce} CE`;
  return ah !== null ? `${ceText} · ${ah < 0 ? `${Math.abs(ah)} BH` : `${ah} AH`}` : ceText;
}

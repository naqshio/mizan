import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ClaimClass, School, Verdict } from "@mizan/shared";
import type { StudioDraft } from "@/components/scholar/Studio";

const Localized = z.record(z.string(), z.string()).nullable();

const DraftRow = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  claim_text: z.string(),
  claim_class: ClaimClass,
  verdict: Verdict,
  verdict_summary: z.record(z.string(), z.string()),
  common_ground: Localized,
  counter_narrative: Localized,
  individual_vs_religion: Localized,
  individual_act: z.boolean(),
  viral_fragment: z.string().nullable(),
  category_id: z.string().uuid().nullable(),
  is_misconception: z.boolean(),
  agreeing_schools: z.array(School),
  review_notes: z.string().nullable(),
  created_at: z.string(),
});
export type DraftRow = z.infer<typeof DraftRow>;

const COLUMNS =
  "id, slug, claim_text, claim_class, verdict, verdict_summary, common_ground, counter_narrative, individual_vs_religion, individual_act, viral_fragment, category_id, is_misconception, agreeing_schools, review_notes, created_at";

export async function listDrafts(s: SupabaseClient): Promise<DraftRow[]> {
  const { data } = await s.from("verified_claims").select(COLUMNS).eq("status", "draft").order("created_at").limit(100);
  return z.array(DraftRow).catch([]).parse(data);
}

export async function getDraft(s: SupabaseClient, id: string): Promise<DraftRow | null> {
  const { data } = await s.from("verified_claims").select(COLUMNS).eq("id", id).eq("status", "draft").maybeSingle();
  const parsed = DraftRow.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export function toStudioDraft(d: DraftRow): StudioDraft {
  return {
    id: d.id,
    slug: d.slug,
    verdict: d.verdict,
    claimClass: d.claim_class,
    summary: d.verdict_summary.en ?? "",
    commonGround: d.common_ground?.en ?? "",
    counterNarrative: d.counter_narrative?.en ?? "",
    individualAct: d.individual_act,
    individualVsReligion: d.individual_vs_religion?.en ?? "",
    viralFragment: d.viral_fragment ?? "",
    categoryId: d.category_id ?? "",
    isMisconception: d.is_misconception,
    agreeingSchools: d.agreeing_schools,
    reviewNotes: d.review_notes,
  };
}

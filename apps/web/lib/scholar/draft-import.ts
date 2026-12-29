import { z } from "zod";
import { ClaimClass, Slug, Verdict } from "@mizan/shared";

/** One draft in the scholar JSON uploader. English text only; translations come later. */
export const DraftImportItem = z.object({
  slug: Slug,
  claimText: z.string().trim().min(8).max(4000),
  claimClass: ClaimClass,
  verdict: Verdict,
  summary: z.string().trim().min(8).max(8000),
  commonGround: z.string().trim().min(8).max(8000).optional(),
  counterNarrative: z.string().trim().min(8).max(8000).optional(),
  individualVsReligion: z.string().trim().min(8).max(8000).optional(),
  individualAct: z.boolean().default(false),
  viralFragment: z.string().trim().min(4).max(4000).optional(),
  categorySlug: z.string().regex(/^[a-z0-9-]{2,60}$/).optional(),
  isMisconception: z.boolean().default(true),
  reviewNotes: z.string().trim().max(8000).optional(),
});
export type DraftImportItem = z.infer<typeof DraftImportItem>;

export const DraftImportBody = z.object({
  drafts: z
    .array(DraftImportItem)
    .min(1)
    .max(50)
    .refine((d) => new Set(d.map((x) => x.slug)).size === d.length, "Each draft needs a unique slug"),
});

const en = (v: string | undefined) => (v ? { en: v } : null);

/** jsonb row consumed by public.create_claim_drafts. */
export function toDraftRow(d: DraftImportItem, fingerprintHex: string) {
  return {
    slug: d.slug,
    fingerprint: fingerprintHex,
    claim_text: d.claimText,
    claim_class: d.claimClass,
    verdict: d.verdict,
    verdict_summary: { en: d.summary },
    common_ground: en(d.commonGround),
    counter_narrative: en(d.counterNarrative),
    individual_vs_religion: en(d.individualVsReligion),
    individual_act: d.individualAct,
    viral_fragment: d.viralFragment ?? null,
    category_slug: d.categorySlug ?? null,
    is_misconception: d.isMisconception,
    review_notes: d.reviewNotes ?? null,
  };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  ClaimClass,
  School,
  SourceKind,
  Verdict,
  type Language,
  type VerifiedClaimSummary,
} from "@mizan/shared";
import { getSiteUrl } from "@/lib/env";
import { pickText } from "./localize";

const Localized = z.record(z.string(), z.string());

export const PrimarySourceRow = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  kind: SourceKind,
  reference: z.string(),
  work_title: z.string(),
  author: z.string().nullable(),
  language: z.string(),
  text_original: z.string(),
  text_translation: Localized.catch({}),
  grading: z.string().nullable(),
  grader: z.string().nullable(),
  chain: z.string().nullable(),
  matn: z.string().nullable(),
  asbab_al_nuzul: z.string().nullable(),
  surah: z.number().nullable(),
  ayah: z.number().nullable(),
  era_year_ce: z.number().nullable(),
  collection: z.object({ name: z.string(), url: z.string().nullable(), license: z.string() }).nullable(),
});
export type PrimarySourceRow = z.infer<typeof PrimarySourceRow>;

const ScholarCard = z.object({
  id: z.string().uuid(),
  display_name: z.string(),
  title: z.string(),
  institution: z.string(),
  school: School,
  public_slug: z.string(),
});
export type ScholarCard = z.infer<typeof ScholarCard>;

export const ClaimDetail = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  claim_text: z.string(),
  claim_class: ClaimClass,
  verdict: Verdict,
  verdict_summary: Localized,
  common_ground: Localized.nullable(),
  counter_narrative: Localized.nullable(),
  individual_vs_religion: Localized.nullable(),
  viral_fragment: z.string().nullable(),
  source_passage: z.string().nullable(),
  fragment_start: z.number().nullable(),
  fragment_end: z.number().nullable(),
  is_misconception: z.boolean(),
  individual_act: z.boolean(),
  agreeing_schools: z.array(School),
  content_hash: z.string().nullable(),
  published_at: z.string().nullable(),
  updated_at: z.string(),
  category: z.object({ slug: z.string(), kind: z.string(), label: Localized }).nullable(),
  author: ScholarCard.nullable(),
  approver: ScholarCard.nullable(),
  citations: z.array(z.object({ position: z.number(), note: z.string().nullable(), source: PrimarySourceRow.nullable() })),
  perspectives: z.array(z.object({ school: School, position_text: Localized, citation_ids: z.array(z.string().uuid()) })),
  translations: z.array(
    z.object({
      lang: z.string(),
      summary: z.string(),
      counter_narrative: z.string().nullable(),
      machine_translated: z.boolean(),
      reviewed_at: z.string().nullable(),
    }),
  ),
});
export type ClaimDetail = z.infer<typeof ClaimDetail>;

export const SOURCE_COLUMNS =
  "id, slug, kind, reference, work_title, author, language, text_original, text_translation, grading, grader, chain, matn, asbab_al_nuzul, surah, ayah, era_year_ce, collection:sources(name, url, license)";
const SCHOLAR_COLUMNS = "id, display_name, title, institution, school, public_slug";

export const CLAIM_DETAIL_SELECT = [
  "id, slug, claim_text, claim_class, verdict, verdict_summary, common_ground, counter_narrative, individual_vs_religion",
  "viral_fragment, source_passage, fragment_start, fragment_end, is_misconception, individual_act, agreeing_schools",
  "content_hash, published_at, updated_at",
  "category:narrative_categories(slug, kind, label)",
  `author:scholars!verified_claims_author_id_fkey(${SCHOLAR_COLUMNS})`,
  `approver:scholars!verified_claims_approved_by_fkey(${SCHOLAR_COLUMNS})`,
  `citations:claim_citations(position, note, source:primary_sources(${SOURCE_COLUMNS}))`,
  "perspectives:claim_perspectives(school, position_text, citation_ids)",
  "translations:claim_translations(lang, summary, counter_narrative, machine_translated, reviewed_at)",
].join(", ");

/** Published claim with everything a public page needs. RLS guarantees only published rows return. */
export async function getPublishedClaim(supabase: SupabaseClient, slug: string): Promise<ClaimDetail | null> {
  const { data, error } = await supabase
    .from("verified_claims")
    .select(CLAIM_DETAIL_SELECT)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error || !data) return null;
  const parsed = ClaimDetail.safeParse(data);
  if (!parsed.success) {
    console.error("[claims] unexpected claim shape", slug, parsed.error.issues.slice(0, 3));
    return null;
  }
  parsed.data.citations.sort((a, b) => a.position - b.position);
  return parsed.data;
}

export async function getPublishedClaimById(supabase: SupabaseClient, id: string): Promise<ClaimDetail | null> {
  const { data } = await supabase.from("verified_claims").select("slug").eq("id", id).eq("status", "published").maybeSingle();
  const row = z.object({ slug: z.string() }).safeParse(data);
  return row.success ? getPublishedClaim(supabase, row.data.slug) : null;
}

/** Summary in the requested language: a reviewed translation wins, then English. */
export function claimSummaryText(claim: ClaimDetail, lang: Language): string {
  const translation = claim.translations.find((t) => t.lang === lang);
  return translation?.summary ?? pickText(claim.verdict_summary, lang);
}

export function claimUrls(slug: string): { pageUrl: string; cardUrl: string } {
  const site = getSiteUrl();
  return { pageUrl: `${site}/claims/${slug}`, cardUrl: `${site}/api/og/card/${slug}` };
}

export function toVerifiedSummary(claim: ClaimDetail, lang: Language): VerifiedClaimSummary {
  const scholar = claim.approver ?? claim.author;
  return {
    slug: claim.slug,
    verdict: claim.verdict,
    claimClass: claim.claim_class,
    claimText: claim.claim_text,
    summary: claimSummaryText(claim, lang),
    ...claimUrls(claim.slug),
    publishedAt: claim.published_at ?? claim.updated_at,
    approvedBy: scholar
      ? { name: scholar.display_name, title: scholar.title, institution: scholar.institution, slug: scholar.public_slug }
      : null,
    citations: claim.citations.flatMap((c) =>
      c.source ? [{ id: c.source.id, kind: c.source.kind, reference: c.source.reference, workTitle: c.source.work_title }] : [],
    ),
  };
}

/** Number of distinct scholars who signed off (author and, when different, the approver). */
export function approvalCount(claim: ClaimDetail): number {
  const ids = new Set([claim.author?.id, claim.approver?.id].filter((v): v is string => Boolean(v)));
  return ids.size;
}

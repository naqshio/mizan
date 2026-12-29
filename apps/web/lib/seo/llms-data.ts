import "server-only";
import { pickText } from "@/lib/claims/localize";
import { LEVEL_LABELS, CourseLevel } from "@/lib/courses/schema";
import { getSiteUrl } from "@/lib/env";
import { VERDICT_LABELS } from "@/lib/labels";
import { listIndexClaims, listIndexCourses, listIndexSources, seoClient } from "./data";
import type { LlmsInput } from "./llms";

export async function loadLlmsInput(): Promise<LlmsInput> {
  const site = getSiteUrl();
  const supabase = seoClient();
  if (!supabase) return { site, claims: [], sources: [], courses: [] };
  const [claims, sources, courses] = await Promise.all([listIndexClaims(supabase), listIndexSources(supabase), listIndexCourses(supabase)]);
  return {
    site,
    claims: claims.map((c) => ({ slug: c.slug, claimText: c.claim_text, verdictLabel: VERDICT_LABELS[c.verdict], summary: pickText(c.verdict_summary, "en"), publishedAt: c.published_at })),
    sources: sources.map((s) => ({ slug: s.slug, reference: s.reference, workTitle: s.work_title })),
    courses: courses.map((c) => ({ slug: c.slug, title: pickText(c.title, "en"), summary: pickText(c.summary, "en"), level: LEVEL_LABELS[CourseLevel.catch("beginner").parse(c.level)] })),
  };
}

export function markdownResponse(body: string): Response {
  return new Response(body, {
    headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400", "x-robots-tag": "noindex" },
  });
}

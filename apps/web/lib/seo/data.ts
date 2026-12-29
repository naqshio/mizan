import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { Verdict } from "@mizan/shared";
import { createAnonSupabase } from "@/lib/supabase/server";

const PAGE = 1000;
const MAX = 20_000;

async function paged<T>(schema: z.ZodType<T>, fetchPage: (from: number, to: number) => PromiseLike<{ data: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX; from += PAGE) {
    const { data } = await fetchPage(from, from + PAGE - 1);
    const rows = z.array(schema).catch([]).parse(data);
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

const ClaimIndex = z.object({
  slug: z.string(),
  claim_text: z.string(),
  verdict: Verdict,
  verdict_summary: z.record(z.string(), z.string()),
  is_misconception: z.boolean(),
  updated_at: z.string(),
  published_at: z.string().nullable(),
});
export type ClaimIndex = z.infer<typeof ClaimIndex>;

const SourceIndex = z.object({ slug: z.string(), reference: z.string(), work_title: z.string(), kind: z.string(), created_at: z.string() });
export type SourceIndex = z.infer<typeof SourceIndex>;

const CourseIndex = z.object({
  slug: z.string(),
  title: z.record(z.string(), z.string()),
  summary: z.record(z.string(), z.string()),
  level: z.string(),
  published_at: z.string().nullable(),
});
export type CourseIndex = z.infer<typeof CourseIndex>;

export function seoClient(): SupabaseClient | null {
  return createAnonSupabase();
}

export function listIndexClaims(s: SupabaseClient): Promise<ClaimIndex[]> {
  return paged(ClaimIndex, (from, to) =>
    s
      .from("verified_claims")
      .select("slug, claim_text, verdict, verdict_summary, is_misconception, updated_at, published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .range(from, to),
  );
}

export function listIndexSources(s: SupabaseClient): Promise<SourceIndex[]> {
  return paged(SourceIndex, (from, to) => s.from("primary_sources").select("slug, reference, work_title, kind, created_at").order("created_at").range(from, to));
}

export function listIndexCourses(s: SupabaseClient): Promise<CourseIndex[]> {
  return paged(CourseIndex, (from, to) =>
    s.from("courses").select("slug, title, summary, level, published_at").eq("status", "published").order("published_at", { ascending: false }).range(from, to),
  );
}

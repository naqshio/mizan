import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ClaimClass, Verdict, sanitizeSearch, type ClaimListResponse, type Language } from "@mizan/shared";
import { decodeCursor, encodeCursor } from "./cursor";
import { pickText } from "./localize";
import { claimUrls } from "./repo";

const Row = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  claim_text: z.string(),
  claim_class: ClaimClass,
  verdict: Verdict,
  verdict_summary: z.record(z.string(), z.string()),
  published_at: z.string(),
});

export interface ListOptions {
  q?: string | undefined;
  cursor?: string | undefined;
  limit: number;
  lang: Language;
  misconceptionsOnly?: boolean;
  categorySlug?: string | undefined;
}

export async function listPublishedClaims(supabase: SupabaseClient, opts: ListOptions): Promise<ClaimListResponse> {
  let query = supabase
    .from("verified_claims")
    .select(
      opts.categorySlug
        ? "id, slug, claim_text, claim_class, verdict, verdict_summary, published_at, category:narrative_categories!inner(slug)"
        : "id, slug, claim_text, claim_class, verdict, verdict_summary, published_at",
    )
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(opts.limit + 1);

  const q = opts.q ? sanitizeSearch(opts.q) : "";
  if (q) query = query.ilike("claim_text", `%${q}%`);
  if (opts.misconceptionsOnly) query = query.eq("is_misconception", true);
  if (opts.categorySlug) query = query.eq("category.slug", opts.categorySlug);
  const cursor = decodeCursor(opts.cursor);
  if (cursor) {
    query = query.or(`published_at.lt."${cursor.publishedAt}",and(published_at.eq."${cursor.publishedAt}",id.lt.${cursor.id})`);
  }

  const { data, error } = await query;
  if (error) throw new Error(`claim list failed: ${error.message}`);
  const rows = z.array(Row).parse(data);
  const page = rows.slice(0, opts.limit);
  const last = page.at(-1);
  return {
    items: page.map((r) => ({
      slug: r.slug,
      claimText: r.claim_text,
      claimClass: r.claim_class,
      verdict: r.verdict,
      summary: pickText(r.verdict_summary, opts.lang),
      publishedAt: r.published_at,
      pageUrl: claimUrls(r.slug).pageUrl,
    })),
    nextCursor: rows.length > opts.limit && last ? encodeCursor({ publishedAt: last.published_at, id: last.id }) : null,
  };
}

import type { NextRequest } from "next/server";
import { getSiteUrl } from "@/lib/env";
import { listIndexClaims, listIndexCourses, listIndexSources, seoClient } from "@/lib/seo/data";
import { STATIC_PATHS, buildUrlset, xmlResponse, type SitemapEntry } from "@/lib/seo/sitemap";

export const dynamic = "force-dynamic";

async function entries(segment: string): Promise<SitemapEntry[] | null> {
  if (segment === "static") return STATIC_PATHS.map((path) => ({ path }));
  const supabase = seoClient();
  if (segment === "claims") return supabase ? (await listIndexClaims(supabase)).map((c) => ({ path: `/claims/${c.slug}`, lastmod: c.updated_at })) : [];
  if (segment === "sources") return supabase ? (await listIndexSources(supabase)).map((s) => ({ path: `/sources/${s.slug}`, lastmod: s.created_at })) : [];
  if (segment === "courses") return supabase ? (await listIndexCourses(supabase)).map((c) => ({ path: `/courses/${c.slug}`, lastmod: c.published_at })) : [];
  return null;
}

/** /sitemaps/{static|claims|sources|courses}.xml */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ segment: string }> }): Promise<Response> {
  const { segment } = await ctx.params;
  const name = segment.replace(/\.xml$/, "");
  const list = segment.endsWith(".xml") ? await entries(name) : null;
  if (!list) return new Response("Not found", { status: 404 });
  return xmlResponse(buildUrlset(getSiteUrl(), list));
}

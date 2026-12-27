import type { NextRequest } from "next/server";
import { z } from "zod";
import { Slug } from "@mizan/shared";
import { problemResponse } from "@/lib/api/problem";
import { claimUrls, getPublishedClaim } from "@/lib/claims/repo";
import { CITATION_EXT, CITATION_MIME, formatCitation } from "@/lib/research/citations";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const Style = z.enum(["bibtex", "ris", "apa", "chicago"]).default("bibtex");

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await ctx.params;
  const style = Style.safeParse(req.nextUrl.searchParams.get("style") ?? undefined);
  if (!Slug.safeParse(slug).success || !style.success) return problemResponse("validation", "Invalid citation request");
  const supabase = createAnonSupabase();
  if (!supabase) return problemResponse("not-configured");
  const claim = await getPublishedClaim(supabase, slug);
  if (!claim) return problemResponse("not-found");
  const scholar = claim.approver ?? claim.author;
  const body = formatCitation(
    {
      slug: claim.slug,
      title: claim.claim_text.length > 160 ? `${claim.claim_text.slice(0, 157)}…` : claim.claim_text,
      author: scholar ? `${scholar.title} ${scholar.display_name}` : null,
      publishedAt: claim.published_at ?? claim.updated_at,
      url: claimUrls(claim.slug).pageUrl,
    },
    style.data,
  );
  return new Response(body, {
    headers: {
      "content-type": CITATION_MIME[style.data],
      "content-disposition": `attachment; filename="mizan-${claim.slug}.${CITATION_EXT[style.data]}"`,
      "access-control-allow-origin": "*",
      "cache-control": "public, s-maxage=3600",
    },
  });
}

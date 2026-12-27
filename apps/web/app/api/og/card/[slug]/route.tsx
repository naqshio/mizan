import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import satori from "satori";
import { z } from "zod";
import { Language, RTL_LANGUAGES, Slug } from "@mizan/shared";
import { problemResponse } from "@/lib/api/problem";
import { CardLayout, type CardData } from "@/lib/cards/CardLayout";
import { cardFonts } from "@/lib/cards/fonts";
import { cardHash } from "@/lib/cards/hash";
import { claimSummaryText, getPublishedClaim } from "@/lib/claims/repo";
import { getSiteUrl } from "@/lib/env";
import { readServerEnv } from "@/lib/env.server";
import { VERDICT_LABELS } from "@/lib/labels";
import { createAnonSupabase } from "@/lib/supabase/server";

export const runtime = "nodejs";

const Query = z.object({
  format: z.enum(["landscape", "portrait", "svg"]).default("landscape"),
  lang: Language.default("en"),
});

const SIZES = { landscape: [1200, 630], portrait: [1080, 1350], svg: [1200, 630] } as const;
const CACHE = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await ctx.params;
  const query = Query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!Slug.safeParse(slug).success || !query.success) return problemResponse("validation", "Invalid card request");

  const supabase = createAnonSupabase();
  if (!supabase) return problemResponse("not-configured");
  const claim = await getPublishedClaim(supabase, slug);
  if (!claim || !claim.content_hash || !claim.published_at) return problemResponse("not-found", "No published claim with this slug");

  const { format, lang } = query.data;
  const etag = `"${claim.content_hash.slice(0, 24)}-${format}-${lang}"`;
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: { etag, "cache-control": CACHE } });

  const secret = readServerEnv("CARD_SECRET");
  const scholar = claim.approver ?? claim.author;
  const site = getSiteUrl();
  const data: CardData = {
    verdictLabel: VERDICT_LABELS[claim.verdict],
    claimText: claim.claim_text,
    summary: claimSummaryText(claim, lang),
    reference: claim.citations[0]?.source?.reference ?? null,
    scholarLine: scholar ? `Verified by ${scholar.title} ${scholar.display_name}, ${scholar.institution}` : null,
    hash: secret ? await cardHash(secret, claim.slug, claim.content_hash, claim.published_at) : null,
    url: `${site.replace(/^https?:\/\//, "")}/claims/${claim.slug}`,
    rtl: RTL_LANGUAGES.includes(lang),
  };
  const [width, height] = SIZES[format];
  const fonts = await cardFonts(Object.values(data).filter((v): v is string => typeof v === "string").join(" ") + "“”…#MIZANSource:");
  const element = <CardLayout data={data} width={width} height={height} />;

  if (format === "svg") {
    if (fonts.length === 0) return problemResponse("upstream", "Card fonts are temporarily unavailable");
    const svg = await satori(element, { width, height, fonts });
    return new Response(svg, { headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": CACHE, etag } });
  }

  const image = new ImageResponse(element, { width, height, ...(fonts.length > 0 ? { fonts } : {}) });
  image.headers.set("cache-control", CACHE);
  image.headers.set("etag", etag);
  return image;
}

import { z } from "zod";
import { Language, Slug } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { pickText } from "@/lib/claims/localize";
import { claimSummaryText, claimUrls, getPublishedClaim } from "@/lib/claims/repo";
import { ipRateLimit } from "@/lib/rate-limit";
import { buildReelScript } from "@/lib/scripts";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const POST = route({
  body: z.object({ slug: Slug, lang: Language.default("en"), duration: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(30) }),
  response: z.object({
    duration: z.number(),
    hook: z.string(),
    beats: z.array(z.string()),
    sourceLine: z.string(),
    cta: z.string(),
    wordCount: z.number(),
    estimatedSeconds: z.number(),
  }),
  rateLimit: ipRateLimit({ bucket: "script", limit: 30, windowSeconds: 60 }),
  handler: async ({ body }) => {
    const supabase = createAnonSupabase();
    if (!supabase) throw new ApiError("not-configured");
    const claim = await getPublishedClaim(supabase, body.slug);
    if (!claim) throw new ApiError("not-found");
    const translation = claim.translations.find((t) => t.lang === body.lang);
    const scholar = claim.approver ?? claim.author;
    return buildReelScript(
      {
        claimText: claim.claim_text,
        summary: claimSummaryText(claim, body.lang),
        counterNarrative: translation?.counter_narrative ?? (claim.counter_narrative ? pickText(claim.counter_narrative, body.lang) : null),
        commonGround: claim.common_ground ? pickText(claim.common_ground, body.lang) : null,
        reference: claim.citations[0]?.source?.reference ?? null,
        scholar: scholar ? `${scholar.title} ${scholar.display_name}` : null,
        url: claimUrls(claim.slug).pageUrl,
      },
      body.duration,
    );
  },
});

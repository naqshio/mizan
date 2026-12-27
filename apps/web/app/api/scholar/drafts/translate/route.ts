import { z } from "zod";
import { Language, Slug } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { draftTranslation } from "@/lib/ai/drafts";
import { getPublishedClaim } from "@/lib/claims/repo";
import { pickText } from "@/lib/claims/localize";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Machine-translates a published claim's summary into one language and stores it as
 * `machine_translated = true`, which the public UI labels "Machine translated, pending review" (R2.29).
 */
export const POST = route({
  auth: "scholar",
  body: z.object({ slug: Slug, lang: Language.exclude(["en"]) }),
  response: z.object({ lang: Language, summary: z.string(), machineTranslated: z.literal(true) }),
  handler: async ({ body }) => {
    const supabase = await createServerSupabase();
    const admin = createAdminSupabase();
    if (!supabase || !admin) throw new ApiError("not-configured");
    const claim = await getPublishedClaim(supabase, body.slug);
    if (!claim) throw new ApiError("not-found");

    const existing = claim.translations.find((t) => t.lang === body.lang);
    if (existing && !existing.machine_translated) throw new ApiError("conflict", "A reviewed translation already exists");

    const draft = await draftTranslation(body.lang, pickText(claim.verdict_summary, "en"), claim.counter_narrative ? pickText(claim.counter_narrative, "en") : null);
    const { error } = await admin.from("claim_translations").upsert({
      claim_id: claim.id,
      lang: body.lang,
      summary: draft.summary,
      counter_narrative: draft.counterNarrative,
      machine_translated: true,
      reviewed_by: null,
      reviewed_at: null,
    });
    if (error) throw new ApiError("internal", "The translation could not be saved");
    return { lang: body.lang, summary: draft.summary, machineTranslated: true as const };
  },
});

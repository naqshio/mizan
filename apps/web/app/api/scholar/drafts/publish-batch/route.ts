import { z } from "zod";
import { PublishClaimInput } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { getDraft } from "@/lib/scholar/drafts";
import { publishValidatedClaim } from "@/lib/scholar/publish";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Item = z.object({ draftId: z.string().uuid(), sourceIds: z.array(z.string().uuid()).min(1).max(10) });

/**
 * Batch approve and publish reviewed consensus drafts, each with its attached primary sources.
 * Multi-perspective drafts need per-school perspectives, so they are published one at a time in
 * the studio. Items are processed in order and reported individually.
 */
export const POST = route({
  auth: "scholar",
  body: z.object({ items: z.array(Item).min(1).max(20), autoReplyEnabled: z.boolean().default(false) }),
  response: z.object({
    results: z.array(
      z.object({ draftId: z.string().uuid(), ok: z.boolean(), slug: z.string().nullable(), status: z.string().nullable(), error: z.string().nullable() }),
    ),
  }),
  handler: async ({ body }) => {
    const supabase = await createServerSupabase();
    if (!supabase) throw new ApiError("not-configured");
    const results = [];
    for (const item of body.items) {
      const fail = (error: string) => ({ draftId: item.draftId, ok: false, slug: null, status: null, error });
      const draft = await getDraft(supabase, item.draftId);
      if (!draft) {
        results.push(fail("Draft not found or already published"));
        continue;
      }
      if (draft.claim_class === "ikhtilafi") {
        results.push(fail("Multi-perspective drafts need each school's position; open it in the studio"));
        continue;
      }
      const input = PublishClaimInput.safeParse({
        alertId: null,
        draftId: draft.id,
        slug: draft.slug,
        claimText: draft.claim_text,
        claimClass: draft.claim_class,
        verdict: draft.verdict,
        verdictSummary: { en: draft.verdict_summary.en ?? "" },
        ...(draft.counter_narrative?.en ? { counterNarrative: { en: draft.counter_narrative.en } } : {}),
        ...(draft.individual_vs_religion?.en ? { individualVsReligion: { en: draft.individual_vs_religion.en } } : {}),
        ...(draft.category_id ? { categoryId: draft.category_id } : {}),
        citations: item.sourceIds.map((sourceId, position) => ({ sourceId, position })),
        agreeingSchools: draft.agreeing_schools,
        isMisconception: draft.is_misconception,
        individualAct: draft.individual_act,
        autoReplyEnabled: body.autoReplyEnabled,
      });
      if (!input.success) {
        results.push(fail(input.error.issues[0]?.message ?? "The draft is incomplete"));
        continue;
      }
      try {
        const published = await publishValidatedClaim(supabase, input.data);
        results.push({ draftId: item.draftId, ok: true, slug: published.slug, status: published.status, error: null });
      } catch (error) {
        results.push(fail(error instanceof ApiError ? error.message : "Publishing failed"));
      }
    }
    return { results };
  },
});

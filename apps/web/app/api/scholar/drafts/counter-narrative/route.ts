import { z } from "zod";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { draftCounterNarrative, loadPromptSources } from "@/lib/ai/drafts";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const POST = route({
  auth: "scholar",
  body: z.object({
    claimText: z.string().trim().min(8).max(4000),
    verdictSummary: z.string().trim().min(8).max(4000),
    sourceIds: z.array(z.string().uuid()).min(1).max(10),
  }),
  response: z.union([
    z.object({ text: z.string(), citationIds: z.array(z.string().uuid()) }),
    z.object({ refusal: z.string() }),
  ]),
  handler: async ({ body }) => {
    const supabase = await createServerSupabase();
    if (!supabase) throw new ApiError("not-configured");
    const sources = await loadPromptSources(supabase, body.sourceIds);
    return draftCounterNarrative(body.claimText, body.verdictSummary, sources);
  },
});

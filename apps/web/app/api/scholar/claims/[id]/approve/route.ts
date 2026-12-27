import { z } from "zod";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Second-scholar approval for high-sensitivity claims (R7.7). The author cannot approve their own claim. */
export const POST = route({
  auth: "scholar",
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ autoReply: z.boolean().default(false) }),
  response: z.object({ ok: z.literal(true) }),
  handler: async ({ params, body }) => {
    const supabase = await createServerSupabase();
    if (!supabase) throw new ApiError("not-configured");
    const { error } = await supabase.rpc("approve_claim", { p_claim: params.id, p_auto_reply: body.autoReply });
    if (error) throw new ApiError("conflict", "This claim is not awaiting your approval");
    return { ok: true as const };
  },
});

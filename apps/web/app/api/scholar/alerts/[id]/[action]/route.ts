import { z } from "zod";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** POST /api/scholar/alerts/:id/(claim|release|dismiss) */
export const POST = route({
  auth: "scholar",
  params: z.object({ id: z.string().uuid(), action: z.enum(["claim", "release", "dismiss"]) }),
  body: z.object({ reason: z.string().trim().min(5).max(500).optional() }),
  response: z.object({ ok: z.literal(true), claimedUntil: z.string().nullable() }),
  handler: async ({ params, body }) => {
    const supabase = await createServerSupabase();
    if (!supabase) throw new ApiError("not-configured");

    if (params.action === "claim") {
      const { data, error } = await supabase.rpc("claim_alert", { p_alert: params.id });
      if (error) throw new ApiError("conflict", "Another scholar is working on this alert, or it was already resolved");
      const row = z.object({ claimed_until: z.string().nullable() }).safeParse(data);
      return { ok: true as const, claimedUntil: row.success ? row.data.claimed_until : null };
    }
    if (params.action === "release") {
      const { error } = await supabase.rpc("release_alert", { p_alert: params.id });
      if (error) throw new ApiError("conflict", "The alert could not be released");
      return { ok: true as const, claimedUntil: null };
    }
    if (!body.reason) throw new ApiError("validation", "A reason is required to dismiss an alert");
    const { error } = await supabase.rpc("dismiss_alert", { p_alert: params.id, p_reason: body.reason });
    if (error) throw new ApiError("conflict", "The alert could not be dismissed");
    return { ok: true as const, claimedUntil: null };
  },
});

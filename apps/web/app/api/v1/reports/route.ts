import { z } from "zod";
import { ReportInput } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { ipRateLimit, requestIpHash } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** F16 community reporting. Reports are private: only scholars and the admin can read them. */
export const POST = route({
  body: ReportInput,
  response: z.object({ received: z.literal(true) }),
  status: 201,
  rateLimit: ipRateLimit({ bucket: "report", limit: 5, windowSeconds: 3600 }),
  handler: async ({ req, body }) => {
    const admin = createAdminSupabase();
    const ipHash = await requestIpHash(req);
    if (!admin || !ipHash) throw new ApiError("not-configured");
    const { error } = await admin.from("community_reports").insert({
      url: body.url ?? null,
      description: body.description,
      category: body.category,
      ip_hash: ipHash,
    });
    if (error) throw new ApiError("internal", "The report could not be saved");
    return { received: true as const };
  },
});

import { z } from "zod";
import { InquiryInput } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { ipRateLimit, requestIpHash } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** N05 "Commission NAQSHIO" inquiries. Readable only by the Super Admin (R4.4). */
export const POST = route({
  body: InquiryInput,
  response: z.object({ received: z.literal(true) }),
  status: 201,
  rateLimit: ipRateLimit({ bucket: "inquiry", limit: 3, windowSeconds: 3600 }),
  handler: async ({ req, body }) => {
    const admin = createAdminSupabase();
    const ipHash = await requestIpHash(req);
    if (!admin || !ipHash) throw new ApiError("not-configured");
    const { error } = await admin.from("project_inquiries").insert({
      name: body.name,
      email: body.email,
      organization: body.organization || null,
      budget_band: body.budgetBand,
      message: body.message,
      ip_hash: ipHash,
    });
    if (error) throw new ApiError("internal", "The inquiry could not be saved");
    return { received: true as const };
  },
});

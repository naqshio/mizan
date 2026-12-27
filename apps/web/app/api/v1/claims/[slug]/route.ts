import { z } from "zod";
import { PublicClaim, Slug } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { toPublicClaim } from "@/lib/claims/dto";
import { getPublishedClaim } from "@/lib/claims/repo";
import { ipRateLimit } from "@/lib/rate-limit";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const GET = route({
  params: z.object({ slug: Slug }),
  response: PublicClaim,
  rateLimit: ipRateLimit({ bucket: "claims-get", limit: 240, windowSeconds: 60 }),
  headers: { "access-control-allow-origin": "*", "cache-control": "public, s-maxage=300, stale-while-revalidate=3600" },
  handler: async ({ params }) => {
    const supabase = createAnonSupabase();
    if (!supabase) throw new ApiError("not-configured");
    const claim = await getPublishedClaim(supabase, params.slug);
    if (!claim) throw new ApiError("not-found", "No published claim with this slug");
    return toPublicClaim(claim);
  },
});

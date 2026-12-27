import { z } from "zod";
import { ClaimListResponse, Language } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { listPublishedClaims } from "@/lib/claims/list";
import { ipRateLimit } from "@/lib/rate-limit";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const PUBLIC_HEADERS = { "access-control-allow-origin": "*", "cache-control": "public, s-maxage=60, stale-while-revalidate=300" };

export const GET = route({
  query: z.object({
    q: z.string().max(120).optional(),
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    lang: Language.default("en"),
    misconceptions: z.enum(["true", "false"]).optional(),
    category: z.string().regex(/^[a-z0-9-]{2,60}$/).optional(),
  }),
  response: ClaimListResponse,
  rateLimit: ipRateLimit({ bucket: "claims-list", limit: 120, windowSeconds: 60 }),
  headers: PUBLIC_HEADERS,
  handler: async ({ query }) => {
    const supabase = createAnonSupabase();
    if (!supabase) throw new ApiError("not-configured");
    return listPublishedClaims(supabase, {
      q: query.q,
      cursor: query.cursor,
      limit: query.limit,
      lang: query.lang,
      misconceptionsOnly: query.misconceptions === "true",
      categorySlug: query.category,
    });
  },
});

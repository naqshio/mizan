import { PublishClaimInput } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { PublishResult, publishValidatedClaim } from "@/lib/scholar/publish";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Publish a verified claim and close its alert in one transaction (R7.4). The embedding is
 * computed here (DB cache first) so the scanner and verifier can match the new claim immediately.
 */
export const POST = route({
  auth: "scholar",
  body: PublishClaimInput,
  maxBodyBytes: 256 * 1024,
  response: PublishResult,
  status: 201,
  handler: async ({ body }) => {
    const supabase = await createServerSupabase();
    if (!supabase) throw new ApiError("not-configured");
    return publishValidatedClaim(supabase, body);
  },
});

import { VerifyRequest, VerifyResponse } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { ipRateLimit } from "@/lib/rate-limit";
import { verifyText } from "@/lib/verify/service";

export const dynamic = "force-dynamic";

export const POST = route({
  body: VerifyRequest,
  response: VerifyResponse,
  rateLimit: ipRateLimit({ bucket: "verify", limit: 30, windowSeconds: 60 }),
  handler: async ({ req, body }) => {
    if (!body.text) throw new ApiError("validation", "Paste the text of the post to verify it");
    return verifyText(req, { text: body.text, sourceUrl: null, lang: body.lang });
  },
});

import { VerifyRequest, VerifyResponse } from "@mizan/shared";
import { route } from "@/lib/api/route";
import { ipRateLimit } from "@/lib/rate-limit";
import { resolveSocialText } from "@/lib/verify/resolve-url";
import { verifyText } from "@/lib/verify/service";

export const dynamic = "force-dynamic";

export const POST = route({
  body: VerifyRequest,
  response: VerifyResponse,
  rateLimit: ipRateLimit({ bucket: "verify", limit: 30, windowSeconds: 60 }),
  handler: async ({ req, body }) => {
    if (body.url) {
      const resolved = await resolveSocialText(body.url);
      return verifyText(req, { text: resolved.text, sourceUrl: resolved.canonical, lang: body.lang });
    }
    return verifyText(req, { text: body.text ?? "", sourceUrl: null, lang: body.lang });
  },
});

import { z } from "zod";
import { PublishClaimInput, fingerprint } from "@mizan/shared";
import { AiPausedError } from "@/lib/ai";
import { getEmbedding } from "@/lib/ai/cache";
import { toVectorLiteral } from "@/lib/ai/cache-core";
import { ApiError } from "@/lib/api/problem";
import { route } from "@/lib/api/route";
import { buildPublishPayload, publishErrorProblem } from "@/lib/scholar/publish-payload";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const PublishResult = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  status: z.enum(["published", "in_review"]),
});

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

    const claimFp = await fingerprint(body.claimText);
    const quoteFps = await Promise.all(body.quotes.map((q) => fingerprint(q.quoteText)));

    let embedding;
    try {
      embedding = await getEmbedding(body.claimText);
    } catch (error) {
      if (error instanceof AiPausedError) {
        throw new ApiError("ai-paused", "Embeddings are unavailable right now, so the claim cannot be indexed. Try again later.");
      }
      throw error;
    }

    const { data, error } = await supabase.rpc("publish_claim", {
      p_alert: body.alertId,
      p: buildPublishPayload(body, claimFp, quoteFps),
      p_embedding: toVectorLiteral(embedding.vector),
      p_model: embedding.model,
    });
    if (error) {
      const mapped = publishErrorProblem(error.code);
      if (mapped.problem === "internal") console.error("[publish] rpc failed", error.code, error.message);
      throw new ApiError(mapped.problem, mapped.problem === "validation" ? `${mapped.detail}: ${error.message}` : mapped.detail);
    }
    return PublishResult.parse(data);
  },
});

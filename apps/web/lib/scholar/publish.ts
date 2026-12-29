import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { fingerprint, type PublishClaimInput } from "@mizan/shared";
import { AiPausedError } from "@/lib/ai";
import { getEmbedding } from "@/lib/ai/cache";
import { toVectorLiteral } from "@/lib/ai/cache-core";
import { ApiError } from "@/lib/api/problem";
import { announcePages } from "@/lib/seo/indexnow";
import { buildPublishPayload, publishErrorProblem } from "./publish-payload";

export const PublishResult = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  status: z.enum(["published", "in_review"]),
});
export type PublishResult = z.infer<typeof PublishResult>;

/**
 * Publishes one validated claim (R7.4): embedding from the DB-first cache, then the atomic
 * publish_claim RPC as the signed-in scholar. Throws ApiError with a user-facing message.
 */
export async function publishValidatedClaim(supabase: SupabaseClient, body: PublishClaimInput): Promise<PublishResult> {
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
  const result = PublishResult.parse(data);
  // Notify search engines once the verdict is public (high-sensitivity claims wait for approval).
  if (result.status === "published") announcePages([`/claims/${result.slug}`, "/misconceptions"]);
  return result;
}

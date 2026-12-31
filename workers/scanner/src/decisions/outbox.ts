import { sha256Hex, type Platform } from "@mizan/shared";
import type { RpcClient } from "./escalation";

export const TEMPLATE_VERSION = 1;

export interface OutboxKeyInput {
  platform: Platform;
  externalId: string;
  claimId: string;
  /** verified_claims.content_hash at classification time: the verdict's version. */
  claimContentHash: string;
  templateVersion?: number;
}

/** One response per item and verdict version: re-running a scan can never queue a second one. */
export function idempotencyKey(i: OutboxKeyInput): Promise<string> {
  return sha256Hex([i.platform, i.externalId, i.claimId, i.claimContentHash, String(i.templateVersion ?? TEMPLATE_VERSION)].join("|"));
}

/**
 * Key actually stored. Shadow rows get their own key, so turning shadow mode off later can still
 * queue a live response for an item that was only shadowed before.
 */
export async function outboxKey(i: EnqueueInput): Promise<string> {
  const key = await idempotencyKey(i);
  return i.shadow ? sha256Hex(`${key}|shadow`) : key;
}

export interface EnqueueInput extends OutboxKeyInput {
  eventId: string;
  classificationId: string | null;
  replyText: string;
  /** Shadow mode: record the response that would be sent, with status 'shadow'. It is never claimable. */
  shadow?: boolean;
  /** Platform-specific id the adapter replies to; the sender has no other way to find it. */
  replyTarget?: string | null;
  /** When the post was written, for the 72-hour check at send time. */
  postCreatedAt?: Date | null;
}

export type EnqueueResult =
  | { status: "queued"; id: string }
  | { status: "duplicate" }
  /** The verdict changed, was withdrawn, or is not cleared for auto-reply since classification. */
  | { status: "refused"; reason: string };

/**
 * Queues an approved response. The database refuses when the verdict is no longer published and
 * cleared for auto-reply, or its content_hash differs from the version this item was classified
 * against; a repeated idempotency key returns "duplicate".
 */
export async function enqueueApprovedResponse(db: RpcClient, i: EnqueueInput): Promise<EnqueueResult> {
  const { data, error } = await db.rpc("enqueue_response", {
    p_key: await outboxKey(i),
    p_item: i.eventId,
    p_classification: i.classificationId,
    p_claim: i.claimId,
    p_expected_hash: i.claimContentHash,
    p_platform: i.platform,
    p_text: i.replyText,
    p_template_version: i.templateVersion ?? TEMPLATE_VERSION,
    p_shadow: i.shadow ?? false,
    p_reply_target: i.replyTarget ?? null,
    p_post_created_at: i.postCreatedAt ? i.postCreatedAt.toISOString() : null,
  });
  if (error) {
    if (error.code === "P0001") return { status: "refused", reason: error.message };
    throw new Error(`enqueue_response failed: ${error.message}`);
  }
  return typeof data === "string" && data.length > 0 ? { status: "queued", id: data } : { status: "duplicate" };
}

import { z } from "zod";
import type { Platform } from "@mizan/shared";
import type { Db } from "../db";
import { scheduleNextCheck } from "./source-pool";

export interface PoolEntry {
  platform: Platform;
  externalContentId: string;
  contentType: "video" | "post" | "thread" | "reel";
  topicCategoryId: string | null;
}

/**
 * Adds content to the pool. Existing rows keep their schedule. Stores identifiers only, never text.
 * Returns the ids that were new, so a caller can tell fresh content from content already in the pool.
 */
export async function registerSources(db: Db, entries: readonly PoolEntry[]): Promise<string[]> {
  if (entries.length === 0) return [];
  const { data, error } = await db
    .from("discovery_sources")
    .upsert(
      entries.map((e) => ({ platform: e.platform, external_content_id: e.externalContentId, content_type: e.contentType, topic_category: e.topicCategoryId })),
      { onConflict: "platform,external_content_id", ignoreDuplicates: true },
    )
    .select("external_content_id");
  if (error) throw new Error(`could not register sources: ${error.message}`);
  return z.array(z.object({ external_content_id: z.string() })).parse(data ?? []).map((r) => r.external_content_id);
}

const DueRow = z.object({
  id: z.string().uuid(),
  platform: z.string(),
  external_content_id: z.string(),
  content_type: z.string(),
  first_seen_at: z.string(),
  check_count: z.number(),
  page_tokens: z.record(z.string(), z.string()).catch({}),
});
export type DueSource = z.infer<typeof DueRow>;

export async function dueSources(db: Db, platform: Platform, now: Date, limit: number, categoryId?: string): Promise<DueSource[]> {
  let query = db
    .from("discovery_sources")
    .select("id, platform, external_content_id, content_type, first_seen_at, check_count, page_tokens")
    .eq("platform", platform)
    .lte("next_check_at", now.toISOString())
    .gt("expires_at", now.toISOString());
  if (categoryId) query = query.eq("topic_category", categoryId);
  const { data, error } = await query.order("next_check_at").limit(limit);
  if (error) throw new Error(`could not load due sources: ${error.message}`);
  return z.array(DueRow).parse(data);
}

/** Marks a pooled item as checked and sets its next check (or lets it expire). */
export async function recordSourceCheck(
  db: Db,
  source: Pick<DueSource, "id" | "first_seen_at" | "check_count">,
  now: Date,
  pageTokens?: Record<string, string>,
): Promise<void> {
  const schedule = scheduleNextCheck(new Date(source.first_seen_at), now, source.check_count + 1);
  const { error } = await db
    .from("discovery_sources")
    .update({
      last_checked_at: now.toISOString(),
      check_count: source.check_count + 1,
      next_check_at: schedule.nextCheckAt.toISOString(),
      ...(pageTokens ? { page_tokens: pageTokens } : {}),
      ...(schedule.expired ? { expires_at: now.toISOString() } : {}),
    })
    .eq("id", source.id);
  if (error) throw new Error(`could not record source check: ${error.message}`);
}

/** Records a check for content identified by its platform id (used for content found by search this run). */
export async function recordSourceCheckById(db: Db, platform: Platform, externalContentId: string, now: Date, pageTokens: Record<string, string>): Promise<void> {
  const { data, error } = await db
    .from("discovery_sources")
    .select("id, first_seen_at, check_count")
    .eq("platform", platform)
    .eq("external_content_id", externalContentId)
    .maybeSingle();
  if (error) throw new Error(`could not load source: ${error.message}`);
  const row = z.object({ id: z.string().uuid(), first_seen_at: z.string(), check_count: z.number() }).safeParse(data);
  if (row.success) await recordSourceCheck(db, row.data, now, pageTokens);
}

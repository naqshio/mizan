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

/** Adds content to the pool. Existing rows keep their schedule. Stores identifiers only, never text. */
export async function registerSources(db: Db, entries: readonly PoolEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const { error } = await db.from("discovery_sources").upsert(
    entries.map((e) => ({ platform: e.platform, external_content_id: e.externalContentId, content_type: e.contentType, topic_category: e.topicCategoryId })),
    { onConflict: "platform,external_content_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(`could not register sources: ${error.message}`);
}

const DueRow = z.object({
  id: z.string().uuid(),
  platform: z.string(),
  external_content_id: z.string(),
  content_type: z.string(),
  first_seen_at: z.string(),
  check_count: z.number(),
});
export type DueSource = z.infer<typeof DueRow>;

export async function dueSources(db: Db, platform: Platform, now: Date, limit: number): Promise<DueSource[]> {
  const { data, error } = await db
    .from("discovery_sources")
    .select("id, platform, external_content_id, content_type, first_seen_at, check_count")
    .eq("platform", platform)
    .lte("next_check_at", now.toISOString())
    .gt("expires_at", now.toISOString())
    .order("next_check_at")
    .limit(limit);
  if (error) throw new Error(`could not load due sources: ${error.message}`);
  return z.array(DueRow).parse(data);
}

/** Marks a pooled item as checked and sets its next check (or lets it expire). */
export async function recordSourceCheck(db: Db, source: DueSource, now: Date): Promise<void> {
  const schedule = scheduleNextCheck(new Date(source.first_seen_at), now, source.check_count + 1);
  const { error } = await db
    .from("discovery_sources")
    .update({
      last_checked_at: now.toISOString(),
      check_count: source.check_count + 1,
      next_check_at: schedule.nextCheckAt.toISOString(),
      ...(schedule.expired ? { expires_at: now.toISOString() } : {}),
    })
    .eq("id", source.id);
  if (error) throw new Error(`could not record source check: ${error.message}`);
}

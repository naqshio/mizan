import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { Platform, type ContentKind } from "@mizan/shared";
import type { Config } from "./config";
import type { ScanTarget } from "./adapters/types";

export type Db = SupabaseClient;

export function createDb(config: Config): Db {
  return createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface PlatformStats {
  scanned: number;
  inserted: number;
  replied: number;
  alerted: number;
  skipped: number;
  errors: number;
  blocked: string | null;
}

export const emptyStats = (): PlatformStats => ({ scanned: 0, inserted: 0, replied: 0, alerted: 0, skipped: 0, errors: 0, blocked: null });

export async function startRun(db: Db, dryRun: boolean, gitSha: string | undefined): Promise<string> {
  const { data, error } = await db.from("worker_runs").insert({ dry_run: dryRun, git_sha: gitSha ?? null }).select("id").single();
  if (error) throw new Error(`could not start run: ${error.message}`);
  return z.object({ id: z.string().uuid() }).parse(data).id;
}

export async function finishRun(
  db: Db,
  runId: string,
  status: "success" | "partial" | "failed",
  stats: Record<string, PlatformStats>,
  errors: { platform: string; message: string }[],
): Promise<void> {
  const { error } = await db
    .from("worker_runs")
    .update({ finished_at: new Date().toISOString(), status, stats, errors: errors.slice(0, 50) })
    .eq("id", runId);
  if (error) throw new Error(`could not finish run: ${error.message}`);
}

const TargetRow = z.object({
  id: z.string().uuid(),
  platform: Platform,
  query: z.string(),
  is_hashtag: z.boolean(),
  category_id: z.string().uuid(),
  max_items_per_run: z.number(),
});

export async function loadTargets(db: Db): Promise<ScanTarget[]> {
  const { data, error } = await db.from("scan_targets").select("id, platform, query, is_hashtag, category_id, max_items_per_run").eq("is_active", true);
  if (error) throw new Error(`could not load targets: ${error.message}`);
  return z
    .array(TargetRow)
    .parse(data)
    .map((t) => ({ id: t.id, platform: t.platform, query: t.query, isHashtag: t.is_hashtag, categoryId: t.category_id, maxItems: t.max_items_per_run }));
}

export interface PlatformLimit {
  repliesPerHour: number;
  paused: boolean;
}

export async function loadLimits(db: Db): Promise<Map<string, PlatformLimit>> {
  const { data, error } = await db.from("platform_limits").select("platform, replies_per_hour, paused");
  if (error) throw new Error(`could not load limits: ${error.message}`);
  const rows = z.array(z.object({ platform: z.string(), replies_per_hour: z.number(), paused: z.boolean() })).parse(data);
  return new Map(rows.map((r) => [r.platform, { repliesPerHour: r.replies_per_hour, paused: r.paused }]));
}

export interface EventInsert {
  platform: Platform;
  kind: ContentKind;
  external_id: string;
  url: string;
  author_hash: string;
  excerpt: string;
  lang: string | null;
  region_code: string | null;
  fingerprint: string;
  target_id: string;
  category_id: string;
  matched_claim_id: string | null;
  match_method: "exact" | "semantic" | null;
  match_score: number | null;
  outcome: "replied" | "alerted" | "known_pending" | "skipped" | "dry_run";
}

/** Idempotent insert (unique platform + external_id). Returns null when the item was already scanned. */
export async function insertEvent(db: Db, row: EventInsert): Promise<string | null> {
  const { data, error } = await db
    .from("scanned_events")
    .upsert(row, { onConflict: "platform,external_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(`event insert failed: ${error.message}`);
  const rows = z.array(z.object({ id: z.string().uuid() })).parse(data ?? []);
  return rows[0]?.id ?? null;
}

export async function updateEventOutcome(db: Db, id: string, outcome: EventInsert["outcome"]): Promise<void> {
  await db.from("scanned_events").update({ outcome }).eq("id", id);
}

export async function purgeOldExcerpts(db: Db): Promise<number> {
  const { data, error } = await db.rpc("purge_old_excerpts");
  if (error) throw new Error(`purge failed: ${error.message}`);
  return z.coerce.number().catch(0).parse(data);
}

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { Platform, type ContentKind } from "@mizan/shared";
import type { Config } from "./config";
import type { ScheduledTarget } from "./adapters/types";
import type { LoadedPattern } from "./classification/lexical-filter";
import { normalizeText } from "./classification/normalize";
import { DECISIONS, QUERY_FAMILIES, SAFETY_CATEGORIES, SCAN_LANGUAGES, STANCES, type Decision, type SafetyCategory, type Stance } from "./classification/types";
import type { GateClaim } from "./decisions/eligibility";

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
  /** Responses queued for sending, or recorded as shadow rows in shadow mode. */
  queued: number;
  errors: number;
  blocked: string | null;
}

export const emptyStats = (): PlatformStats => ({ scanned: 0, inserted: 0, replied: 0, alerted: 0, skipped: 0, queued: 0, errors: 0, blocked: null });

export async function startRun(db: Db, dryRun: boolean, gitSha: string | undefined, shadowMode = false): Promise<string> {
  const { data, error } = await db.from("worker_runs").insert({ dry_run: dryRun, shadow_mode: shadowMode, git_sha: gitSha ?? null }).select("id").single();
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
  query_family: z.enum(QUERY_FAMILIES),
  language: z.enum(SCAN_LANGUAGES),
  priority: z.number().int(),
  last_run_at: z.string().nullable(),
  next_run_at: z.string(),
  max_pages: z.number().int(),
});

export async function loadTargets(db: Db): Promise<ScheduledTarget[]> {
  const { data, error } = await db
    .from("scan_targets")
    .select("id, platform, query, is_hashtag, category_id, max_items_per_run, query_family, language, priority, last_run_at, next_run_at, max_pages")
    .eq("is_active", true);
  if (error) throw new Error(`could not load targets: ${error.message}`);
  return z
    .array(TargetRow)
    .parse(data)
    .map((t) => ({
      id: t.id,
      platform: t.platform,
      query: t.query,
      isHashtag: t.is_hashtag,
      categoryId: t.category_id,
      maxItems: t.max_items_per_run,
      family: t.query_family,
      language: t.language,
      priority: t.priority,
      lastRunAt: t.last_run_at ? new Date(t.last_run_at) : null,
      nextRunAt: new Date(t.next_run_at),
      maxPages: t.max_pages,
    }));
}

const PatternRow = z.object({
  claim_id: z.string().uuid(),
  pattern_type: z.enum(["phrase", "keywords", "verse_ref"]),
  pattern_text: z.string(),
  language: z.string(),
});

/** Active scholar-reviewed patterns, normalized once per run. */
export async function loadActivePatterns(db: Db): Promise<LoadedPattern[]> {
  const { data, error } = await db.from("claim_patterns").select("claim_id, pattern_type, pattern_text, language").eq("is_active", true);
  if (error) throw new Error(`could not load claim patterns: ${error.message}`);
  return z
    .array(PatternRow)
    .parse(data)
    .map((r) => ({ claimId: r.claim_id, type: r.pattern_type, normalized: r.pattern_type === "verse_ref" ? r.pattern_text.trim() : normalizeText(r.pattern_text), language: r.language }));
}

const GateRow = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  status: z.string(),
  claim_class: z.enum(["muttafiqa", "ikhtilafi"]),
  high_sensitivity: z.boolean(),
  auto_reply_enabled: z.boolean(),
  content_hash: z.string().nullable(),
});

export interface GateClaimInfo extends GateClaim {
  claimId: string;
  slug: string;
  contentHash: string | null;
}

export async function loadGateClaim(db: Db, claimId: string): Promise<GateClaimInfo | null> {
  const { data, error } = await db
    .from("verified_claims")
    .select("id, slug, status, claim_class, high_sensitivity, auto_reply_enabled, content_hash")
    .eq("id", claimId)
    .maybeSingle();
  if (error) throw new Error(`could not load claim: ${error.message}`);
  const row = GateRow.safeParse(data);
  if (!row.success) return null;
  const r = row.data;
  return {
    claimId: r.id,
    slug: r.slug,
    contentHash: r.content_hash,
    published: r.status === "published",
    autoReplyEnabled: r.auto_reply_enabled,
    claimClass: r.claim_class,
    highSensitivity: r.high_sensitivity,
  };
}

export interface ClassificationInsert {
  scanned_item_id: string;
  stance: Stance;
  safety_category: SafetyCategory;
  extracted_claim: string | null;
  matched_claim_id: string | null;
  evidence_span: string | null;
  context_complete: boolean;
  classifier_version: string;
  decision: Decision;
  decision_reason: string;
}

/** Idempotent per (item, classifier version). Returns the row id. */
export async function saveClassification(db: Db, row: ClassificationInsert): Promise<string> {
  z.enum(STANCES).parse(row.stance);
  z.enum(SAFETY_CATEGORIES).parse(row.safety_category);
  z.enum(DECISIONS).parse(row.decision);
  const { data, error } = await db
    .from("classification_results")
    .upsert(row, { onConflict: "scanned_item_id,classifier_version" })
    .select("id")
    .single();
  if (error) throw new Error(`could not save classification: ${error.message}`);
  return z.object({ id: z.string().uuid() }).parse(data).id;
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
  match_method: "exact" | "semantic" | "pattern" | null;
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

export async function deleteEvent(db: Db, id: string): Promise<void> {
  const { error } = await db.from("scanned_events").delete().eq("id", id);
  if (error) throw new Error(`could not delete event: ${error.message}`);
}

/** Removes pooled content past its lifetime. The pool holds identifiers only. */
export async function purgeExpiredSources(db: Db): Promise<number> {
  const { data, error } = await db.rpc("purge_expired_sources");
  if (error) throw new Error(`source purge failed: ${error.message}`);
  return z.coerce.number().catch(0).parse(data);
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { Platform, type DashboardWindow } from "@mizan/shared";

const WINDOW_MS: Record<DashboardWindow, number | null> = {
  "1h": 3_600_000,
  "24h": 86_400_000,
  "7d": 7 * 86_400_000,
  "30d": 30 * 86_400_000,
  all: null,
};

export function windowStart(window: DashboardWindow, now = Date.now()): string | null {
  const ms = WINDOW_MS[window];
  return ms === null ? null : new Date(now - ms).toISOString();
}

export const ReplyRow = z.object({
  id: z.string().uuid(),
  platform: Platform,
  reply_text: z.string(),
  reply_url: z.string().nullable(),
  posted_at: z.string().nullable(),
  event: z.object({ url: z.string() }).nullable(),
  claim: z.object({ slug: z.string(), claim_text: z.string(), author_id: z.string().uuid() }).nullable(),
});
export type ReplyRow = z.infer<typeof ReplyRow>;

export async function recentReplies(s: SupabaseClient, window: DashboardWindow, opts: { authorId?: string; limit?: number } = {}): Promise<ReplyRow[]> {
  let q = s
    .from("auto_replies")
    .select("id, platform, reply_text, reply_url, posted_at, event:scanned_events(url), claim:verified_claims!inner(slug, claim_text, author_id)")
    .eq("status", "posted")
    .order("posted_at", { ascending: false })
    .limit(opts.limit ?? 20);
  const from = windowStart(window);
  if (from) q = q.gte("posted_at", from);
  if (opts.authorId) q = q.eq("claim.author_id", opts.authorId);
  const { data } = await q;
  return z.array(ReplyRow).catch([]).parse(data);
}

export const ContributionRow = z.object({
  slug: z.string(),
  claim_text: z.string(),
  status: z.string(),
  published_at: z.string().nullable(),
  replies: z.array(z.object({ count: z.number() })),
});

export async function myContributions(s: SupabaseClient, userId: string, window: DashboardWindow) {
  let q = s
    .from("verified_claims")
    .select("slug, claim_text, status, published_at, replies:auto_replies(count)")
    .eq("author_id", userId)
    .in("status", ["published", "in_review"])
    .order("published_at", { ascending: false, nullsFirst: true })
    .limit(20);
  const from = windowStart(window);
  if (from) q = q.or(`published_at.gte."${from}",status.eq.in_review`);
  const { data } = await q;
  return z.array(ContributionRow).catch([]).parse(data);
}

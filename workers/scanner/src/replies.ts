import { z } from "zod";
import type { Platform } from "@mizan/shared";
import { PlatformBlockedError, type RawItem } from "./adapters/types";
import type { Config } from "./config";
import type { Db, PlatformLimit } from "./db";
import type { Replier } from "./processor";

/** Per-platform character limits for reply text. */
export const REPLY_LIMITS: Record<Platform, number> = {
  x: 280,
  bluesky: 300,
  tiktok: 150,
  instagram: 2200,
  youtube: 1500,
  reddit: 2000,
};

/** Links count as 23 characters on X regardless of length. */
const URL_WEIGHT: Partial<Record<Platform, number>> = { x: 23 };

export interface ReplySource {
  summary: string;
  reference: string | null;
  pageUrl: string;
}

function graphemes(s: string): string[] {
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)].map((g) => g.segment);
}

/**
 * Deterministic reply built only from scholar-approved fields (R5.6): no AI text is ever posted.
 * The summary is shortened on a word boundary so that source and link always fit.
 */
export function buildReplyText(platform: Platform, src: ReplySource): string {
  const limit = REPLY_LIMITS[platform];
  const tail = `${src.reference ? `\nSource: ${src.reference}` : ""}\nContext and sources: ${src.pageUrl}\n· MIZAN, scholar-verified`;
  const tailLength = graphemes(tail).length - src.pageUrl.length + (URL_WEIGHT[platform] ?? src.pageUrl.length);
  const room = Math.max(20, limit - tailLength);
  const chars = graphemes(src.summary.trim());
  let summary = src.summary.trim();
  if (chars.length > room) {
    const cut = chars.slice(0, room - 1).join("");
    const lastSpace = cut.lastIndexOf(" ");
    summary = `${(lastSpace > room * 0.5 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
  }
  return `${summary}${tail}`;
}

export interface GuardState {
  paused: boolean;
  repliesLastHour: number;
  repliesPerHour: number;
  authorRepliedLast24h: boolean;
  itemCreatedAt: Date | null;
  now: Date;
}

export type GuardResult = { ok: true } | { ok: false; reason: string };

const MAX_ITEM_AGE_MS = 72 * 3_600_000;

/** Safety limits checked before every reply (R5.7). */
export function checkGuards(s: GuardState): GuardResult {
  if (s.paused) return { ok: false, reason: "platform paused" };
  if (s.repliesLastHour >= s.repliesPerHour) return { ok: false, reason: "hourly reply cap reached" };
  if (s.authorRepliedLast24h) return { ok: false, reason: "already replied to this author in the last 24 hours" };
  if (s.itemCreatedAt && s.now.getTime() - s.itemCreatedAt.getTime() > MAX_ITEM_AGE_MS) return { ok: false, reason: "post older than 72 hours" };
  return { ok: true };
}

const ClaimReplyRow = z.object({
  slug: z.string(),
  verdict_summary: z.record(z.string(), z.string()),
  citations: z.array(z.object({ position: z.number(), source: z.object({ reference: z.string() }).nullable() })),
  translations: z.array(z.object({ lang: z.string(), summary: z.string(), machine_translated: z.boolean() })),
});

async function loadReplySource(db: Db, claimId: string, lang: string | null, siteUrl: string): Promise<ReplySource | null> {
  const { data } = await db
    .from("verified_claims")
    .select("slug, verdict_summary, citations:claim_citations(position, source:primary_sources(reference)), translations:claim_translations(lang, summary, machine_translated)")
    .eq("id", claimId)
    .eq("status", "published")
    .eq("auto_reply_enabled", true)
    .maybeSingle();
  const row = ClaimReplyRow.safeParse(data);
  if (!row.success) return null;
  // Only scholar-reviewed translations are posted publicly; otherwise the English original is used.
  const reviewed = row.data.translations.find((t) => t.lang === lang && !t.machine_translated);
  const summary = reviewed?.summary ?? row.data.verdict_summary.en;
  if (!summary) return null;
  const first = [...row.data.citations].sort((a, b) => a.position - b.position)[0];
  return { summary, reference: first?.source?.reference ?? null, pageUrl: `${siteUrl}/claims/${row.data.slug}` };
}

async function guardState(db: Db, item: RawItem, authorHash: string, limit: PlatformLimit | undefined): Promise<GuardState> {
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();
  const [{ count: hourly }, { count: byAuthor }] = await Promise.all([
    db.from("auto_replies").select("id", { count: "exact", head: true }).eq("platform", item.platform).eq("status", "posted").gte("posted_at", hourAgo),
    db
      .from("auto_replies")
      .select("id, event:scanned_events!inner(author_hash)", { count: "exact", head: true })
      .eq("event.author_hash", authorHash)
      .in("status", ["posted", "queued"])
      .gte("created_at", dayAgo),
  ]);
  return {
    paused: limit?.paused ?? true,
    repliesLastHour: hourly ?? 0,
    repliesPerHour: limit?.repliesPerHour ?? 0,
    authorRepliedLast24h: (byAuthor ?? 0) > 0,
    itemCreatedAt: item.createdAt,
    now: new Date(),
  };
}

export function createReplier(config: Config, db: Db, limits: () => Promise<Map<string, PlatformLimit>>): Replier {
  return {
    async handle({ adapter, item, eventId, decision, authorHash, ctx }) {
      const source = await loadReplySource(db, decision.claimId, item.lang, config.MIZAN_SITE_URL);
      if (!source) return "skipped";
      const guard = checkGuards(await guardState(db, item, authorHash, (await limits()).get(item.platform)));
      if (!guard.ok) {
        ctx.log.info("reply skipped", { reason: guard.reason, externalId: item.externalId });
        return "skipped";
      }
      const text = buildReplyText(item.platform, source);
      const cardUrl = `${config.MIZAN_SITE_URL}/api/og/card/${decision.slug}`;
      const base = { event_id: eventId, claim_id: decision.claimId, platform: item.platform, reply_text: text, card_url: cardUrl };

      if (ctx.dryRun) {
        await db.from("auto_replies").insert({ ...base, status: "dry_run" });
        ctx.log.info("dry run: reply not posted", { externalId: item.externalId, chars: text.length });
        return "dry_run";
      }
      try {
        const { url } = await adapter.reply(item, text, ctx);
        const { error } = await db.from("auto_replies").insert({ ...base, status: "posted", reply_url: url, posted_at: new Date().toISOString() });
        if (error) ctx.log.error("reply posted but not recorded", { url, error: error.message });
        return "replied";
      } catch (error) {
        await db.from("auto_replies").insert({ ...base, status: "failed", error: error instanceof Error ? error.message.slice(0, 500) : "unknown" });
        if (error instanceof PlatformBlockedError) throw error;
        ctx.log.warn("reply failed", { externalId: item.externalId, error: error instanceof Error ? error.message : String(error) });
        return "skipped";
      }
    },
  };
}

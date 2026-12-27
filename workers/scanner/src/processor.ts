import { excerpt, fingerprint, normalizeForDisplay, sha256Hex } from "@mizan/shared";
import type { MatchDeps } from "@mizan/shared";
import type { PlatformAdapter, RawItem, RunContext, ScanTarget } from "./adapters/types";
import type { Config } from "./config";
import { insertEvent, updateEventOutcome, type Db, type PlatformStats } from "./db";
import { decide, type Decision } from "./engine";
import { loadReplyInfo, matchItem } from "./matching";
import type { ItemProcessor } from "./run";

/** Posts (or dry-runs) a reply for a decided item. Implemented with guards and templates in replies.ts. */
export interface Replier {
  handle(args: {
    adapter: PlatformAdapter;
    item: RawItem;
    eventId: string;
    decision: Extract<Decision, { action: "reply" }>;
    authorHash: string;
    ctx: RunContext;
  }): Promise<"replied" | "dry_run" | "skipped">;
}

export async function authorHash(salt: string, platform: string, authorId: string): Promise<string> {
  return sha256Hex(`${salt}|${platform}|${authorId}`);
}

export function isOwnItem(item: RawItem, selfHandles: readonly string[]): boolean {
  const handle = item.authorHandle?.replace(/^@/, "").toLowerCase();
  return handle !== undefined && selfHandles.includes(handle);
}

export function createProcessor(config: Config, db: Db, matchDeps: MatchDeps, replier: Replier): ItemProcessor {
  return {
    async process(adapter: PlatformAdapter, target: ScanTarget, ctx: RunContext, stats: PlatformStats) {
      for await (const item of adapter.search(target, ctx)) {
        if (Date.now() > ctx.deadline || ctx.signal.aborted) break;
        stats.scanned += 1;
        if (isOwnItem(item, config.SELF_HANDLES)) continue;

        const text = normalizeForDisplay(item.text);
        if (text.length < 12) continue;
        const fp = await fingerprint(text);
        const hash = await authorHash(config.AUTHOR_HASH_SALT, item.platform, item.authorId);

        const outcome = await matchItem(matchDeps, text, fp);
        const claim = outcome.best ? await loadReplyInfo(db, outcome.best.claimId) : null;
        const decision = decide(outcome, claim);

        const eventId = await insertEvent(db, {
          platform: item.platform,
          kind: item.kind,
          external_id: item.externalId,
          url: item.url,
          author_hash: hash,
          excerpt: excerpt(text, 500),
          lang: item.lang,
          region_code: item.regionCode,
          fingerprint: fp,
          target_id: target.id,
          category_id: target.categoryId,
          matched_claim_id: decision.action === "alert" ? null : decision.claimId,
          match_method: decision.action === "alert" ? null : decision.method,
          match_score: decision.action === "alert" ? null : decision.score,
          outcome: decision.action === "reply" ? "skipped" : decision.action === "known_pending" ? "known_pending" : "alerted",
        });
        if (!eventId) continue; // already scanned in an earlier run (idempotent)
        stats.inserted += 1;

        if (decision.action === "alert") {
          const { error } = await db.rpc("upsert_scholar_alert", {
            p_fingerprint: fp,
            p_sample: text,
            p_sample_url: item.url,
            p_platform: item.platform,
            p_origin: "scanner",
            p_event: eventId,
            p_category: target.categoryId,
            p_best: decision.bestClaimId,
            p_score: decision.score,
          });
          if (error) throw new Error(`alert upsert failed: ${error.message}`);
          stats.alerted += 1;
        } else if (decision.action === "reply") {
          const result = await replier.handle({ adapter, item, eventId, decision, authorHash: hash, ctx });
          if (result === "skipped") stats.skipped += 1;
          else {
            stats.replied += result === "replied" ? 1 : 0;
            await updateEventOutcome(db, eventId, result);
          }
        }
      }
    },
  };
}

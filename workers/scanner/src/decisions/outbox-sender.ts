import type { ContentKind, Platform } from "@mizan/shared";
import { PlatformBlockedError, type PlatformAdapter, type RawItem, type RunContext } from "../adapters/types";
import { checkGuards, type GuardState } from "../replies";

/** One queued response with what the platform needs to answer the original post. */
export interface OutboxJob {
  id: string;
  platform: Platform;
  replyText: string;
  claimId: string;
  claimSlug: string | null;
  attempts: number;
  replyTarget: string | null;
  postCreatedAt: Date | null;
  eventId: string;
  kind: ContentKind;
  url: string;
  externalId: string;
  lang: string | null;
  authorHash: string;
}

export type JobUpdate =
  | { status: "sent" }
  | { status: "skipped" | "skipped_stale" | "failed"; error: string; attempts?: number }
  /** Back in line: a guard or a platform block asked us to wait. `attempts` only changes on real failures. */
  | { status: "queued"; error: string; sendAfter: Date; attempts?: number };

export interface ReplyRecord {
  status: "posted" | "dry_run" | "failed";
  url?: string;
  error?: string;
}

/** Everything the sender needs from the database, so it can be tested without one. */
export interface OutboxStore {
  /** Cancels queued rows whose verdict changed or was withdrawn. */
  markStale(): Promise<number>;
  /** Atomically takes due rows: they become 'sending', and no other worker can take them. */
  claim(limit: number): Promise<OutboxJob[]>;
  /** The verdict is still published, cleared for auto-reply, and its content_hash is unchanged. */
  isCurrent(id: string): Promise<boolean>;
  guardState(job: OutboxJob): Promise<GuardState>;
  finish(id: string, update: JobUpdate): Promise<void>;
  /** Writes the auto_replies audit row and the event outcome. */
  recordReply(job: OutboxJob, record: ReplyRecord): Promise<void>;
}

export interface DispatchArgs {
  store: OutboxStore;
  adapters: readonly PlatformAdapter[];
  ctx: RunContext;
  /** Shadow mode: nothing is claimed and nothing is posted. */
  shadowMode: boolean;
  limit?: number;
  now?: () => Date;
}

export interface DispatchSummary {
  skippedReason: string | null;
  claimed: number;
  sent: number;
  /** Responses sent, by platform. */
  sentByPlatform: Partial<Record<Platform, number>>;
  skipped: number;
  stale: number;
  requeued: number;
  failed: number;
  dryRun: number;
}

const MAX_ATTEMPTS = 3;
const GUARD_WAIT_MS = 3_600_000;
const BLOCK_WAIT_MS = 4 * 3_600_000;
const RETRY_BASE_MS = 30 * 60_000;

/** Guard reasons that can clear with time. The rest (age, author already answered) never will. */
const WAITABLE = new Set(["platform paused", "hourly reply cap reached"]);

export function itemForJob(job: OutboxJob): RawItem {
  return {
    platform: job.platform,
    kind: job.kind,
    externalId: job.externalId,
    url: job.url,
    authorId: "",
    authorHandle: null,
    text: "",
    lang: job.lang,
    regionCode: null,
    createdAt: job.postCreatedAt,
    replyTarget: job.replyTarget ?? "",
  };
}

/**
 * Sends queued responses. A row is posted only after all of these hold at the moment of sending:
 * shadow mode is off, the verdict is still published and cleared for auto-reply with the same
 * content_hash it was classified against, the post is under 72 hours old, the platform is not paused
 * or at its hourly cap, and nobody was answered twice. Rows are claimed atomically and an uncertain
 * outcome (posted but not recorded) is never retried, so a response is sent at most once.
 */
export async function dispatchOutbox(args: DispatchArgs): Promise<DispatchSummary> {
  const { store, ctx } = args;
  const now = args.now ?? (() => new Date());
  const summary: DispatchSummary = { skippedReason: null, claimed: 0, sent: 0, sentByPlatform: {}, skipped: 0, stale: 0, requeued: 0, failed: 0, dryRun: 0 };

  if (args.shadowMode) {
    summary.skippedReason = "shadow mode: no external replies";
    return summary;
  }
  summary.stale += await store.markStale();

  const jobs = await store.claim(args.limit ?? 10);
  summary.claimed = jobs.length;
  const blocked = new Set<Platform>();
  const wait = (ms: number) => new Date(now().getTime() + ms);

  const posted = new Set<string>();

  async function handle(job: OutboxJob): Promise<void> {
    const requeue = async (reason: string, ms: number, attempts?: number) => {
      summary.requeued += 1;
      await store.finish(job.id, { status: "queued", error: reason, sendAfter: wait(ms), ...(attempts === undefined ? {} : { attempts }) });
    };
    const skip = async (reason: string) => {
      summary.skipped += 1;
      await store.finish(job.id, { status: "skipped", error: reason });
    };

    if (blocked.has(job.platform)) return requeue(`${job.platform} blocked earlier in this run`, BLOCK_WAIT_MS);
    const adapter = args.adapters.find((a) => a.platform === job.platform);
    if (!adapter?.enabled) return requeue("adapter not configured", GUARD_WAIT_MS);
    if (Date.now() > ctx.deadline || ctx.signal.aborted) return requeue("run out of time", 0);

    // The verdict may have changed since the response was queued. The database decides.
    if (!(await store.isCurrent(job.id))) {
      summary.stale += 1;
      return store.finish(job.id, { status: "skipped_stale", error: "verdict changed or withdrawn" });
    }
    if (!job.replyTarget) return skip("no reply target recorded");
    const guard = checkGuards({ ...(await store.guardState(job)), now: now() });
    if (!guard.ok) return WAITABLE.has(guard.reason) ? requeue(guard.reason, GUARD_WAIT_MS) : skip(guard.reason);

    if (ctx.dryRun) {
      summary.dryRun += 1;
      await store.recordReply(job, { status: "dry_run" });
      await store.finish(job.id, { status: "skipped", error: "dry run" });
      ctx.log.info("dry run: response not posted", { outbox: job.id, platform: job.platform, chars: job.replyText.length });
      return;
    }

    let url: string;
    try {
      ({ url } = await adapter.reply(itemForJob(job), job.replyText, ctx));
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 400);
      if (error instanceof PlatformBlockedError) {
        blocked.add(job.platform);
        ctx.log.warn("platform blocked while sending; holding its responses", { platform: job.platform, reason: error.reason });
        return requeue(message, BLOCK_WAIT_MS);
      }
      const attempts = job.attempts + 1;
      ctx.log.warn("response not sent", { outbox: job.id, attempts, error: message });
      if (attempts < MAX_ATTEMPTS) return requeue(message, RETRY_BASE_MS * attempts, attempts);
      summary.failed += 1;
      await store.recordReply(job, { status: "failed", error: message });
      return store.finish(job.id, { status: "failed", error: message, attempts });
    }

    // The post is public from here on. If a write below fails the row stays 'sending' and is never re-sent.
    posted.add(job.id);
    summary.sent += 1;
    summary.sentByPlatform[job.platform] = (summary.sentByPlatform[job.platform] ?? 0) + 1;
    await store.recordReply(job, { status: "posted", url });
    await store.finish(job.id, { status: "sent" });
  }

  for (const job of jobs) {
    try {
      await handle(job);
    } catch (error) {
      const message = (error instanceof Error ? error.message : String(error)).slice(0, 400);
      if (posted.has(job.id)) {
        ctx.log.error("response posted but not recorded; it will not be sent again", { outbox: job.id, error: message });
        continue;
      }
      // Nothing was posted, so the row can safely go back in line.
      summary.requeued += 1;
      ctx.log.warn("outbox step failed; response requeued", { outbox: job.id, error: message });
      await store.finish(job.id, { status: "queued", error: message, sendAfter: wait(GUARD_WAIT_MS) }).catch(() => undefined);
    }
  }
  return summary;
}

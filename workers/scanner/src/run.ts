import type { PlatformAdapter, RunContext, ScheduledTarget } from "./adapters/types";
import { PlatformBlockedError } from "./adapters/types";
import type { Config } from "./config";
import type { DispatchSummary } from "./decisions/outbox-sender";
import { emptyStats, finishRun, loadLimits, loadTargets, purgeExpiredSources, purgeOldExcerpts, startRun, type Db, type PlatformStats } from "./db";
import { recordTargetRun, type RunResult } from "./discovery/checkpoints";
import { platformBudget } from "./discovery/query-manager";
import { selectTargets } from "./discovery/rotation";
import type { Logger } from "./logger";

export interface ItemProcessor {
  process(adapter: PlatformAdapter, target: ScheduledTarget, ctx: RunContext, stats: PlatformStats): Promise<void>;
}

/** Sends queued responses after scanning, before the adapters are closed. */
export interface OutboxDispatcher {
  dispatch(adapters: readonly PlatformAdapter[], ctx: RunContext): Promise<DispatchSummary>;
}

export interface RunDeps {
  db: Db;
  config: Config;
  log: Logger;
  adapters: PlatformAdapter[];
  processor: ItemProcessor;
  outbox?: OutboxDispatcher;
  now?: () => number;
}

export interface RunSummary {
  runId: string;
  status: "success" | "partial" | "failed";
  stats: Record<string, PlatformStats>;
}

/**
 * One scanner run (R5.1-R5.10): load targets and limits, scan each enabled platform in turn with
 * isolated error handling, record telemetry in worker_runs, then purge expired excerpts.
 */
export async function runScanner(deps: RunDeps): Promise<RunSummary> {
  const now = deps.now ?? Date.now;
  const runId = await startRun(deps.db, deps.config.DRY_RUN, deps.config.GITHUB_SHA, deps.config.SCANNER_SHADOW_MODE);
  const log = deps.log.child({ runId, dryRun: deps.config.DRY_RUN });
  const controller = new AbortController();
  const deadline = now() + deps.config.MAX_RUNTIME_MS;
  const stats: Record<string, PlatformStats> = {};
  const errors: { platform: string; message: string }[] = [];

  try {
    const [targets, limits] = await Promise.all([loadTargets(deps.db), loadLimits(deps.db)]);
    log.info("run started", { targets: targets.length, adapters: deps.adapters.filter((a) => a.enabled).map((a) => a.platform) });

    for (const adapter of deps.adapters) {
      const s = (stats[adapter.platform] = emptyStats());
      const limit = limits.get(adapter.platform);
      if (!adapter.enabled) {
        s.blocked = "not configured";
        continue;
      }
      if (limit?.paused) {
        s.blocked = "paused";
        continue;
      }
      const ctx: RunContext = { dryRun: deps.config.DRY_RUN, log: log.child({ platform: adapter.platform }), deadline, signal: controller.signal };
      const startedAt = new Date(now());
      const chosen = selectTargets(
        targets.filter((t) => t.platform === adapter.platform),
        startedAt,
        platformBudget(adapter.platform),
      );
      const checkpoint = (target: ScheduledTarget, result: RunResult) =>
        recordTargetRun(deps.db, target, new Date(now()), result).catch((e: unknown) => ctx.log.warn("checkpoint failed", { target: target.id, error: String(e) }));
      for (const target of chosen) {
        if (now() > deadline) break;
        // A platform out of daily quota stops quietly; its remaining targets stay due for the next run.
        const halt = await adapter.haltReason?.();
        if (halt) {
          s.blocked = halt;
          ctx.log.info("platform halted for today", { reason: halt });
          break;
        }
        try {
          await deps.processor.process(adapter, target, ctx, s);
          await checkpoint(target, "ok");
        } catch (error) {
          s.errors += 1;
          const message = error instanceof Error ? error.message : String(error);
          errors.push({ platform: adapter.platform, message: message.slice(0, 500) });
          if (error instanceof PlatformBlockedError) {
            s.blocked = error.reason;
            await checkpoint(target, "blocked");
            ctx.log.warn("platform blocked; skipping for this run", { reason: error.reason });
            break;
          }
          await checkpoint(target, "error");
          ctx.log.error("target failed", { target: target.id, error: message });
        }
      }
    }

    if (deps.outbox) {
      const ctx: RunContext = { dryRun: deps.config.DRY_RUN, log: log.child({ stage: "outbox" }), deadline, signal: controller.signal };
      try {
        const sent = await deps.outbox.dispatch(deps.adapters, ctx);
        for (const [platform, n] of Object.entries(sent.sentByPlatform)) {
          const ps = stats[platform];
          if (ps && n) ps.replied += n;
        }
        log.info("outbox dispatched", { ...sent });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push({ platform: "outbox", message: message.slice(0, 500) });
        log.error("outbox dispatch failed", { error: message });
      }
    }

    const purged = await purgeOldExcerpts(deps.db).catch(() => 0);
    await purgeExpiredSources(deps.db).catch(() => 0);
    const status = errors.length === 0 ? "success" : Object.values(stats).some((s) => s.inserted > 0 || s.scanned > 0) ? "partial" : "failed";
    await finishRun(deps.db, runId, status, stats, errors);
    log.info("run finished", { status, purged, stats });
    return { runId, status, stats };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push({ platform: "runner", message });
    await finishRun(deps.db, runId, "failed", stats, errors).catch(() => undefined);
    log.error("run failed", { error: message });
    return { runId, status: "failed", stats };
  } finally {
    // Closed after the outbox has sent, so browser sessions stay open for replies.
    for (const adapter of deps.adapters) await adapter.close?.().catch((e: unknown) => log.warn("adapter close failed", { error: String(e) }));
    controller.abort();
  }
}

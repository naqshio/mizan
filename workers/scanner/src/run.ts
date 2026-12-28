import type { PlatformAdapter, RunContext, ScanTarget } from "./adapters/types";
import { PlatformBlockedError } from "./adapters/types";
import type { Config } from "./config";
import { emptyStats, finishRun, loadLimits, loadTargets, purgeOldExcerpts, startRun, type Db, type PlatformStats } from "./db";
import type { Logger } from "./logger";

export interface ItemProcessor {
  process(adapter: PlatformAdapter, target: ScanTarget, ctx: RunContext, stats: PlatformStats): Promise<void>;
}

export interface RunDeps {
  db: Db;
  config: Config;
  log: Logger;
  adapters: PlatformAdapter[];
  processor: ItemProcessor;
  now?: () => number;
}

/**
 * Starts each run at a different target (one step per 30-minute slot), so per-run caps such as
 * YouTube's search budget cover every query over the day instead of always the first ones.
 */
export function rotateTargets<T>(targets: readonly T[], nowMs: number): T[] {
  if (targets.length < 2) return [...targets];
  const offset = Math.floor(nowMs / 1_800_000) % targets.length;
  return [...targets.slice(offset), ...targets.slice(0, offset)];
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
  const runId = await startRun(deps.db, deps.config.DRY_RUN, deps.config.GITHUB_SHA);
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
      for (const target of rotateTargets(targets.filter((t) => t.platform === adapter.platform), now())) {
        if (now() > deadline) break;
        try {
          await deps.processor.process(adapter, target, ctx, s);
        } catch (error) {
          s.errors += 1;
          const message = error instanceof Error ? error.message : String(error);
          errors.push({ platform: adapter.platform, message: message.slice(0, 500) });
          if (error instanceof PlatformBlockedError) {
            s.blocked = error.reason;
            ctx.log.warn("platform blocked; skipping for this run", { reason: error.reason });
            break;
          }
          ctx.log.error("target failed", { target: target.id, error: message });
        }
      }
      await adapter.close?.().catch((e: unknown) => log.warn("adapter close failed", { error: String(e) }));
    }

    const purged = await purgeOldExcerpts(deps.db).catch(() => 0);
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
    controller.abort();
  }
}

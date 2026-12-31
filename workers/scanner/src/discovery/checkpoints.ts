import type { Db } from "../db";
import type { ScheduledTarget } from "../adapters/types";
import { intervalMinutes } from "./query-manager";

export type RunResult = "ok" | "blocked" | "error";

/** Retry delay after a platform block or an error, instead of the normal interval. */
const FAILURE_BACKOFF_MINUTES: Readonly<Record<Exclude<RunResult, "ok">, number>> = { blocked: 240, error: 90 };

/** Deterministic +-10% spread so targets that start together do not all fall due together. */
export function jitterFactor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return 0.9 + (h % 201) / 1000; // 0.900 .. 1.100
}

export function computeNextRun(target: Pick<ScheduledTarget, "id" | "family" | "priority">, now: Date, result: RunResult): Date {
  const minutes = result === "ok" ? intervalMinutes(target.family, target.priority) * jitterFactor(target.id) : FAILURE_BACKOFF_MINUTES[result];
  return new Date(now.getTime() + Math.round(minutes) * 60_000);
}

/** Records that a target ran, so the next run picks different queries. */
export async function recordTargetRun(db: Db, target: ScheduledTarget, now: Date, result: RunResult): Promise<void> {
  const { error } = await db
    .from("scan_targets")
    .update({ last_run_at: now.toISOString(), next_run_at: computeNextRun(target, now, result).toISOString() })
    .eq("id", target.id);
  if (error) throw new Error(`could not checkpoint target ${target.id}: ${error.message}`);
}

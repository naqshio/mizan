import type { Platform } from "@mizan/shared";
import type { QueryFamily } from "../classification/types";
import type { ScheduledTarget } from "../adapters/types";

/** A target is due when it is active (the loader only returns active rows) and its next run has come. */
export function isDue(target: Pick<ScheduledTarget, "nextRunAt">, now: Date): boolean {
  return target.nextRunAt.getTime() <= now.getTime();
}

/** Minutes between runs of a target at priority 5, by family. Narrow, high-yield families run more often. */
const BASE_INTERVAL_MINUTES: Readonly<Record<QueryFamily, number>> = {
  partial_quote: 60,
  direct_claim: 60,
  verse_reference: 90,
  collective_blame: 120,
  broad_topic: 360,
};

const MIN_INTERVAL_MINUTES = 30; // the scanner itself runs every 30 minutes
const MAX_INTERVAL_MINUTES = 24 * 60;

/** priority 10 shortens the interval to a fifth, priority 1 stretches it to twice (relative to the base). */
export function intervalMinutes(family: QueryFamily, priority: number): number {
  const p = Math.min(10, Math.max(1, priority));
  const factor = (11 - p) / 5; // p=10 -> 0.2, p=5 -> 1.2, p=1 -> 2
  const minutes = Math.round(BASE_INTERVAL_MINUTES[family] * factor);
  return Math.min(MAX_INTERVAL_MINUTES, Math.max(MIN_INTERVAL_MINUTES, minutes));
}

const DEFAULT_BUDGET = 10;

/**
 * How many targets one platform may run per scanner run. YouTube's budget is the search count its
 * 10,000-unit daily quota allows (see adapters/youtube.ts); the others default to 10.
 */
export function platformBudget(platform: Platform, env: Record<string, string | undefined> = process.env): number {
  const raw = Number(env[`TARGETS_PER_RUN_${platform.toUpperCase()}`] ?? (platform === "youtube" ? env.YOUTUBE_MAX_SEARCHES_PER_RUN : undefined));
  if (Number.isInteger(raw) && raw >= 1 && raw <= 50) return raw;
  return platform === "youtube" ? 1 : DEFAULT_BUDGET;
}

/** The text a platform is searched with. Hashtag targets are searched as hashtags. */
export function searchString(target: Pick<ScheduledTarget, "query" | "isHashtag">): string {
  const q = target.query.trim();
  return target.isHashtag ? `#${q.replace(/^#/, "").replace(/\s+/g, "")}` : q;
}

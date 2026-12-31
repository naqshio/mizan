import { describe, expect, it } from "vitest";
import type { ScheduledTarget } from "../adapters/types";
import { QUERY_FAMILIES, type QueryFamily, type ScanLanguage } from "../classification/types";
import { computeNextRun, jitterFactor } from "./checkpoints";
import { intervalMinutes, isDue, platformBudget, searchString } from "./query-manager";
import { FAMILY_WEIGHTS, selectTargets } from "./rotation";
import { scheduleNextCheck, shouldPool } from "./source-pool";

const now = new Date("2026-03-01T12:00:00Z");

function target(id: string, family: QueryFamily, over: Partial<ScheduledTarget> = {}): ScheduledTarget {
  return {
    id,
    platform: "youtube",
    query: id,
    isHashtag: false,
    categoryId: "cat",
    maxItems: 20,
    family,
    language: "en" as ScanLanguage,
    priority: 5,
    lastRunAt: null,
    nextRunAt: new Date(now.getTime() - 1000),
    maxPages: 1,
    ...over,
  };
}

describe("query manager", () => {
  it("knows when a target is due", () => {
    expect(isDue(target("a", "direct_claim"), now)).toBe(true);
    expect(isDue(target("b", "direct_claim", { nextRunAt: new Date(now.getTime() + 60_000) }), now)).toBe(false);
  });

  it("scales the interval with family and priority within sane bounds", () => {
    expect(intervalMinutes("direct_claim", 5)).toBe(72);
    expect(intervalMinutes("direct_claim", 10)).toBe(30);
    expect(intervalMinutes("broad_topic", 1)).toBe(720);
    expect(intervalMinutes("broad_topic", 3)).toBeGreaterThan(intervalMinutes("direct_claim", 3));
  });

  it("budgets one YouTube search by default and ten elsewhere", () => {
    expect(platformBudget("youtube", {})).toBe(1);
    expect(platformBudget("reddit", {})).toBe(10);
    expect(platformBudget("youtube", { YOUTUBE_MAX_SEARCHES_PER_RUN: "2" })).toBe(2);
    expect(platformBudget("reddit", { TARGETS_PER_RUN_REDDIT: "4" })).toBe(4);
    expect(platformBudget("reddit", { TARGETS_PER_RUN_REDDIT: "999" })).toBe(10);
  });

  it("builds search strings", () => {
    expect(searchString({ query: " quran 9:5 ", isHashtag: false })).toBe("quran 9:5");
    expect(searchString({ query: "ban islam", isHashtag: true })).toBe("#banislam");
  });
});

describe("selectTargets", () => {
  const pool: ScheduledTarget[] = QUERY_FAMILIES.flatMap((f) => [1, 2, 3, 4].map((i) => target(`${f}-${i}`, f)));

  it("only returns due targets and respects the budget", () => {
    const mixed = [...pool, target("later", "direct_claim", { nextRunAt: new Date(now.getTime() + 3_600_000), priority: 10 })];
    const out = selectTargets(mixed, now, 6);
    expect(out).toHaveLength(6);
    expect(out.some((t) => t.id === "later")).toBe(false);
  });

  it("covers all five families when the budget allows", () => {
    const out = selectTargets(pool, now, 9);
    expect(new Set(out.map((t) => t.family)).size).toBe(5);
  });

  it("shares slots by family weight", () => {
    const out = selectTargets(pool, now, 9);
    for (const f of QUERY_FAMILIES) expect(out.filter((t) => t.family === f)).toHaveLength(FAMILY_WEIGHTS[f]);
  });

  it("visits every family over a day even with a budget of one", () => {
    const seen = new Set<string>();
    for (let slot = 0; slot < 48; slot += 1) {
      const at = new Date(now.getTime() + slot * 30 * 60_000);
      const [only] = selectTargets(pool, at, 1);
      if (only) seen.add(only.family);
    }
    expect(seen.size).toBe(5);
  });

  it("prefers higher priority, then the target run longest ago", () => {
    const list = [
      target("low", "direct_claim", { priority: 3 }),
      target("high-recent", "direct_claim", { priority: 9, lastRunAt: new Date(now.getTime() - 1000) }),
      target("high-old", "direct_claim", { priority: 9, lastRunAt: new Date(now.getTime() - 9_000_000) }),
    ];
    expect(selectTargets(list, now, 3).map((t) => t.id)).toEqual(["high-old", "high-recent", "low"]);
  });

  it("spreads picks across languages inside a family", () => {
    const langs: ScanLanguage[] = ["en", "ur-latn", "ar"];
    const list = langs.flatMap((l) => [1, 2].map((i) => target(`${l}-${i}`, "direct_claim", { language: l, priority: 5 + (i === 1 ? 1 : 0) })));
    const out = selectTargets(list, now, 3);
    expect(new Set(out.map((t) => t.language)).size).toBe(3);
  });

  it("returns nothing when nothing is due", () => {
    expect(selectTargets(pool.map((t) => ({ ...t, nextRunAt: new Date(now.getTime() + 1) })), now, 5)).toEqual([]);
  });

  it("is deterministic", () => {
    expect(selectTargets(pool, now, 7).map((t) => t.id)).toEqual(selectTargets(pool, now, 7).map((t) => t.id));
  });
});

describe("checkpoints", () => {
  it("jitters deterministically within +-10%", () => {
    expect(jitterFactor("abc")).toBe(jitterFactor("abc"));
    for (const id of ["a", "b", "target-123", "zzzz"]) {
      expect(jitterFactor(id)).toBeGreaterThanOrEqual(0.9);
      expect(jitterFactor(id)).toBeLessThanOrEqual(1.1);
    }
  });
  it("schedules the next run from the interval, and backs off after failures", () => {
    const t = { id: "t1", family: "direct_claim" as const, priority: 5 };
    const ok = computeNextRun(t, now, "ok").getTime() - now.getTime();
    expect(ok).toBeGreaterThanOrEqual(0.9 * 72 * 60_000 - 60_000);
    expect(ok).toBeLessThanOrEqual(1.1 * 72 * 60_000 + 60_000);
    expect(computeNextRun(t, now, "blocked").getTime() - now.getTime()).toBe(240 * 60_000);
    expect(computeNextRun(t, now, "error").getTime() - now.getTime()).toBe(90 * 60_000);
  });
});

describe("source pool", () => {
  const first = new Date("2026-03-01T00:00:00Z");
  it("re-checks at 1, 3, 12, 48 and 96 hours, then expires", () => {
    expect(scheduleNextCheck(first, new Date("2026-03-01T00:10:00Z"), 0).nextCheckAt.toISOString()).toBe("2026-03-01T01:00:00.000Z");
    expect(scheduleNextCheck(first, new Date("2026-03-01T01:05:00Z"), 1).nextCheckAt.toISOString()).toBe("2026-03-01T03:00:00.000Z");
    expect(scheduleNextCheck(first, new Date("2026-03-05T00:10:00Z"), 5).expired).toBe(true);
  });
  it("never schedules in the past", () => {
    expect(scheduleNextCheck(first, new Date("2026-03-03T00:00:00Z"), 0).nextCheckAt.toISOString()).toBe("2026-03-03T00:00:00.000Z");
  });
  it("expires after seven days", () => {
    expect(scheduleNextCheck(first, new Date("2026-03-09T00:00:00Z"), 2)).toEqual({ nextCheckAt: new Date("2026-03-08T00:00:00Z"), expired: true });
  });
  it("keeps live items live", () => {
    expect(scheduleNextCheck(first, new Date("2026-03-02T00:00:00Z"), 2).expired).toBe(false);
  });
  it("skips pooling for collective-blame hits", () => {
    expect(shouldPool("collective_blame")).toBe(false);
    expect(shouldPool("broad_topic")).toBe(true);
  });
});

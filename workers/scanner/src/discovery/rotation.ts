import type { QueryFamily } from "../classification/types";
import type { ScheduledTarget } from "../adapters/types";
import { isDue } from "./query-manager";

/** Share of each run's slots by family. Direct claims and quotes are the most productive. */
export const FAMILY_WEIGHTS: Readonly<Record<QueryFamily, number>> = {
  direct_claim: 3,
  verse_reference: 2,
  partial_quote: 2,
  collective_blame: 1,
  broad_topic: 1,
};

const FAMILIES = Object.keys(FAMILY_WEIGHTS) as QueryFamily[];
const SLOT_MS = 30 * 60_000;

/** Cycle of family turns, e.g. [direct, direct, direct, verse, verse, quote, quote, blame, broad]. */
function turnCycle(): QueryFamily[] {
  return FAMILIES.flatMap((f) => Array<QueryFamily>(FAMILY_WEIGHTS[f]).fill(f));
}

/** Highest priority first, then the one run longest ago (never-run first), then id for stable output. */
function byUrgency(a: ScheduledTarget, b: ScheduledTarget): number {
  if (b.priority !== a.priority) return b.priority - a.priority;
  const at = a.lastRunAt?.getTime() ?? -Infinity;
  const bt = b.lastRunAt?.getTime() ?? -Infinity;
  if (at !== bt) return at - bt;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Chooses which of one platform's targets to run now.
 *
 * - Only due targets are considered.
 * - Slots are shared between the five query families by weight, and the starting family advances
 *   every 30-minute slot, so even a budget of one search (YouTube) visits every family over a day.
 * - Inside a family the most urgent target goes first, but a language that has already been picked
 *   is passed over for one that has not, so all six languages are covered.
 */
export function selectTargets(targets: readonly ScheduledTarget[], now: Date, budget: number): ScheduledTarget[] {
  const due = targets.filter((t) => isDue(t, now));
  const pools = new Map<QueryFamily, ScheduledTarget[]>();
  for (const f of FAMILIES) pools.set(f, []);
  for (const t of due) pools.get(t.family)?.push(t);
  for (const pool of pools.values()) pool.sort(byUrgency);

  const cycle = turnCycle();
  const start = Math.floor(now.getTime() / SLOT_MS) % cycle.length;
  const chosen: ScheduledTarget[] = [];
  const languageCount = new Map<string, number>();

  let emptyTurns = 0;
  for (let i = 0; chosen.length < budget && emptyTurns < cycle.length; i += 1) {
    const family = cycle[(start + i) % cycle.length];
    const pool = family ? pools.get(family) : undefined;
    if (!family || !pool || pool.length === 0) {
      emptyTurns += 1;
      continue;
    }
    emptyTurns = 0;
    // Among the three most urgent, prefer the least-used language (stable: earlier wins ties).
    let bestIndex = 0;
    let bestUse = Infinity;
    for (let k = 0; k < Math.min(3, pool.length); k += 1) {
      const use = languageCount.get(`${family}:${pool[k]?.language}`) ?? 0;
      if (use < bestUse) {
        bestUse = use;
        bestIndex = k;
      }
    }
    const [pick] = pool.splice(bestIndex, 1);
    if (!pick) continue;
    chosen.push(pick);
    const key = `${family}:${pick.language}`;
    languageCount.set(key, (languageCount.get(key) ?? 0) + 1);
  }
  return chosen;
}

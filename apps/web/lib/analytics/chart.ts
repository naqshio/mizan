import type { SeriesRow } from "@mizan/shared";

export interface Pivot {
  buckets: string[];
  categories: string[];
  /** values[categoryIndex][bucketIndex] */
  values: number[][];
  totals: number[];
}

/** Turns RPC rows into a dense bucket x category matrix, categories ordered by total volume. */
export function pivotSeries(rows: readonly SeriesRow[], metric: "detected" | "replied" | "verified" = "detected"): Pivot {
  const buckets = [...new Set(rows.map((r) => r.bucket))].sort();
  const totalsByCat = new Map<string, number>();
  for (const r of rows) totalsByCat.set(r.category_slug, (totalsByCat.get(r.category_slug) ?? 0) + r[metric]);
  const categories = [...totalsByCat.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const bIndex = new Map(buckets.map((b, i) => [b, i]));
  const cIndex = new Map(categories.map((c, i) => [c, i]));
  const values = categories.map(() => buckets.map(() => 0));
  for (const r of rows) {
    const ci = cIndex.get(r.category_slug);
    const bi = bIndex.get(r.bucket);
    const row = ci === undefined ? undefined : values[ci];
    if (row && bi !== undefined) row[bi] = (row[bi] ?? 0) + r[metric];
  }
  const totals = buckets.map((_, bi) => values.reduce((sum, row) => sum + (row[bi] ?? 0), 0));
  return { buckets, categories, values, totals };
}

export interface AreaPath {
  category: string;
  d: string;
}

/** Stacked area paths in a width x height viewBox. */
export function stackedAreas(p: Pivot, width: number, height: number): { paths: AreaPath[]; max: number } {
  const max = Math.max(1, ...p.totals);
  const n = p.buckets.length;
  const x = (i: number) => (n <= 1 ? width / 2 : (i / (n - 1)) * width);
  const y = (v: number) => height - (v / max) * height;
  const baseline = p.buckets.map(() => 0);
  const paths: AreaPath[] = [];
  p.categories.forEach((category, ci) => {
    const row = p.values[ci] ?? [];
    const top = baseline.map((b, i) => b + (row[i] ?? 0));
    const upper = top.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    const lower = baseline.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).reverse();
    paths.push({ category, d: `M${upper.join("L")}L${lower.join("L")}Z` });
    top.forEach((v, i) => (baseline[i] = v));
  });
  return { paths, max };
}

export function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

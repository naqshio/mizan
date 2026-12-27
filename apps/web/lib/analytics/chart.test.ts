import { describe, expect, it } from "vitest";
import { pivotSeries, stackedAreas } from "./chart";

const rows = [
  { bucket: "2026-01-01", category_slug: "a", detected: 5, replied: 1, verified: 2 },
  { bucket: "2026-01-02", category_slug: "a", detected: 7, replied: 0, verified: 1 },
  { bucket: "2026-01-02", category_slug: "b", detected: 20, replied: 3, verified: 4 },
];

describe("pivotSeries", () => {
  it("builds a dense matrix ordered by volume", () => {
    const p = pivotSeries(rows);
    expect(p.buckets).toEqual(["2026-01-01", "2026-01-02"]);
    expect(p.categories).toEqual(["b", "a"]);
    expect(p.values).toEqual([
      [0, 20],
      [5, 7],
    ]);
    expect(p.totals).toEqual([5, 27]);
  });
  it("handles no data", () => {
    expect(pivotSeries([])).toEqual({ buckets: [], categories: [], values: [], totals: [] });
  });
});

describe("stackedAreas", () => {
  it("returns one closed path per category", () => {
    const { paths, max } = stackedAreas(pivotSeries(rows), 100, 50);
    expect(max).toBe(27);
    expect(paths).toHaveLength(2);
    expect(paths.every((p) => p.d.startsWith("M") && p.d.endsWith("Z"))).toBe(true);
  });
});

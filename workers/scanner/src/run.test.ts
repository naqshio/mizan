import { describe, expect, it } from "vitest";
import { rotateTargets } from "./run";

describe("rotateTargets", () => {
  const slot = 1_800_000;
  it("starts one target later each 30-minute slot and wraps around", () => {
    expect(rotateTargets(["a", "b", "c"], 0)).toEqual(["a", "b", "c"]);
    expect(rotateTargets(["a", "b", "c"], slot)).toEqual(["b", "c", "a"]);
    expect(rotateTargets(["a", "b", "c"], 3 * slot)).toEqual(["a", "b", "c"]);
  });
  it("handles empty and single lists", () => {
    expect(rotateTargets([], slot)).toEqual([]);
    expect(rotateTargets(["a"], slot)).toEqual(["a"]);
  });
});

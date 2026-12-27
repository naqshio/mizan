import { describe, expect, it } from "vitest";
import { FORMATIONS, mulberry32 } from "./formations";
import { SCENE_IDS } from "./state";

describe("formations", () => {
  it.each(SCENE_IDS)("%s produces finite xyz triples", (id) => {
    const positions = FORMATIONS[id](600);
    expect(positions).toHaveLength(1800);
    expect(positions.every((v) => Number.isFinite(v))).toBe(true);
  });

  it("is deterministic", () => {
    expect(FORMATIONS.echo(100)).toEqual(FORMATIONS.echo(100));
  });

  it("leaves the missing line empty in the middle of row four", () => {
    const p = FORMATIONS["missing-line"](3000);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] ?? 0;
      const y = p[i + 1] ?? 0;
      if (Math.abs(y - (1.25 - 3 * 0.5)) < 0.05) expect(x > -0.9 && x < 1.1).toBe(false);
    }
  });

  it("seeds reproducibly", () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

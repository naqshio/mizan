import { describe, expect, it } from "vitest";
import { diffWords, isVerbatimCut } from "./words";

describe("diffWords", () => {
  it("marks identical text as same", () => {
    expect(diffWords("kill them", "kill them")).toEqual([{ type: "same", text: "kill them" }]);
  });

  it("detects words dropped from the source", () => {
    const ops = diffWords("fight those who fight you but do not transgress", "fight those who fight you");
    expect(ops.find((o) => o.type === "removed")?.text.trim()).toBe("but do not transgress");
    expect(isVerbatimCut(ops)).toBe(true);
  });

  it("detects words added by the viral version", () => {
    const ops = diffWords("seek knowledge", "seek knowledge even in China");
    expect(ops.find((o) => o.type === "added")?.text.trim()).toBe("even in China");
    expect(isVerbatimCut(ops)).toBe(false);
  });

  it("ignores case and punctuation differences", () => {
    expect(isVerbatimCut(diffWords("Kill them,", "kill them"))).toBe(true);
  });
});

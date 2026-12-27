import { describe, expect, it } from "vitest";
import { buildReelScript, type ScriptSource } from "./scripts";

const src: ScriptSource = {
  claimText: "The Quran commands Muslims to kill non-believers wherever they find them.",
  summary:
    "The verse refers to a specific battle with a group that had broken a treaty. The next verse commands granting protection to anyone who asks for it. Classical exegetes read it within that context.",
  counterNarrative: "Every scripture has passages about war. Reading one line without its setting misleads anyone, in any tradition.",
  commonGround: null,
  reference: "Quran 9:5-6",
  scholar: "Dr. Example",
  url: "https://mizan.example/claims/kill-them-wherever",
};

describe("buildReelScript", () => {
  it.each([15, 30, 60] as const)("fits a %is script into its time budget", (d) => {
    const script = buildReelScript(src, d);
    expect(script.estimatedSeconds).toBeLessThanOrEqual(d + 3);
    expect(script.beats.length).toBeGreaterThan(0);
    expect(script.beats.length).toBeLessThanOrEqual(3);
  });

  it("always cites the source and links to the claim", () => {
    const script = buildReelScript(src, 30);
    expect(script.sourceLine).toContain("Quran 9:5-6");
    expect(script.cta).toContain("mizan.example/claims/kill-them-wherever");
  });

  it("uses only approved text", () => {
    const script = buildReelScript(src, 60);
    const allowed = `${src.summary} ${src.counterNarrative}`;
    for (const beat of script.beats) expect(allowed).toContain(beat.replace(/…$/, ""));
  });
});

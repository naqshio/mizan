import { describe, expect, it } from "vitest";
import { ClaimSplitOutput, CounterNarrativeOutput, citesOnlyProvided, counterNarrativePrompt, parseModelJson } from "./prompts";

const SRC = { id: "11111111-1111-4111-8111-111111111111", reference: "Quran 2:256", text: "There is no compulsion in religion." };

describe("prompts", () => {
  it("embed guardrails and the provided sources", () => {
    const p = counterNarrativePrompt("Islam forces conversion", "Fabricated", [SRC]);
    expect(p.system).toContain("Never insult");
    expect(p.system).toContain("Never invent");
    expect(p.prompt).toContain(`[${SRC.id}] Quran 2:256`);
  });

  it("parses fenced JSON", () => {
    const out = parseModelJson('```json\n{"claims":[{"text":"The Quran was written 300 years later","start":1,"end":2}]}\n```', ClaimSplitOutput);
    expect(out?.claims).toHaveLength(1);
  });

  it("returns null for invalid output", () => {
    expect(parseModelJson("not json", ClaimSplitOutput)).toBeNull();
    expect(parseModelJson('{"claims": "nope"}', ClaimSplitOutput)).toBeNull();
  });

  it("detects citations outside the provided set", () => {
    const ok = { text: "x".repeat(50), citationIds: [SRC.id] };
    const bad = { text: "x".repeat(50), citationIds: ["22222222-2222-4222-8222-222222222222"] };
    expect(citesOnlyProvided(ok, [SRC])).toBe(true);
    expect(citesOnlyProvided(bad, [SRC])).toBe(false);
  });

  it("accepts refusals", () => {
    expect(parseModelJson('{"refusal":"Sources are insufficient"}', CounterNarrativeOutput)).toEqual({ refusal: "Sources are insufficient" });
  });
});

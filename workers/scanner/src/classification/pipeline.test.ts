import { describe, expect, it } from "vitest";
import { AiUnavailable, type MatchDeps } from "@mizan/shared";
import { classifyItem, type ClaimGateInfo, type PipelineDeps, type PipelineItem } from "./pipeline";
import type { LoadedPattern } from "./lexical-filter";

const NOW = new Date("2026-03-10T12:00:00Z");
const CLAIM_ID = "11111111-1111-4111-8111-111111111111";
const claim = (over: Partial<ClaimGateInfo> = {}): ClaimGateInfo => ({
  claimId: CLAIM_ID,
  slug: "verse-9-5",
  contentHash: "a".repeat(64),
  published: true,
  autoReplyEnabled: true,
  claimClass: "muttafiqa",
  highSensitivity: false,
  ...over,
});
const pattern: LoadedPattern = { claimId: CLAIM_ID, type: "verse_ref", normalized: "9:5", language: "en" };

const noMatch: MatchDeps = {
  exact: async () => null,
  semantic: async () => ({ candidates: [], aiUsed: false }),
  trigram: async () => [],
};

const reply = (o: Record<string, unknown>) => async () => JSON.stringify({ stance: "UNCLEAR", safety_category: "NONE", extracted_claim: null, evidence_span: null, ...o });

function deps(over: Partial<PipelineDeps> = {}): PipelineDeps {
  return {
    patterns: [pattern],
    generate: reply({}),
    matchDeps: noMatch,
    fingerprint: async (t) => t.length.toString(16).padStart(64, "0"),
    loadClaim: async () => claim(),
    platform: { paused: false, adapterEnabled: true, repliesPerHour: 5 },
    now: () => NOW,
    ...over,
  };
}

const TEXT = "Quran 9:5 says kill the disbelievers wherever you find them, so Islam is a religion of violence";
const item = (over: Partial<PipelineItem> = {}): PipelineItem => ({
  platform: "bluesky",
  kind: "post",
  text: TEXT,
  createdAt: new Date(NOW.getTime() - 3_600_000),
  ...over,
});
const asserting = reply({ stance: "ASSERTS_CLAIM", extracted_claim: "Quran 9:5 says kill the disbelievers", evidence_span: "Quran 9:5 says kill the disbelievers" });

describe("classifyItem", () => {
  it("filters unrelated text without calling the model", async () => {
    let called = false;
    const r = await classifyItem(deps({ generate: async () => ((called = true), "{}") }), item({ text: "I made pasta for dinner tonight with garlic bread" }));
    expect(r.status).toBe("filtered");
    expect(called).toBe(false);
  });

  it("queues an approved response for an asserted claim with a pattern match and a cleared verdict", async () => {
    const r = await classifyItem(deps({ generate: asserting }), item());
    expect(r.status).toBe("classified");
    if (r.status === "classified") {
      expect(r.classification.decision).toBe("QUEUE_APPROVED_RESPONSE");
      expect(r.classification.match?.source).toBe("pattern");
    }
  });

  it("sends a refuting author to SKIP", async () => {
    const r = await classifyItem(deps({ generate: reply({ stance: "REFUTES_CLAIM" }) }), item());
    expect(r.status === "classified" && r.classification.decision).toBe("SKIP");
  });

  it("sends a question to the question queue", async () => {
    const r = await classifyItem(deps({ generate: reply({ stance: "GENUINE_QUESTION" }) }), item({ text: "Does Quran 9:5 really tell Muslims to kill everyone? Can someone explain?" }));
    expect(r.status === "classified" && r.classification.decision).toBe("QUESTION_QUEUE");
  });

  it("never replies to posts of unknown age or 72 hours and older", async () => {
    const unknown = await classifyItem(deps({ generate: asserting }), item({ createdAt: null }));
    expect(unknown.status === "classified" && unknown.classification.decision).toBe("SKIP_PUBLIC_REPLY");
    const old = await classifyItem(deps({ generate: asserting }), item({ createdAt: new Date(NOW.getTime() - 72 * 3_600_000) }));
    expect(old.status === "classified" && old.classification.decision).toBe("SKIP_PUBLIC_REPLY");
  });

  it("escalates to SAFETY_REVIEW when the model reports a safety category", async () => {
    const r = await classifyItem(deps({ generate: reply({ stance: "ASSERTS_CLAIM", safety_category: "COLLECTIVE_BLAME", extracted_claim: "x", evidence_span: "Quran 9:5" }) }), item());
    expect(r.status === "classified" && r.classification.decision).toBe("SAFETY_REVIEW");
  });

  it("escalates local threats even when the model says NONE and when the pattern filter would drop the text", async () => {
    const r = await classifyItem(deps({ generate: reply({ stance: "OPINION_OR_CRITICISM" }) }), item({ text: "we should kill all muslims before they kill us" }));
    expect(r.status === "classified" && r.classification.decision).toBe("SAFETY_REVIEW");
  });

  it("fails closed to a human when the model is down but the local screen fires", async () => {
    const r = await classifyItem(
      deps({ generate: async () => { throw new AiUnavailable("budget"); } }),
      item({ text: "we should kill all muslims before they kill us" }),
    );
    expect(r.status === "classified" && r.classification.decision).toBe("SAFETY_REVIEW");
  });

  it("leaves the item for the next run when the model is down and nothing local fired", async () => {
    const r = await classifyItem(deps({ generate: async () => { throw new AiUnavailable("budget"); } }), item());
    expect(r).toEqual({ status: "unavailable", reason: "budget" });
    const none = await classifyItem(deps({ generate: null }), item());
    expect(none.status).toBe("unavailable");
  });

  it("treats invalid model output like an outage", async () => {
    const r = await classifyItem(deps({ generate: async () => "I think this is false." }), item());
    expect(r.status).toBe("unavailable");
  });

  it("downgrades an asserting stance whose evidence is not in the post, so it goes to a scholar", async () => {
    const r = await classifyItem(deps({ generate: reply({ stance: "ASSERTS_CLAIM", extracted_claim: "x", evidence_span: "words that are not in the post at all" }) }), item());
    expect(r.status === "classified" && r.classification.decision).toBe("SCHOLAR_ALERT");
  });

  it("sends ikhtilafi and not-cleared verdicts to scholar review", async () => {
    const a = await classifyItem(deps({ generate: asserting, loadClaim: async () => claim({ claimClass: "ikhtilafi" }) }), item());
    expect(a.status === "classified" && a.classification.decision).toBe("SCHOLAR_REVIEW");
    const b = await classifyItem(deps({ generate: asserting, loadClaim: async () => claim({ autoReplyEnabled: false }) }), item());
    expect(b.status === "classified" && b.classification.decision).toBe("SCHOLAR_REVIEW");
  });

  it("does not reply where platform policy forbids it", async () => {
    const r = await classifyItem(deps({ generate: asserting, platform: { paused: true, adapterEnabled: true, repliesPerHour: 5 } }), item());
    expect(r.status === "classified" && r.classification.decision).toBe("SKIP_PUBLIC_REPLY");
  });

  it("sends a short reply that points at an uncaptured parent to a scholar", async () => {
    const r = await classifyItem(deps({ generate: reply({ stance: "ENDORSES_CLAIM", extracted_claim: "9:5", evidence_span: "9:5" }) }), item({ kind: "comment", platform: "youtube", text: "exactly, see 9:5" }));
    expect(r.status === "classified" && r.classification.decision).not.toBe("QUEUE_APPROVED_RESPONSE");
  });
});

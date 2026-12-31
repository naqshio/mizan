import { describe, expect, it } from "vitest";
import type { MatchDeps } from "@mizan/shared";
import type { PlatformAdapter, RawItem, RunContext, ScheduledTarget } from "./adapters/types";
import type { ClaimGateInfo } from "./classification/pipeline";
import type { LoadedPattern } from "./classification/lexical-filter";
import type { Config } from "./config";
import { emptyStats, type ClassificationInsert, type EventInsert } from "./db";
import type { EnqueueInput, EnqueueResult } from "./decisions/outbox";
import type { EscalationPlan } from "./decisions/escalation";
import { createLogger } from "./logger";
import { authorHash, createProcessor, isOwnItem, outcomeFor, type ProcessorPorts } from "./processor";

const NOW = new Date("2026-03-10T12:00:00Z");
const CLAIM_ID = "11111111-1111-4111-8111-111111111111";
const TEXT = "Quran 9:5 says kill the disbelievers wherever you find them, so Islam is a religion of violence";

const baseConfig = { SELF_HANDLES: ["mizanverified"], AUTHOR_HASH_SALT: "salt-0123456789abcdef", SCANNER_SHADOW_MODE: true } as Config;
const target: ScheduledTarget = {
  id: "t1",
  platform: "bluesky",
  query: "9:5",
  isHashtag: false,
  categoryId: "c1",
  maxItems: 10,
  family: "verse_reference",
  language: "en",
  priority: 5,
  lastRunAt: null,
  nextRunAt: new Date("2020-01-01T00:00:00Z"),
  maxPages: 1,
};
const pattern: LoadedPattern = { claimId: CLAIM_ID, type: "verse_ref", normalized: "9:5", language: "en" };
const claim: ClaimGateInfo = {
  claimId: CLAIM_ID,
  slug: "verse-9-5",
  contentHash: "a".repeat(64),
  published: true,
  autoReplyEnabled: true,
  claimClass: "muttafiqa",
  highSensitivity: false,
};

const item = (over: Partial<RawItem> = {}): RawItem => ({
  platform: "bluesky",
  kind: "post",
  externalId: "at://post/1",
  url: "https://bsky.app/profile/x/post/1",
  authorId: "did:plc:abc",
  authorHandle: "someone.bsky.social",
  text: TEXT,
  lang: "en",
  regionCode: null,
  createdAt: new Date(NOW.getTime() - 3_600_000),
  replyTarget: "at://post/1|cid1",
  ...over,
});

const stanceReply = (o: Record<string, unknown>) => async () =>
  JSON.stringify({ stance: "UNCLEAR", safety_category: "NONE", extracted_claim: null, evidence_span: null, ...o });
const asserting = stanceReply({ stance: "ASSERTS_CLAIM", extracted_claim: "Quran 9:5 says kill the disbelievers", evidence_span: "Quran 9:5 says kill the disbelievers" });

const noMatch: MatchDeps = { exact: async () => null, semantic: async () => ({ candidates: [], aiUsed: false }), trigram: async () => [] };

interface Recorder {
  events: EventInsert[];
  deleted: string[];
  classifications: ClassificationInsert[];
  escalations: EscalationPlan[];
  enqueued: EnqueueInput[];
}

function setup(over: Partial<ProcessorPorts> = {}, options: { alreadyScanned?: boolean; failSave?: boolean; enqueueResult?: EnqueueResult } = {}) {
  const rec: Recorder = { events: [], deleted: [], classifications: [], escalations: [], enqueued: [] };
  const ports: ProcessorPorts = {
    store: {
      insertEvent: async (row) => (options.alreadyScanned ? null : (rec.events.push(row), "22222222-2222-4222-8222-222222222222")),
      deleteEvent: async (id) => void rec.deleted.push(id),
      saveClassification: async (row) => {
        if (options.failSave) throw new Error("db down");
        rec.classifications.push(row);
        return "33333333-3333-4333-8333-333333333333";
      },
      escalate: async (plan) => void rec.escalations.push(plan),
      enqueue: async (input) => (rec.enqueued.push(input), options.enqueueResult ?? { status: "queued", id: "outbox-1" }),
    },
    patterns: async () => [pattern],
    generate: asserting,
    matchDeps: noMatch,
    loadClaim: async () => claim,
    limits: async () => new Map([["bluesky", { repliesPerHour: 5, paused: false }]]),
    replySource: async () => ({ summary: "A scholar-approved summary.", reference: "Quran 9:5", pageUrl: "https://mizan.example/claims/verse-9-5" }),
    now: () => NOW,
    ...over,
  };
  return { rec, ports };
}

function run(ports: ProcessorPorts, items: RawItem[], config: Config = baseConfig) {
  const adapter: PlatformAdapter = {
    platform: "bluesky",
    enabled: true,
    async *search() {
      yield* items;
    },
    reply: async () => ({ url: "https://example.com/r" }),
  };
  const logs: string[] = [];
  const ctx: RunContext = { dryRun: false, log: createLogger({}, (line) => void logs.push(line)), deadline: Date.now() + 60_000, signal: new AbortController().signal };
  const stats = emptyStats();
  return createProcessor(config, ports)
    .process(adapter, target, ctx, stats)
    .then(() => ({ stats, logs }));
}

describe("V2 processor", () => {
  it("in shadow mode records the intended response as shadow and posts nothing", async () => {
    const { rec, ports } = setup();
    const { stats } = await run(ports, [item()]);
    expect(rec.classifications[0]).toMatchObject({ stance: "ASSERTS_CLAIM", decision: "QUEUE_APPROVED_RESPONSE", matched_claim_id: CLAIM_ID });
    expect(rec.events[0]).toMatchObject({ outcome: "skipped", match_method: "pattern", matched_claim_id: CLAIM_ID });
    expect(rec.enqueued).toHaveLength(1);
    expect(rec.enqueued[0]).toMatchObject({ shadow: true, claimContentHash: claim.contentHash, replyTarget: "at://post/1|cid1", classificationId: "33333333-3333-4333-8333-333333333333" });
    expect(rec.enqueued[0]?.replyText).toContain("A scholar-approved summary.");
    expect(rec.escalations).toHaveLength(0);
    expect(stats).toMatchObject({ scanned: 1, inserted: 1, queued: 1, replied: 0 });
  });

  it("queues a live response once shadow mode is off", async () => {
    const { rec, ports } = setup();
    await run(ports, [item()], { ...baseConfig, SCANNER_SHADOW_MODE: false });
    expect(rec.enqueued[0]?.shadow).toBe(false);
  });

  it("skips an author who refutes the claim", async () => {
    const { rec, ports } = setup({ generate: stanceReply({ stance: "REFUTES_CLAIM" }) });
    const { stats } = await run(ports, [item()]);
    expect(rec.classifications[0]?.decision).toBe("SKIP");
    expect(rec.enqueued).toHaveLength(0);
    expect(rec.escalations).toHaveLength(0);
    expect(stats.skipped).toBe(1);
  });

  it("raises a safety alert for threats even when the model says NONE", async () => {
    const { rec, ports } = setup({ generate: stanceReply({ stance: "OPINION_OR_CRITICISM" }) });
    const { stats } = await run(ports, [item({ text: "we should kill all muslims before they kill us" })]);
    expect(rec.classifications[0]?.decision).toBe("SAFETY_REVIEW");
    expect(rec.escalations[0]?.origin).toBe("safety");
    expect(rec.enqueued).toHaveLength(0);
    expect(stats.alerted).toBe(1);
    expect(rec.events[0]?.outcome).toBe("alerted");
  });

  it("sends a genuine question to the question queue", async () => {
    const { rec, ports } = setup({ generate: stanceReply({ stance: "GENUINE_QUESTION" }) });
    await run(ports, [item({ text: "Does Quran 9:5 really tell Muslims to kill everyone? Can someone explain?" })]);
    expect(rec.escalations[0]?.origin).toBe("question");
  });

  it("never answers a post older than 72 hours", async () => {
    const { rec, ports } = setup();
    await run(ports, [item({ createdAt: new Date(NOW.getTime() - 80 * 3_600_000) })]);
    expect(rec.classifications[0]?.decision).toBe("SKIP_PUBLIC_REPLY");
    expect(rec.enqueued).toHaveLength(0);
  });

  it("hands a verdict without reply text to a scholar instead of queueing", async () => {
    const { rec, ports } = setup({ replySource: async () => null });
    await run(ports, [item()]);
    expect(rec.classifications[0]).toMatchObject({ decision: "SCHOLAR_REVIEW", decision_reason: "verdict has no approved reply text" });
    expect(rec.escalations[0]?.origin).toBe("review");
    expect(rec.enqueued).toHaveLength(0);
  });

  it("leaves items for the next run when the model is unavailable", async () => {
    const { rec, ports } = setup({ generate: null });
    const { stats, logs } = await run(ports, [item()]);
    expect(rec.events).toHaveLength(0);
    expect(rec.classifications).toHaveLength(0);
    expect(stats.inserted).toBe(0);
    expect(logs.join("\n")).toContain("classifier unavailable");
  });

  it("ignores unrelated text, our own posts and very short text without recording anything", async () => {
    const { rec, ports } = setup();
    await run(ports, [item({ text: "I made pasta for dinner tonight with garlic bread" }), item({ authorHandle: "@MizanVerified" }), item({ text: "hi" })]);
    expect(rec.events).toHaveLength(0);
  });

  it("does not classify an item twice", async () => {
    const { rec, ports } = setup({}, { alreadyScanned: true });
    await run(ports, [item()]);
    expect(rec.classifications).toHaveLength(0);
    expect(rec.enqueued).toHaveLength(0);
  });

  it("removes the event when a later step fails, so the item is retried whole", async () => {
    const { rec, ports } = setup({}, { failSave: true });
    await expect(run(ports, [item()])).rejects.toThrow("db down");
    expect(rec.deleted).toEqual(["22222222-2222-4222-8222-222222222222"]);
  });

  it("does not count a refused response as queued", async () => {
    const { ports } = setup({}, { enqueueResult: { status: "refused", reason: "claim version changed since classification" } });
    const { stats } = await run(ports, [item()]);
    expect(stats.queued).toBe(0);
    expect(stats.skipped).toBe(1);
  });
});

describe("outcomeFor", () => {
  it("maps every gate decision to an event outcome", () => {
    expect(outcomeFor("SAFETY_REVIEW")).toBe("alerted");
    expect(outcomeFor("QUESTION_QUEUE")).toBe("alerted");
    expect(outcomeFor("SCHOLAR_ALERT")).toBe("alerted");
    expect(outcomeFor("SCHOLAR_REVIEW")).toBe("alerted");
    expect(outcomeFor("SKIP")).toBe("skipped");
    expect(outcomeFor("SKIP_PUBLIC_REPLY")).toBe("skipped");
    expect(outcomeFor("QUEUE_APPROVED_RESPONSE")).toBe("skipped");
  });
});

describe("processor helpers", () => {
  it("recognizes our own posts", () => {
    expect(isOwnItem(item({ authorHandle: "@MizanVerified" }), ["mizanverified"])).toBe(true);
    expect(isOwnItem(item({ authorHandle: "someone" }), ["mizanverified"])).toBe(false);
    expect(isOwnItem(item({ authorHandle: null }), ["mizanverified"])).toBe(false);
  });
  it("hashes authors per platform with a salt", async () => {
    const a = await authorHash("salt-0123456789ab", "reddit", "u1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(await authorHash("salt-0123456789ab", "youtube", "u1"));
  });
});

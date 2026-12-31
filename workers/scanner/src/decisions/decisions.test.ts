import { describe, expect, it } from "vitest";
import type { ContentKind, Platform } from "@mizan/shared";
import { DECISIONS } from "../classification/types";
import { MAX_REPLY_AGE_HOURS, decide, type GateClaim, type GateInput } from "./eligibility";
import { escalate, escalationOrigin, planEscalation, type RpcClient } from "./escalation";
import { TEMPLATE_VERSION, enqueueApprovedResponse, idempotencyKey } from "./outbox";
import { evaluatePlatform } from "./platform-policy";

const cleared: GateClaim = { published: true, autoReplyEnabled: true, claimClass: "muttafiqa", highSensitivity: false };
const base: GateInput = {
  safety: "NONE",
  stance: "ASSERTS_CLAIM",
  contextComplete: true,
  postAgeHours: 5,
  match: { claimId: "c1", strength: "strong" },
  claim: cleared,
  platform: { allowed: true, reason: "allowed" },
};
const g = (over: Partial<GateInput>) => decide({ ...base, ...over });

describe("decision gate", () => {
  it("queues a response for an asserted claim with a cleared verdict", () => {
    expect(g({})).toEqual({ decision: "QUEUE_APPROVED_RESPONSE", reason: "asserted claim matches a cleared verdict" });
    expect(g({ stance: "ENDORSES_CLAIM" }).decision).toBe("QUEUE_APPROVED_RESPONSE");
  });

  describe("1. safety first", () => {
    it.each(["COLLECTIVE_BLAME", "IDENTITY_BASED_ABUSE", "DEHUMANIZATION", "THREAT", "UNCLEAR"] as const)("%s goes to safety review", (safety) => {
      expect(g({ safety }).decision).toBe("SAFETY_REVIEW");
    });
    it("beats every other rule, including age, stance and a perfect match", () => {
      expect(g({ safety: "THREAT", postAgeHours: 500, stance: "REFUTES_CLAIM" }).decision).toBe("SAFETY_REVIEW");
      expect(g({ safety: "COLLECTIVE_BLAME", stance: "GENUINE_QUESTION" }).decision).toBe("SAFETY_REVIEW");
    });
  });

  describe("2. age", () => {
    it("skips public replies at 72 hours and beyond", () => {
      expect(g({ postAgeHours: MAX_REPLY_AGE_HOURS }).decision).toBe("SKIP_PUBLIC_REPLY");
      expect(g({ postAgeHours: 200 }).decision).toBe("SKIP_PUBLIC_REPLY");
      expect(g({ postAgeHours: 71.9 }).decision).toBe("QUEUE_APPROVED_RESPONSE");
    });
    it("fails closed when the age is unknown", () => {
      expect(g({ postAgeHours: null })).toEqual({ decision: "SKIP_PUBLIC_REPLY", reason: "post age unknown" });
    });
    it("comes before stance rules", () => {
      expect(g({ postAgeHours: 100, stance: "GENUINE_QUESTION" }).decision).toBe("SKIP_PUBLIC_REPLY");
    });
  });

  describe("3. skips", () => {
    it.each(["EDUCATIONAL", "REFUTES_CLAIM", "NEWS_REPORTING", "SATIRE"] as const)("%s is skipped", (stance) => {
      expect(g({ stance }).decision).toBe("SKIP");
    });
  });

  it("4. sends genuine questions to the question queue", () => {
    expect(g({ stance: "GENUINE_QUESTION", match: null, claim: null }).decision).toBe("QUESTION_QUEUE");
  });

  describe("5. scholar alerts", () => {
    it("alerts on unclear stance", () => {
      expect(g({ stance: "UNCLEAR" }).decision).toBe("SCHOLAR_ALERT");
    });
    it("alerts when context is incomplete, even with a perfect match", () => {
      expect(g({ contextComplete: false })).toEqual({ decision: "SCHOLAR_ALERT", reason: "context incomplete" });
    });
    it("alerts when there is no match, a weak match, or an unpublished verdict", () => {
      expect(g({ match: null, claim: null }).decision).toBe("SCHOLAR_ALERT");
      expect(g({ match: { claimId: "c1", strength: "possible" } }).decision).toBe("SCHOLAR_ALERT");
      expect(g({ claim: { ...cleared, published: false } }).decision).toBe("SCHOLAR_ALERT");
    });
    it("skips quotes and opinions when the verdict is already known, alerts otherwise", () => {
      expect(g({ stance: "QUOTING_WITHOUT_ENDORSEMENT" }).decision).toBe("SKIP");
      expect(g({ stance: "OPINION_OR_CRITICISM" }).decision).toBe("SKIP");
      expect(g({ stance: "QUOTING_WITHOUT_ENDORSEMENT", match: null, claim: null }).decision).toBe("SCHOLAR_ALERT");
    });
  });

  describe("6. scholar review", () => {
    it("sends ikhtilaf verdicts to a scholar, never an automatic reply", () => {
      expect(g({ claim: { ...cleared, claimClass: "ikhtilafi" } }).decision).toBe("SCHOLAR_REVIEW");
    });
    it("sends high-sensitivity verdicts and verdicts not cleared for auto-reply to a scholar", () => {
      expect(g({ claim: { ...cleared, highSensitivity: true } }).decision).toBe("SCHOLAR_REVIEW");
      expect(g({ claim: { ...cleared, autoReplyEnabled: false } }).decision).toBe("SCHOLAR_REVIEW");
    });
  });

  describe("7. platform policy", () => {
    it("does not queue a response the platform will not accept", () => {
      expect(g({ platform: { allowed: false, reason: "platform paused" } })).toEqual({ decision: "SKIP_PUBLIC_REPLY", reason: "platform policy: platform paused" });
    });
  });

  it("only ever returns a known decision, across every combination", () => {
    const stances = ["ASSERTS_CLAIM", "ENDORSES_CLAIM", "REFUTES_CLAIM", "EDUCATIONAL", "GENUINE_QUESTION", "QUOTING_WITHOUT_ENDORSEMENT", "NEWS_REPORTING", "OPINION_OR_CRITICISM", "SATIRE", "UNCLEAR"] as const;
    const safeties = ["NONE", "COLLECTIVE_BLAME", "UNCLEAR", "THREAT"] as const;
    for (const stance of stances) for (const safety of safeties) for (const age of [null, 1, 80]) for (const ctx of [true, false]) {
      const r = g({ stance, safety, postAgeHours: age, contextComplete: ctx });
      expect((DECISIONS as readonly string[]).includes(r.decision)).toBe(true);
      // A queued response always satisfies every precondition.
      if (r.decision === "QUEUE_APPROVED_RESPONSE") {
        expect(safety).toBe("NONE");
        expect(age !== null && age < 72).toBe(true);
        expect(["ASSERTS_CLAIM", "ENDORSES_CLAIM"]).toContain(stance);
        expect(ctx).toBe(true);
      }
    }
  });
});

describe("platform policy", () => {
  const ok = { platform: "reddit" as Platform, kind: "comment" as ContentKind, paused: false, adapterEnabled: true, repliesPerHour: 6 };
  it("allows replies to supported kinds", () => {
    expect(evaluatePlatform(ok).allowed).toBe(true);
  });
  it("denies when unconfigured, paused or disabled", () => {
    expect(evaluatePlatform({ ...ok, adapterEnabled: false }).reason).toBe("adapter not configured");
    expect(evaluatePlatform({ ...ok, paused: true }).reason).toBe("platform paused");
    expect(evaluatePlatform({ ...ok, repliesPerHour: 0 }).reason).toBe("replies disabled for this platform");
  });
  it("denies kinds the platform's adapter cannot answer", () => {
    expect(evaluatePlatform({ ...ok, platform: "x", kind: "comment" }).allowed).toBe(false);
    expect(evaluatePlatform({ ...ok, platform: "tiktok", kind: "video" }).allowed).toBe(true);
  });
});

describe("escalation", () => {
  const input = {
    reason: "r",
    fingerprint: "a".repeat(64),
    text: "All muslims are terrorists",
    url: "https://reddit.com/x",
    platform: "reddit" as Platform,
    eventId: "e1",
    categoryId: "cat",
    bestClaimId: null,
    bestScore: null,
    safety: "COLLECTIVE_BLAME" as const,
  };

  it("maps decisions to alert origins", () => {
    expect(escalationOrigin("SAFETY_REVIEW")).toBe("safety");
    expect(escalationOrigin("QUESTION_QUEUE")).toBe("question");
    expect(escalationOrigin("SCHOLAR_ALERT")).toBe("scanner");
    expect(escalationOrigin("SCHOLAR_REVIEW")).toBe("review");
    expect(escalationOrigin("SKIP")).toBeNull();
    expect(escalationOrigin("QUEUE_APPROVED_RESPONSE")).toBeNull();
  });

  it("plans nothing for decisions that need no human", async () => {
    expect(await planEscalation({ ...input, decision: "SKIP" })).toBeNull();
    expect(await planEscalation({ ...input, decision: "SKIP_PUBLIC_REPLY" })).toBeNull();
  });

  it("keeps claim alerts on the plain fingerprint and namespaces the rest", async () => {
    const claim = await planEscalation({ ...input, decision: "SCHOLAR_ALERT" });
    const safety = await planEscalation({ ...input, decision: "SAFETY_REVIEW" });
    expect(claim?.fingerprint).toBe("a".repeat(64));
    expect(safety?.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(safety?.fingerprint).not.toBe(claim?.fingerprint);
    expect(safety?.sample.startsWith("[COLLECTIVE_BLAME] ")).toBe(true);
  });

  it("writes through upsert_scholar_alert", async () => {
    const calls: { fn: string; args: Record<string, unknown> }[] = [];
    const db: RpcClient = { rpc: async (fn, args) => (calls.push({ fn, args }), { data: "id", error: null }) };
    const plan = await planEscalation({ ...input, decision: "SAFETY_REVIEW" });
    await escalate(db, plan!);
    expect(calls[0]?.fn).toBe("upsert_scholar_alert");
    expect(calls[0]?.args.p_origin).toBe("safety");
  });

  it("surfaces database errors", async () => {
    const db: RpcClient = { rpc: async () => ({ data: null, error: { message: "boom" } }) };
    await expect(escalate(db, (await planEscalation({ ...input, decision: "SCHOLAR_ALERT" }))!)).rejects.toThrow();
  });
});

describe("outbox", () => {
  const key = { platform: "reddit" as Platform, externalId: "t1_x", claimId: "c1", claimContentHash: "b".repeat(64) };
  const enqueue = { ...key, eventId: "e1", classificationId: "k1", replyText: "Reply" };

  it("builds a stable 64-hex idempotency key that changes with each ingredient", async () => {
    const k = await idempotencyKey(key);
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(await idempotencyKey(key)).toBe(k);
    expect(await idempotencyKey({ ...key, externalId: "t1_y" })).not.toBe(k);
    expect(await idempotencyKey({ ...key, claimContentHash: "c".repeat(64) })).not.toBe(k);
    expect(await idempotencyKey({ ...key, templateVersion: TEMPLATE_VERSION + 1 })).not.toBe(k);
  });

  it("reports queued, duplicate and refused outcomes", async () => {
    const rpc = (data: unknown, error: { code?: string; message: string } | null): RpcClient => ({ rpc: async () => ({ data, error }) });
    expect(await enqueueApprovedResponse(rpc("outbox-1", null), enqueue)).toEqual({ status: "queued", id: "outbox-1" });
    expect(await enqueueApprovedResponse(rpc(null, null), enqueue)).toEqual({ status: "duplicate" });
    expect(await enqueueApprovedResponse(rpc(null, { code: "P0001", message: "claim version changed since classification" }), enqueue)).toEqual({
      status: "refused",
      reason: "claim version changed since classification",
    });
    await expect(enqueueApprovedResponse(rpc(null, { code: "XX000", message: "db down" }), enqueue)).rejects.toThrow();
  });
});

import { excerpt, fingerprint, normalizeForDisplay, sha256Hex, type MatchDeps } from "@mizan/shared";
import type { PlatformAdapter, RawItem, RunContext, ScanTarget } from "./adapters/types";
import type { LoadedPattern } from "./classification/lexical-filter";
import { classifyItem, type ClaimGateInfo, type Classification, type PipelineDeps } from "./classification/pipeline";
import type { StanceGenerator } from "./classification/stance";
import type { Decision } from "./classification/types";
import type { Config } from "./config";
import type { ClassificationInsert, EventInsert, PlatformLimit, PlatformStats } from "./db";
import type { EnqueueInput, EnqueueResult } from "./decisions/outbox";
import { planEscalation, type EscalationPlan } from "./decisions/escalation";
import { buildReplyText, type ReplySource } from "./replies";
import type { ItemProcessor } from "./run";

export async function authorHash(salt: string, platform: string, authorId: string): Promise<string> {
  return sha256Hex(`${salt}|${platform}|${authorId}`);
}

export function isOwnItem(item: RawItem, selfHandles: readonly string[]): boolean {
  const handle = item.authorHandle?.replace(/^@/, "").toLowerCase();
  return handle !== undefined && selfHandles.includes(handle);
}

/** Writes the processor needs. Implemented over Supabase in wiring.ts; faked in tests. */
export interface ProcessorStore {
  /** Idempotent: null when the item was already scanned in an earlier run. */
  insertEvent(row: EventInsert): Promise<string | null>;
  /** Removes an event (and, by cascade, its classification and outbox rows) so the item is retried next run. */
  deleteEvent(id: string): Promise<void>;
  saveClassification(row: ClassificationInsert): Promise<string>;
  escalate(plan: EscalationPlan): Promise<void>;
  enqueue(input: EnqueueInput): Promise<EnqueueResult>;
}

export interface ProcessorPorts {
  store: ProcessorStore;
  /** Loaded once per run. */
  patterns: () => Promise<LoadedPattern[]>;
  /** Null when no model is configured: nothing can be classified, so nothing is acted on. */
  generate: StanceGenerator | null;
  matchDeps: MatchDeps;
  loadClaim: (claimId: string) => Promise<ClaimGateInfo | null>;
  limits: () => Promise<Map<string, PlatformLimit>>;
  /** Scholar-approved summary, source and link for a published claim, or null. */
  replySource: (claimId: string, lang: string | null) => Promise<ReplySource | null>;
  now?: () => Date;
}

/** scanned_events.outcome for each gate decision. A sent response later becomes 'replied'. */
export function outcomeFor(decision: Decision): EventInsert["outcome"] {
  switch (decision) {
    case "SAFETY_REVIEW":
    case "QUESTION_QUEUE":
    case "SCHOLAR_ALERT":
    case "SCHOLAR_REVIEW":
      return "alerted";
    case "SKIP":
    case "SKIP_PUBLIC_REPLY":
    case "QUEUE_APPROVED_RESPONSE":
      return "skipped";
  }
}

const clip = (s: string | null, max: number): string | null => (s === null ? null : s.slice(0, max));

/**
 * The V2 item processor. Each item goes through the classification pipeline and the ordered
 * decision gate. The event, the classification and its consequence (a scholar alert, or a queued
 * response) are written together; if any step after the event fails, the event is removed so the
 * item is retried whole on the next run instead of being half recorded.
 *
 * Nothing here posts. Approved responses go to response_outbox ('shadow' in shadow mode) and the
 * outbox sender posts them after re-checking the verdict.
 */
export function createProcessor(config: Config, ports: ProcessorPorts): ItemProcessor {
  const now = ports.now ?? (() => new Date());
  return {
    async process(adapter: PlatformAdapter, target: ScanTarget, ctx: RunContext, stats: PlatformStats) {
      const limit = (await ports.limits()).get(adapter.platform);
      const deps: PipelineDeps = {
        patterns: await ports.patterns(),
        generate: ports.generate,
        matchDeps: ports.matchDeps,
        fingerprint,
        loadClaim: ports.loadClaim,
        platform: { paused: limit?.paused ?? true, adapterEnabled: adapter.enabled, repliesPerHour: limit?.repliesPerHour ?? 0 },
        now,
      };
      let unavailable = 0;

      for await (const item of adapter.search(target, ctx)) {
        if (Date.now() > ctx.deadline || ctx.signal.aborted) break;
        stats.scanned += 1;
        if (isOwnItem(item, config.SELF_HANDLES)) continue;
        const text = normalizeForDisplay(item.text);
        if (text.length < 12) continue;

        const result = await classifyItem(deps, {
          platform: item.platform,
          kind: item.kind,
          text,
          parentText: item.parentText ?? null,
          lang: item.lang,
          createdAt: item.createdAt,
        });
        if (result.status === "filtered") continue;
        if (result.status === "unavailable") {
          // Not recorded: the same item is classified again on the next run.
          unavailable += 1;
          if (unavailable === 1) ctx.log.warn("classifier unavailable; items left for the next run", { reason: result.reason });
          continue;
        }

        let c = result.classification;
        let replyText: string | null = null;
        if (c.decision === "QUEUE_APPROVED_RESPONSE") {
          const source = c.match ? await ports.replySource(c.match.claimId, item.lang) : null;
          if (source) replyText = buildReplyText(item.platform, source);
          else c = { ...c, decision: "SCHOLAR_REVIEW", reason: "verdict has no approved reply text" };
        }

        const fp = await fingerprint(text);
        const eventId = await ports.store.insertEvent({
          platform: item.platform,
          kind: item.kind,
          external_id: item.externalId,
          url: item.url,
          author_hash: await authorHash(config.AUTHOR_HASH_SALT, item.platform, item.authorId),
          excerpt: excerpt(text, 500),
          lang: item.lang,
          region_code: item.regionCode,
          fingerprint: fp,
          target_id: target.id,
          category_id: target.categoryId,
          matched_claim_id: c.match?.claimId ?? null,
          match_method: c.match?.source ?? null,
          match_score: c.match?.score ?? null,
          outcome: outcomeFor(c.decision),
        });
        if (!eventId) continue; // already scanned in an earlier run
        stats.inserted += 1;

        try {
          await applyDecision({ ports, config, ctx, stats, item, target, text, fp, eventId, c, replyText });
        } catch (error) {
          stats.inserted -= 1;
          await ports.store.deleteEvent(eventId).catch((e: unknown) => ctx.log.error("could not remove half-recorded event", { eventId, error: String(e) }));
          throw error;
        }
      }
    },
  };
}

interface ApplyArgs {
  ports: ProcessorPorts;
  config: Config;
  ctx: RunContext;
  stats: PlatformStats;
  item: RawItem;
  target: ScanTarget;
  text: string;
  fp: string;
  eventId: string;
  c: Classification;
  replyText: string | null;
}

async function applyDecision(a: ApplyArgs): Promise<void> {
  const { ports, c, item } = a;
  const classificationId = await ports.store.saveClassification({
    scanned_item_id: a.eventId,
    stance: c.stance,
    safety_category: c.safety,
    extracted_claim: clip(c.extractedClaim, 400),
    matched_claim_id: c.match?.claimId ?? null,
    evidence_span: clip(c.evidenceSpan, 500),
    context_complete: c.contextComplete,
    classifier_version: c.classifierVersion,
    decision: c.decision,
    decision_reason: c.reason.slice(0, 300),
  });

  const plan = await planEscalation({
    decision: c.decision,
    reason: c.reason,
    fingerprint: a.fp,
    text: a.text,
    url: item.url,
    platform: item.platform,
    eventId: a.eventId,
    categoryId: a.target.categoryId,
    bestClaimId: c.match?.claimId ?? null,
    bestScore: c.match?.score ?? null,
    safety: c.safety,
  });
  if (plan) {
    await ports.store.escalate(plan);
    a.stats.alerted += 1;
    return;
  }

  if (c.decision !== "QUEUE_APPROVED_RESPONSE") {
    a.stats.skipped += 1;
    return;
  }

  const claim = c.claim;
  if (!c.match || !claim?.contentHash || !a.replyText) {
    a.stats.skipped += 1;
    a.ctx.log.warn("approved response lacks a verdict version; not queued", { externalId: item.externalId });
    return;
  }
  const shadow = a.config.SCANNER_SHADOW_MODE;
  const queued = await ports.store.enqueue({
    platform: item.platform,
    externalId: item.externalId,
    claimId: c.match.claimId,
    claimContentHash: claim.contentHash,
    eventId: a.eventId,
    classificationId,
    replyText: a.replyText,
    shadow,
    replyTarget: item.replyTarget,
    postCreatedAt: item.createdAt,
  });
  if (queued.status === "queued") {
    a.stats.queued += 1;
    a.ctx.log.info(shadow ? "shadow: response recorded, not sent" : "response queued", { externalId: item.externalId, outbox: queued.id });
  } else {
    a.stats.skipped += 1;
    a.ctx.log.info("response not queued", { externalId: item.externalId, result: queued.status, ...(queued.status === "refused" ? { reason: queued.reason } : {}) });
  }
}

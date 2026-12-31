import { sha256Hex, type Platform } from "@mizan/shared";
import type { Decision, SafetyCategory } from "../classification/types";

/** scholar_alerts.origin values written by the V2 gate. */
export type AlertOrigin = "scanner" | "safety" | "question" | "review";

const ORIGIN_BY_DECISION: Partial<Record<Decision, AlertOrigin>> = {
  SAFETY_REVIEW: "safety",
  QUESTION_QUEUE: "question",
  SCHOLAR_ALERT: "scanner",
  SCHOLAR_REVIEW: "review",
};

export interface EscalationInput {
  decision: Decision;
  reason: string;
  /** Fingerprint of the item's text (64 hex). */
  fingerprint: string;
  text: string;
  url: string;
  platform: Platform;
  eventId: string;
  categoryId: string | null;
  bestClaimId: string | null;
  bestScore: number | null;
  safety: SafetyCategory;
}

export interface EscalationPlan {
  origin: AlertOrigin;
  /** Unique key of the open alert. Namespaced by origin so a safety alert and a claim alert for the same text stay separate. */
  fingerprint: string;
  sample: string;
  rpcArgs: {
    p_fingerprint: string;
    p_sample: string;
    p_sample_url: string;
    p_platform: Platform;
    p_origin: AlertOrigin;
    p_event: string;
    p_category: string | null;
    p_best: string | null;
    p_score: number | null;
  };
}

export function escalationOrigin(decision: Decision): AlertOrigin | null {
  return ORIGIN_BY_DECISION[decision] ?? null;
}

const SAMPLE_MAX = 1000;

/** What to write to scholar_alerts for a decision, or null when the decision needs no human. */
export async function planEscalation(i: EscalationInput): Promise<EscalationPlan | null> {
  const origin = escalationOrigin(i.decision);
  if (!origin) return null;
  const fingerprint = origin === "scanner" ? i.fingerprint : await sha256Hex(`${origin}|${i.fingerprint}`);
  // Scholars need to see why: the first line says what the gate decided and why.
  const header = origin === "safety" ? `[${i.safety}] ` : origin === "review" ? "[needs scholar review] " : origin === "question" ? "[question] " : "";
  const sample = `${header}${i.text}`.slice(0, SAMPLE_MAX);
  return {
    origin,
    fingerprint,
    sample,
    rpcArgs: {
      p_fingerprint: fingerprint,
      p_sample: sample,
      p_sample_url: i.url,
      p_platform: i.platform,
      p_origin: origin,
      p_event: i.eventId,
      p_category: i.categoryId,
      p_best: i.bestClaimId,
      p_score: i.bestScore,
    },
  };
}

/** Minimal slice of the Supabase client the escalation needs, so it can be tested with a fake. */
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
}

export async function escalate(db: RpcClient, plan: EscalationPlan): Promise<void> {
  const { error } = await db.rpc("upsert_scholar_alert", plan.rpcArgs);
  if (error) throw new Error(`alert upsert failed: ${error.message}`);
}

import { z } from "zod";
import {
  AiUnavailable,
  ProviderError,
  cacheKey,
  geminiEmbedding,
  matchClaim,
  type Candidate,
  type EmbeddingProvider,
  type MatchDeps,
  type MatchOutcome,
} from "@mizan/shared";
import type { Config } from "./config";
import type { Db } from "./db";
import type { ClaimReplyInfo } from "./engine";

const RpcCandidate = z.object({ claim_id: z.string().uuid(), slug: z.string(), similarity: z.coerce.number() });
const toCandidates = (data: unknown): Candidate[] =>
  z
    .array(RpcCandidate)
    .catch([])
    .parse(data)
    .map((r) => ({ claimId: r.claim_id, slug: r.slug, similarity: Math.max(0, Math.min(1, r.similarity)) }));

const vectorLiteral = (v: readonly number[]) => `[${v.join(",")}]`;

function parseVector(value: unknown): number[] | null {
  if (typeof value !== "string") return Array.isArray(value) ? (value as number[]) : null;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((x) => typeof x === "number") ? parsed : null;
  } catch {
    return null;
  }
}

const DEFAULT_DAILY_BUDGET = 200_000;

/** DB-first embeddings with the same ai_cache keys as the web app, plus the shared daily token budget. */
export function createEmbedder(db: Db, config: Config): ((text: string) => Promise<number[]>) | null {
  const provider: EmbeddingProvider | null = config.GEMINI_API_KEY
    ? geminiEmbedding({ apiKey: config.GEMINI_API_KEY, model: config.GEMINI_EMBEDDING_MODEL })
    : null;
  const budget = Number(process.env.AI_DAILY_TOKEN_BUDGET ?? DEFAULT_DAILY_BUDGET) || DEFAULT_DAILY_BUDGET;

  return async (text: string) => {
    const model = provider?.model ?? config.GEMINI_EMBEDDING_MODEL;
    const key = await cacheKey("embedding", model, text);
    const { data: cached } = await db.from("ai_cache").select("embedding").eq("cache_key", key).maybeSingle();
    const hit = parseVector((cached as { embedding?: unknown } | null)?.embedding);
    if (hit) {
      await db.rpc("ai_cache_hit", { p_key: key });
      return hit;
    }
    if (!provider) throw new AiUnavailable("no embedding provider configured");
    const { data: used } = await db.rpc("ai_tokens_today");
    if (Number(used ?? 0) >= budget) throw new AiUnavailable("daily AI budget reached");
    try {
      const { vector, tokens } = await provider.embed(text);
      await db.rpc("record_ai_usage", { p_provider: "gemini", p_tokens: tokens });
      await db.from("ai_cache").upsert({
        cache_key: key,
        task: "embedding",
        model,
        input_preview: text.slice(0, 280),
        output: { dimensions: vector.length },
        embedding: vectorLiteral(vector),
      });
      return vector;
    } catch (error) {
      if (error instanceof ProviderError && error.quota) throw new AiUnavailable("embedding quota exhausted");
      throw error;
    }
  };
}

export function scannerMatchDeps(db: Db, embed: ((text: string) => Promise<number[]>) | null): MatchDeps {
  return {
    async exact(fp) {
      const { data } = await db.from("verified_claims").select("id, slug").eq("fingerprint", fp).eq("status", "published").maybeSingle();
      const row = z.object({ id: z.string().uuid(), slug: z.string() }).safeParse(data);
      if (row.success) return { claimId: row.data.id, slug: row.data.slug, similarity: 1 };
      const { data: q } = await db
        .from("quote_attributions")
        .select("claim_id, claim:verified_claims!inner(slug, status)")
        .eq("fingerprint", fp)
        .eq("claim.status", "published")
        .maybeSingle();
      const quote = z.object({ claim_id: z.string().uuid(), claim: z.object({ slug: z.string() }) }).safeParse(q);
      return quote.success ? { claimId: quote.data.claim_id, slug: quote.data.claim.slug, similarity: 1 } : null;
    },
    async semantic(text) {
      if (!embed) throw new AiUnavailable("no embedder");
      const vector = await embed(text);
      const { data, error } = await db.rpc("match_claims", { q: vectorLiteral(vector), k: 5, min_sim: 0.5 });
      if (error) throw new Error(`match_claims failed: ${error.message}`);
      return { candidates: toCandidates(data), aiUsed: true };
    },
    async trigram(text) {
      const { data } = await db.rpc("trigram_claims", { q: text.slice(0, 1000), k: 5 });
      return toCandidates(data);
    },
  };
}

export async function matchItem(deps: MatchDeps, text: string, fp: string): Promise<MatchOutcome> {
  return matchClaim(deps, text, fp);
}

export async function loadReplyInfo(db: Db, claimId: string): Promise<ClaimReplyInfo | null> {
  const { data } = await db.from("verified_claims").select("id, slug, auto_reply_enabled, status").eq("id", claimId).maybeSingle();
  const row = z.object({ id: z.string().uuid(), slug: z.string(), auto_reply_enabled: z.boolean(), status: z.string() }).safeParse(data);
  if (!row.success || row.data.status !== "published") return null;
  return { claimId: row.data.id, slug: row.data.slug, autoReplyEnabled: row.data.auto_reply_enabled };
}

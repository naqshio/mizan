/** Similarity thresholds shared by the public verifier and the scanner (R2.3, R5.6). */
export const MATCH_THRESHOLD = 0.9;
export const POSSIBLE_THRESHOLD = 0.75;

export interface Candidate {
  claimId: string;
  slug: string;
  similarity: number;
}

export type MatchStatus = "matched" | "possible_match" | "not_yet_verified" | "paused";
export type MatchMethodName = "exact" | "semantic" | "trigram" | "none";

export interface MatchOutcome {
  status: MatchStatus;
  method: MatchMethodName;
  best: Candidate | null;
  candidates: Candidate[];
  aiUsed: boolean;
}

export function classifySimilarity(similarity: number | null): Exclude<MatchStatus, "paused"> {
  if (similarity === null) return "not_yet_verified";
  if (similarity >= MATCH_THRESHOLD) return "matched";
  if (similarity >= POSSIBLE_THRESHOLD) return "possible_match";
  return "not_yet_verified";
}

export interface MatchDeps {
  exact(fingerprint: string): Promise<Candidate | null>;
  /** Throws AiUnavailable (or any error with `aiUnavailable: true`) when embeddings cannot be produced. */
  semantic(text: string): Promise<{ candidates: Candidate[]; aiUsed: boolean }>;
  trigram(text: string): Promise<Candidate[]>;
}

export class AiUnavailable extends Error {
  readonly aiUnavailable = true;
  constructor(message = "AI unavailable") {
    super(message);
    this.name = "AiUnavailable";
  }
}

function isAiUnavailable(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { aiUnavailable?: unknown }).aiUnavailable === true;
}

/**
 * Exact fingerprint first (free), then semantic search. If AI is unavailable, falls back to
 * trigram candidates and reports "paused": trigram scores never produce a "matched" verdict.
 */
export async function matchClaim(deps: MatchDeps, text: string, fingerprintHex: string): Promise<MatchOutcome> {
  const exact = await deps.exact(fingerprintHex);
  if (exact) return { status: "matched", method: "exact", best: exact, candidates: [exact], aiUsed: false };

  try {
    const { candidates, aiUsed } = await deps.semantic(text);
    const sorted = [...candidates].sort((a, b) => b.similarity - a.similarity);
    const best = sorted[0] ?? null;
    const status = classifySimilarity(best?.similarity ?? null);
    return { status, method: best ? "semantic" : "none", best: status === "not_yet_verified" ? null : best, candidates: sorted, aiUsed };
  } catch (error) {
    if (!isAiUnavailable(error)) throw error;
    const candidates = (await deps.trigram(text)).sort((a, b) => b.similarity - a.similarity);
    return { status: "paused", method: candidates.length > 0 ? "trigram" : "none", best: null, candidates, aiUsed: false };
  }
}

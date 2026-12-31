import { AiUnavailable, MATCH_THRESHOLD, POSSIBLE_THRESHOLD, matchClaim, type MatchDeps } from "@mizan/shared";
import { patternHits, type LoadedPattern } from "./lexical-filter";
import { normalizeText } from "./normalize";
import { extractVerseRefs, type VerseRef } from "./verse-reference";

export type MatchSource = "exact" | "pattern" | "semantic";

export interface ClaimMatch {
  claimId: string;
  slug: string | null;
  source: MatchSource;
  score: number;
  /** "strong" matches can be acted on; "possible" ones only go to a scholar. */
  strength: "strong" | "possible";
}

/** Confidence given to each kind of scholar-reviewed pattern. */
export const PATTERN_SCORE = { phrase: 0.97, keywords: 0.93, verse_ref: MATCH_THRESHOLD } as const;

/** Best pattern match per claim: which of the claim's patterns fired and how strong the strongest is. */
export function matchPatterns(normalizedTexts: readonly string[], refs: readonly VerseRef[], patterns: readonly LoadedPattern[]): Map<string, number> {
  const best = new Map<string, number>();
  for (const text of normalizedTexts) {
    for (const p of patterns) {
      if (patternHits(text, [p], refs).length === 0) continue;
      const score = PATTERN_SCORE[p.type];
      if (score > (best.get(p.claimId) ?? 0)) best.set(p.claimId, score);
    }
  }
  return best;
}

export interface MatchInput {
  /** The post's text. */
  text: string;
  /** The claim the classifier extracted; semantic matching uses it in preference to the whole post. */
  extractedClaim: string | null;
  patterns: readonly LoadedPattern[];
  deps: MatchDeps;
  fingerprint: (text: string) => Promise<string>;
  slugFor?: (claimId: string) => string | null;
}

/**
 * Finds the verified claim a post is making, using three independent signals in order of
 * reliability: exact fingerprint, scholar-reviewed patterns, then semantic similarity. A claim is
 * "strong" at >= 0.90 (or a pattern) and "possible" from 0.75. If embeddings are unavailable the
 * pattern and exact signals still work and the result is never promoted from trigram scores.
 */
export async function matchVerifiedClaim(input: MatchInput): Promise<ClaimMatch | null> {
  const texts = [input.text, ...(input.extractedClaim ? [input.extractedClaim] : [])];
  const normalized = texts.map(normalizeText);
  const refs = texts.flatMap((t) => extractVerseRefs(t));
  const candidates: ClaimMatch[] = [];
  const slugFor = input.slugFor ?? (() => null);

  for (const [claimId, score] of matchPatterns(normalized, refs, input.patterns)) {
    candidates.push({ claimId, slug: slugFor(claimId), source: "pattern", score, strength: "strong" });
  }

  const probe = input.extractedClaim ?? input.text;
  let outcome;
  try {
    outcome = await matchClaim(input.deps, probe, await input.fingerprint(probe));
  } catch (error) {
    if (!(error instanceof AiUnavailable)) throw error;
    outcome = null;
  }
  if (outcome?.best && (outcome.method === "exact" || outcome.method === "semantic")) {
    const { best } = outcome;
    if (outcome.method === "exact") candidates.push({ claimId: best.claimId, slug: best.slug, source: "exact", score: 1, strength: "strong" });
    else if (best.similarity >= POSSIBLE_THRESHOLD) {
      candidates.push({ claimId: best.claimId, slug: best.slug, source: "semantic", score: best.similarity, strength: best.similarity >= MATCH_THRESHOLD ? "strong" : "possible" });
    }
  }

  if (candidates.length === 0) return null;
  const rank: Record<MatchSource, number> = { exact: 3, pattern: 2, semantic: 1 };
  candidates.sort((a, b) => b.score - a.score || rank[b.source] - rank[a.source]);
  const top = candidates[0];
  if (!top) return null;
  // Two strong signals pointing at different claims are a conflict, not a match: let a scholar choose.
  const rival = candidates.find((c) => c.claimId !== top.claimId && c.strength === "strong");
  return top.strength === "strong" && rival ? { ...top, strength: "possible" } : top;
}

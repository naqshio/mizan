import { normalizeText, words } from "./normalize";
import { extractVerseRefs, type VerseRef } from "./verse-reference";
import { CLAIM_TOPICS, COLLECTIVE_QUANTIFIERS, COLLECTIVE_SUBJECTS, NEGATIVE_NOUNS, PARTIAL_QUOTES, RELIGION, TARGET_GROUPS } from "./lexicon";

/** An active, scholar-reviewed claim pattern, normalized once when loaded. */
export interface LoadedPattern {
  claimId: string;
  type: "phrase" | "keywords" | "verse_ref";
  /** Normalized phrase, keyword list (space separated) or "9:5". */
  normalized: string;
  language: string;
}

export interface LexicalSignals {
  religion: boolean;
  targetGroup: boolean;
  topic: boolean;
  verseRefs: VerseRef[];
  partialQuote: boolean;
  collective: boolean;
  patternClaimIds: string[];
}

export interface LexicalResult {
  pass: boolean;
  /** Why the text was dropped, or the strongest reason it passed. */
  reason: string;
  normalized: string;
  signals: LexicalSignals;
}

const MIN_WORDS = 4;
const MIN_CHARS = 20;

const WORD = String.raw`(?<![\p{L}\p{N}])`;
// Terms match at a word start and may carry a short suffix ("muslim" -> "muslims", Turkish "kuran'ı").
const termCache = new Map<string, RegExp>();
function termRegex(term: string): RegExp {
  let re = termCache.get(term);
  if (!re) {
    re = new RegExp(`${WORD}${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[\\p{L}]{0,4}(?![\\p{L}\\p{N}])`, "u");
    termCache.set(term, re);
  }
  return re;
}

export function containsTerm(normalized: string, term: string): boolean {
  return termRegex(term).test(normalized);
}

export function containsAny(normalized: string, terms: readonly string[]): boolean {
  return terms.some((t) => containsTerm(normalized, t));
}

/** Substring match for long fragments and quantifiers, which are specific enough on their own. */
function containsPhrase(normalized: string, phrase: string): boolean {
  return normalized.includes(phrase);
}

const wholeCache = new Map<string, RegExp>();
/** Phrase match with word boundaries on both sides and no suffix tolerance ("paki" must not match "pakistan"). */
export function containsWholePhrase(normalized: string, phrase: string): boolean {
  let re = wholeCache.get(phrase);
  if (!re) {
    re = new RegExp(`${WORD}${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u");
    wholeCache.set(phrase, re);
  }
  return re.test(normalized);
}

/** "<group> are <insult>" in canonical form ("muslim are terrorist"). */
export function hasCollectivePredicate(normalized: string): boolean {
  for (const subject of COLLECTIVE_SUBJECTS) {
    for (const noun of NEGATIVE_NOUNS) {
      if (new RegExp(`${WORD}${subject}\\w{0,3}\\s+(?:are|is|r)\\s+(?:all\\s+|the\\s+|just\\s+)?${noun}\\b`, "u").test(normalized)) return true;
    }
  }
  return false;
}

export function patternHits(normalized: string, patterns: readonly LoadedPattern[], refs: readonly VerseRef[]): string[] {
  const hits = new Set<string>();
  const present = new Set(words(normalized));
  for (const p of patterns) {
    if (p.type === "phrase" && p.normalized.length >= 2 && normalized.includes(p.normalized)) hits.add(p.claimId);
    else if (p.type === "keywords") {
      const needed = p.normalized.split(" ").filter(Boolean);
      if (needed.length > 0 && needed.every((w) => present.has(w))) hits.add(p.claimId);
    } else if (p.type === "verse_ref") {
      const want = refs.map((r) => `${r.surah}:${r.ayahStart}${r.ayahEnd > r.ayahStart ? `-${r.ayahEnd}` : ""}`);
      if (want.includes(p.normalized)) hits.add(p.claimId);
    }
  }
  return [...hits];
}

/**
 * Local pre-filter that runs before any model call. A text passes when it is about Islam or a
 * targeted community AND carries a concrete signal: a Quran reference, a known partial quote, a
 * scholar-reviewed claim pattern, a collective-blame construction, or a violence/conversion topic.
 * Recall matters more than precision here, because the model decides the stance next.
 */
export function lexicalFilter(text: string, patterns: readonly LoadedPattern[] = []): LexicalResult {
  const normalized = normalizeText(text);
  const verseRefs = extractVerseRefs(text);
  const signals: LexicalSignals = {
    religion: containsAny(normalized, RELIGION),
    targetGroup: containsAny(normalized, TARGET_GROUPS),
    topic: containsAny(normalized, CLAIM_TOPICS),
    verseRefs,
    partialQuote: PARTIAL_QUOTES.some((q) => containsPhrase(normalized, q)),
    collective: COLLECTIVE_QUANTIFIERS.some((q) => containsPhrase(normalized, q)) || hasCollectivePredicate(normalized),
    patternClaimIds: patternHits(normalized, patterns, verseRefs),
  };
  const result = (pass: boolean, reason: string): LexicalResult => ({ pass, reason, normalized, signals });

  const wordCount = words(normalized).length;
  const hasStrongSignal = verseRefs.length > 0 || signals.partialQuote || signals.patternClaimIds.length > 0;
  if (!hasStrongSignal && (normalized.length < MIN_CHARS || wordCount < MIN_WORDS)) return result(false, "too short");
  // Mostly links or mentions: nothing to classify.
  if (!hasStrongSignal && normalized.replace(/https?:\/\/\S+|@\w+/g, "").trim().length < MIN_CHARS) return result(false, "only links or mentions");

  if (signals.patternClaimIds.length > 0) return result(true, "matches a reviewed claim pattern");
  if (signals.partialQuote) return result(true, "contains a known partial quote");
  if (!signals.religion && !signals.targetGroup) return result(false, "not about Islam or a targeted community");
  if (verseRefs.length > 0) return result(true, "cites a Quran verse");
  if (signals.collective) return result(true, "collective statement about a community");
  if (signals.topic) return result(true, "violence, conversion or sharia topic");
  return result(false, "no claim signal");
}

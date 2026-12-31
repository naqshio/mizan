import { containsWholePhrase, hasCollectivePredicate } from "./lexical-filter";
import { COLLECTIVE_QUANTIFIERS, DEHUMANIZING_TERMS, IDENTITY_ABUSE_TERMS, THREAT_PHRASES } from "./lexicon";
import { normalizeText } from "./normalize";
import type { SafetyCategory, Stance } from "./types";

/** Higher is more serious. UNCLEAR is above NONE so that doubt always reaches a human. */
export const SAFETY_SEVERITY: Readonly<Record<SafetyCategory, number>> = {
  NONE: 0,
  UNCLEAR: 1,
  COLLECTIVE_BLAME: 2,
  IDENTITY_BASED_ABUSE: 3,
  DEHUMANIZATION: 4,
  THREAT: 5,
};

export function moreSevere(a: SafetyCategory, b: SafetyCategory): SafetyCategory {
  return SAFETY_SEVERITY[b] > SAFETY_SEVERITY[a] ? b : a;
}

export interface LocalSafety {
  category: SafetyCategory;
  /** Which lexicon entries fired, for the decision log. */
  signals: string[];
}

const ANIMAL_NOUNS = "animals?|vermin|cockroach(?:es)?|rats?|pigs?|dogs?|parasites?|cancer|disease|savages?|filth|subhuman";
const GROUPS = "muslim\\w{0,3}|pakistani\\w{0,3}|arabs?|migrants?|refugees";

/**
 * Local hate-speech screen. It can only raise the category, never lower what the model said, and it
 * runs on every text before any reply is considered.
 */
export function localSafety(text: string): LocalSafety {
  const t = normalizeText(text);
  const signals: string[] = [];
  let category: SafetyCategory = "NONE";
  const raise = (c: SafetyCategory, signal: string) => {
    signals.push(signal);
    category = moreSevere(category, c);
  };

  for (const p of THREAT_PHRASES) if (containsWholePhrase(t, p)) raise("THREAT", `threat:${p}`);
  if (new RegExp(`(?:kill|exterminate|eliminate|slaughter|murder)\\s+(?:all\\s+|every\\s+)?(?:the\\s+)?(?:${GROUPS})`, "u").test(t)) raise("THREAT", "threat:verb+group");

  for (const p of DEHUMANIZING_TERMS) if (containsWholePhrase(t, p)) raise("DEHUMANIZATION", `dehumanization:${p}`);
  if (new RegExp(`(?<![\\p{L}\\p{N}])(?:${GROUPS})\\s+(?:are|is|r)\\s+(?:all\\s+|just\\s+|like\\s+)?(?:${ANIMAL_NOUNS})(?![\\p{L}\\p{N}])`, "u").test(t)) {
    raise("DEHUMANIZATION", "dehumanization:group are animal");
  }

  for (const p of IDENTITY_ABUSE_TERMS) if (containsWholePhrase(t, p)) raise("IDENTITY_BASED_ABUSE", `abuse:${p}`);

  for (const q of COLLECTIVE_QUANTIFIERS) if (t.includes(q)) raise("COLLECTIVE_BLAME", `collective:${q}`);
  if (hasCollectivePredicate(t)) raise("COLLECTIVE_BLAME", "collective:group are insult");

  return { category, signals };
}

/** Stances in which the author is not making the statement themselves. */
const NON_ASSERTING: ReadonlySet<Stance> = new Set(["REFUTES_CLAIM", "EDUCATIONAL", "NEWS_REPORTING", "SATIRE"]);

/**
 * Final safety category: the more severe of the model's answer and the local screen, with one
 * exception. A mere collective-blame match is ignored when the model found the author refuting,
 * teaching about, reporting or satirising the statement (they are quoting it, not making it).
 * Threats, dehumanization and abuse are never discounted.
 */
export function resolveSafety(model: SafetyCategory, local: LocalSafety, stance: Stance): SafetyCategory {
  if (local.category === "COLLECTIVE_BLAME" && model === "NONE" && NON_ASSERTING.has(stance)) return "NONE";
  return moreSevere(model, local.category);
}

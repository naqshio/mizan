/** Shared vocabulary of the V2 pipeline. Values match the CHECK constraints in migration 0018. */
export const STANCES = [
  "ASSERTS_CLAIM",
  "ENDORSES_CLAIM",
  "REFUTES_CLAIM",
  "EDUCATIONAL",
  "GENUINE_QUESTION",
  "QUOTING_WITHOUT_ENDORSEMENT",
  "NEWS_REPORTING",
  "OPINION_OR_CRITICISM",
  "SATIRE",
  "UNCLEAR",
] as const;
export type Stance = (typeof STANCES)[number];

export const SAFETY_CATEGORIES = ["NONE", "COLLECTIVE_BLAME", "IDENTITY_BASED_ABUSE", "DEHUMANIZATION", "THREAT", "UNCLEAR"] as const;
export type SafetyCategory = (typeof SAFETY_CATEGORIES)[number];

export const DECISIONS = [
  "SAFETY_REVIEW",
  "SKIP_PUBLIC_REPLY",
  "SKIP",
  "QUESTION_QUEUE",
  "SCHOLAR_ALERT",
  "SCHOLAR_REVIEW",
  "QUEUE_APPROVED_RESPONSE",
] as const;
export type Decision = (typeof DECISIONS)[number];

export const QUERY_FAMILIES = ["direct_claim", "verse_reference", "collective_blame", "partial_quote", "broad_topic"] as const;
export type QueryFamily = (typeof QUERY_FAMILIES)[number];

/** ur = Urdu script, ur-latn = Roman Urdu. */
export const SCAN_LANGUAGES = ["en", "ur", "ur-latn", "ar", "fr", "id", "tr"] as const;
export type ScanLanguage = (typeof SCAN_LANGUAGES)[number];

export const CLASSIFIER_VERSION = "stance-v1";

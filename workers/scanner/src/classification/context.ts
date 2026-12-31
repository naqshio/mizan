import { normalizeText, words } from "./normalize";
import type { VerseRef } from "./verse-reference";

export interface ContextInput {
  text: string;
  kind: "post" | "reel" | "video" | "comment";
  /** Text of the post or comment being replied to, when the adapter fetched it. */
  parentText?: string | null;
  verseRefs?: readonly VerseRef[];
}

export interface ContextAssessment {
  complete: boolean;
  reason: string;
}

/** Openers that point at something outside the text ("this is true", "exactly", "yeh sach hai"). */
const POINTING_OPENERS = new Set([
  "this", "that", "these", "those", "exactly", "true", "yes", "yep", "same", "correct", "right", "indeed", "agreed", "see", "look", "proof",
  "yeh", "ye", "wahi", "bilkul", "sahi", "haan", "ceci", "cela", "oui", "voila", "ini", "itu", "betul", "benar", "iya", "bu", "su", "evet", "dogru",
  "هذا", "هذه", "ذلك", "صحيح", "بالضبط", "نعم",
]);

const TRUNCATION = /(\.\.\.|\u2026)\s*$/;
const MIN_STANDALONE_WORDS = 8;

/**
 * Is there enough to judge what the author means? A short reply like "this is true" can only be
 * read against the comment above it; without that text the stance would be a guess, so the item is
 * marked incomplete and goes to a scholar instead of getting a reply.
 */
export function assessContext(input: ContextInput): ContextAssessment {
  const normalized = normalizeText(input.text);
  const w = words(normalized);
  const hasParent = typeof input.parentText === "string" && input.parentText.trim().length >= 10;
  const hasRef = (input.verseRefs?.length ?? 0) > 0;

  if (TRUNCATION.test(input.text.trim()) && w.length < 40) return { complete: false, reason: "text is cut off" };
  if (input.kind === "comment" && !hasParent) {
    const first = w[0] ?? "";
    if (POINTING_OPENERS.has(first) && w.length < 14 && !hasRef) return { complete: false, reason: "reply points at a post that was not captured" };
    if (w.length < MIN_STANDALONE_WORDS && !hasRef) return { complete: false, reason: "short reply without the post it answers" };
  }
  if (w.length < 3 && !hasRef) return { complete: false, reason: "too little text" };
  return { complete: true, reason: hasParent ? "parent text available" : "stands on its own" };
}

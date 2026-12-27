import { sha256Hex } from "./crypto";

const ARABIC_INDIC_DIGITS = /[\u0660-\u0669]/g;
const EXTENDED_ARABIC_DIGITS = /[\u06F0-\u06F9]/g;

/** Light normalization for storage and display: Unicode NFKC and collapsed whitespace. */
export function normalizeForDisplay(text: string): string {
  return text.normalize("NFKC").replace(/\s+/gu, " ").trim();
}

/**
 * Aggressive normalization used only to build match keys (R2.1):
 * - strips URLs and @mentions (they differ between reposts of the same claim)
 * - removes all combining marks: Latin accents and Arabic harakat, shadda, sukun, hamza marks
 * - folds Arabic/Urdu letter variants (alef forms, ya/alef maqsura, kaf/keheh, ta marbuta/ha)
 * - maps Arabic-Indic digits to ASCII, lowercases, drops punctuation and symbols
 */
export function matchKey(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/https?:\/\/\S+/giu, " ")
    .replace(/(^|\s)@[\p{L}\p{N}_.]+/gu, " ")
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/\u0640/gu, "") // tatweel
    .replace(/[\u0622\u0623\u0625\u0671\u0672\u0673]/gu, "\u0627") // alef variants -> alef
    .replace(/[\u0649\u06CC\u06D2]/gu, "\u064A") // alef maqsura, Farsi/Urdu ya, ya barree -> ya
    .replace(/\u06A9/gu, "\u0643") // keheh -> kaf
    .replace(/[\u0629\u06C3]/gu, "\u0647") // ta marbuta -> ha
    .replace(/[\u06C1\u06BE]/gu, "\u0647") // Urdu heh goal / do-chashmi -> ha
    .replace(ARABIC_INDIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(EXTENDED_ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

/** SHA-256 hex of the match key. Equal fingerprints mean "the same claim" for exact matching. */
export async function fingerprint(text: string): Promise<string> {
  return sha256Hex(matchKey(text));
}

/** Truncates on a word boundary, appending an ellipsis when shortened. */
export function excerpt(text: string, max: number): string {
  const clean = normalizeForDisplay(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, Math.max(1, max - 1));
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace >= max * 0.5 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

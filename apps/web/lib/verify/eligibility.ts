import { matchKey } from "@mizan/shared";

/** Filters out input too short or too repetitive to be a reviewable claim. */
export function isAlertEligible(text: string): boolean {
  const key = matchKey(text);
  const words = key.split(" ").filter((w) => w.length > 1);
  if (key.length < 20 || words.length < 4) return false;
  return new Set(words).size >= Math.min(4, words.length);
}

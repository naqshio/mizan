/** Splits a passage into [before, fragment, after] using stored character offsets (R2.9). */
export function splitPassage(passage: string, start: number, end: number): { before: string; fragment: string; after: string } {
  const s = Math.max(0, Math.min(start, passage.length));
  const e = Math.max(s, Math.min(end, passage.length));
  return { before: passage.slice(0, s), fragment: passage.slice(s, e), after: passage.slice(e) };
}

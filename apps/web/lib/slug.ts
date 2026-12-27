/** Readable URL slug from claim text (ASCII letters/digits; falls back to a random suffix). */
export function slugFromText(text: string, maxWords = 8): string {
  const base = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxWords)
    .join("-")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return base.length >= 3 ? base : "";
}

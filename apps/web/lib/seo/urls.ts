import { LANGUAGES, type Language } from "@mizan/shared/constants";

/** Query parameter that pins a page's language, giving each language its own crawlable URL. */
export const LANG_PARAM = "lang";

/** Path for one language variant; null means the x-default URL (language negotiated per visitor). */
export function localizedPath(path: string, lang: Language | null): string {
  if (!lang) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${LANG_PARAM}=${lang}`;
}

/** hreflang map for a path: one entry per MIZAN language plus x-default. */
export function languageAlternates(path: string, origin = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const lang of LANGUAGES) out[lang] = `${origin}${localizedPath(path, lang)}`;
  out["x-default"] = `${origin}${path}`;
  return out;
}

/** Every variant URL of a path (used for sitemaps and IndexNow). */
export function allVariantPaths(path: string): string[] {
  return [path, ...LANGUAGES.map((l) => localizedPath(path, l))];
}

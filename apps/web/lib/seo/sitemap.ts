import { languageAlternates, localizedPath } from "./urls";
import { LANGUAGES } from "@mizan/shared/constants";

export interface SitemapEntry {
  path: string;
  lastmod?: string | null;
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

function lastmod(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : `<lastmod>${d.toISOString()}</lastmod>`;
}

/**
 * urlset where every language variant is listed as its own <url>, each carrying the full
 * hreflang set (including itself and x-default), as search engines require.
 */
export function buildUrlset(origin: string, entries: readonly SitemapEntry[]): string {
  const urls: string[] = [];
  for (const entry of entries) {
    const alternates = Object.entries(languageAlternates(entry.path, origin))
      .map(([lang, href]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${xml(href)}"/>`)
      .join("");
    for (const lang of [null, ...LANGUAGES]) {
      urls.push(`<url><loc>${xml(`${origin}${localizedPath(entry.path, lang)}`)}</loc>${lastmod(entry.lastmod)}${alternates}</url>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
}

export function buildSitemapIndex(origin: string, segments: readonly { name: string; lastmod?: string | null }[]): string {
  const items = segments.map((s) => `<sitemap><loc>${xml(`${origin}/sitemaps/${s.name}.xml`)}</loc>${lastmod(s.lastmod)}</sitemap>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join("\n")}\n</sitemapindex>\n`;
}

export function xmlResponse(body: string): Response {
  return new Response(body, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400" },
  });
}

/** Public hub pages included in the static sitemap. */
export const STATIC_PATHS = [
  "/",
  "/verify",
  "/misconceptions",
  "/research",
  "/courses",
  "/timeline",
  "/digest",
  "/tools/transcript",
  "/tools/reel-script",
  "/report",
  "/extension",
  "/developers",
  "/engineering",
] as const;

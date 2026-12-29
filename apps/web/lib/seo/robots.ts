/** Crawlers named explicitly so their access is unambiguous; every other bot gets the same rules. */
export const CRAWLERS = ["Googlebot", "Bingbot", "GPTBot", "PerplexityBot", "ClaudeBot", "*"] as const;

/** Private areas. Social card images under /api/og/ stay crawlable so link previews work. */
export const DISALLOW = ["/admin", "/scholar", "/account", "/login", "/api/"] as const;
export const ALLOW = ["/", "/api/og/"] as const;

export function buildRobotsTxt(origin: string): string {
  const groups = CRAWLERS.map((ua) => [`User-agent: ${ua}`, ...ALLOW.map((p) => `Allow: ${p}`), ...DISALLOW.map((p) => `Disallow: ${p}`)].join("\n"));
  return [
    "# MIZAN by NAQSHIO: public verdicts, primary sources and courses may be indexed and cited.",
    ...groups,
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    `# AI assistants: a structured index of published verdicts is at ${origin}/llms.txt (full text: ${origin}/llms-full.txt)`,
    "",
  ].join("\n\n");
}

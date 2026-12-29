import { describe, expect, it } from "vitest";
import { buildRobotsTxt } from "./robots";
import { buildSitemapIndex, buildUrlset } from "./sitemap";

const origin = "https://mizan.example";

describe("sitemaps", () => {
  const xml = buildUrlset(origin, [{ path: "/claims/a&b", lastmod: "2026-01-02T00:00:00Z" }]);
  it("lists every language variant as its own url with the full hreflang set", () => {
    expect(xml.match(/<url>/g)).toHaveLength(7);
    expect(xml.match(/hreflang=/g)).toHaveLength(49);
    expect(xml).toContain('<loc>https://mizan.example/claims/a&amp;b?lang=ur</loc>');
    expect(xml).toContain('hreflang="x-default" href="https://mizan.example/claims/a&amp;b"');
    expect(xml).toContain("<lastmod>2026-01-02T00:00:00.000Z</lastmod>");
  });
  it("omits invalid dates", () => {
    expect(buildUrlset(origin, [{ path: "/", lastmod: "not a date" }])).not.toContain("<lastmod>");
  });
  it("builds a sitemap index", () => {
    expect(buildSitemapIndex(origin, [{ name: "claims" }])).toContain("<loc>https://mizan.example/sitemaps/claims.xml</loc>");
  });
});

describe("robots.txt", () => {
  const txt = buildRobotsTxt(origin);
  it("names the major search and AI crawlers", () => {
    for (const ua of ["Googlebot", "Bingbot", "GPTBot", "PerplexityBot", "ClaudeBot", "*"]) expect(txt).toContain(`User-agent: ${ua}`);
  });
  it("blocks private areas but allows social images", () => {
    expect(txt).toContain("Disallow: /admin");
    expect(txt).toContain("Disallow: /scholar");
    expect(txt).toContain("Disallow: /login");
    expect(txt).toContain("Disallow: /api/");
    expect(txt).toContain("Allow: /api/og/");
  });
  it("references the sitemap and llms.txt", () => {
    expect(txt).toContain("Sitemap: https://mizan.example/sitemap.xml");
    expect(txt).toContain("https://mizan.example/llms.txt");
  });
});

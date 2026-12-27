import type { Config } from "../config";
import { BrowserSession, maxActionsFor } from "./browser";
import type { PlatformAdapter, RawItem, RunContext, ScanTarget } from "./types";

export interface ScrapedPost {
  href: string;
  text: string;
  datetime: string | null;
  lang: string | null;
}

/** Maps a scraped X post to a RawItem; returns null for anything that is not a status link. */
export function toXItem(p: ScrapedPost): RawItem | null {
  const m = /^\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})/.exec(p.href);
  if (!m?.[1] || !m[2] || !p.text.trim()) return null;
  return {
    platform: "x",
    kind: "post",
    externalId: m[2],
    url: `https://x.com/${m[1]}/status/${m[2]}`,
    authorId: m[1].toLowerCase(),
    authorHandle: m[1],
    text: p.text.slice(0, 4000),
    lang: p.lang && /^[a-z]{2,3}$/.test(p.lang) ? p.lang : null,
    regionCode: null,
    createdAt: p.datetime ? new Date(p.datetime) : null,
    replyTarget: `https://x.com/${m[1]}/status/${m[2]}`,
  };
}

/** X (Twitter) through a logged-in Playwright session for @MizanVerified. Paused by default in platform_limits. */
export function xAdapter(config: Config): PlatformAdapter {
  const session = config.X_STORAGE_STATE ? new BrowserSession({ platform: "x", storageStateJson: config.X_STORAGE_STATE, maxActions: maxActionsFor("x") }) : null;
  const self = config.SELF_HANDLES[0] ?? "mizanverified";

  return {
    platform: "x",
    enabled: session !== null,
    async *search(target: ScanTarget, ctx: RunContext): AsyncIterable<RawItem> {
      if (!session) return;
      const q = encodeURIComponent(target.isHashtag ? `#${target.query.replace(/^#/, "")}` : target.query);
      const page = await session.goto(`https://x.com/search?q=${q}&f=live`);
      await page.locator('article[data-testid="tweet"]').first().waitFor({ timeout: 20_000 }).catch(() => undefined);
      await session.assertNotBlocked(page);
      const posts = await page.locator('article[data-testid="tweet"]').evaluateAll((articles) =>
        articles.map((a) => {
          const link = a.querySelector('a[href*="/status/"] time')?.closest("a");
          const textEl = a.querySelector('[data-testid="tweetText"]');
          return {
            href: link?.getAttribute("href") ?? "",
            text: (textEl as HTMLElement | null)?.innerText ?? "",
            datetime: a.querySelector("time")?.getAttribute("datetime") ?? null,
            lang: textEl?.getAttribute("lang") ?? null,
          };
        }),
      );
      for (const p of posts.slice(0, target.maxItems)) {
        if (Date.now() > ctx.deadline) return;
        const item = toXItem(p);
        if (item) yield item;
      }
    },
    async reply(item: RawItem, text: string): Promise<{ url: string }> {
      if (!session) throw new Error("X session not configured");
      const page = await session.goto(item.replyTarget);
      await session.step(2000, 5000);
      await page.locator('article[data-testid="tweet"] [data-testid="reply"]').first().click();
      const box = page.locator('[data-testid="tweetTextarea_0"]').first();
      await box.waitFor({ timeout: 15_000 });
      await session.humanType(box, text);
      await session.step(1500, 4000);
      await page.locator('[data-testid="tweetButton"]').first().click();
      const toastLink = page.locator('[data-testid="toast"] a[href*="/status/"]').first();
      const href = await toastLink.getAttribute("href", { timeout: 15_000 }).catch(() => null);
      await session.assertNotBlocked(page);
      if (href) return { url: new URL(href, "https://x.com").toString() };
      // Fallback: our newest reply on the profile's replies tab.
      const profile = await session.goto(`https://x.com/${self}/with_replies`);
      const latest = await profile.locator(`article a[href^="/${self}/status/"] time`).first().evaluate((t) => t.closest("a")?.getAttribute("href") ?? null).catch(() => null);
      if (!latest) throw new Error("reply posted but its URL could not be confirmed");
      return { url: new URL(latest, "https://x.com").toString() };
    },
    async close() {
      await session?.close();
    },
  };
}

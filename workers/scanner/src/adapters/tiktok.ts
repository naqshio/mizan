import type { Config } from "../config";
import { BrowserSession, maxActionsFor } from "./browser";
import type { PlatformAdapter, RawItem, RunContext, ScanTarget } from "./types";

export function parseTikTokUrl(href: string): { handle: string; id: string } | null {
  const m = /\/@([A-Za-z0-9._]{2,24})\/video\/(\d{5,25})/.exec(href);
  return m?.[1] && m[2] ? { handle: m[1], id: m[2] } : null;
}

/** TikTok through a logged-in Playwright session. Paused by default in platform_limits. */
export function tiktokAdapter(config: Config): PlatformAdapter {
  const session = config.TIKTOK_STORAGE_STATE
    ? new BrowserSession({ platform: "tiktok", storageStateJson: config.TIKTOK_STORAGE_STATE, maxActions: maxActionsFor("tiktok") })
    : null;

  return {
    platform: "tiktok",
    enabled: session !== null,
    async *search(target: ScanTarget, ctx: RunContext): AsyncIterable<RawItem> {
      if (!session) return;
      const q = encodeURIComponent(target.isHashtag ? `#${target.query.replace(/^#/, "")}` : target.query);
      const page = await session.goto(`https://www.tiktok.com/search/video?q=${q}`);
      await page.locator('a[href*="/video/"]').first().waitFor({ timeout: 20_000 }).catch(() => undefined);
      await session.assertNotBlocked(page);
      const hrefs = await page.locator('a[href*="/video/"]').evaluateAll((links) => links.map((l) => l.getAttribute("href") ?? ""));
      const videos = [...new Map(hrefs.map(parseTikTokUrl).filter((v): v is NonNullable<typeof v> => v !== null).map((v) => [v.id, v])).values()];
      for (const v of videos.slice(0, Math.min(target.maxItems, 10))) {
        if (Date.now() > ctx.deadline) return;
        const url = `https://www.tiktok.com/@${v.handle}/video/${v.id}`;
        const video = await session.goto(url);
        const caption =
          (await video.locator('[data-e2e="browse-video-desc"]').first().innerText({ timeout: 8000 }).catch(() => null)) ??
          (await video.locator('meta[name="description"]').getAttribute("content").catch(() => null)) ??
          "";
        if (!caption.trim()) continue;
        yield {
          platform: "tiktok",
          kind: "video",
          externalId: v.id,
          url,
          authorId: v.handle.toLowerCase(),
          authorHandle: v.handle,
          text: caption.slice(0, 2200),
          lang: null,
          regionCode: null,
          createdAt: null,
          replyTarget: url,
        };
      }
    },
    async reply(item: RawItem, text: string): Promise<{ url: string }> {
      if (!session) throw new Error("TikTok session not configured");
      const page = await session.goto(item.replyTarget);
      const box = page.locator('[data-e2e="comment-input"] [contenteditable="true"], [data-e2e="comment-input"]').first();
      await box.waitFor({ timeout: 15_000 });
      await session.humanType(box, text);
      await session.step(1500, 4000);
      await page.locator('[data-e2e="comment-post"]').first().click();
      await session.step(3000, 6000);
      await session.assertNotBlocked(page);
      // TikTok comment permalinks are not exposed in the page; the video URL is where the reply lives.
      return { url: item.replyTarget };
    },
    async close() {
      await session?.close();
    },
  };
}

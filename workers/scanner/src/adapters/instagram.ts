import type { Config } from "../config";
import { BrowserSession, maxActionsFor } from "./browser";
import type { PlatformAdapter, RawItem, RunContext, ScanTarget } from "./types";

/** og:description on a post page: `12 likes, 3 comments - user on March 1, 2026: "caption"`. */
export function parseOgDescription(content: string): { author: string | null; caption: string } {
  const m = /-\s+([A-Za-z0-9._]{1,30})\s+on\s+[^:]+:\s+"([\s\S]*)"\.?\s*$/.exec(content.trim());
  if (m?.[1] && m[2] !== undefined) return { author: m[1], caption: m[2] };
  return { author: null, caption: content.trim() };
}

export function hashtagFor(query: string): string {
  return query.replace(/^#/, "").replace(/[^\p{L}\p{N}_]/gu, "").toLowerCase();
}

export function shortcodeFrom(href: string): { kind: "reel" | "post"; code: string } | null {
  const m = /\/(reel|p)\/([A-Za-z0-9_-]{5,40})/.exec(href);
  return m?.[1] && m[2] ? { kind: m[1] === "reel" ? "reel" : "post", code: m[2] } : null;
}

/** Instagram Reels through a logged-in Playwright session. Paused by default in platform_limits. */
export function instagramAdapter(config: Config): PlatformAdapter {
  const session = config.INSTAGRAM_STORAGE_STATE
    ? new BrowserSession({ platform: "instagram", storageStateJson: config.INSTAGRAM_STORAGE_STATE, maxActions: maxActionsFor("instagram") })
    : null;

  return {
    platform: "instagram",
    enabled: session !== null,
    async *search(target: ScanTarget, ctx: RunContext): AsyncIterable<RawItem> {
      if (!session) return;
      const tag = hashtagFor(target.query);
      if (!tag) return;
      const page = await session.goto(`https://www.instagram.com/explore/tags/${encodeURIComponent(tag)}/`);
      const hrefs = await page.locator('a[href*="/reel/"], a[href*="/p/"]').evaluateAll((links) => links.map((l) => l.getAttribute("href") ?? ""));
      const codes = [...new Map(hrefs.map(shortcodeFrom).filter((c): c is NonNullable<typeof c> => c !== null).map((c) => [c.code, c])).values()];
      for (const c of codes.slice(0, Math.min(target.maxItems, 10))) {
        if (Date.now() > ctx.deadline) return;
        const url = `https://www.instagram.com/${c.kind === "reel" ? "reel" : "p"}/${c.code}/`;
        const post = await session.goto(url);
        const og = (await post.locator('meta[property="og:description"]').getAttribute("content").catch(() => null)) ?? "";
        const time = await post.locator("time[datetime]").first().getAttribute("datetime").catch(() => null);
        const { author, caption } = parseOgDescription(og);
        if (!caption) continue;
        yield {
          platform: "instagram",
          kind: c.kind === "reel" ? "reel" : "post",
          externalId: c.code,
          url,
          authorId: author ?? `unknown:${c.code}`,
          authorHandle: author,
          text: caption.slice(0, 2200),
          lang: null,
          regionCode: null,
          createdAt: time ? new Date(time) : null,
          replyTarget: url,
        };
      }
    },
    async reply(item: RawItem, text: string): Promise<{ url: string }> {
      if (!session) throw new Error("Instagram session not configured");
      const page = await session.goto(item.replyTarget);
      const box = page.locator('textarea[aria-label^="Add a comment"]').first();
      await box.waitFor({ timeout: 15_000 });
      await session.humanType(box, text);
      await session.step(1500, 4000);
      await page.getByRole("button", { name: /^Post$/ }).first().click();
      await session.step(3000, 6000);
      await session.assertNotBlocked(page);
      // Instagram does not expose the new comment's permalink reliably; the post URL is where it lives.
      return { url: item.replyTarget };
    },
    async close() {
      await session?.close();
    },
  };
}

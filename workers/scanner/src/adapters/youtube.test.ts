import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../config";
import { createLogger } from "../logger";
import { PlatformBlockedError, type RawItem } from "./types";
import { youtubeAdapter } from "./youtube";

vi.mock("./http", async (importOriginal) => {
  const mod = await importOriginal<Record<string, unknown>>();
  return { ...mod, jitter: async () => undefined };
});

const cfg = loadConfig({
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40),
  AUTHOR_HASH_SALT: "s".repeat(20),
  MIZAN_SITE_URL: "https://mizan.example",
  YOUTUBE_API_KEY: "yt-key-0123",
});
if (!cfg.ok) throw new Error("config");
const ctx = { dryRun: true, log: createLogger({}, () => undefined), deadline: Date.now() + 60_000, signal: new AbortController().signal };
const target = { id: "t", platform: "youtube" as const, query: "islam", isHashtag: false, categoryId: "c", maxItems: 5 };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

describe("youtubeAdapter", () => {
  it("yields videos and their top-level comments", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes("/search?")
        ? json({ items: [{ id: { videoId: "vid1234567" }, snippet: { title: "T", description: "D", channelId: "ch", channelTitle: "Chan", publishedAt: "2026-01-01T00:00:00Z" } }] })
        : json({ items: [{ id: "th1", snippet: { topLevelComment: { id: "c1", snippet: { textOriginal: "a comment", authorChannelId: { value: "u1" }, publishedAt: "2026-01-01T00:00:00Z" } } } }] }),
    );
    const items: RawItem[] = [];
    for await (const i of youtubeAdapter(cfg.config, fetchImpl).search(target, ctx)) items.push(i);
    expect(items.map((i) => i.kind)).toEqual(["video", "comment"]);
    expect(items[1]?.replyTarget).toBe("comment:th1:vid1234567");
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain("publishedAfter=");
  });

  it("stops the platform on quota errors", async () => {
    const fetchImpl = vi.fn(async () => json({ error: { errors: [{ reason: "quotaExceeded" }] } }, 403));
    const iterate = async () => {
      for await (const _ of youtubeAdapter(cfg.config, fetchImpl).search(target, ctx)) void _;
    };
    await expect(iterate()).rejects.toBeInstanceOf(PlatformBlockedError);
  });

  it("is disabled without an API key", () => {
    const c = loadConfig({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40), AUTHOR_HASH_SALT: "s".repeat(20), MIZAN_SITE_URL: "https://m.example" });
    if (!c.ok) throw new Error("config");
    expect(youtubeAdapter(c.config).enabled).toBe(false);
  });
});

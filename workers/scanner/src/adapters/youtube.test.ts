import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../config";
import { createLogger } from "../logger";
import { PlatformBlockedError, type RawItem } from "./types";
import { EVERGREEN_PER_RUN, NEW_VIDEOS_PER_RUN, youtubeAdapter, type PageTokens, type YoutubePool } from "./youtube";
import { memoryQuotaStore } from "./youtube-quota";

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
const baseEnv = {
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40),
  AUTHOR_HASH_SALT: "s".repeat(20),
  MIZAN_SITE_URL: "https://mizan.example",
  YOUTUBE_API_KEY: "yt-key-0123",
};
function configWith(extra: Record<string, string> = {}) {
  const c = loadConfig({ ...baseEnv, ...extra });
  if (!c.ok) throw new Error("config");
  return c.config;
}
const video = (id: string) => ({ id: { videoId: id }, snippet: { title: `T ${id}`, description: "D", channelId: "ch", channelTitle: "Chan", publishedAt: "2026-01-01T00:00:00Z" } });
const thread = (id: string) => ({ id: `th-${id}`, snippet: { topLevelComment: { id, snippet: { textOriginal: `comment ${id}`, publishedAt: "2026-01-01T00:00:00Z" } } } });
const collect = async (iter: AsyncIterable<RawItem>) => {
  const out: RawItem[] = [];
  for await (const i of iter) out.push(i);
  return out;
};
const urlOf = (call: unknown[]) => new URL(String(call[0]));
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

  it("skips videos and comments already seen in this run", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes("/search?")
        ? json({ items: [{ id: { videoId: "vid1234567" }, snippet: { title: "T", description: "D", channelId: "ch", channelTitle: "Chan", publishedAt: "2026-01-01T00:00:00Z" } }] })
        : json({ items: [{ id: "th1", snippet: { topLevelComment: { id: "c1", snippet: { textOriginal: "a comment", publishedAt: "2026-01-01T00:00:00Z" } } } }] }),
    );
    process.env.YOUTUBE_MAX_SEARCHES_PER_RUN = "2";
    const adapter = youtubeAdapter(cfg.config, fetchImpl);
    delete process.env.YOUTUBE_MAX_SEARCHES_PER_RUN;
    const first: RawItem[] = [];
    for await (const i of adapter.search(target, ctx)) first.push(i);
    const second: RawItem[] = [];
    for await (const i of adapter.search({ ...target, id: "t2", query: "quran" }, ctx)) second.push(i);
    expect(first).toHaveLength(2);
    expect(second).toHaveLength(0);
    // Three read modes for the first video; the second search finds only a video already read.
    expect(fetchImpl.mock.calls.filter(([u]) => String(u).includes("commentThreads"))).toHaveLength(3);
  });

  it("keeps the video when its comments are disabled", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes("/search?")
        ? json({ items: [{ id: { videoId: "vid7654321" }, snippet: { title: "T", description: "D", channelId: "ch", channelTitle: "Chan", publishedAt: "2026-01-01T00:00:00Z" } }] })
        : json({ error: { errors: [{ reason: "commentsDisabled" }], message: "The video has disabled comments." } }, 403),
    );
    const items: RawItem[] = [];
    for await (const i of youtubeAdapter(cfg.config, fetchImpl).search(target, ctx)) items.push(i);
    expect(items.map((i) => i.kind)).toEqual(["video"]);
  });

  it("stops the platform when the comment read hits the quota", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes("/search?")
        ? json({ items: [{ id: { videoId: "vid1111111" }, snippet: { title: "T", description: "D", channelId: "ch", channelTitle: "Chan", publishedAt: "2026-01-01T00:00:00Z" } }] })
        : json({ error: { errors: [{ reason: "quotaExceeded" }] } }, 403),
    );
    const iterate = async () => {
      for await (const _ of youtubeAdapter(cfg.config, fetchImpl).search(target, ctx)) void _;
    };
    await expect(iterate()).rejects.toBeInstanceOf(PlatformBlockedError);
  });

  describe("three comment modes", () => {
    it("reads newest, most relevant and search-term comments for each video", async () => {
      const fetchImpl = vi.fn(async (url: string) => (url.includes("/search?") ? json({ items: [video("vidAAAAAAAA")] }) : json({ items: [] })));
      await collect(youtubeAdapter(configWith(), fetchImpl).search({ ...target, query: "9:5 sword verse" }, ctx));
      const reads = fetchImpl.mock.calls.filter(([u]) => String(u).includes("commentThreads")).map(urlOf);
      expect(reads).toHaveLength(3);
      expect(reads[0]?.searchParams.get("order")).toBe("time");
      expect(reads[0]?.searchParams.has("searchTerms")).toBe(false);
      expect(reads[1]?.searchParams.get("order")).toBe("relevance");
      expect(reads[1]?.searchParams.has("searchTerms")).toBe(false);
      expect(reads[2]?.searchParams.get("searchTerms")).toBe("9:5 sword verse");
    });

    it("checkpoints the relevance and search page tokens, and clears one that has no next page", async () => {
      const checked: [string, PageTokens][] = [];
      const pool: YoutubePool = { register: async (ids) => ids, due: async () => [], checked: async (id, t) => void checked.push([id, { ...t }]) };
      const fetchImpl = vi.fn(async (url: string) => {
        if (url.includes("/search?")) return json({ items: [video("vidBBBBBBBB")] });
        const u = new URL(url);
        if (u.searchParams.get("searchTerms")) return json({ items: [thread("s1")] });
        return json({ items: [thread(`c-${u.searchParams.get("order")}`)], nextPageToken: `next-${u.searchParams.get("order")}` });
      });
      await collect(youtubeAdapter(configWith(), fetchImpl, { pool }).search(target, ctx));
      // time has no checkpoint; relevance continues; search ended, so it restarts next visit.
      expect(checked).toEqual([["vidBBBBBBBB", { relevance: "next-relevance" }]]);
    });
  });

  describe("evergreen pool", () => {
    const poolWith = (due: { videoId: string; tokens: PageTokens }[], checked: [string, PageTokens][] = [], registered: string[] = []): YoutubePool => ({
      register: async (ids) => (registered.push(...ids), ids),
      due: async (_c, limit) => due.slice(0, limit),
      checked: async (id, t) => void checked.push([id, { ...t }]),
    });

    it("re-reads pooled videos from their saved page tokens, without re-emitting the video", async () => {
      const checked: [string, PageTokens][] = [];
      const fetchImpl = vi.fn(async (url: string) => (url.includes("/search?") ? json({ items: [] }) : json({ items: [thread("e1")], nextPageToken: "deeper" })));
      const items = await collect(
        youtubeAdapter(configWith(), fetchImpl, { pool: poolWith([{ videoId: "vidEvergreen", tokens: { relevance: "saved-rel", search: "saved-search" } }], checked) }).search(target, ctx),
      );
      expect(items.map((i) => i.kind)).toEqual(["comment"]);
      const reads = fetchImpl.mock.calls.filter(([u]) => String(u).includes("commentThreads")).map(urlOf);
      expect(reads.map((r) => r.searchParams.get("pageToken"))).toEqual([null, "saved-rel", "saved-search"]);
      expect(checked).toEqual([["vidEvergreen", { relevance: "deeper", search: "deeper" }]]);
    });

    it("reads at most ten evergreen threads per run", async () => {
      const due = Array.from({ length: 15 }, (_, i) => ({ videoId: `vidEver${String(i).padStart(4, "0")}`, tokens: {} }));
      const fetchImpl = vi.fn(async (url: string) => (url.includes("/search?") ? json({ items: [] }) : json({ items: [] })));
      await collect(youtubeAdapter(configWith(), fetchImpl, { pool: poolWith(due) }).search(target, ctx));
      const videos = new Set(fetchImpl.mock.calls.filter(([u]) => String(u).includes("commentThreads")).map((c) => urlOf(c).searchParams.get("videoId")));
      expect(videos.size).toBe(EVERGREEN_PER_RUN);
    });

    it("emits at most ten new videos per run and registers them in the pool", async () => {
      const registered: string[] = [];
      const items12 = Array.from({ length: 12 }, (_, i) => video(`vidNew${String(i).padStart(5, "0")}`));
      const fetchImpl = vi.fn(async (url: string) => (url.includes("/search?") ? json({ items: items12 }) : json({ items: [] })));
      const out = await collect(youtubeAdapter(configWith(), fetchImpl, { pool: poolWith([], [], registered) }).search(target, ctx));
      expect(out.filter((i) => i.kind === "video")).toHaveLength(NEW_VIDEOS_PER_RUN);
      expect(registered).toHaveLength(NEW_VIDEOS_PER_RUN);
    });

    it("leaves videos the pool already holds to the evergreen schedule", async () => {
      const pool: YoutubePool = { register: async () => [], due: async () => [], checked: async () => undefined };
      const fetchImpl = vi.fn(async (url: string) => (url.includes("/search?") ? json({ items: [video("vidKnown0001")] }) : json({ items: [thread("k1")] })));
      const out = await collect(youtubeAdapter(configWith(), fetchImpl, { pool }).search(target, ctx));
      expect(out).toHaveLength(0);
      expect(fetchImpl.mock.calls.filter(([u]) => String(u).includes("commentThreads"))).toHaveLength(0);
    });

    it("does not pool collective-blame targets", async () => {
      const registered: string[] = [];
      const fetchImpl = vi.fn(async (url: string) => (url.includes("/search?") ? json({ items: [video("vidBlame0001")] }) : json({ items: [] })));
      const out = await collect(youtubeAdapter(configWith(), fetchImpl, { pool: poolWith([], [], registered) }).search({ ...target, family: "collective_blame" }, ctx));
      expect(out.filter((i) => i.kind === "video")).toHaveLength(1);
      expect(registered).toHaveLength(0);
    });
  });

  describe("daily quota caps", () => {
    it("makes no calls once the search cap is reached and reports why", async () => {
      const fetchImpl = vi.fn(async () => json({ items: [] }));
      const quota = memoryQuotaStore({ searchCalls: 80, readUnits: 0 });
      const adapter = youtubeAdapter(configWith(), fetchImpl, { quota });
      expect(await adapter.haltReason?.()).toMatch(/search cap/);
      expect(await collect(adapter.search(target, ctx))).toHaveLength(0);
      expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("stops reading comments when the read cap is reached", async () => {
      const fetchImpl = vi.fn(async (url: string) => (url.includes("/search?") ? json({ items: [video("vidCap000001"), video("vidCap000002")] }) : json({ items: [thread("x")] })));
      const quota = memoryQuotaStore();
      const adapter = youtubeAdapter(configWith({ YOUTUBE_DAILY_READ_UNIT_CAP: "2" }), fetchImpl, { quota });
      await collect(adapter.search(target, ctx));
      expect(fetchImpl.mock.calls.filter(([u]) => String(u).includes("commentThreads"))).toHaveLength(2);
      expect(quota.usage.readUnits).toBe(2);
      expect(await adapter.haltReason?.()).toMatch(/read cap/);
    });

    it("counts one search call per search.list request", async () => {
      const fetchImpl = vi.fn(async (url: string) => (url.includes("/search?") ? json({ items: [] }) : json({ items: [] })));
      const quota = memoryQuotaStore();
      await collect(youtubeAdapter(configWith(), fetchImpl, { quota }).search(target, ctx));
      expect(quota.usage.searchCalls).toBe(1);
    });

    it("defaults to 80 search calls and 4000 read units a day", () => {
      expect(configWith().YOUTUBE_DAILY_SEARCH_CAP).toBe(80);
      expect(configWith().YOUTUBE_DAILY_READ_UNIT_CAP).toBe(4000);
      expect(configWith({ YOUTUBE_DAILY_SEARCH_CAP: "" }).YOUTUBE_DAILY_SEARCH_CAP).toBe(80);
    });
  });
});

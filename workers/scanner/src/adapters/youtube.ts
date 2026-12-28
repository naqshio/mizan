import { z } from "zod";
import type { Config } from "../config";
import { requestJson, jitter, type Fetch } from "./http";
import { PlatformBlockedError, type PlatformAdapter, type RawItem, type RunContext, type ScanTarget } from "./types";

const API = "https://www.googleapis.com/youtube/v3";

const SearchResponse = z.object({
  items: z
    .array(
      z.object({
        id: z.object({ videoId: z.string().optional() }),
        snippet: z.object({ title: z.string(), description: z.string(), channelId: z.string(), channelTitle: z.string(), publishedAt: z.string() }),
      }),
    )
    .default([]),
});

const CommentThreads = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          topLevelComment: z.object({
            id: z.string(),
            snippet: z.object({
              textOriginal: z.string(),
              authorChannelId: z.object({ value: z.string() }).optional(),
              authorDisplayName: z.string().optional(),
              publishedAt: z.string(),
            }),
          }),
        }),
      }),
    )
    .default([]),
});

const TokenResponse = z.object({ access_token: z.string(), expires_in: z.number() });
const InsertResponse = z.object({ id: z.string() });

function intFromEnv(name: string, fallback: number, min: number, max: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

/**
 * YouTube Data API v3 (official, free 10,000 units/day). Each matched video yields its title and
 * description, then its top-level comments (commentThreads.list), so claims made in comments are
 * matched against verified_claims like any post.
 *
 * Quota per run with the defaults: 1 search (100 units) + up to 25 comment reads (1 unit each).
 * At 48 runs a day that is about 6,000 units, leaving room for replies (50 units each).
 * Videos and comments already seen in this run are skipped, so overlapping queries cost nothing.
 */
export function youtubeAdapter(config: Config, fetchImpl?: Fetch): PlatformAdapter {
  const maxSearches = intFromEnv("YOUTUBE_MAX_SEARCHES_PER_RUN", 1, 1, 10);
  const commentsPerVideo = intFromEnv("YOUTUBE_COMMENTS_PER_VIDEO", 20, 1, 100);
  let searches = 0;
  const seenVideos = new Set<string>();
  const seenComments = new Set<string>();
  let token: { value: string; expires: number } | null = null;

  async function accessToken(): Promise<string> {
    if (token && token.expires > Date.now() + 60_000) return token.value;
    if (!config.YOUTUBE_OAUTH_CLIENT_ID || !config.YOUTUBE_OAUTH_CLIENT_SECRET || !config.YOUTUBE_OAUTH_REFRESH_TOKEN) {
      throw new Error("YouTube OAuth is not configured; replies are disabled");
    }
    const body = new URLSearchParams({
      client_id: config.YOUTUBE_OAUTH_CLIENT_ID,
      client_secret: config.YOUTUBE_OAUTH_CLIENT_SECRET,
      refresh_token: config.YOUTUBE_OAUTH_REFRESH_TOKEN,
      grant_type: "refresh_token",
    });
    const res = TokenResponse.parse(
      await requestJson("youtube", "https://oauth2.googleapis.com/token", { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded" } }, fetchImpl),
    );
    token = { value: res.access_token, expires: Date.now() + res.expires_in * 1000 };
    return token.value;
  }

  return {
    platform: "youtube",
    enabled: Boolean(config.YOUTUBE_API_KEY),
    async *search(target: ScanTarget, ctx: RunContext): AsyncIterable<RawItem> {
      if (searches >= maxSearches || !config.YOUTUBE_API_KEY) return;
      searches += 1;
      const since = new Date(Date.now() - 72 * 3_600_000).toISOString();
      const q = new URLSearchParams({
        part: "snippet",
        type: "video",
        order: "date",
        maxResults: String(Math.min(target.maxItems, 25)),
        publishedAfter: since,
        q: target.isHashtag ? `#${target.query.replace(/^#/, "")}` : target.query,
        key: config.YOUTUBE_API_KEY,
      });
      const found = SearchResponse.parse(await requestJson("youtube", `${API}/search?${q}`, {}, fetchImpl));
      for (const v of found.items) {
        const videoId = v.id.videoId;
        if (!videoId || seenVideos.has(videoId)) continue;
        if (Date.now() > ctx.deadline) return;
        seenVideos.add(videoId);
        yield {
          platform: "youtube",
          kind: "video",
          externalId: `video:${videoId}`,
          url: `https://www.youtube.com/watch?v=${videoId}`,
          authorId: v.snippet.channelId,
          authorHandle: v.snippet.channelTitle,
          text: `${v.snippet.title}\n${v.snippet.description}`.slice(0, 2000),
          lang: null,
          regionCode: null,
          createdAt: new Date(v.snippet.publishedAt),
          replyTarget: `video:${videoId}`,
        };
        await jitter(400, 1200);
        const cq = new URLSearchParams({
          part: "snippet",
          videoId,
          maxResults: String(commentsPerVideo),
          order: "relevance",
          textFormat: "plainText",
          key: config.YOUTUBE_API_KEY,
        });
        let raw: unknown;
        try {
          raw = await requestJson("youtube", `${API}/commentThreads?${cq}`, {}, fetchImpl);
        } catch (error) {
          // Quota and rate limits stop YouTube for the run; disabled or restricted comments only skip this video.
          if (error instanceof PlatformBlockedError) throw error;
          ctx.log.debug("comments unavailable", { videoId, error: error instanceof Error ? error.message : String(error) });
          continue;
        }
        const threads = CommentThreads.safeParse(raw);
        for (const t of threads.success ? threads.data.items : []) {
          const c = t.snippet.topLevelComment;
          if (seenComments.has(c.id) || !c.snippet.textOriginal.trim()) continue;
          seenComments.add(c.id);
          yield {
            platform: "youtube",
            kind: "comment",
            externalId: `comment:${c.id}`,
            url: `https://www.youtube.com/watch?v=${videoId}&lc=${c.id}`,
            authorId: c.snippet.authorChannelId?.value ?? c.snippet.authorDisplayName ?? "unknown",
            authorHandle: c.snippet.authorDisplayName ?? null,
            text: c.snippet.textOriginal.slice(0, 2000),
            lang: null,
            regionCode: null,
            createdAt: new Date(c.snippet.publishedAt),
            replyTarget: `comment:${t.id}:${videoId}`,
          };
        }
      }
    },
    async reply(item: RawItem, text: string): Promise<{ url: string }> {
      const auth = { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" };
      const [type, id, videoId] = item.replyTarget.split(":");
      if (type === "video" && id) {
        const res = InsertResponse.parse(
          await requestJson("youtube", `${API}/commentThreads?part=snippet`, {
            method: "POST",
            headers: auth,
            body: JSON.stringify({ snippet: { videoId: id, topLevelComment: { snippet: { textOriginal: text } } } }),
          }, fetchImpl),
        );
        return { url: `https://www.youtube.com/watch?v=${id}&lc=${res.id}` };
      }
      if (type === "comment" && id && videoId) {
        const res = InsertResponse.parse(
          await requestJson("youtube", `${API}/comments?part=snippet`, {
            method: "POST",
            headers: auth,
            body: JSON.stringify({ snippet: { parentId: id, textOriginal: text } }),
          }, fetchImpl),
        );
        return { url: `https://www.youtube.com/watch?v=${videoId}&lc=${res.id}` };
      }
      throw new Error(`unsupported YouTube reply target ${item.replyTarget}`);
    },
  };
}

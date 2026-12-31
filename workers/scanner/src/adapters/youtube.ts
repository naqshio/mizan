import { z } from "zod";
import type { Config } from "../config";
import { requestJson, jitter, type Fetch } from "./http";
import { shouldPool } from "../discovery/source-pool";
import { PlatformBlockedError, type PlatformAdapter, type RawItem, type RunContext, type SearchTarget } from "./types";
import { YoutubeQuota, memoryQuotaStore, type QuotaStore } from "./youtube-quota";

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
  nextPageToken: z.string().optional(),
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

/** Where deep-paging resumes. `time` always starts at the newest page, so it has no checkpoint. */
export type PageTokens = Partial<Record<"relevance" | "search", string>>;

export interface PooledVideo {
  videoId: string;
  tokens: PageTokens;
}

/** The evergreen pool: videos found earlier that are read again as new comments arrive. */
export interface YoutubePool {
  /** Adds videos and returns the ids that were not in the pool before. */
  register(videoIds: string[], categoryId: string): Promise<string[]>;
  /** Videos due for another look, for this category. */
  due(categoryId: string, limit: number): Promise<PooledVideo[]>;
  checked(videoId: string, tokens: PageTokens): Promise<void>;
}

export interface YoutubeDeps {
  quota?: QuotaStore;
  pool?: YoutubePool;
}

const NO_POOL: YoutubePool = { register: async (ids) => ids, due: async () => [], checked: async () => undefined };

/** Videos from search.list and videos from the pool that one run reads, at most. */
export const NEW_VIDEOS_PER_RUN = 10;
export const EVERGREEN_PER_RUN = 10;

type CommentMode = "time" | "relevance" | "search";

/**
 * YouTube Data API v3 (official, free 10,000 units/day).
 *
 * Two pools feed each run: up to 10 videos newly found by search.list, and up to 10 videos from
 * discovery_sources that earlier runs found and that are due for another look. Every video is read
 * with commentThreads.list in three modes: newest first (order=time), most relevant (order=relevance)
 * and comments containing the target's own search terms (searchTerms). The relevance and search
 * modes continue from a page token saved in discovery_sources, so each visit reads deeper.
 *
 * Quota (platform_quota_usage, Pacific day): search.list is capped by YOUTUBE_DAILY_SEARCH_CAP calls
 * (100 units each) and commentThreads.list by YOUTUBE_DAILY_READ_UNIT_CAP units (1 each). When either
 * is reached the adapter stops reading and reports it through haltReason(); that is not an error.
 */
export function youtubeAdapter(config: Config, fetchImpl?: Fetch, deps: YoutubeDeps = {}): PlatformAdapter {
  const maxSearches = intFromEnv("YOUTUBE_MAX_SEARCHES_PER_RUN", 1, 1, 10);
  const commentsPerRead = intFromEnv("YOUTUBE_COMMENTS_PER_VIDEO", 20, 1, 100);
  const quota = new YoutubeQuota(deps.quota ?? memoryQuotaStore(), { searchCalls: config.YOUTUBE_DAILY_SEARCH_CAP, readUnits: config.YOUTUBE_DAILY_READ_UNIT_CAP });
  const pool = deps.pool ?? NO_POOL;
  let searches = 0;
  let newVideos = 0;
  let evergreenVideos = 0;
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
    haltReason: () => quota.exhaustedReason(),
    async *search(target: SearchTarget, ctx: RunContext): AsyncIterable<RawItem> {
      if (!config.YOUTUBE_API_KEY) return;
      const apiKey: string = config.YOUTUBE_API_KEY;
      const pooled = target.family === undefined || shouldPool(target.family);
      const terms = target.query.replace(/^#/, "").slice(0, 100);

      /** Reads one video's comments in all three modes. `tokens` is updated in place with the new checkpoints. */
      async function* readComments(videoId: string, tokens: PageTokens, parentText: string | null): AsyncGenerator<RawItem> {
        const modes: { mode: CommentMode; params: Record<string, string> }[] = [
          { mode: "time", params: { order: "time" } },
          { mode: "relevance", params: { order: "relevance", ...(tokens.relevance ? { pageToken: tokens.relevance } : {}) } },
          { mode: "search", params: { order: "relevance", searchTerms: terms, ...(tokens.search ? { pageToken: tokens.search } : {}) } },
        ];
        for (const { mode, params } of modes) {
          if (Date.now() > ctx.deadline || ctx.signal.aborted) return;
          if (await quota.exhaustedReason()) return;
          await jitter(300, 900);
          const cq = new URLSearchParams({ part: "snippet", videoId, maxResults: String(commentsPerRead), textFormat: "plainText", key: apiKey, ...params });
          // Spent when requested: YouTube charges the unit even when the call is refused.
          await quota.recordRead();
          let raw: unknown;
          try {
            raw = await requestJson("youtube", `${API}/commentThreads?${cq}`, {}, fetchImpl);
          } catch (error) {
            // Quota and rate limits stop YouTube for the run; disabled or restricted comments only skip this video.
            if (error instanceof PlatformBlockedError) throw error;
            ctx.log.debug("comments unavailable", { videoId, mode, error: error instanceof Error ? error.message : String(error) });
            if (mode !== "time") delete tokens[mode];
            return;
          }
          const threads = CommentThreads.safeParse(raw);
          if (mode !== "time") {
            // No next page means the end was reached: the next visit starts over from the first page.
            const next = threads.success ? threads.data.nextPageToken : undefined;
            if (next) tokens[mode] = next;
            else delete tokens[mode];
          }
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
              parentText,
            };
          }
        }
      }

      // Pool 1: videos newly found by search (at most NEW_VIDEOS_PER_RUN per run).
      if (searches < maxSearches && newVideos < NEW_VIDEOS_PER_RUN && !(await quota.exhaustedReason())) {
        searches += 1;
        await quota.recordSearch();
        const since = new Date(Date.now() - 72 * 3_600_000).toISOString();
        const q = new URLSearchParams({
          part: "snippet",
          type: "video",
          order: "date",
          maxResults: String(Math.min(target.maxItems, NEW_VIDEOS_PER_RUN - newVideos, 25)),
          publishedAfter: since,
          q: target.isHashtag ? `#${target.query.replace(/^#/, "")}` : target.query,
          key: apiKey,
        });
        const found = SearchResponse.parse(await requestJson("youtube", `${API}/search?${q}`, {}, fetchImpl));
        const fresh = found.items.filter((v) => v.id.videoId && !seenVideos.has(v.id.videoId));
        const fresher = fresh.slice(0, NEW_VIDEOS_PER_RUN - newVideos);
        // Videos the pool already holds are read as evergreen threads, on their own schedule.
        const unknown = pooled ? new Set(await pool.register(fresher.map((v) => v.id.videoId ?? ""), target.categoryId)) : null;
        for (const v of fresher) {
          const videoId = v.id.videoId;
          if (!videoId) continue;
          if (Date.now() > ctx.deadline) return;
          seenVideos.add(videoId);
          if (unknown && !unknown.has(videoId)) continue;
          newVideos += 1;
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
          const tokens: PageTokens = {};
          yield* readComments(videoId, tokens, v.snippet.title.slice(0, 300));
          if (pooled) await pool.checked(videoId, tokens);
        }
      }

      // Pool 2: evergreen threads from earlier runs (at most EVERGREEN_PER_RUN per run).
      if (pooled && evergreenVideos < EVERGREEN_PER_RUN && !(await quota.exhaustedReason())) {
        for (const source of await pool.due(target.categoryId, EVERGREEN_PER_RUN - evergreenVideos)) {
          if (Date.now() > ctx.deadline || (await quota.exhaustedReason())) return;
          if (seenVideos.has(source.videoId)) continue;
          seenVideos.add(source.videoId);
          evergreenVideos += 1;
          const tokens: PageTokens = { ...source.tokens };
          yield* readComments(source.videoId, tokens, null);
          await pool.checked(source.videoId, tokens);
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

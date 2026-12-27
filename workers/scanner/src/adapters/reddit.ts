import { z } from "zod";
import type { Config } from "../config";
import { jitter, requestJson, type Fetch } from "./http";
import type { PlatformAdapter, RawItem, RunContext, ScanTarget } from "./types";

const Listing = z.object({
  data: z.object({
    children: z.array(
      z.object({
        kind: z.string(),
        data: z.object({
          name: z.string(),
          id: z.string(),
          title: z.string().optional(),
          selftext: z.string().optional(),
          body: z.string().optional(),
          author: z.string(),
          author_fullname: z.string().optional(),
          created_utc: z.number(),
          permalink: z.string(),
          subreddit: z.string(),
          locked: z.boolean().optional(),
          archived: z.boolean().optional(),
        }),
      }),
    ),
  }),
});
type Thing = z.infer<typeof Listing>["data"]["children"][number]["data"];

const Token = z.object({ access_token: z.string(), expires_in: z.number() });
const CommentResult = z.object({
  json: z.object({
    errors: z.array(z.unknown()).default([]),
    data: z.object({ things: z.array(z.object({ data: z.object({ permalink: z.string().optional(), name: z.string() }) })) }).optional(),
  }),
});

/** Reddit official OAuth API ("script" app for the @MizanVerified account). */
export function redditAdapter(config: Config, fetchImpl?: Fetch): PlatformAdapter {
  const enabled = Boolean(config.REDDIT_CLIENT_ID && config.REDDIT_CLIENT_SECRET && config.REDDIT_USERNAME && config.REDDIT_PASSWORD);
  const userAgent = `web:mizan-scanner:1.0 (by /u/${config.REDDIT_USERNAME ?? "unknown"})`;
  let token: { value: string; expires: number } | null = null;

  async function auth(): Promise<Record<string, string>> {
    if (!token || token.expires < Date.now() + 60_000) {
      const basic = Buffer.from(`${config.REDDIT_CLIENT_ID ?? ""}:${config.REDDIT_CLIENT_SECRET ?? ""}`).toString("base64");
      const body = new URLSearchParams({ grant_type: "password", username: config.REDDIT_USERNAME ?? "", password: config.REDDIT_PASSWORD ?? "" });
      const res = Token.parse(
        await requestJson(
          "reddit",
          "https://www.reddit.com/api/v1/access_token",
          { method: "POST", body, headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded", "user-agent": userAgent } },
          fetchImpl,
        ),
      );
      token = { value: res.access_token, expires: Date.now() + res.expires_in * 1000 };
    }
    return { authorization: `Bearer ${token.value}`, "user-agent": userAgent };
  }

  const toItem = (t: Thing, kind: "post" | "comment"): RawItem => ({
    platform: "reddit",
    kind,
    externalId: t.name,
    url: `https://www.reddit.com${t.permalink}`,
    authorId: t.author_fullname ?? t.author,
    authorHandle: t.author,
    text: (kind === "post" ? `${t.title ?? ""}\n${t.selftext ?? ""}` : t.body ?? "").slice(0, 4000),
    lang: null,
    regionCode: null,
    createdAt: new Date(t.created_utc * 1000),
    // Locked or archived threads cannot be replied to; mark them so the reply step fails fast.
    replyTarget: t.locked || t.archived ? `readonly:${t.name}` : t.name,
  });

  return {
    platform: "reddit",
    enabled,
    async *search(target: ScanTarget, ctx: RunContext): AsyncIterable<RawItem> {
      const headers = await auth();
      const q = new URLSearchParams({ q: target.query, sort: "new", t: "day", type: "link", limit: String(Math.min(target.maxItems, 25)), raw_json: "1" });
      const posts = Listing.parse(await requestJson("reddit", `https://oauth.reddit.com/search?${q}`, { headers }, fetchImpl));
      for (const child of posts.data.children) {
        if (Date.now() > ctx.deadline) return;
        const post = child.data;
        yield toItem(post, "post");
        await jitter(1000, 2500);
        const thread = z
          .array(Listing)
          .safeParse(await requestJson("reddit", `https://oauth.reddit.com/r/${post.subreddit}/comments/${post.id}?limit=20&depth=1&sort=new&raw_json=1`, { headers }, fetchImpl));
        for (const c of thread.success ? (thread.data[1]?.data.children ?? []) : []) {
          if (c.kind === "t1" && c.data.body) yield toItem(c.data, "comment");
        }
      }
    },
    async reply(item: RawItem, text: string): Promise<{ url: string }> {
      if (item.replyTarget.startsWith("readonly:")) throw new Error("thread is locked or archived");
      const headers = { ...(await auth()), "content-type": "application/x-www-form-urlencoded" };
      const body = new URLSearchParams({ api_type: "json", thing_id: item.replyTarget, text });
      const res = CommentResult.parse(await requestJson("reddit", "https://oauth.reddit.com/api/comment", { method: "POST", headers, body }, fetchImpl));
      const thing = res.json.data?.things[0]?.data;
      if (res.json.errors.length > 0 || !thing) throw new Error(`reddit rejected the reply: ${JSON.stringify(res.json.errors).slice(0, 200)}`);
      return { url: thing.permalink ? `https://www.reddit.com${thing.permalink}` : `${item.url}${thing.name.replace(/^t1_/, "")}/` };
    },
  };
}

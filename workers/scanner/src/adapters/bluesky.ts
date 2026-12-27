import { z } from "zod";
import type { Config } from "../config";
import { jitter, requestJson, type Fetch } from "./http";
import type { PlatformAdapter, RawItem, RunContext, ScanTarget } from "./types";

const PDS = "https://bsky.social/xrpc";

const Session = z.object({ accessJwt: z.string(), did: z.string(), handle: z.string() });
const StrongRef = z.object({ uri: z.string(), cid: z.string() });
const Search = z.object({
  posts: z.array(
    z.object({
      uri: z.string(),
      cid: z.string(),
      author: z.object({ did: z.string(), handle: z.string() }),
      record: z.object({
        text: z.string().default(""),
        createdAt: z.string(),
        langs: z.array(z.string()).optional(),
        reply: z.object({ root: StrongRef, parent: StrongRef }).optional(),
      }),
    }),
  ),
});
const Created = z.object({ uri: z.string(), cid: z.string() });
const ReplyTarget = z.object({ uri: z.string(), cid: z.string(), rootUri: z.string(), rootCid: z.string() });

export interface LinkFacet {
  index: { byteStart: number; byteEnd: number };
  features: [{ $type: "app.bsky.richtext.facet#link"; uri: string }];
}

/** Bluesky rich-text link facets use UTF-8 byte offsets, not string indices. */
export function linkFacets(text: string): LinkFacet[] {
  const encoder = new TextEncoder();
  const out: LinkFacet[] = [];
  for (const m of text.matchAll(/https?:\/\/[^\s)]+/g)) {
    const start = encoder.encode(text.slice(0, m.index)).byteLength;
    out.push({
      index: { byteStart: start, byteEnd: start + encoder.encode(m[0]).byteLength },
      features: [{ $type: "app.bsky.richtext.facet#link", uri: m[0] }],
    });
  }
  return out;
}

/** "at://did/app.bsky.feed.post/rkey" to the public web URL. */
export function postUrl(uri: string, handle: string): string {
  const rkey = uri.split("/").pop() ?? "";
  return `https://bsky.app/profile/${handle}/post/${rkey}`;
}

/** Bluesky via the official AT Protocol API with an app password for @MizanVerified. */
export function blueskyAdapter(config: Config, fetchImpl?: Fetch): PlatformAdapter {
  const enabled = Boolean(config.BLUESKY_HANDLE && config.BLUESKY_APP_PASSWORD);
  let session: z.infer<typeof Session> | null = null;

  async function login() {
    if (!session) {
      session = Session.parse(
        await requestJson(
          "bluesky",
          `${PDS}/com.atproto.server.createSession`,
          { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: config.BLUESKY_HANDLE, password: config.BLUESKY_APP_PASSWORD }) },
          fetchImpl,
        ),
      );
    }
    return session;
  }

  return {
    platform: "bluesky",
    enabled,
    async *search(target: ScanTarget, ctx: RunContext): AsyncIterable<RawItem> {
      const s = await login();
      const q = new URLSearchParams({ q: target.isHashtag ? `#${target.query.replace(/^#/, "")}` : target.query, sort: "latest", limit: String(Math.min(target.maxItems, 50)) });
      const res = Search.parse(await requestJson("bluesky", `${PDS}/app.bsky.feed.searchPosts?${q}`, { headers: { authorization: `Bearer ${s.accessJwt}` } }, fetchImpl));
      for (const p of res.posts) {
        if (Date.now() > ctx.deadline) return;
        const root = p.record.reply?.root ?? { uri: p.uri, cid: p.cid };
        yield {
          platform: "bluesky",
          kind: p.record.reply ? "comment" : "post",
          externalId: p.uri,
          url: postUrl(p.uri, p.author.handle),
          authorId: p.author.did,
          authorHandle: p.author.handle,
          text: p.record.text,
          lang: p.record.langs?.[0]?.slice(0, 2).toLowerCase() ?? null,
          regionCode: null,
          createdAt: new Date(p.record.createdAt),
          replyTarget: JSON.stringify({ uri: p.uri, cid: p.cid, rootUri: root.uri, rootCid: root.cid }),
        };
      }
      await jitter(500, 1500);
    },
    async reply(item: RawItem, text: string): Promise<{ url: string }> {
      const s = await login();
      const t = ReplyTarget.parse(JSON.parse(item.replyTarget));
      const record = {
        $type: "app.bsky.feed.post",
        text,
        createdAt: new Date().toISOString(),
        facets: linkFacets(text),
        reply: { root: { uri: t.rootUri, cid: t.rootCid }, parent: { uri: t.uri, cid: t.cid } },
      };
      const created = Created.parse(
        await requestJson(
          "bluesky",
          `${PDS}/com.atproto.repo.createRecord`,
          { method: "POST", headers: { authorization: `Bearer ${s.accessJwt}`, "content-type": "application/json" }, body: JSON.stringify({ repo: s.did, collection: "app.bsky.feed.post", record }) },
          fetchImpl,
        ),
      );
      return { url: postUrl(created.uri, s.handle) };
    },
  };
}

import "server-only";
import { z } from "zod";
import { ApiError } from "@/lib/api/problem";
import { parseSocialUrl, textFromEmbedHtml, type ParsedSocialUrl } from "./social-url";

const TIMEOUT_MS = 5000;
const MAX_BYTES = 256 * 1024;
const USER_AGENT = "MIZAN-Verifier/1.0 (+https://github.com/naqshio/mizan)";

async function fetchJson(endpoint: string): Promise<unknown> {
  const res = await fetch(endpoint, {
    headers: { accept: "application/json", "user-agent": USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new ApiError("upstream", `The platform returned ${res.status} for this link`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new ApiError("upstream", "The platform response was too large");
  return JSON.parse(text) as unknown;
}

const OEmbed = z.object({ title: z.string().optional(), html: z.string().optional(), author_name: z.string().optional() });

async function resolve(parsed: ParsedSocialUrl): Promise<string> {
  const u = encodeURIComponent(parsed.canonical);
  switch (parsed.platform) {
    case "youtube": {
      const body = OEmbed.parse(await fetchJson(`https://www.youtube.com/oembed?format=json&url=${u}`));
      return body.title ?? "";
    }
    case "x": {
      const body = OEmbed.parse(await fetchJson(`https://publish.twitter.com/oembed?omit_script=true&dnt=true&url=${u}`));
      return body.html ? textFromEmbedHtml(body.html) : "";
    }
    case "tiktok": {
      const body = OEmbed.parse(await fetchJson(`https://www.tiktok.com/oembed?url=${u}`));
      return body.title ?? "";
    }
    case "reddit": {
      const listing = z
        .array(
          z.object({
            data: z.object({
              children: z.array(z.object({ data: z.object({ title: z.string().optional(), selftext: z.string().optional(), body: z.string().optional() }) })),
            }),
          }),
        )
        .parse(await fetchJson(`${parsed.canonical}.json?limit=1&raw_json=1`));
      const commentPath = /\/_\/[a-z0-9]+\/$/i.test(parsed.canonical);
      const item = commentPath ? listing[1]?.data.children[0]?.data : listing[0]?.data.children[0]?.data;
      return [item?.title, item?.selftext, item?.body].filter(Boolean).join("\n\n");
    }
    case "bluesky": {
      const handle = parsed.bluesky?.handle ?? "";
      const rkey = parsed.bluesky?.rkey ?? "";
      const uri = encodeURIComponent(`at://${handle}/app.bsky.feed.post/${rkey}`);
      const body = z
        .object({ thread: z.object({ post: z.object({ record: z.object({ text: z.string() }) }) }) })
        .parse(await fetchJson(`https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?depth=0&parentHeight=0&uri=${uri}`));
      return body.thread.post.record.text;
    }
    case "instagram":
      throw new ApiError("validation", "Instagram does not offer public post text without an app token. Paste the caption instead.");
  }
}

/**
 * Public text for a social post via official oEmbed/public APIs only (R2.7). Private, deleted or
 * login-walled posts fail with a clear message instead of being scraped.
 */
export async function resolveSocialText(raw: string): Promise<{ text: string; canonical: string }> {
  const parsed = parseSocialUrl(raw);
  if (!parsed) throw new ApiError("validation", "This link is not a supported public post (YouTube, Reddit, Bluesky, X or TikTok)");
  let text: string;
  try {
    text = (await resolve(parsed)).trim();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("upstream", "The post could not be read. It may be private or deleted; paste its text instead.");
  }
  if (text.length < 8) throw new ApiError("validation", "The post has no readable text. Paste the text or transcript instead.");
  return { text: text.slice(0, 4000), canonical: parsed.canonical };
}

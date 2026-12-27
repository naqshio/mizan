import type { Platform } from "@mizan/shared";

export interface ParsedSocialUrl {
  platform: Platform;
  canonical: string;
  /** Bluesky only: handle and record key for the public AppView. */
  bluesky?: { handle: string; rkey: string };
}

const HOSTS: Record<string, Platform> = {
  "youtube.com": "youtube",
  "www.youtube.com": "youtube",
  "m.youtube.com": "youtube",
  "youtu.be": "youtube",
  "reddit.com": "reddit",
  "www.reddit.com": "reddit",
  "old.reddit.com": "reddit",
  "bsky.app": "bluesky",
  "x.com": "x",
  "www.x.com": "x",
  "twitter.com": "x",
  "www.twitter.com": "x",
  "mobile.twitter.com": "x",
  "tiktok.com": "tiktok",
  "www.tiktok.com": "tiktok",
  "instagram.com": "instagram",
  "www.instagram.com": "instagram",
};

/**
 * Validates a pasted social URL against an allowlist. MIZAN never fetches the pasted URL itself;
 * it only calls fixed provider endpoints (oEmbed / public APIs) with the URL as a parameter.
 */
export function parseSocialUrl(raw: string): ParsedSocialUrl | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || (url.port && url.port !== "443" && url.port !== "80")) return null;
  const platform = HOSTS[url.hostname.toLowerCase()];
  if (!platform) return null;

  url.protocol = "https:";
  url.hash = "";
  const path = url.pathname.replace(/\/+$/, "");

  switch (platform) {
    case "youtube": {
      const id = url.hostname === "youtu.be" ? path.slice(1) : url.searchParams.get("v") ?? /^\/shorts\/([\w-]{6,})/.exec(path)?.[1];
      return id && /^[\w-]{6,20}$/.test(id) ? { platform, canonical: `https://www.youtube.com/watch?v=${id}` } : null;
    }
    case "reddit": {
      const m = /^\/r\/([\w]{2,30})\/comments\/([a-z0-9]{3,12})(?:\/[\w-]*)?(?:\/([a-z0-9]{3,12}))?$/i.exec(path);
      if (!m) return null;
      const comment = m[3] ? `${m[3]}/` : "";
      return { platform, canonical: `https://www.reddit.com/r/${m[1]}/comments/${m[2]}/_/${comment}` };
    }
    case "bluesky": {
      const m = /^\/profile\/([\w.:-]{3,253})\/post\/([a-z0-9]{6,20})$/i.exec(path);
      return m?.[1] && m[2]
        ? { platform, canonical: `https://bsky.app/profile/${m[1]}/post/${m[2]}`, bluesky: { handle: m[1], rkey: m[2] } }
        : null;
    }
    case "x": {
      const m = /^\/([\w]{1,15})\/status\/(\d{5,25})$/.exec(path);
      return m ? { platform, canonical: `https://x.com/${m[1]}/status/${m[2]}` } : null;
    }
    case "tiktok": {
      const m = /^\/@([\w.]{2,24})\/video\/(\d{5,25})$/.exec(path);
      return m ? { platform, canonical: `https://www.tiktok.com/@${m[1]}/video/${m[2]}` } : null;
    }
    case "instagram": {
      const m = /^\/(?:p|reel|reels)\/([\w-]{5,40})$/.exec(path);
      return m ? { platform, canonical: `https://www.instagram.com/p/${m[1]}/` } : null;
    }
  }
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code.startsWith("#x") || code.startsWith("#X")) return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
    if (code.startsWith("#")) return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** Text of the first <p> in an oEmbed HTML snippet (X/Twitter embeds put the post text there). */
export function textFromEmbedHtml(html: string): string {
  const paragraph = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(html)?.[1] ?? "";
  return decodeEntities(paragraph.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

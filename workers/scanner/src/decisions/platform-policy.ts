import type { ContentKind, Platform } from "@mizan/shared";

export interface PlatformReplyRule {
  /** Kinds of item the scanner may answer in public. */
  kinds: readonly ContentKind[];
  /** Why browser-automated platforms are held to a stricter standard. */
  note: string;
}

/**
 * Where a public reply is acceptable. Official-API platforms accept replies to posts and comments;
 * the browser-automated ones (X, Instagram, TikTok) are limited to what their adapters can reach.
 */
export const PLATFORM_RULES: Readonly<Record<Platform, PlatformReplyRule>> = {
  youtube: { kinds: ["comment", "video"], note: "official API" },
  reddit: { kinds: ["comment", "post"], note: "official API" },
  bluesky: { kinds: ["comment", "post"], note: "official API" },
  x: { kinds: ["post"], note: "browser session" },
  instagram: { kinds: ["reel", "post"], note: "browser session" },
  tiktok: { kinds: ["video"], note: "browser session" },
};

export interface PlatformState {
  platform: Platform;
  kind: ContentKind;
  /** platform_limits.paused. */
  paused: boolean;
  /** The adapter has credentials. */
  adapterEnabled: boolean;
  /** Replies per hour allowed by platform_limits; 0 disables replies. */
  repliesPerHour: number;
}

export interface PlatformVerdict {
  allowed: boolean;
  reason: string;
}

/** Whether a public reply to this kind of item is allowed on this platform right now. */
export function evaluatePlatform(s: PlatformState): PlatformVerdict {
  if (!s.adapterEnabled) return { allowed: false, reason: "adapter not configured" };
  if (s.paused) return { allowed: false, reason: "platform paused" };
  if (s.repliesPerHour <= 0) return { allowed: false, reason: "replies disabled for this platform" };
  if (!PLATFORM_RULES[s.platform].kinds.includes(s.kind)) return { allowed: false, reason: `no replies to ${s.kind} items on ${s.platform}` };
  return { allowed: true, reason: "allowed" };
}

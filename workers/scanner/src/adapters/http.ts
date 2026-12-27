import type { Platform } from "@mizan/shared";
import { PlatformBlockedError } from "./types";

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** JSON request with timeout; 429 and quota errors stop the platform for the run (R5.4). */
export async function requestJson(
  platform: Platform,
  url: string,
  init: RequestInit = {},
  fetchImpl: Fetch = (i, n) => fetch(i, n),
  timeoutMs = 15_000,
): Promise<unknown> {
  const res = await fetchImpl(url, {
    ...init,
    headers: { accept: "application/json", "user-agent": "MIZAN-Scanner/1.0 (+https://github.com/naqshio/mizan)", ...init.headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (res.status === 429) throw new PlatformBlockedError(platform, "rate limited (429)");
  if (res.status === 403 && /quota|rate/i.test(text)) throw new PlatformBlockedError(platform, "quota exceeded");
  if (!res.ok) throw new Error(`${platform} HTTP ${res.status}: ${text.slice(0, 200)}`);
  return text ? (JSON.parse(text) as unknown) : null;
}

/** Randomized delay between requests so the scanner never bursts (human-like pacing). */
export function jitter(minMs: number, maxMs: number, random: () => number = Math.random): Promise<void> {
  const ms = Math.round(minMs + random() * (maxMs - minMs));
  return new Promise((resolve) => setTimeout(resolve, ms));
}

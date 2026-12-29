import { after } from "next/server";
import { getSiteUrl } from "@/lib/env";
import { allVariantPaths } from "./urls";

/**
 * IndexNow (Bing, Yandex, Naver, Seznam and others share submissions). Pings are sent after the
 * response with next/server `after`, so publishing is never slowed down or failed by them.
 * Google does not use IndexNow; it discovers changes through the sitemaps.
 */
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const MAX_URLS = 10_000;

/** INDEXNOW_KEY: 8-128 characters of letters, digits and dashes (IndexNow key format). */
export function indexNowKey(env: Record<string, string | undefined> = process.env): string | null {
  const key = env.INDEXNOW_KEY?.trim();
  return key && /^[A-Za-z0-9-]{8,128}$/.test(key) ? key : null;
}

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

/** Absolute, de-duplicated URLs on this site only; null when there is nothing to send. */
export function buildIndexNowPayload(site: string, key: string, paths: readonly string[]): IndexNowPayload | null {
  const origin = new URL(site);
  const urls = [...new Set(paths.map((p) => new URL(p, origin).toString()))].filter((u) => new URL(u).host === origin.host).slice(0, MAX_URLS);
  if (urls.length === 0) return null;
  return { host: origin.host, key, keyLocation: `${origin.origin}/indexnow-key.txt`, urlList: urls };
}

export function isPublicHost(site: string): boolean {
  const host = new URL(site).hostname;
  return !(host === "localhost" || host === "127.0.0.1" || host.endsWith(".local") || host.endsWith(".vercel.app"));
}

export type IndexNowResult = { status: "sent"; count: number } | { status: "skipped"; reason: string } | { status: "failed"; reason: string };

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

export async function submitToIndexNow(paths: readonly string[], fetchImpl: Fetch = (i, n) => fetch(i, n)): Promise<IndexNowResult> {
  const key = indexNowKey();
  if (!key) return { status: "skipped", reason: "INDEXNOW_KEY not set" };
  const site = getSiteUrl();
  // Preview deployments and local development must not announce URLs.
  if (!isPublicHost(site)) return { status: "skipped", reason: "site URL is not a public production host" };
  const payload = buildIndexNowPayload(site, key, paths);
  if (!payload) return { status: "skipped", reason: "no URLs" };
  try {
    const res = await fetchImpl(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    // 200 and 202 both mean accepted.
    return res.ok ? { status: "sent", count: payload.urlList.length } : { status: "failed", reason: `HTTP ${res.status}` };
  } catch (error) {
    return { status: "failed", reason: error instanceof Error ? error.message : "network error" };
  }
}

/** Queues a ping for every language variant of the given pages once the response is sent. */
export function announcePages(paths: readonly string[]): void {
  if (!indexNowKey()) return;
  const all = paths.flatMap((p) => allVariantPaths(p));
  after(async () => {
    const result = await submitToIndexNow(all);
    if (result.status === "failed") console.warn("[indexnow] submission failed", result.reason);
  });
}

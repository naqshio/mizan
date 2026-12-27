import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { sha256Hex } from "@mizan/shared";
import { readServerEnv } from "@/lib/env.server";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { RateDecision, RateLimitHook } from "@/lib/api/route";

const HitRow = z.object({ allowed: z.boolean(), hits: z.number(), retry_after: z.number() });

/** First hop of X-Forwarded-For (set by Vercel), then X-Real-IP. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}

/** Salted hash so raw IP addresses are never stored. */
export async function hashIp(ip: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}:${ip}`);
}

export async function requestIpHash(req: NextRequest): Promise<string | null> {
  const salt = readServerEnv("IP_HASH_SALT");
  return salt ? hashIp(clientIp(req.headers), salt) : null;
}

export interface RateLimitOptions {
  bucket: string;
  limit: number;
  windowSeconds: number;
}

/**
 * Fixed-window limiter keyed by hashed IP. Fails open (with a log line) if the database or salt is
 * unavailable, because the protected write would fail with 503 in that case anyway.
 */
export function ipRateLimit(options: RateLimitOptions): RateLimitHook {
  return async (req): Promise<RateDecision> => {
    const admin = createAdminSupabase();
    const ipHash = await requestIpHash(req);
    if (!admin || !ipHash) return { ok: true };

    const { data, error } = await admin.rpc("hit_rate_limit", {
      p_bucket: `${options.bucket}:${ipHash}`,
      p_window_seconds: options.windowSeconds,
      p_limit: options.limit,
    });
    if (error) {
      console.warn("[rate-limit] limiter unavailable", error.message);
      return { ok: true };
    }
    const row = z.array(HitRow).safeParse(data);
    const hit = row.success ? row.data[0] : undefined;
    if (!hit) return { ok: true };
    return hit.allowed ? { ok: true } : { ok: false, retryAfterSeconds: hit.retry_after };
  };
}

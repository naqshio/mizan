import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { sha256Hex, timingSafeEqualHex } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import type { RateLimitHook } from "@/lib/api/route";
import { ipRateLimit, type RateLimitOptions } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { parseApiKey } from "./api-keys";

const KeyRow = z.object({ key_hash: z.string(), daily_limit: z.number(), revoked_at: z.string().nullable() });
const HitRow = z.array(z.object({ allowed: z.boolean(), retry_after: z.number() }));

/**
 * Public API access (R2.38): requests with a valid `x-api-key` use the key's daily quota;
 * anonymous requests use the per-IP limit. An invalid or revoked key is rejected with 401.
 */
export function apiKeyOrIpLimit(ipOptions: RateLimitOptions): RateLimitHook {
  const ipLimit = ipRateLimit(ipOptions);
  return async (req: NextRequest) => {
    const header = req.headers.get("x-api-key");
    if (!header) return ipLimit(req);

    const parsed = parseApiKey(header);
    const admin = createAdminSupabase();
    if (!parsed) throw new ApiError("unauthorized", "Malformed API key");
    if (!admin) throw new ApiError("not-configured");

    const { data } = await admin.from("api_keys").select("key_hash, daily_limit, revoked_at").eq("key_prefix", parsed.prefix).maybeSingle();
    const row = KeyRow.safeParse(data);
    const hash = await sha256Hex(parsed.key);
    if (!row.success || row.data.revoked_at || !timingSafeEqualHex(hash, row.data.key_hash)) {
      throw new ApiError("unauthorized", "Invalid or revoked API key");
    }

    const { data: hit, error } = await admin.rpc("hit_rate_limit", {
      p_bucket: `apikey:${parsed.prefix}`,
      p_window_seconds: 86400,
      p_limit: row.data.daily_limit,
    });
    if (error) return { ok: true };
    const first = HitRow.catch([]).parse(hit)[0];
    return first && !first.allowed ? { ok: false, retryAfterSeconds: first.retry_after } : { ok: true };
  };
}

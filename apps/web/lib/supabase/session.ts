import type { SupabaseClient } from "@supabase/supabase-js";
import { tokenAlgorithm, verifyHs256 } from "./jwt";

/** Legacy HS256 JWT secret (Supabase > Project Settings > JWT). Optional; see verifySessionUserId. */
function jwtSecret(): string | null {
  const value = process.env.SUPABASE_JWT_SECRET;
  return value && value.length >= 32 ? value : null;
}

/**
 * User id of the current session without a network call in the common case:
 * - getSession() reads the cookie locally and only contacts Supabase Auth to refresh an expired
 *   access token (about once an hour).
 * - HS256 tokens are verified locally when SUPABASE_JWT_SECRET is set.
 * - Asymmetric tokens (ES256/RS256) are verified by getClaims() against the cached JWKS.
 * Only an HS256 project without the secret configured falls back to Supabase Auth per call.
 * Database access stays protected by RLS regardless, because PostgREST re-verifies every token.
 */
export async function verifySessionUserId(supabase: SupabaseClient): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  const secret = jwtSecret();
  if (secret && tokenAlgorithm(token) === "HS256") return (await verifyHs256(token, secret))?.sub ?? null;
  const { data: claims } = await supabase.auth.getClaims(token);
  return claims?.claims.sub ?? null;
}

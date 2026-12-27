/**
 * Local verification of Supabase HS256 access tokens with Web Crypto. Runs in middleware (Edge),
 * Server Components and Route Handlers, so it deliberately avoids `server-only` and Node APIs.
 */

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(input.length / 4) * 4, "=");
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJson(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(part)));
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface VerifiedClaims {
  sub: string;
  exp: number;
  role: string | null;
}

const keyCache = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string): Promise<CryptoKey> {
  let key = keyCache.get(secret);
  if (!key) {
    key = crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    keyCache.set(secret, key);
  }
  return key;
}

/** Algorithm in the token header, or null for a malformed token. */
export function tokenAlgorithm(token: string): string | null {
  const header = decodeJson(token.split(".")[0] ?? "");
  return typeof header?.alg === "string" ? header.alg : null;
}

/**
 * Verifies signature, expiry (with 30 s clock skew) and audience. Returns null for any invalid
 * token; never throws.
 */
export async function verifyHs256(token: string, secret: string, now = Date.now()): Promise<VerifiedClaims | null> {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s || tokenAlgorithm(token) !== "HS256") return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), base64UrlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
    if (!ok) return null;
  } catch {
    return null;
  }
  const payload = decodeJson(p);
  const sub = payload?.sub;
  const exp = payload?.exp;
  if (typeof sub !== "string" || typeof exp !== "number" || exp * 1000 < now - 30_000) return null;
  if (payload?.aud !== undefined && payload.aud !== "authenticated") return null;
  return { sub, exp, role: typeof payload?.role === "string" ? payload.role : null };
}

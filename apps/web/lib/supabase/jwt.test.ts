import { describe, expect, it } from "vitest";
import { tokenAlgorithm, verifyHs256 } from "./jwt";

const SECRET = "super-secret-jwt-token-with-at-least-32-characters";

function b64url(data: string | Uint8Array): string {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(payload: Record<string, unknown>, secret = SECRET, alg = "HS256"): Promise<string> {
  const head = b64url(JSON.stringify({ alg, typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

const now = Date.parse("2026-01-01T00:00:00Z");
const valid = { sub: "user-1", exp: now / 1000 + 3600, aud: "authenticated", role: "authenticated" };

describe("verifyHs256", () => {
  it("accepts a valid token", async () => {
    expect(await verifyHs256(await sign(valid), SECRET, now)).toEqual({ sub: "user-1", exp: valid.exp, role: "authenticated" });
  });
  it("rejects a wrong secret", async () => {
    expect(await verifyHs256(await sign(valid, "another-secret-that-is-also-long-enough"), SECRET, now)).toBeNull();
  });
  it("rejects a tampered payload", async () => {
    const [h, , s] = (await sign(valid)).split(".");
    expect(await verifyHs256(`${h}.${b64url(JSON.stringify({ ...valid, sub: "admin" }))}.${s}`, SECRET, now)).toBeNull();
  });
  it("rejects expired tokens and other audiences", async () => {
    expect(await verifyHs256(await sign({ ...valid, exp: now / 1000 - 120 }), SECRET, now)).toBeNull();
    expect(await verifyHs256(await sign({ ...valid, aud: "anon" }), SECRET, now)).toBeNull();
  });
  it("rejects other algorithms and garbage", async () => {
    expect(await verifyHs256(await sign(valid, SECRET, "none"), SECRET, now)).toBeNull();
    expect(await verifyHs256("not.a.jwt", SECRET, now)).toBeNull();
    expect(tokenAlgorithm("garbage")).toBeNull();
  });
});

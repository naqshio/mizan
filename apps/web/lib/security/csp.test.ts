import { describe, expect, it } from "vitest";
import { buildCsp, generateNonce } from "./csp";

describe("buildCsp", () => {
  it("uses the nonce and allows only the configured Supabase project", () => {
    const csp = buildCsp("abc", { supabaseUrl: "https://ref.supabase.co", dev: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).toContain("connect-src 'self' https://ref.supabase.co wss://ref.supabase.co");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("unsafe-eval");
  });
  it("allows eval only in development", () => {
    expect(buildCsp("n", { supabaseUrl: null, dev: true })).toContain("'unsafe-eval'");
  });
  it("generates distinct base64 nonces", () => {
    const a = generateNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(a).not.toBe(generateNonce());
  });
});

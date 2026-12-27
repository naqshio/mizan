import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { RouteContext } from "./route";

vi.mock("@/lib/auth", () => ({
  getSessionUser: vi.fn(async () => null),
  hasRole: vi.fn(() => false),
}));

const { route } = await import("./route");
const { ApiError } = await import("./problem");

const ctx: RouteContext = { params: Promise.resolve({}) };

function post(body: string, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/api/test", {
    method: "POST",
    body,
    headers: { "content-type": "application/json", ...headers },
  });
}

const echo = route({
  body: z.object({ name: z.string().min(2) }),
  response: z.object({ greeting: z.string() }),
  handler: async ({ body }) => ({ greeting: `hello ${body.name}` }),
});

describe("route()", () => {
  it("returns validated JSON", async () => {
    const res = await echo(post(JSON.stringify({ name: "Hamza" })), ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ greeting: "hello Hamza" });
  });

  it("returns problem+json for invalid bodies", async () => {
    const res = await echo(post(JSON.stringify({ name: "x" })), ctx);
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    const body = (await res.json()) as { type: string; issues: unknown[] };
    expect(body.type).toBe("/problems/validation");
    expect(body.issues.length).toBeGreaterThan(0);
  });

  it("rejects malformed JSON", async () => {
    const res = await echo(post("{"), ctx);
    expect(res.status).toBe(400);
  });

  it("rejects oversized bodies", async () => {
    const small = route({
      body: z.object({ v: z.string() }),
      response: z.object({}),
      maxBodyBytes: 10,
      handler: async () => ({}),
    });
    const res = await small(post(JSON.stringify({ v: "x".repeat(50) })), ctx);
    expect(res.status).toBe(413);
  });

  it("maps ApiError to its status", async () => {
    const r = route({
      response: z.object({}),
      handler: async () => {
        throw new ApiError("not-configured", "Database not configured");
      },
    });
    const res = await r(new NextRequest("http://localhost/api/x"), ctx);
    expect(res.status).toBe(503);
  });

  it("refuses responses that break the contract", async () => {
    const r = route({
      response: z.object({ n: z.number() }),
      // Simulates a handler whose runtime data does not match its declared type.
      handler: async () => JSON.parse('{"n":"not a number"}') as { n: number },
    });
    const res = await r(new NextRequest("http://localhost/api/x"), ctx);
    expect(res.status).toBe(500);
  });

  it("enforces auth before running the handler", async () => {
    const handler = vi.fn(async () => ({}));
    const r = route({ auth: "scholar", response: z.object({}), handler });
    const res = await r(new NextRequest("http://localhost/api/x"), ctx);
    expect(res.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("applies the rate limit hook", async () => {
    const r = route({
      response: z.object({}),
      rateLimit: async () => ({ ok: false, retryAfterSeconds: 30 }),
      handler: async () => ({}),
    });
    const res = await r(new NextRequest("http://localhost/api/x"), ctx);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("30");
  });
});

import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { getSessionUser, hasRole, type AppRole, type SessionUser } from "@/lib/auth";
import { ApiError, problemResponse } from "./problem";

export type RateDecision = { ok: true } | { ok: false; retryAfterSeconds: number };
export type RateLimitHook = (req: NextRequest) => Promise<RateDecision>;

type In<S> = S extends z.ZodTypeAny ? z.output<S> : undefined;

export interface RouteContext {
  params: Promise<Record<string, string | string[] | undefined>>;
}

export interface HandlerInput<B, Q, P> {
  req: NextRequest;
  body: B;
  query: Q;
  params: P;
  user: SessionUser | null;
}

export interface RouteDefinition<
  R extends z.ZodTypeAny,
  B extends z.ZodTypeAny | undefined,
  Q extends z.ZodTypeAny | undefined,
  P extends z.ZodTypeAny | undefined,
> {
  body?: B;
  query?: Q;
  params?: P;
  /** Validated before sending. Handlers may also return a raw Response (images, streams). */
  response: R;
  auth?: AppRole;
  rateLimit?: RateLimitHook;
  maxBodyBytes?: number;
  status?: number;
  headers?: Record<string, string>;
  handler: (input: HandlerInput<In<B>, In<Q>, In<P>>) => Promise<z.input<R> | Response>;
}

const DEFAULT_MAX_BODY = 64 * 1024;

async function readJson(req: NextRequest, maxBytes: number): Promise<unknown> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new ApiError("payload-too-large", `Body exceeds ${maxBytes} bytes`);
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new ApiError("payload-too-large", `Body exceeds ${maxBytes} bytes`);
  }
  if (text.trim() === "") return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError("validation", "Body is not valid JSON");
  }
}

function parseOrThrow<S extends z.ZodTypeAny>(schema: S, value: unknown, where: string): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ApiError("validation", `Invalid ${where}`, {
      issues: result.error.issues.map((i) => ({ path: [where, ...i.path].join("."), message: i.message })),
    });
  }
  return result.data as z.output<S>;
}

/**
 * Wraps a Route Handler with: rate limiting, auth, Zod validation of params/query/body,
 * response validation and RFC 9457 error responses.
 */
export function route<
  R extends z.ZodTypeAny,
  B extends z.ZodTypeAny | undefined = undefined,
  Q extends z.ZodTypeAny | undefined = undefined,
  P extends z.ZodTypeAny | undefined = undefined,
>(def: RouteDefinition<R, B, Q, P>) {
  return async function handle(req: NextRequest, ctx: RouteContext): Promise<Response> {
    try {
      if (def.rateLimit) {
        const decision = await def.rateLimit(req);
        if (!decision.ok) {
          return problemResponse("rate-limited", "Slow down and try again shortly", {}, {
            "retry-after": String(decision.retryAfterSeconds),
          });
        }
      }

      let user: SessionUser | null = null;
      if (def.auth) {
        user = await getSessionUser();
        if (!user) throw new ApiError("unauthorized");
        if (user.mustChangePassword) throw new ApiError("forbidden", "Change your temporary password first");
        if (!hasRole(user, def.auth)) throw new ApiError("forbidden");
      }

      const params = (def.params ? parseOrThrow(def.params, await ctx.params, "params") : undefined) as In<P>;
      const query = (
        def.query ? parseOrThrow(def.query, Object.fromEntries(req.nextUrl.searchParams), "query") : undefined
      ) as In<Q>;
      const body = (def.body ? parseOrThrow(def.body, await readJson(req, def.maxBodyBytes ?? DEFAULT_MAX_BODY), "body") : undefined) as In<B>;

      const result = await def.handler({ req, body, query, params, user });
      if (result instanceof Response) return result;

      const checked = def.response.safeParse(result);
      if (!checked.success) {
        console.error("[route] response failed validation", req.nextUrl.pathname, checked.error.issues);
        return problemResponse("internal");
      }
      return NextResponse.json(checked.data, {
        status: def.status ?? 200,
        headers: { "cache-control": "no-store", ...def.headers },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        return problemResponse(error.problem, error.message, error.extensions, error.headers);
      }
      console.error("[route] unhandled error", req.nextUrl.pathname, error);
      return problemResponse("internal");
    }
  };
}

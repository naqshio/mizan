import { NextResponse } from "next/server";

/** RFC 9457 problem types used across the API. */
export const PROBLEM_TYPES = {
  validation: { status: 400, title: "Invalid request" },
  unauthorized: { status: 401, title: "Authentication required" },
  forbidden: { status: 403, title: "Forbidden" },
  "not-found": { status: 404, title: "Not found" },
  conflict: { status: 409, title: "Conflict" },
  "payload-too-large": { status: 413, title: "Payload too large" },
  "rate-limited": { status: 429, title: "Too many requests" },
  internal: { status: 500, title: "Internal error" },
  "not-configured": { status: 503, title: "Service not configured" },
  "ai-paused": { status: 503, title: "AI assistance paused" },
  upstream: { status: 502, title: "Upstream service error" },
} as const;

export type ProblemType = keyof typeof PROBLEM_TYPES;

export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  detail?: string;
  [extension: string]: unknown;
}

export class ApiError extends Error {
  readonly problem: ProblemType;
  readonly extensions: Record<string, unknown>;
  readonly headers: Record<string, string>;

  constructor(problem: ProblemType, detail?: string, extensions: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
    super(detail ?? PROBLEM_TYPES[problem].title);
    this.name = "ApiError";
    this.problem = problem;
    this.extensions = extensions;
    this.headers = headers;
  }
}

export function problemBody(problem: ProblemType, detail?: string, extensions: Record<string, unknown> = {}): ProblemBody {
  const def = PROBLEM_TYPES[problem];
  const body: ProblemBody = { ...extensions, type: `/problems/${problem}`, title: def.title, status: def.status };
  if (detail) body.detail = detail;
  return body;
}

export function problemResponse(
  problem: ProblemType,
  detail?: string,
  extensions: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): NextResponse {
  const body = problemBody(problem, detail, extensions);
  return NextResponse.json(body, {
    status: body.status,
    headers: { "content-type": "application/problem+json", "cache-control": "no-store", ...headers },
  });
}

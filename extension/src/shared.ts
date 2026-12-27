export interface VerifyResult {
  status: "matched" | "possible_match" | "not_yet_verified" | "paused";
  method: string;
  similarity: number | null;
  claim: {
    slug: string;
    verdict: string;
    claimText: string;
    summary: string;
    cardUrl: string;
    pageUrl: string;
    approvedBy: { name: string; title: string; institution: string } | null;
    citations: { reference: string }[];
  } | null;
  audit: { citationCount: number; approvals: number; alertQueued: boolean };
}

export const STORAGE_ORIGIN = "mizanOrigin";
export const STORAGE_LAST = "mizanLastResult";

/** Accepts only https origins (http allowed for localhost development). */
export function normalizeOrigin(input: string): string | null {
  try {
    const url = new URL(input.trim());
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function isVerifyResult(value: unknown): value is VerifyResult {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.status === "string" && "claim" in v && typeof v.audit === "object";
}

export async function verify(origin: string, text: string): Promise<VerifyResult> {
  const res = await fetch(`${origin}/api/v1/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: text.slice(0, 4000) }),
  });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok || !isVerifyResult(body)) {
    const detail = typeof body === "object" && body !== null && "detail" in body ? String((body as { detail: unknown }).detail) : `HTTP ${res.status}`;
    throw new Error(detail);
  }
  return body;
}

export function statusLabel(status: VerifyResult["status"]): string {
  switch (status) {
    case "matched":
      return "Scholar-verified";
    case "possible_match":
      return "Possible match";
    case "paused":
      return "AI paused: exact matches only";
    case "not_yet_verified":
      return "Not yet verified (sent to scholars)";
  }
}

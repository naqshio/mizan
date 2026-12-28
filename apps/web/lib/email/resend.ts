import "server-only";
import { z } from "zod";
import { readServerEnv } from "@/lib/env.server";

/**
 * Resend over plain fetch (no SDK). The default sender works without a verified domain but Resend
 * then delivers only to the account owner's address; set RESEND_FROM_EMAIL on a verified domain
 * to email scholars.
 */
export const DEFAULT_FROM = "NAQSHIO × MIZAN <onboarding@resend.dev>";

export function emailConfigured(): boolean {
  return readServerEnv("RESEND_API_KEY") !== null;
}

export type SendResult = { ok: true; id: string } | { ok: false; error: string };

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

const Ok = z.object({ id: z.string() });
const Err = z.object({ message: z.string() }).partial();

export async function sendEmail(msg: EmailMessage, fetchImpl: Fetch = (i, n) => fetch(i, n)): Promise<SendResult> {
  const key = readServerEnv("RESEND_API_KEY");
  if (!key) return { ok: false, error: "RESEND_API_KEY is not configured" };
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: readServerEnv("RESEND_FROM_EMAIL") ?? DEFAULT_FROM, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
      signal: AbortSignal.timeout(10_000),
    });
    const body: unknown = await res.json().catch(() => null);
    if (res.ok) {
      const parsed = Ok.safeParse(body);
      return parsed.success ? { ok: true, id: parsed.data.id } : { ok: false, error: "Unexpected response from Resend" };
    }
    return { ok: false, error: `Resend ${res.status}: ${Err.safeParse(body).data?.message ?? "request failed"}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "network error" };
  }
}

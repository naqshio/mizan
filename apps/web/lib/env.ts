import { z } from "zod";

/**
 * Public (browser-safe) configuration. Missing values are allowed at build time: callers get
 * `null` and render an honest "not configured" state instead of crashing (graceful env guard).
 * Each NEXT_PUBLIC_* variable is referenced literally so Next.js can inline it in client bundles.
 */
const PublicEnvSchema = z.object({
  supabaseUrl: z.string().url(),
  supabaseAnonKey: z.string().min(20),
});
export type PublicEnv = z.infer<typeof PublicEnvSchema>;

export function parsePublicEnv(raw: { supabaseUrl: string | undefined; supabaseAnonKey: string | undefined }): PublicEnv | null {
  const parsed = PublicEnvSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function getPublicEnv(): PublicEnv | null {
  return parsePublicEnv({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

const DEFAULT_SITE_URL = "http://localhost:3000";

/** Canonical origin used for absolute links (cards, citations, extension). */
export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);
  const parsed = z.string().url().safeParse(raw);
  return (parsed.success ? parsed.data : DEFAULT_SITE_URL).replace(/\/+$/, "");
}

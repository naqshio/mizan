import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

const optionalSecret = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

const ConfigSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  /** Salt for hashing platform author ids; author ids are never stored in clear. */
  AUTHOR_HASH_SALT: z.string().min(16),
  MIZAN_SITE_URL: z.string().url().transform((v) => v.replace(/\/+$/, "")),
  DRY_RUN: bool,
  MAX_RUNTIME_MS: z.coerce.number().int().min(60_000).max(25 * 60_000).default(15 * 60_000),
  GITHUB_SHA: z.string().regex(/^[0-9a-f]{7,40}$/).optional(),
  GEMINI_API_KEY: optionalSecret,
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  /** Stance and safety classifier. Gemini first, Groq as the fallback when it is configured. */
  GEMINI_GENERATION_MODEL: z.string().default("gemini-2.5-flash"),
  GROQ_API_KEY: optionalSecret,
  GROQ_MODEL: z.string().default("llama-3.3-70b-versatile"),
  YOUTUBE_API_KEY: optionalSecret,
  YOUTUBE_OAUTH_REFRESH_TOKEN: optionalSecret,
  YOUTUBE_OAUTH_CLIENT_ID: optionalSecret,
  YOUTUBE_OAUTH_CLIENT_SECRET: optionalSecret,
  REDDIT_CLIENT_ID: optionalSecret,
  REDDIT_CLIENT_SECRET: optionalSecret,
  REDDIT_USERNAME: optionalSecret,
  REDDIT_PASSWORD: optionalSecret,
  BLUESKY_HANDLE: optionalSecret,
  BLUESKY_APP_PASSWORD: optionalSecret,
  X_STORAGE_STATE: optionalSecret,
  INSTAGRAM_STORAGE_STATE: optionalSecret,
  TIKTOK_STORAGE_STATE: optionalSecret,
  /** Our own account handles, so the scanner never replies to itself. */
  SELF_HANDLES: z
    .string()
    .default("MizanVerified")
    .transform((v) => v.split(",").map((h) => h.trim().replace(/^@/, "").toLowerCase()).filter(Boolean)),
});

export type Config = z.infer<typeof ConfigSchema>;

export type ConfigResult = { ok: true; config: Config } | { ok: false; missing: string[] };

/** Parses the environment. Missing core settings are reported, never thrown, so CI can skip cleanly. */
export function loadConfig(env: Record<string, string | undefined> = process.env): ConfigResult {
  const parsed = ConfigSchema.safeParse(env);
  if (parsed.success) return { ok: true, config: parsed.data };
  return { ok: false, missing: [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "unknown")))] };
}

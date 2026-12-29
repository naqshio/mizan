import "server-only";
import { z } from "zod";

/**
 * Server-only secrets. Never import from client components (enforced by ESLint and `server-only`).
 * Every getter returns null when unset so builds succeed without live keys; features that need
 * a secret respond with 503 at runtime.
 */
const secret = (min: number) => z.string().min(min);

const schemas = {
  SUPABASE_SERVICE_ROLE_KEY: secret(20),
  GEMINI_API_KEY: secret(10),
  GROQ_API_KEY: secret(10),
  CARD_SECRET: secret(32),
  IP_HASH_SALT: secret(16),
  SUPER_ADMIN_EMAIL: z.string().email(),
  AI_DAILY_TOKEN_BUDGET: z.coerce.number().int().positive(),
  RESEND_API_KEY: secret(10),
  /** SMTP fallback (Gmail with an App Password by default). */
  SMTP_HOST: z.string().trim().min(3).max(200),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535),
  SMTP_USER: z.string().trim().email(),
  SMTP_PASS: secret(8),
  SMTP_FROM: z.string().trim().min(3).max(200).regex(/@/),
  /** "Name <address@domain>" or a bare address on a domain verified in Resend. */
  RESEND_FROM_EMAIL: z.string().trim().min(3).max(200).regex(/@/),
} as const;

export type ServerEnvKey = keyof typeof schemas;

export function readServerEnv<K extends ServerEnvKey>(key: K, source: NodeJS.ProcessEnv = process.env): z.infer<(typeof schemas)[K]> | null {
  const parsed = schemas[key].safeParse(source[key]);
  return parsed.success ? (parsed.data as unknown as z.infer<(typeof schemas)[K]>) : null;
}

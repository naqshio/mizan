import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import { readServerEnv } from "@/lib/env.server";

/**
 * Service-role client. Bypasses RLS, so it is used only for: account provisioning, validated
 * public writes (reports, inquiries, alerts), rate limiting and the AI cache.
 * Returns null when the service role key is not configured.
 */
export function createAdminSupabase(): SupabaseClient | null {
  const env = getPublicEnv();
  const key = readServerEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (!env || !key) return null;
  return createClient(env.supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

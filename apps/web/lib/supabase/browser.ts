import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";

let client: SupabaseClient | null | undefined;

/** Browser client (anon key, user session in cookies). Returns null when Supabase is not configured. */
export function getBrowserSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const env = getPublicEnv();
  client = env ? createBrowserClient(env.supabaseUrl, env.supabaseAnonKey) : null;
  return client;
}

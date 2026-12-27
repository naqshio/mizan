import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { getPublicEnv } from "@/lib/env";

/**
 * Request-scoped client bound to the signed-in user's session. RLS applies as that user.
 * Returns null when Supabase is not configured. Memoized per request with React `cache`, so a
 * layout and its page share one client.
 */
export const createServerSupabase = cache(async function createServerSupabase(): Promise<SupabaseClient | null> {
  const env = getPublicEnv();
  if (!env) return null;
  const store = await cookies();
  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(list: Array<{ name: string; value: string; options?: CookieOptions }>) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component, where cookies are read-only. Middleware refreshes sessions.
        }
      },
    },
  });
});

/** Stateless anon client for public reads (published content, aggregate RPCs). */
export function createAnonSupabase(): SupabaseClient | null {
  const env = getPublicEnv();
  if (!env) return null;
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

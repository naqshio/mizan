import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { embed, embeddingProvider } from "./index";
import { cachedEmbedding, parseVector, toVectorLiteral, type CacheStore, type CachedEmbedding } from "./cache-core";

export function supabaseCacheStore(admin: SupabaseClient): CacheStore {
  return {
    async get(key) {
      const { data } = await admin.from("ai_cache").select("output, embedding").eq("cache_key", key).maybeSingle();
      const row = z.object({ output: z.unknown(), embedding: z.unknown() }).safeParse(data);
      return row.success ? { output: row.data.output, embedding: parseVector(row.data.embedding) } : null;
    },
    async put(entry) {
      const { error } = await admin.from("ai_cache").upsert({
        cache_key: entry.key,
        task: entry.task,
        model: entry.model,
        input_preview: entry.inputPreview,
        output: entry.output,
        embedding: entry.embedding ? toVectorLiteral(entry.embedding) : null,
      });
      if (error) console.warn("[ai-cache] write failed", error.message);
    },
    async hit(key) {
      await admin.rpc("ai_cache_hit", { p_key: key });
    },
    async nearest(vector, task, minSimilarity) {
      const { data } = await admin.rpc("match_ai_cache", { q: toVectorLiteral(vector), p_task: task, min_sim: minSimilarity });
      const rows = z.array(z.object({ cache_key: z.string(), output: z.unknown() })).catch([]).parse(data);
      const first = rows[0];
      return first ? { key: first.cache_key, output: first.output } : null;
    },
  };
}

/** No-op store used when the service role is not configured: every call goes to the provider. */
const passthroughStore: CacheStore = {
  get: async () => null,
  put: async () => undefined,
  hit: async () => undefined,
  nearest: async () => null,
};

export function cacheStore(): CacheStore {
  const admin = createAdminSupabase();
  return admin ? supabaseCacheStore(admin) : passthroughStore;
}

/** DB-first, budgeted embedding. Throws AiPausedError when no provider/budget is available. */
export async function getEmbedding(text: string): Promise<CachedEmbedding> {
  const provider = embeddingProvider();
  const model = provider?.model ?? "gemini-embedding-001";
  return cachedEmbedding(cacheStore(), { model, embed: async (t) => embed(t) }, text);
}

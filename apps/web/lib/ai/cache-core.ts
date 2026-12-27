import { matchKey, sha256Hex } from "@mizan/shared";

export type CacheTask = "embedding" | "translation" | "script" | "claim_split" | "counter_narrative";

export interface CacheEntry {
  key: string;
  task: CacheTask;
  model: string;
  inputPreview: string;
  output: unknown;
  embedding: number[] | null;
}

/** Persistence for the AI cache. The production implementation is Supabase (`lib/ai/cache.ts`). */
export interface CacheStore {
  get(key: string): Promise<{ output: unknown; embedding: number[] | null } | null>;
  put(entry: CacheEntry): Promise<void>;
  hit(key: string): Promise<void>;
  nearest(vector: number[], task: CacheTask, minSimilarity: number): Promise<{ key: string; output: unknown } | null>;
}

export interface Embedder {
  model: string;
  embed(text: string): Promise<{ vector: number[] }>;
}

export async function cacheKey(task: CacheTask, model: string, input: string): Promise<string> {
  return sha256Hex(`${task}|${model}|${matchKey(input)}`);
}

export interface CachedEmbedding {
  vector: number[];
  model: string;
  cached: boolean;
}

/** DB-first embedding: identical normalized text never costs a second provider call (R8.1). */
export async function cachedEmbedding(store: CacheStore, embedder: Embedder, text: string): Promise<CachedEmbedding> {
  const key = await cacheKey("embedding", embedder.model, text);
  const hit = await store.get(key);
  if (hit?.embedding) {
    await store.hit(key);
    return { vector: hit.embedding, model: embedder.model, cached: true };
  }
  const { vector } = await embedder.embed(text);
  await store.put({
    key,
    task: "embedding",
    model: embedder.model,
    inputPreview: text.slice(0, 280),
    output: { dimensions: vector.length },
    embedding: vector,
  });
  return { vector, model: embedder.model, cached: false };
}

export interface CachedGenerationOptions<T> {
  task: Exclude<CacheTask, "embedding">;
  model: string;
  input: string;
  /** Produces and validates the output on a cache miss. */
  produce: () => Promise<T>;
  /** Validates cached output; entries that no longer match the schema are regenerated. */
  parse: (value: unknown) => T | null;
  /** Optional semantic lookup (>= 0.95 similarity) using the input's embedding. */
  semantic?: { vector: number[]; minSimilarity?: number };
}

export async function cachedGeneration<T>(store: CacheStore, options: CachedGenerationOptions<T>): Promise<{ value: T; cached: boolean }> {
  const key = await cacheKey(options.task, options.model, options.input);
  const exact = await store.get(key);
  const exactValue = exact ? options.parse(exact.output) : null;
  if (exactValue !== null) {
    await store.hit(key);
    return { value: exactValue, cached: true };
  }
  if (options.semantic) {
    const near = await store.nearest(options.semantic.vector, options.task, options.semantic.minSimilarity ?? 0.95);
    const nearValue = near ? options.parse(near.output) : null;
    if (near && nearValue !== null) {
      await store.hit(near.key);
      return { value: nearValue, cached: true };
    }
  }
  const value = await options.produce();
  await store.put({
    key,
    task: options.task,
    model: options.model,
    inputPreview: options.input.slice(0, 280),
    output: value,
    embedding: options.semantic?.vector ?? null,
  });
  return { value, cached: false };
}

/** pgvector values arrive from PostgREST as "[0.1,0.2,...]" strings. */
export function parseVector(value: unknown): number[] | null {
  if (Array.isArray(value) && value.every((v) => typeof v === "number")) return value as number[];
  if (typeof value !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((v) => typeof v === "number") ? (parsed as number[]) : null;
  } catch {
    return null;
  }
}

export function toVectorLiteral(vector: readonly number[]): string {
  return `[${vector.join(",")}]`;
}

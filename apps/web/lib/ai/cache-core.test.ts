import { describe, expect, it, vi } from "vitest";
import { cacheKey, cachedEmbedding, cachedGeneration, parseVector, toVectorLiteral, type CacheEntry, type CacheStore } from "./cache-core";

function memoryStore(): CacheStore & { entries: Map<string, CacheEntry>; hits: string[] } {
  const entries = new Map<string, CacheEntry>();
  const hits: string[] = [];
  return {
    entries,
    hits,
    async get(key) {
      const e = entries.get(key);
      return e ? { output: e.output, embedding: e.embedding } : null;
    },
    async put(entry) {
      entries.set(entry.key, entry);
    },
    async hit(key) {
      hits.push(key);
    },
    async nearest(_vector, task) {
      const first = [...entries.values()].find((e) => e.task === task && e.embedding);
      return first ? { key: first.key, output: first.output } : null;
    },
  };
}

describe("cachedEmbedding", () => {
  it("calls the provider once for repeated (normalized-equal) input", async () => {
    const store = memoryStore();
    const embed = vi.fn(async () => ({ vector: [0.6, 0.8] }));
    const embedder = { model: "m", embed };

    const first = await cachedEmbedding(store, embedder, "Islam was spread by the sword");
    const second = await cachedEmbedding(store, embedder, "  islam WAS spread by the sword!! ");

    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.vector).toEqual([0.6, 0.8]);
    expect(embed).toHaveBeenCalledTimes(1);
    expect(store.hits).toHaveLength(1);
  });
});

describe("cachedGeneration", () => {
  const parse = (v: unknown) => (typeof v === "string" ? v : null);

  it("reuses exact matches without producing again", async () => {
    const store = memoryStore();
    const produce = vi.fn(async () => "translated");
    const opts = { task: "translation" as const, model: "g", input: "Hello", produce, parse };
    await cachedGeneration(store, opts);
    const again = await cachedGeneration(store, opts);
    expect(again).toEqual({ value: "translated", cached: true });
    expect(produce).toHaveBeenCalledTimes(1);
  });

  it("uses semantic neighbours when provided", async () => {
    const store = memoryStore();
    await cachedGeneration(store, { task: "script", model: "g", input: "A", produce: async () => "script", parse, semantic: { vector: [1, 0] } });
    const produce = vi.fn(async () => "new");
    const r = await cachedGeneration(store, { task: "script", model: "g", input: "B", produce, parse, semantic: { vector: [1, 0] } });
    expect(r.cached).toBe(true);
    expect(produce).not.toHaveBeenCalled();
  });

  it("regenerates when cached output fails validation", async () => {
    const store = memoryStore();
    const key = await cacheKey("translation", "g", "Hello");
    store.entries.set(key, { key, task: "translation", model: "g", inputPreview: "", output: 42, embedding: null });
    const r = await cachedGeneration(store, { task: "translation", model: "g", input: "Hello", produce: async () => "fresh", parse });
    expect(r).toEqual({ value: "fresh", cached: false });
  });
});

describe("vector helpers", () => {
  it("round-trips pgvector literals", () => {
    expect(parseVector(toVectorLiteral([0.1, -2, 3]))).toEqual([0.1, -2, 3]);
    expect(parseVector("not a vector")).toBeNull();
  });
});

import { describe, expect, it, vi } from "vitest";
import {
  EMBEDDING_DIMENSIONS,
  ProviderError,
  generateWithFallback,
  geminiEmbedding,
  geminiGeneration,
  groqGeneration,
  l2normalize,
  type FetchLike,
  type GenerationProvider,
} from "./providers";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("geminiEmbedding", () => {
  it("returns a normalized 768-dimension vector and sends the key in a header", async () => {
    const fetch = vi.fn<FetchLike>(async () => json({ embedding: { values: Array(EMBEDDING_DIMENSIONS).fill(2) } }));
    const provider = geminiEmbedding({ apiKey: "k", fetch });
    const { vector } = await provider.embed("hello");
    expect(vector).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(Math.hypot(...vector)).toBeCloseTo(1, 6);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).not.toContain("key=");
    expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("k");
  });

  it("rejects vectors with the wrong dimension", async () => {
    const provider = geminiEmbedding({ apiKey: "k", fetch: async () => json({ embedding: { values: [1, 2, 3] } }) });
    await expect(provider.embed("x")).rejects.toBeInstanceOf(ProviderError);
  });

  it("flags quota errors", async () => {
    const provider = geminiEmbedding({
      apiKey: "k",
      fetch: async () => json({ error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded" } }, 429),
    });
    await expect(provider.embed("x")).rejects.toMatchObject({ quota: true, status: 429 });
  });
});

describe("generation", () => {
  it("parses Gemini responses with usage", async () => {
    const provider = geminiGeneration({
      apiKey: "k",
      fetch: async () =>
        json({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }], usageMetadata: { totalTokenCount: 42 } }),
    });
    await expect(provider.generate({ system: "s", prompt: "p", json: true })).resolves.toMatchObject({
      text: '{"a":1}',
      tokens: 42,
      provider: "gemini",
    });
  });

  it("parses Groq responses", async () => {
    const provider = groqGeneration({
      apiKey: "k",
      fetch: async () => json({ choices: [{ message: { content: "ok" } }], usage: { total_tokens: 7 } }),
    });
    await expect(provider.generate({ system: "s", prompt: "p", json: false })).resolves.toMatchObject({
      text: "ok",
      tokens: 7,
      provider: "groq",
    });
  });

  it("falls back to the next provider on quota errors", async () => {
    const failing: GenerationProvider = {
      name: "gemini",
      model: "m",
      generate: async () => {
        throw new ProviderError("gemini", 429, "quota");
      },
    };
    const working: GenerationProvider = {
      name: "groq",
      model: "g",
      generate: async () => ({ text: "fallback", tokens: 1, provider: "groq", model: "g" }),
    };
    await expect(generateWithFallback([failing, working], { system: "", prompt: "", json: false })).resolves.toMatchObject({
      text: "fallback",
    });
  });

  it("does not fall back on client errors", async () => {
    const bad: GenerationProvider = {
      name: "gemini",
      model: "m",
      generate: async () => {
        throw new ProviderError("gemini", 400, "bad request");
      },
    };
    const never = { name: "groq" as const, model: "g", generate: vi.fn() };
    await expect(generateWithFallback([bad, never], { system: "", prompt: "", json: false })).rejects.toMatchObject({
      status: 400,
    });
    expect(never.generate).not.toHaveBeenCalled();
  });
});

describe("l2normalize", () => {
  it("leaves zero vectors unchanged", () => {
    expect(l2normalize([0, 0])).toEqual([0, 0]);
  });
});

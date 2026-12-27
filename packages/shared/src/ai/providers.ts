import { z } from "zod";

/**
 * Fetch-based clients for the free-tier AI providers. They take keys as arguments and never read
 * the environment, so the same code runs in Next.js route handlers and the scanner worker.
 */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export const EMBEDDING_DIMENSIONS = 768;

export class ProviderError extends Error {
  readonly provider: string;
  readonly status: number;
  /** True for quota / rate-limit failures, which trigger the fallback provider. */
  readonly quota: boolean;

  constructor(provider: string, status: number, message: string) {
    super(`${provider}: ${message}`);
    this.name = "ProviderError";
    this.provider = provider;
    this.status = status;
    this.quota = status === 429 || /quota|rate limit|resource_exhausted/i.test(message);
  }
}

export interface EmbeddingResult {
  vector: number[];
  tokens: number;
}

export interface EmbeddingProvider {
  readonly name: "gemini";
  readonly model: string;
  embed(text: string): Promise<EmbeddingResult>;
}

export interface GenerationRequest {
  system: string;
  prompt: string;
  json: boolean;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface GenerationResult {
  text: string;
  tokens: number;
  provider: "gemini" | "groq";
  model: string;
}

export interface GenerationProvider {
  readonly name: "gemini" | "groq";
  readonly model: string;
  generate(req: GenerationRequest): Promise<GenerationResult>;
}

/** L2-normalizes a vector; required for truncated Gemini embeddings before cosine search. */
export function l2normalize(vector: number[]): number[] {
  const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
  return norm === 0 ? vector : vector.map((v) => v / norm);
}

async function readError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const body = JSON.parse(text) as { error?: { message?: string; status?: string } };
    return [body.error?.status, body.error?.message].filter(Boolean).join(" ") || res.statusText;
  } catch {
    return text.slice(0, 200) || res.statusText;
  }
}

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

const GeminiEmbedResponse = z.object({ embedding: z.object({ values: z.array(z.number()) }) });

export function geminiEmbedding(options: { apiKey: string; model?: string; fetch?: FetchLike }): EmbeddingProvider {
  const model = options.model ?? "gemini-embedding-001";
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    name: "gemini",
    model,
    async embed(text) {
      const res = await doFetch(`${GEMINI_BASE}/models/${model}:embedContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": options.apiKey },
        body: JSON.stringify({
          model: `models/${model}`,
          content: { parts: [{ text }] },
          taskType: "SEMANTIC_SIMILARITY",
          outputDimensionality: EMBEDDING_DIMENSIONS,
        }),
      });
      if (!res.ok) throw new ProviderError("gemini", res.status, await readError(res));
      const parsed = GeminiEmbedResponse.parse(await res.json());
      if (parsed.embedding.values.length !== EMBEDDING_DIMENSIONS) {
        throw new ProviderError("gemini", 502, `expected ${EMBEDDING_DIMENSIONS} dimensions`);
      }
      // The embed endpoint does not report usage; estimate about 4 characters per token.
      return { vector: l2normalize(parsed.embedding.values), tokens: Math.ceil(text.length / 4) };
    },
  };
}

const GeminiGenerateResponse = z.object({
  candidates: z
    .array(z.object({ content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }).optional() }))
    .default([]),
  usageMetadata: z.object({ totalTokenCount: z.number().optional() }).optional(),
});

export function geminiGeneration(options: { apiKey: string; model?: string; fetch?: FetchLike }): GenerationProvider {
  const model = options.model ?? "gemini-2.5-flash";
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    name: "gemini",
    model,
    async generate(req) {
      const res = await doFetch(`${GEMINI_BASE}/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": options.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [{ role: "user", parts: [{ text: req.prompt }] }],
          generationConfig: {
            temperature: req.temperature ?? 0.2,
            maxOutputTokens: req.maxOutputTokens ?? 2048,
            ...(req.json ? { responseMimeType: "application/json" } : {}),
          },
        }),
      });
      if (!res.ok) throw new ProviderError("gemini", res.status, await readError(res));
      const parsed = GeminiGenerateResponse.parse(await res.json());
      const text = parsed.candidates[0]?.content?.parts.map((p) => p.text ?? "").join("") ?? "";
      if (!text) throw new ProviderError("gemini", 502, "empty response");
      return { text, tokens: parsed.usageMetadata?.totalTokenCount ?? 0, provider: "gemini", model };
    },
  };
}

const GroqResponse = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })),
  usage: z.object({ total_tokens: z.number() }).optional(),
});

export function groqGeneration(options: { apiKey: string; model?: string; fetch?: FetchLike }): GenerationProvider {
  const model = options.model ?? "llama-3.3-70b-versatile";
  const doFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  return {
    name: "groq",
    model,
    async generate(req) {
      const res = await doFetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${options.apiKey}` },
        body: JSON.stringify({
          model,
          temperature: req.temperature ?? 0.2,
          max_tokens: req.maxOutputTokens ?? 2048,
          messages: [
            { role: "system", content: req.system },
            { role: "user", content: req.prompt },
          ],
          ...(req.json ? { response_format: { type: "json_object" } } : {}),
        }),
      });
      if (!res.ok) throw new ProviderError("groq", res.status, await readError(res));
      const parsed = GroqResponse.parse(await res.json());
      const text = parsed.choices[0]?.message.content ?? "";
      if (!text) throw new ProviderError("groq", 502, "empty response");
      return { text, tokens: parsed.usage?.total_tokens ?? 0, provider: "groq", model };
    },
  };
}

/** Tries providers in order, moving on only for quota/rate-limit or 5xx failures (R8.2). */
export async function generateWithFallback(
  providers: readonly GenerationProvider[],
  req: GenerationRequest,
): Promise<GenerationResult> {
  let last: unknown = new ProviderError("none", 503, "no generation provider configured");
  for (const provider of providers) {
    try {
      return await provider.generate(req);
    } catch (error) {
      last = error;
      const retryable = error instanceof ProviderError && (error.quota || error.status >= 500);
      if (!retryable) throw error;
    }
  }
  throw last;
}

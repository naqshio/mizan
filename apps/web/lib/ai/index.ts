import "server-only";
import {
  ProviderError,
  generateWithFallback,
  geminiEmbedding,
  geminiGeneration,
  groqGeneration,
  type EmbeddingProvider,
  type EmbeddingResult,
  type GenerationProvider,
  type GenerationRequest,
  type GenerationResult,
} from "@mizan/shared";
import { z } from "zod";
import { readServerEnv } from "@/lib/env.server";
import { createAdminSupabase } from "@/lib/supabase/admin";

/** Thrown when no provider is configured or today's token budget is spent (R8.3). */
export class AiPausedError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "AiPausedError";
  }
}

const DEFAULT_DAILY_BUDGET = 200_000;

async function tokensToday(): Promise<number> {
  const admin = createAdminSupabase();
  if (!admin) return 0;
  const { data, error } = await admin.rpc("ai_tokens_today");
  if (error) return 0;
  return z.coerce.number().catch(0).parse(data);
}

async function recordUsage(provider: string, tokens: number): Promise<void> {
  const admin = createAdminSupabase();
  if (!admin) return;
  const { error } = await admin.rpc("record_ai_usage", { p_provider: provider, p_tokens: tokens });
  if (error) console.warn("[ai] usage not recorded", error.message);
}

async function assertBudget(): Promise<void> {
  const budget = readServerEnv("AI_DAILY_TOKEN_BUDGET") ?? DEFAULT_DAILY_BUDGET;
  if ((await tokensToday()) >= budget) throw new AiPausedError("Daily AI budget reached");
}

export function embeddingProvider(): EmbeddingProvider | null {
  const key = readServerEnv("GEMINI_API_KEY");
  return key ? geminiEmbedding({ apiKey: key, model: process.env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001" }) : null;
}

export function generationProviders(): GenerationProvider[] {
  const providers: GenerationProvider[] = [];
  const gemini = readServerEnv("GEMINI_API_KEY");
  const groq = readServerEnv("GROQ_API_KEY");
  if (gemini) providers.push(geminiGeneration({ apiKey: gemini, model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash" }));
  if (groq) providers.push(groqGeneration({ apiKey: groq, model: process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile" }));
  return providers;
}

/** Budgeted embedding call. Prefer `cachedEmbedding` (lib/ai/cache) which checks the DB first. */
export async function embed(text: string): Promise<EmbeddingResult & { model: string }> {
  const provider = embeddingProvider();
  if (!provider) throw new AiPausedError("No embedding provider configured");
  await assertBudget();
  try {
    const result = await provider.embed(text);
    await recordUsage(provider.name, result.tokens);
    return { ...result, model: provider.model };
  } catch (error) {
    if (error instanceof ProviderError && error.quota) throw new AiPausedError("Embedding quota exhausted");
    throw error;
  }
}

/** Budgeted generation with Gemini first and Groq as the fallback. */
export async function generate(req: GenerationRequest): Promise<GenerationResult> {
  const providers = generationProviders();
  if (providers.length === 0) throw new AiPausedError("No generation provider configured");
  await assertBudget();
  try {
    const result = await generateWithFallback(providers, req);
    await recordUsage(result.provider, result.tokens);
    return result;
  } catch (error) {
    if (error instanceof ProviderError && error.quota) throw new AiPausedError("Generation quota exhausted");
    throw error;
  }
}

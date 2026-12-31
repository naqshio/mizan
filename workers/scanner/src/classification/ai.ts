import {
  AiUnavailable,
  ProviderError,
  generateWithFallback,
  geminiGeneration,
  groqGeneration,
  type GenerationProvider,
} from "@mizan/shared";
import type { Config } from "../config";
import type { Db } from "../db";
import type { StanceGenerator } from "./stance";

const DEFAULT_DAILY_BUDGET = 200_000;

/**
 * Model access for the stance classifier: Gemini first, Groq as the fallback, sharing the daily
 * token budget with the web app. Returns null when no provider is configured. Any outage, quota
 * or budget problem becomes AiUnavailable, which the pipeline treats as "try again next run".
 */
export function createStanceGenerator(db: Db, config: Config): StanceGenerator | null {
  const providers: GenerationProvider[] = [];
  if (config.GEMINI_API_KEY) providers.push(geminiGeneration({ apiKey: config.GEMINI_API_KEY, model: config.GEMINI_GENERATION_MODEL }));
  if (config.GROQ_API_KEY) providers.push(groqGeneration({ apiKey: config.GROQ_API_KEY, model: config.GROQ_MODEL }));
  if (providers.length === 0) return null;
  const budget = Number(process.env.AI_DAILY_TOKEN_BUDGET ?? DEFAULT_DAILY_BUDGET) || DEFAULT_DAILY_BUDGET;

  return async ({ system, prompt }) => {
    const { data: used } = await db.rpc("ai_tokens_today");
    if (Number(used ?? 0) >= budget) throw new AiUnavailable("daily AI budget reached");
    try {
      const result = await generateWithFallback(providers, { system, prompt, json: true, temperature: 0, maxOutputTokens: 400 });
      await db.rpc("record_ai_usage", { p_provider: result.provider, p_tokens: result.tokens });
      return result.text;
    } catch (error) {
      if (error instanceof ProviderError) throw new AiUnavailable(`generation failed: ${error.message}`);
      throw error;
    }
  };
}

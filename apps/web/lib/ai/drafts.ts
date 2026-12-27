import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Language } from "@mizan/shared";
import { ApiError } from "@/lib/api/problem";
import { cacheStore } from "./cache";
import { cachedGeneration } from "./cache-core";
import { AiPausedError, generate, generationProviders } from "./index";
import {
  ClaimSplitOutput,
  CounterNarrativeOutput,
  TranslationOutput,
  citesOnlyProvided,
  claimSplitPrompt,
  counterNarrativePrompt,
  parseModelJson,
  translationPrompt,
  type PromptSource,
} from "./prompts";

function modelName(): string {
  return generationProviders()[0]?.model ?? "none";
}

async function run<T>(task: "translation" | "claim_split" | "counter_narrative", input: string, request: Parameters<typeof generate>[0], schema: z.ZodType<T>): Promise<T> {
  try {
    const { value } = await cachedGeneration(cacheStore(), {
      task,
      model: modelName(),
      input,
      parse: (v) => {
        const parsed = schema.safeParse(v);
        return parsed.success ? parsed.data : null;
      },
      produce: async () => {
        const result = await generate(request);
        const parsed = parseModelJson(result.text, schema);
        if (parsed === null) throw new ApiError("upstream", "The AI draft did not match the expected format. Try again.");
        return parsed;
      },
    });
    return value;
  } catch (error) {
    if (error instanceof AiPausedError) throw new ApiError("ai-paused", error.message);
    throw error;
  }
}

export async function loadPromptSources(supabase: SupabaseClient, ids: readonly string[]): Promise<PromptSource[]> {
  if (ids.length === 0) return [];
  const { data } = await supabase.from("primary_sources").select("id, reference, text_original, text_translation").in("id", [...ids]);
  return z
    .array(z.object({ id: z.string(), reference: z.string(), text_original: z.string(), text_translation: z.record(z.string(), z.string()).catch({}) }))
    .catch([])
    .parse(data)
    .map((r) => ({ id: r.id, reference: r.reference, text: r.text_translation.en ?? r.text_original }));
}

/** Counter-narrative draft for the scholar editor. Never published without scholar approval. */
export async function draftCounterNarrative(claimText: string, verdictSummary: string, sources: PromptSource[]) {
  if (sources.length === 0) throw new ApiError("validation", "Attach at least one primary source before drafting");
  const prompt = counterNarrativePrompt(claimText, verdictSummary, sources);
  const output = await run("counter_narrative", `${claimText}\n${verdictSummary}\n${sources.map((s) => s.id).join(",")}`, prompt, CounterNarrativeOutput);
  if ("text" in output && !citesOnlyProvided(output, sources)) {
    return { refusal: "The draft cited a source that was not provided, so it was discarded." } as const;
  }
  return output;
}

export async function draftTranslation(lang: Language, summary: string, counterNarrative: string | null) {
  return run("translation", `${lang}\n${summary}\n${counterNarrative ?? ""}`, translationPrompt(lang, summary, counterNarrative), TranslationOutput);
}

export async function draftClaimSplit(segments: { index: number; text: string }[]) {
  return run("claim_split", segments.map((s) => s.text).join("\n"), claimSplitPrompt(segments), ClaimSplitOutput);
}

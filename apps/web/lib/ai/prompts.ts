import { z } from "zod";
import { LANGUAGES, type Language } from "@mizan/shared";

/** Shared guardrails for every MIZAN prompt (R8.5). */
export const GUARDRAILS = [
  "You assist verified Islamic scholars who review and approve everything you write. Your output is a draft.",
  "Use only the SOURCES provided, cited by their id. Never invent, paraphrase into, or recall citations that are not provided.",
  "If the provided sources do not support an answer, return a refusal instead of guessing.",
  "Never insult, mock or demean any religion, people, school of thought or individual.",
  "Do not issue religious rulings (fatwas). Describe what the sources say.",
  "Respond with JSON only, matching the requested shape exactly.",
].join("\n");

export interface PromptSource {
  id: string;
  reference: string;
  text: string;
}

function sourcesBlock(sources: readonly PromptSource[]): string {
  return sources.map((s) => `[${s.id}] ${s.reference}\n${s.text.slice(0, 1500)}`).join("\n\n");
}

export const CounterNarrativeOutput = z.union([
  z.object({ text: z.string().min(40).max(2500), citationIds: z.array(z.string().uuid()).min(1) }),
  z.object({ refusal: z.string().min(5).max(500) }),
]);
export type CounterNarrativeOutput = z.infer<typeof CounterNarrativeOutput>;

export function counterNarrativePrompt(claimText: string, verdictSummary: string, sources: readonly PromptSource[]) {
  return {
    system: GUARDRAILS,
    prompt: [
      "Draft a respectful counter-narrative (A05) to the viral claim below for a general audience, including non-Muslims.",
      "Lead with shared human values and plain reasoning, then the primary sources. 120-250 words. No insults, no sarcasm.",
      'Return {"text": string, "citationIds": string[]} or {"refusal": string}.',
      `CLAIM:\n${claimText}`,
      `SCHOLAR VERDICT:\n${verdictSummary}`,
      `SOURCES:\n${sourcesBlock(sources)}`,
    ].join("\n\n"),
    json: true,
    temperature: 0.3,
  };
}

export const TranslationOutput = z.object({
  summary: z.string().min(1).max(8000),
  counterNarrative: z.string().max(8000).nullable(),
});
export type TranslationOutput = z.infer<typeof TranslationOutput>;

const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  ur: "Urdu",
  ar: "Arabic",
  fr: "French",
  id: "Indonesian",
  tr: "Turkish",
};

export function translationPrompt(lang: Language, summary: string, counterNarrative: string | null) {
  return {
    system: GUARDRAILS,
    prompt: [
      `Translate the scholar-approved text below into ${LANGUAGE_NAMES[lang]}.`,
      "Keep Quran and hadith references (e.g. 'Quran 5:32', 'Sahih Muslim 2564') exactly as written. Keep honorifics. Do not add or remove meaning.",
      'Return {"summary": string, "counterNarrative": string | null}.',
      `SUMMARY:\n${summary}`,
      `COUNTER_NARRATIVE:\n${counterNarrative ?? "null"}`,
    ].join("\n\n"),
    json: true,
    temperature: 0.1,
  };
}

export const ClaimSplitOutput = z.object({
  claims: z
    .array(z.object({ text: z.string().min(8).max(600), start: z.number().int().nonnegative(), end: z.number().int().nonnegative() }))
    .max(40),
});
export type ClaimSplitOutput = z.infer<typeof ClaimSplitOutput>;

export function claimSplitPrompt(segments: readonly { index: number; text: string }[]) {
  return {
    system: GUARDRAILS,
    prompt: [
      "From the numbered transcript segments, extract checkable factual or religious claims (statements that could be true or false).",
      "Skip greetings, opinions without factual content and filler. Quote the claim text verbatim from the segments.",
      "`start` and `end` are the first and last segment numbers the claim spans.",
      'Return {"claims": [{"text": string, "start": number, "end": number}]}.',
      `SEGMENTS:\n${segments.map((s) => `${s.index}: ${s.text}`).join("\n")}`,
    ].join("\n\n"),
    json: true,
    temperature: 0,
  };
}

/** Parses model JSON defensively (strips code fences some models add despite JSON mode). */
export function parseModelJson<T>(raw: string, schema: z.ZodType<T>): T | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const parsed = schema.safeParse(JSON.parse(cleaned));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Rejects drafts that cite anything other than the sources they were given. */
export function citesOnlyProvided(output: { citationIds: string[] }, provided: readonly PromptSource[]): boolean {
  const allowed = new Set(provided.map((s) => s.id));
  return output.citationIds.every((id) => allowed.has(id));
}

export const SUPPORTED_TRANSLATION_LANGUAGES = LANGUAGES.filter((l) => l !== "en");

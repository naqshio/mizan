export type ScriptDuration = 15 | 30 | 60;

export interface ScriptSource {
  claimText: string;
  summary: string;
  counterNarrative: string | null;
  commonGround: string | null;
  reference: string | null;
  scholar: string | null;
  url: string;
}

export interface ReelScript {
  duration: ScriptDuration;
  hook: string;
  beats: string[];
  sourceLine: string;
  cta: string;
  wordCount: number;
  estimatedSeconds: number;
}

/** Natural speaking pace used to fit scripts to their duration. */
const WORDS_PER_SECOND = 2.4;

const sentences = (s: string) =>
  s
    .split(/(?<=[.!?؟۔])\s+/u)
    .map((x) => x.trim())
    .filter(Boolean);

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

function clipWords(s: string, max: number): string {
  const w = s.split(/\s+/).filter(Boolean);
  return w.length <= max ? s : `${w.slice(0, max).join(" ")}…`;
}

/**
 * F06 short-video script built only from scholar-approved fields (no AI, no new claims):
 * hook (the viral claim), three beats (verdict, context, shared values), source line and CTA.
 */
export function buildReelScript(src: ScriptSource, duration: ScriptDuration): ReelScript {
  const budget = Math.floor(duration * WORDS_PER_SECOND);
  const hook = `Seen this? “${clipWords(src.claimText, duration === 15 ? 12 : 18)}”`;
  const sourceLine = src.reference ? `Source: ${src.reference}${src.scholar ? `, verified by ${src.scholar}` : ""}.` : src.scholar ? `Verified by ${src.scholar}.` : "";
  const cta = `Check the full context at ${src.url.replace(/^https?:\/\//, "")}`;

  const pool = [
    ...sentences(src.summary),
    ...(src.commonGround ? sentences(src.commonGround) : []),
    ...(duration > 15 && src.counterNarrative ? sentences(src.counterNarrative) : []),
  ];
  const fixed = words(hook) + words(sourceLine) + words(cta);
  let remaining = Math.max(10, budget - fixed);
  const beats: string[] = [];
  for (const s of pool) {
    if (beats.length === 3 || remaining <= 0) break;
    const clipped = clipWords(s, remaining);
    beats.push(clipped);
    remaining -= words(clipped);
  }
  const wordCount = fixed + beats.reduce((n, b) => n + words(b), 0);
  return { duration, hook, beats, sourceLine, cta, wordCount, estimatedSeconds: Math.round(wordCount / WORDS_PER_SECOND) };
}

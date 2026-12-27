import "server-only";
import { fingerprint, normalizeForDisplay, type Language } from "@mizan/shared";
import { draftClaimSplit } from "@/lib/ai/drafts";
import { ApiError } from "@/lib/api/problem";
import { getPublishedClaimById } from "@/lib/claims/repo";
import { createAnonSupabase } from "@/lib/supabase/server";
import { parseTranscript, sentenceCandidates, type CandidateClaim } from "@/lib/transcript";
import { matchText } from "./match";

export interface TranscriptFinding {
  text: string;
  start: number | null;
  end: number | null;
  status: "matched" | "possible_match" | "not_yet_verified" | "paused";
  slug: string | null;
  verdict: string | null;
  summary: string | null;
  similarity: number | null;
}

const MAX_CLAIMS = 15;

/** F11: extract checkable claims from captions (AI split when available) and match each one. */
export async function analyzeTranscript(content: string, lang: Language): Promise<{ segments: number; splitter: "ai" | "sentences"; findings: TranscriptFinding[] }> {
  const supabase = createAnonSupabase();
  if (!supabase) throw new ApiError("not-configured");
  const segments = parseTranscript(content);
  if (segments.length === 0) throw new ApiError("validation", "No captions or text found in the file");

  let candidates: CandidateClaim[];
  let splitter: "ai" | "sentences" = "sentences";
  try {
    const cues = segments.slice(0, 400);
    const ai = await draftClaimSplit(cues.map((s) => ({ index: s.index, text: s.text })));
    candidates = ai.claims.map((c) => ({
      text: c.text,
      start: cues.find((s) => s.index === c.start)?.start ?? null,
      end: cues.find((s) => s.index === c.end)?.end ?? null,
    }));
    splitter = "ai";
  } catch {
    candidates = sentenceCandidates(segments);
  }

  const findings: TranscriptFinding[] = [];
  for (const candidate of candidates.slice(0, MAX_CLAIMS)) {
    const text = normalizeForDisplay(candidate.text);
    const outcome = await matchText(supabase, text, await fingerprint(text));
    const claim = outcome.best ? await getPublishedClaimById(supabase, outcome.best.claimId) : null;
    findings.push({
      text,
      start: candidate.start,
      end: candidate.end,
      status: outcome.status,
      slug: claim?.slug ?? null,
      verdict: claim?.verdict ?? null,
      summary: claim ? (claim.translations.find((t) => t.lang === lang)?.summary ?? claim.verdict_summary.en ?? null) : null,
      similarity: outcome.best ? Number(outcome.best.similarity.toFixed(4)) : null,
    });
  }
  return { segments: segments.length, splitter, findings };
}

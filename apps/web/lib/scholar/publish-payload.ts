import type { PublishClaimInput } from "@mizan/shared";

/** jsonb payload consumed by public.publish_claim (snake_case, nulls for absent optionals). */
export interface PublishPayload {
  draft_id: string | null;
  slug: string;
  fingerprint: string;
  claim_text: string;
  claim_class: string;
  verdict: string;
  verdict_summary: Record<string, string>;
  common_ground: Record<string, string> | null;
  counter_narrative: Record<string, string> | null;
  individual_vs_religion: Record<string, string> | null;
  viral_fragment: string | null;
  source_passage: string | null;
  fragment_start: number | null;
  fragment_end: number | null;
  category_id: string | null;
  is_misconception: boolean;
  individual_act: boolean;
  high_sensitivity: boolean;
  auto_reply_enabled: boolean;
  agreeing_schools: string[];
  citations: { source_id: string; position: number; note: string | null }[];
  perspectives: { school: string; position_text: Record<string, string>; citation_ids: string[] }[];
  quotes: { attributed_to: string; quote_text: string; fingerprint: string }[];
}

type Localized = PublishClaimInput["verdictSummary"];

function localized(value: Localized | undefined): Record<string, string> | null {
  if (!value) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) if (typeof v === "string") out[k] = v;
  return out;
}

export function buildPublishPayload(
  input: PublishClaimInput,
  claimFingerprint: string,
  quoteFingerprints: readonly string[],
): PublishPayload {
  return {
    draft_id: input.draftId ?? null,
    slug: input.slug,
    fingerprint: claimFingerprint,
    claim_text: input.claimText,
    claim_class: input.claimClass,
    verdict: input.verdict,
    verdict_summary: localized(input.verdictSummary) ?? {},
    common_ground: input.claimClass === "ikhtilafi" ? localized(input.commonGround) : null,
    counter_narrative: localized(input.counterNarrative),
    individual_vs_religion: localized(input.individualVsReligion),
    viral_fragment: input.viralFragment ?? null,
    source_passage: input.sourcePassage ?? null,
    fragment_start: input.fragmentStart ?? null,
    fragment_end: input.fragmentEnd ?? null,
    category_id: input.categoryId ?? null,
    is_misconception: input.isMisconception,
    individual_act: input.individualAct,
    high_sensitivity: input.highSensitivity,
    auto_reply_enabled: input.autoReplyEnabled,
    agreeing_schools: input.claimClass === "muttafiqa" ? [...input.agreeingSchools] : [],
    citations: input.citations.map((c, i) => ({ source_id: c.sourceId, position: c.position || i, note: c.note ?? null })),
    perspectives:
      input.claimClass === "ikhtilafi"
        ? input.perspectives.map((p) => ({
            school: p.school,
            position_text: localized(p.positionText) ?? {},
            citation_ids: [...p.citationIds],
          }))
        : [],
    quotes: input.quotes.map((q, i) => ({
      attributed_to: q.attributedTo,
      quote_text: q.quoteText,
      fingerprint: quoteFingerprints[i] ?? "",
    })),
  };
}

/** Maps Postgres error codes raised by publish_claim to API problem types. */
export function publishErrorProblem(code: string | undefined): { problem: "conflict" | "validation" | "forbidden" | "internal"; detail: string } {
  switch (code) {
    case "23505":
      return { problem: "conflict", detail: "A live claim with this slug or text already exists" };
    case "23514":
    case "23503":
    case "22P02":
      return { problem: "validation", detail: "The claim does not meet the publication rules" };
    case "P0002":
      return { problem: "conflict", detail: "This draft was already published or removed" };
    case "42501":
      return { problem: "forbidden", detail: "You do not hold this alert or cannot publish" };
    default:
      return { problem: "internal", detail: "Publishing failed" };
  }
}

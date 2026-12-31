import { AiUnavailable, type ContentKind, type MatchDeps, type Platform } from "@mizan/shared";
import { evaluatePlatform, type PlatformState } from "../decisions/platform-policy";
import { decide, type GateClaim } from "../decisions/eligibility";
import { matchVerifiedClaim, type ClaimMatch } from "./claim-matcher";
import { assessContext } from "./context";
import { lexicalFilter, type LoadedPattern } from "./lexical-filter";
import { localSafety, resolveSafety } from "./safety";
import { classifyStance, type StanceGenerator } from "./stance";
import { CLASSIFIER_VERSION, type Decision, type SafetyCategory, type Stance } from "./types";
import { extractVerseRefs } from "./verse-reference";

export interface PipelineItem {
  platform: Platform;
  kind: ContentKind;
  text: string;
  parentText?: string | null;
  lang?: string | null;
  createdAt: Date | null;
}

export interface ClaimGateInfo extends GateClaim {
  claimId: string;
  slug: string;
  contentHash: string | null;
}

export interface PipelineDeps {
  patterns: readonly LoadedPattern[];
  /** Null when no model is configured. */
  generate: StanceGenerator | null;
  matchDeps: MatchDeps;
  fingerprint: (text: string) => Promise<string>;
  loadClaim: (claimId: string) => Promise<ClaimGateInfo | null>;
  platform: Pick<PlatformState, "paused" | "adapterEnabled" | "repliesPerHour">;
  now: () => Date;
}

export interface Classification {
  stance: Stance;
  safety: SafetyCategory;
  extractedClaim: string | null;
  evidenceSpan: string | null;
  contextComplete: boolean;
  match: ClaimMatch | null;
  claim: ClaimGateInfo | null;
  decision: Decision;
  reason: string;
  /** Local safety signals and downgrade flags, for the decision log. */
  notes: string[];
  classifierVersion: string;
}

export type PipelineResult =
  /** Nothing to classify: not about the topic. No model call was made. */
  | { status: "filtered"; reason: string }
  /** The model could not be used and the local screen found nothing: leave the item for the next run. */
  | { status: "unavailable"; reason: string }
  | { status: "classified"; classification: Classification };

const NO_MATCH_NEEDED: ReadonlySet<Stance> = new Set(["EDUCATIONAL", "REFUTES_CLAIM", "NEWS_REPORTING", "SATIRE", "GENUINE_QUESTION"]);

/**
 * One item through the V2 pipeline: lexical filter, local safety screen, stance and safety model,
 * context check, claim match, then the ordered decision gate. Every failure mode ends at a human
 * or at "do nothing". There is no path from a failure to a public reply.
 */
export async function classifyItem(deps: PipelineDeps, item: PipelineItem): Promise<PipelineResult> {
  const filter = lexicalFilter(item.text, deps.patterns);
  const local = localSafety(item.text);
  // Hate speech does not need a claim signal to deserve a human's attention.
  if (!filter.pass && local.category === "NONE") return { status: "filtered", reason: filter.reason };

  const notes = [...local.signals];
  const now = deps.now();
  const ageHours = item.createdAt ? Math.max(0, (now.getTime() - item.createdAt.getTime()) / 3_600_000) : null;
  const platform = evaluatePlatform({ platform: item.platform, kind: item.kind, ...deps.platform });
  const verseRefs = extractVerseRefs(item.text);
  const context = assessContext({ text: item.text, kind: item.kind, parentText: item.parentText ?? null, verseRefs });

  // Stance and safety from the model. If it cannot answer, only the local safety screen may act.
  let stance: Stance = "UNCLEAR";
  let modelSafety: SafetyCategory = "NONE";
  let extractedClaim: string | null = null;
  let evidenceSpan: string | null = null;
  let modelFailure: string | null = null;
  if (!deps.generate) modelFailure = "no model configured";
  else {
    try {
      const outcome = await classifyStance(deps.generate, { text: item.text, parentText: item.parentText ?? null, language: item.lang ?? null });
      if (outcome.ok) {
        ({ stance, extractedClaim, evidenceSpan } = outcome.result);
        modelSafety = outcome.result.safetyCategory;
        notes.push(...outcome.result.flags);
      } else modelFailure = `invalid model output: ${outcome.reason}`;
    } catch (error) {
      if (!(error instanceof AiUnavailable)) throw error;
      modelFailure = error.message;
    }
  }

  if (modelFailure !== null) {
    if (local.category === "NONE") return { status: "unavailable", reason: modelFailure };
    notes.push(`model unavailable: ${modelFailure}`);
    modelSafety = "UNCLEAR";
  }

  const safety = resolveSafety(modelSafety, local, stance);

  let match: ClaimMatch | null = null;
  let claim: ClaimGateInfo | null = null;
  if (safety === "NONE" && !NO_MATCH_NEEDED.has(stance)) {
    match = await matchVerifiedClaim({
      text: item.text,
      extractedClaim,
      patterns: deps.patterns,
      deps: deps.matchDeps,
      fingerprint: deps.fingerprint,
    });
    claim = match ? await deps.loadClaim(match.claimId) : null;
  }

  const gate = decide({
    safety,
    stance,
    contextComplete: context.complete,
    postAgeHours: ageHours,
    match: match ? { claimId: match.claimId, strength: match.strength } : null,
    claim,
    platform,
  });

  return {
    status: "classified",
    classification: {
      stance,
      safety,
      extractedClaim,
      evidenceSpan,
      contextComplete: context.complete,
      match,
      claim,
      decision: gate.decision,
      reason: gate.reason,
      notes,
      classifierVersion: CLASSIFIER_VERSION,
    },
  };
}

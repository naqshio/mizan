import { z } from "zod";
import { ClaimClass, Language, SourceKind, Verdict } from "./primitives";

export const VERIFY_MAX_CHARS = 4000;

export const VerifyRequest = z
  .object({
    text: z.string().trim().min(8).max(VERIFY_MAX_CHARS).optional(),
    url: z.string().trim().url().max(2048).optional(),
    lang: Language.default("en"),
  })
  .strict()
  .refine((v) => Boolean(v.text) !== Boolean(v.url), { message: "Provide exactly one of text or url" });
export type VerifyRequest = z.infer<typeof VerifyRequest>;

export const VerifyStatus = z.enum(["matched", "possible_match", "not_yet_verified", "paused"]);
export type VerifyStatus = z.infer<typeof VerifyStatus>;

export const MatchMethod = z.enum(["exact", "semantic", "trigram", "none"]);
export type MatchMethod = z.infer<typeof MatchMethod>;

export const QuoteVerdict = z.enum(["authentic", "misattributed", "fabricated", "out_of_context", "unverified"]);
export type QuoteVerdict = z.infer<typeof QuoteVerdict>;

export const CitationSummary = z.object({
  id: z.string().uuid(),
  kind: SourceKind,
  reference: z.string(),
  workTitle: z.string(),
});
export type CitationSummary = z.infer<typeof CitationSummary>;

export const ScholarCredential = z.object({
  name: z.string(),
  title: z.string(),
  institution: z.string(),
  slug: z.string(),
});
export type ScholarCredential = z.infer<typeof ScholarCredential>;

export const VerifiedClaimSummary = z.object({
  slug: z.string(),
  verdict: Verdict,
  claimClass: ClaimClass,
  claimText: z.string(),
  summary: z.string(),
  cardUrl: z.string().url(),
  pageUrl: z.string().url(),
  publishedAt: z.string().datetime({ offset: true }),
  approvedBy: ScholarCredential.nullable(),
  citations: z.array(CitationSummary),
});
export type VerifiedClaimSummary = z.infer<typeof VerifiedClaimSummary>;

export const VerifyResponse = z.object({
  status: VerifyStatus,
  method: MatchMethod,
  similarity: z.number().min(0).max(1).nullable(),
  claim: VerifiedClaimSummary.nullable(),
  candidates: z.array(z.object({ slug: z.string(), similarity: z.number().min(0).max(1) })),
  quote: z.object({ verdict: QuoteVerdict, attributedTo: z.string().nullable() }).nullable(),
  audit: z.object({
    citationCount: z.number().int().nonnegative(),
    approvals: z.number().int().nonnegative(),
    lastReviewedAt: z.string().datetime({ offset: true }).nullable(),
    alertQueued: z.boolean(),
    aiUsed: z.boolean(),
  }),
});
export type VerifyResponse = z.infer<typeof VerifyResponse>;

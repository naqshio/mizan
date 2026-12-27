import { z } from "zod";
import { ClaimClass, School, SourceKind, Verdict } from "./primitives";
import { ScholarCredential } from "./verify";

const Localized = z.record(z.string(), z.string());

export const PublicCitation = z.object({
  id: z.string().uuid(),
  kind: SourceKind,
  reference: z.string(),
  workTitle: z.string(),
  author: z.string().nullable(),
  grading: z.string().nullable(),
  grader: z.string().nullable(),
  textOriginal: z.string(),
  translation: Localized,
  license: z.string().nullable(),
  note: z.string().nullable(),
});
export type PublicCitation = z.infer<typeof PublicCitation>;

export const PublicClaim = z.object({
  slug: z.string(),
  claimText: z.string(),
  claimClass: ClaimClass,
  verdict: Verdict,
  summary: Localized,
  commonGround: Localized.nullable(),
  agreeingSchools: z.array(School),
  perspectives: z.array(z.object({ school: School, position: Localized, citationIds: z.array(z.string().uuid()) })),
  citations: z.array(PublicCitation),
  author: ScholarCredential.nullable(),
  approvedBy: ScholarCredential.nullable(),
  publishedAt: z.string(),
  contentHash: z.string().nullable(),
  pageUrl: z.string().url(),
  cardUrl: z.string().url(),
});
export type PublicClaim = z.infer<typeof PublicClaim>;

export const ClaimListItem = z.object({
  slug: z.string(),
  claimText: z.string(),
  claimClass: ClaimClass,
  verdict: Verdict,
  summary: z.string(),
  publishedAt: z.string(),
  pageUrl: z.string().url(),
});
export type ClaimListItem = z.infer<typeof ClaimListItem>;

export const ClaimListResponse = z.object({ items: z.array(ClaimListItem), nextCursor: z.string().nullable() });
export type ClaimListResponse = z.infer<typeof ClaimListResponse>;

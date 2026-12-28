import { z } from "zod";
import { ClaimClass, LocalizedText, School, Slug, Verdict } from "./primitives";

export const CitationInput = z.object({
  sourceId: z.string().uuid(),
  position: z.number().int().min(0).max(100).default(0),
  note: z.string().trim().max(1000).optional(),
});

export const PerspectiveInput = z.object({
  school: School,
  positionText: LocalizedText,
  citationIds: z.array(z.string().uuid()).min(1, "Each perspective needs at least one citation"),
});
export type PerspectiveInput = z.infer<typeof PerspectiveInput>;

export const QuoteInput = z.object({
  attributedTo: z.string().trim().min(2).max(200),
  quoteText: z.string().trim().min(4).max(2000),
});

export const PublishClaimInput = z
  .object({
    alertId: z.string().uuid().nullable(),
    /** Existing draft to replace on publish (seeded starter drafts, saved drafts). */
    draftId: z.string().uuid().optional(),
    slug: Slug,
    claimText: z.string().trim().min(8).max(4000),
    claimClass: ClaimClass,
    verdict: Verdict,
    verdictSummary: LocalizedText,
    commonGround: LocalizedText.optional(),
    counterNarrative: LocalizedText.optional(),
    individualVsReligion: LocalizedText.optional(),
    viralFragment: z.string().max(4000).optional(),
    sourcePassage: z.string().max(20000).optional(),
    fragmentStart: z.number().int().nonnegative().optional(),
    fragmentEnd: z.number().int().positive().optional(),
    categoryId: z.string().uuid().optional(),
    citations: z.array(CitationInput).min(1, "Attach at least one primary source"),
    perspectives: z.array(PerspectiveInput).max(9).default([]),
    quotes: z.array(QuoteInput).max(10).default([]),
    agreeingSchools: z.array(School).max(9).default([]),
    isMisconception: z.boolean().default(false),
    individualAct: z.boolean().default(false),
    autoReplyEnabled: z.boolean().default(false),
    highSensitivity: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.claimClass === "ikhtilafi") {
      if (v.perspectives.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["perspectives"], message: "Add at least two perspectives" });
      }
      if (!v.commonGround) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["commonGround"], message: "Common ground is required" });
      }
    }
    const schools = v.perspectives.map((p) => p.school);
    if (new Set(schools).size !== schools.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["perspectives"], message: "One perspective per school" });
    }
    const hasStart = v.fragmentStart !== undefined;
    const hasEnd = v.fragmentEnd !== undefined;
    if (hasStart !== hasEnd) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fragmentEnd"], message: "Fragment range must be complete" });
    }
    if (hasStart && hasEnd) {
      const passage = v.sourcePassage ?? "";
      if ((v.fragmentEnd ?? 0) <= (v.fragmentStart ?? 0) || (v.fragmentEnd ?? 0) > passage.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fragmentEnd"], message: "Fragment range is outside the source passage" });
      }
    }
    const cited = new Set(v.citations.map((c) => c.sourceId));
    v.perspectives.forEach((p, i) => {
      if (p.citationIds.some((id) => !cited.has(id))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["perspectives", i, "citationIds"],
          message: "Perspective citations must also be attached to the claim",
        });
      }
    });
  });
export type PublishClaimInput = z.infer<typeof PublishClaimInput>;
export type PublishClaimRawInput = z.input<typeof PublishClaimInput>;

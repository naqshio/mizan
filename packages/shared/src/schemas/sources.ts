import { z } from "zod";
import { LANGUAGES, SourceKind } from "./primitives";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const SourceInput = z.object({
  name: z.string().trim().min(2).max(200),
  url: z
    .string()
    .trim()
    .url()
    .max(2048)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  license: z.string().trim().min(2, "Record the license or public-domain status").max(200),
});
export type SourceInput = z.infer<typeof SourceInput>;

export const PrimarySourceInput = z
  .object({
    kind: SourceKind,
    sourceId: z.string().uuid(),
    reference: z.string().trim().min(2).max(200),
    workTitle: z.string().trim().min(2).max(200),
    author: optionalText(200),
    language: z.string().regex(/^[a-z]{2}$/).default("ar"),
    textOriginal: z.string().trim().min(1).max(20000),
    translationLang: z.enum(LANGUAGES).default("en"),
    translation: optionalText(20000),
    grading: optionalText(120),
    grader: optionalText(200),
    chain: optionalText(4000),
    matn: optionalText(8000),
    asbabAlNuzul: optionalText(8000),
    surah: z.coerce.number().int().min(1).max(114).optional(),
    ayah: z.coerce.number().int().min(1).max(286).optional(),
    eraYearCe: z.coerce.number().int().min(-3000).max(2100).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "quran" && (v.surah === undefined || v.ayah === undefined)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["surah"], message: "Quran references need surah and ayah" });
    }
    if (v.grader && !v.grading) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["grading"], message: "Record the grading given by the grader" });
    }
  });
export type PrimarySourceInput = z.infer<typeof PrimarySourceInput>;

export const PrimarySourceSummary = z.object({
  id: z.string().uuid(),
  kind: SourceKind,
  reference: z.string(),
  work_title: z.string(),
});
export type PrimarySourceSummary = z.infer<typeof PrimarySourceSummary>;

/** Keeps search input safe for PostgREST filter syntax (no commas, parentheses or wildcards). */
export function sanitizeSearch(q: string): string {
  return q
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s:.'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

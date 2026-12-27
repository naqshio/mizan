import { z } from "zod";
import { DASHBOARD_WINDOWS, LANGUAGES, PLATFORMS, SCHOOLS, VERDICTS } from "../constants";

export { DASHBOARD_WINDOWS, LANGUAGES, PLATFORMS, RTL_LANGUAGES, SCHOOLS, VERDICTS } from "../constants";

export const Language = z.enum(LANGUAGES);
export type Language = z.infer<typeof Language>;

export const ClaimClass = z.enum(["muttafiqa", "ikhtilafi"]);
export type ClaimClass = z.infer<typeof ClaimClass>;

export const Verdict = z.enum(VERDICTS);
export type Verdict = z.infer<typeof Verdict>;

export const School = z.enum(SCHOOLS);
export type School = z.infer<typeof School>;

export const Platform = z.enum(PLATFORMS);
export type Platform = z.infer<typeof Platform>;

export const ContentKind = z.enum(["post", "reel", "video", "comment"]);
export type ContentKind = z.infer<typeof ContentKind>;

export const NarrativeKind = z.enum(["misinformation", "islamophobia"]);
export type NarrativeKind = z.infer<typeof NarrativeKind>;

export const SourceKind = z.enum(["quran", "hadith", "tafsir", "history", "scholarly_work"]);
export type SourceKind = z.infer<typeof SourceKind>;

export const DashboardWindow = z.enum(DASHBOARD_WINDOWS);
export type DashboardWindow = z.infer<typeof DashboardWindow>;

export const Slug = z.string().regex(/^[a-z0-9-]{3,90}$/, "lowercase letters, digits and dashes (3-90)");
export const Uuid = z.string().uuid();
export const Sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);

/** Localized text keyed by language. English is always required as the reference text. */
export const LocalizedText = z
  .record(Language, z.string().trim().min(1).max(8000))
  .refine((v) => typeof v.en === "string" && v.en.length > 0, { message: "English text is required" });
export type LocalizedText = z.infer<typeof LocalizedText>;

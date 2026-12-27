import { z } from "zod";

export const LANGUAGES = ["en", "ur", "ar", "fr", "id", "tr"] as const;
export const Language = z.enum(LANGUAGES);
export type Language = z.infer<typeof Language>;
export const RTL_LANGUAGES: readonly Language[] = ["ur", "ar"];

export const ClaimClass = z.enum(["muttafiqa", "ikhtilafi"]);
export type ClaimClass = z.infer<typeof ClaimClass>;

export const VERDICTS = [
  "authentic",
  "misattributed",
  "fabricated",
  "out_of_context",
  "distorted",
  "sound",
  "unsupported",
] as const;
export const Verdict = z.enum(VERDICTS);
export type Verdict = z.infer<typeof Verdict>;

/**
 * Display order for perspectives. Fixed and alphabetical by English name so the UI never
 * implies a ranking between schools (R2.13).
 */
export const SCHOOLS = [
  "ahle_hadith",
  "hanafi_barelvi",
  "hanafi_deobandi",
  "hanbali",
  "ibadi",
  "jafari_shia",
  "maliki",
  "shafii",
  "other",
] as const;
export const School = z.enum(SCHOOLS);
export type School = z.infer<typeof School>;

export const PLATFORMS = ["youtube", "reddit", "bluesky", "x", "instagram", "tiktok"] as const;
export const Platform = z.enum(PLATFORMS);
export type Platform = z.infer<typeof Platform>;

export const ContentKind = z.enum(["post", "reel", "video", "comment"]);
export type ContentKind = z.infer<typeof ContentKind>;

export const NarrativeKind = z.enum(["misinformation", "islamophobia"]);
export type NarrativeKind = z.infer<typeof NarrativeKind>;

export const SourceKind = z.enum(["quran", "hadith", "tafsir", "history", "scholarly_work"]);
export type SourceKind = z.infer<typeof SourceKind>;

export const DASHBOARD_WINDOWS = ["1h", "24h", "7d", "30d", "all"] as const;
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

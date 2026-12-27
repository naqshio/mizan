/**
 * Plain constants with no runtime dependencies. Client components import these from
 * "@mizan/shared/constants" so Zod never lands in browser bundles.
 */
export const LANGUAGES = ["en", "ur", "ar", "fr", "id", "tr"] as const;
export type Language = (typeof LANGUAGES)[number];
export const RTL_LANGUAGES: readonly Language[] = ["ur", "ar"];

export const VERDICTS = [
  "authentic",
  "misattributed",
  "fabricated",
  "out_of_context",
  "distorted",
  "sound",
  "unsupported",
] as const;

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

export const PLATFORMS = ["youtube", "reddit", "bluesky", "x", "instagram", "tiktok"] as const;
export const DASHBOARD_WINDOWS = ["1h", "24h", "7d", "30d", "all"] as const;
export const REPORT_CATEGORIES = ["misinformation", "islamophobia", "fake_quote", "other"] as const;
export const BUDGET_BANDS = ["under_5k", "5k_25k", "25k_100k", "over_100k", "not_sure"] as const;

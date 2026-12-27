import type { ClaimClass, Platform, School, Verdict } from "@mizan/shared";

export const SCHOOL_LABELS: Record<School, string> = {
  ahle_hadith: "Ahl al-Hadith",
  hanafi_barelvi: "Hanafi (Barelvi)",
  hanafi_deobandi: "Hanafi (Deobandi)",
  hanbali: "Hanbali",
  ibadi: "Ibadi",
  jafari_shia: "Ja'fari (Shia)",
  maliki: "Maliki",
  shafii: "Shafi'i",
  other: "Other",
};

export const VERDICT_LABELS: Record<Verdict, string> = {
  authentic: "Authentic",
  misattributed: "Misattributed",
  fabricated: "Fabricated",
  out_of_context: "Out of context",
  distorted: "Distorted",
  sound: "Sound",
  unsupported: "Unsupported",
};

export const CLAIM_CLASS_LABELS: Record<ClaimClass, string> = {
  muttafiqa: "Muttafiqa · Consensus",
  ikhtilafi: "Ikhtilafi · Multi-perspective fiqh",
};

export const PLATFORM_LABELS: Record<Platform, string> = {
  youtube: "YouTube",
  reddit: "Reddit",
  bluesky: "Bluesky",
  x: "X",
  instagram: "Instagram",
  tiktok: "TikTok",
};

const numberFormat = new Intl.NumberFormat("en");
export function formatCount(n: number): string {
  return numberFormat.format(n);
}

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "Unknown date" : `${dateFormat.format(d)} UTC`;
}

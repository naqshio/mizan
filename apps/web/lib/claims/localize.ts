import type { Language } from "@mizan/shared";

/** Localized jsonb text: requested language, then English, then any available value. */
export function pickText(value: Record<string, string> | null | undefined, lang: Language): string {
  if (!value) return "";
  return value[lang] ?? value.en ?? Object.values(value)[0] ?? "";
}

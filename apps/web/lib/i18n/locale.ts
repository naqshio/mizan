import { LANGUAGES, RTL_LANGUAGES, type Language } from "@mizan/shared/constants";

export const LOCALE_COOKIE = "mizan-lang";

export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  ur: "اردو",
  ar: "العربية",
  fr: "Français",
  id: "Bahasa Indonesia",
  tr: "Türkçe",
};

export function isLanguage(value: string | undefined | null): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

export function directionOf(lang: Language): "rtl" | "ltr" {
  return RTL_LANGUAGES.includes(lang) ? "rtl" : "ltr";
}

/** Cookie first, then the best Accept-Language match, then English. */
export function resolveLocale(cookieValue: string | undefined, acceptLanguage: string | null): Language {
  if (isLanguage(cookieValue)) return cookieValue;
  const ranked = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag = "", q = "q=1"] = part.trim().split(";");
      return { lang: tag.toLowerCase().split("-")[0] ?? "", q: Number.parseFloat(q.replace("q=", "")) || 0 };
    })
    .sort((a, b) => b.q - a.q);
  return ranked.map((r) => r.lang).find(isLanguage) ?? "en";
}

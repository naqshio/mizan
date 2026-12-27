/** BCP 47 tags for the six MIZAN languages (Web Speech voices are matched by prefix). */
export const SPEECH_LANG: Record<string, string> = {
  en: "en-US",
  ur: "ur-PK",
  ar: "ar-SA",
  fr: "fr-FR",
  id: "id-ID",
  tr: "tr-TR",
};

export function speechLang(lang: string): string {
  return SPEECH_LANG[lang] ?? lang;
}

/**
 * Splits text into sentence-sized utterances. Chrome stops long single utterances after about
 * 15 seconds, so speaking sentence by sentence keeps long verdicts playing to the end.
 */
export function speechChunks(text: string, max = 220): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?؟۔])\s+/u)
    .filter(Boolean);
  const out: string[] = [];
  for (const s of sentences) {
    if (s.length <= max) {
      out.push(s);
      continue;
    }
    let rest = s;
    while (rest.length > max) {
      const cut = rest.lastIndexOf(" ", max);
      const at = cut > max * 0.5 ? cut : max;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

/** Best installed voice for a language: exact tag, then same base language. */
export function pickVoice<V extends { lang: string }>(voices: readonly V[], lang: string): V | null {
  const tag = speechLang(lang).toLowerCase();
  const base = tag.split("-")[0] ?? tag;
  return (
    voices.find((v) => v.lang.toLowerCase().replace("_", "-") === tag) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(base)) ??
    null
  );
}

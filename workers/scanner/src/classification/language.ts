import type { ScanLanguage } from "./types";

export type DetectedLanguage = ScanLanguage | "unknown";

export interface LanguageGuess {
  language: DetectedLanguage;
  /** 0..1, share of evidence for the winning language. */
  confidence: number;
}

const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F]/g;
const LATIN = /[a-z\u00c0-\u024f]/gi;
/** Letters used in Urdu but not in Arabic: ٹ ڈ ڑ ں ے گ چ پ ژ ہ ھ ۓ ک ی. */
const URDU_LETTERS = /[\u0679\u0688\u0691\u06BA\u06D2\u06AF\u0686\u067E\u0698\u06C1\u06BE\u06D3\u06A9\u06CC]/g;
const URDU_WORDS = new Set(["ہے", "ہیں", "کے", "کی", "کا", "میں", "اور", "نہیں", "یہ", "وہ", "سے", "کو", "تھا", "تھی", "پر", "ہر", "سب"]);
const ARABIC_WORDS = new Set(["في", "من", "على", "الى", "إلى", "هذا", "هذه", "ان", "أن", "كل", "ما", "لا", "الذي", "عن", "هو", "هي", "يا"]);

/** Function words that separate the Latin-script languages. */
const STOPWORDS: Readonly<Record<"en" | "fr" | "id" | "tr" | "ur-latn", readonly string[]>> = {
  en: ["the", "is", "are", "and", "of", "to", "that", "in", "they", "all", "was", "by", "it", "this", "for", "with", "not", "you", "have", "who"],
  fr: ["le", "la", "les", "des", "est", "sont", "et", "du", "que", "qui", "par", "tous", "dans", "pour", "pas", "une", "un", "ce", "sur", "avec"],
  id: ["yang", "dan", "di", "ini", "itu", "adalah", "dengan", "untuk", "tidak", "semua", "dari", "pada", "ke", "akan", "oleh", "dalam", "mereka", "kita"],
  tr: ["ve", "bir", "bu", "icin", "için", "olan", "ile", "değil", "degil", "bütün", "butun", "çok", "cok", "gibi", "her", "daha", "ne", "da", "de", "ama"],
  "ur-latn": ["hai", "hain", "ka", "ki", "ke", "mein", "aur", "nahi", "nahin", "yeh", "ye", "se", "ko", "kya", "sab", "kar", "tha", "thi", "par", "wo", "woh", "hum", "tum"],
};
const TURKISH_CHARS = /[ğışİ]/i;
const FRENCH_CHARS = /[éèêàùçôîâ]/i;

function tokens(s: string): string[] {
  return s.toLowerCase().match(/[\p{L}']+/gu) ?? [];
}

/**
 * Cheap, deterministic language guess for the six scan languages (Roman Urdu included). It decides
 * which lexicon to prefer and is stored with the result; it is not used for any safety decision.
 */
export function detectLanguage(text: string): LanguageGuess {
  const arabicLetters = (text.match(ARABIC_SCRIPT) ?? []).length;
  const latinLetters = (text.match(LATIN) ?? []).length;
  const total = arabicLetters + latinLetters;
  if (total < 3) return { language: "unknown", confidence: 0 };

  if (arabicLetters >= latinLetters) {
    const urduScore = (text.match(URDU_LETTERS) ?? []).length + tokens(text).filter((t) => URDU_WORDS.has(t)).length * 3;
    const arabicScore = tokens(text).filter((t) => ARABIC_WORDS.has(t)).length * 3;
    if (urduScore === 0 && arabicScore === 0) return { language: "ar", confidence: 0.55 };
    const language = urduScore > arabicScore ? "ur" : "ar";
    return { language, confidence: Math.min(0.99, Math.max(urduScore, arabicScore) / (urduScore + arabicScore)) };
  }

  const toks = tokens(text);
  const scores: Record<string, number> = { en: 0, fr: 0, id: 0, tr: 0, "ur-latn": 0 };
  for (const [lang, list] of Object.entries(STOPWORDS)) {
    const set = new Set(list);
    for (const t of toks) if (set.has(t)) scores[lang] = (scores[lang] ?? 0) + 1;
  }
  if (TURKISH_CHARS.test(text)) scores.tr = (scores.tr ?? 0) + 2;
  if (FRENCH_CHARS.test(text)) scores.fr = (scores.fr ?? 0) + 1;
  // Roman Urdu and Turkish both use "de/da/ye/ne"-like short words; require clear margin.
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [best, second] = [ranked[0], ranked[1]];
  if (!best || best[1] < 2) return { language: "unknown", confidence: 0 };
  const sum = ranked.reduce((n, [, v]) => n + v, 0);
  const confidence = best[1] / sum;
  if (second && best[1] - second[1] < 1) return { language: "unknown", confidence: confidence / 2 };
  return { language: best[0] as ScanLanguage, confidence };
}

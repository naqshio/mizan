/**
 * Text normalization for matching (never for display or evidence quotes).
 *
 * - Unicode NFKC, then lower case and removal of all combining marks (Latin accents, Arabic
 *   harakat and hamza marks), with alef/ya/kaf/ha variants folded
 * - Arabic-Indic and Persian digits become ASCII
 * - Quran references are written in one form: "09:05" and "٩:٥" both become "9:5"
 * - Roman Urdu spelling variants and the common spellings of "Quran", "Muslim" and "terrorist" in
 *   the six scan languages map to one canonical token each, so one lexicon serves every language
 */

const ARABIC_INDIC = /[\u0660-\u0669]/g;
const EXTENDED_ARABIC_INDIC = /[\u06F0-\u06F9]/g;

/** canonical token -> spelling variants (already lower case and mark-free). */
const VARIANTS: Readonly<Record<string, readonly string[]>> = {
  quran: ["quraan", "koran", "kuran", "coran", "qoran", "quran", "qurran", "alquran", "القرآن", "قرآن"],
  muslim: [
    "muslims", "muslimin", "muslimun", "moslem", "moslems", "musalman", "musalmaan", "musalmano", "musulman", "musulmans",
    "mussalman", "muslman", "musluman", "muslumanlar", "muslumanlari", "muslumanlarin", "المسلمين", "مسلمين", "المسلمون", "مسلمون", "مسلمان", "مسلمانوں",
  ],
  terrorist: [
    "terrorists", "terroriste", "terroristes", "terrorist", "dehshatgard", "dehshatgardon", "dahshatgard", "dehshatgardi", "teroris", "teroriss",
    "terorist", "teroristler", "إرهابي", "إرهابيون", "إرهابيين", "ارهابي", "دہشتگرد", "دہشت‌گرد",
  ],
  kafir: ["kafir", "kaafir", "kafer", "kaffir", "kuffar", "kafiron", "kafiro", "kafirun", "كافر", "كفار", "کافر"],
  qatal: ["qatal", "qatl", "qtl", "qattal"],
  hukm: ["hukm", "hukum", "hukam", "hokum", "hukmat"],
  talwar: ["talwar", "talwaar", "taloar", "tlwar"],
  phaila: ["phaila", "phela", "phaela", "phailaya", "phaili", "phaile"],
  nahi: ["nahi", "nahin", "nahee", "nai", "nhi"],
  islam: ["islam", "eslam", "islaam", "islamic", "islamique", "islami", "اسلام", "الاسلام", "إسلام", "الإسلام"],
  allah: ["allah", "allaah", "الله"],
  jihad: ["jihad", "jehad", "jahad", "jihaad", "cihat", "djihad", "جهاد", "الجهاد", "جہاد"],
  sab: ["sab", "sabhi", "saray", "sare", "saaray"],
  sword: ["sword", "epee", "pedang", "kilic", "kilicla", "سيف", "السيف", "تلوار"],
};

/** Multi-word spellings, replaced before tokenizing. */
const PHRASES: readonly (readonly [RegExp, string])[] = [
  [/qur['’`]?\s?an\b/g, "quran"],
  [/dehshat\s*gard\w*/g, "terrorist"],
  [/dahshat\s*gard\w*/g, "terrorist"],
  [/al[-\s]quran/g, "quran"],
  [/\u062f\u0647\u0634\u062a\s*\u06af\u0631\u062f\w*/g, "terrorist"], // دهشت گرد
];

function foldLetters(s: string): string {
  return s
    .replace(/\u0640/g, "") // tatweel
    .replace(/[\u0649\u06CC\u06D2]/g, "\u064A") // alef maqsura, Farsi/Urdu ya, ya barree -> ya
    .replace(/\u06A9/g, "\u0643") // keheh -> kaf
    .replace(/[\u0629\u06C3\u06C1\u06BE]/g, "\u0647") // ta marbuta, heh goal, do-chashmi heh -> ha
    .replace(/\u0131/g, "i"); // Turkish dotless i
}

/** Lower case, mark-free, letter-folded form. Variants are folded the same way as the text. */
function fold(input: string): string {
  return foldLetters(input.normalize("NFKC").toLowerCase().normalize("NFKD").replace(/\p{M}+/gu, "").replace(/[\u200c\u200d]/g, ""));
}

const TOKEN_MAP: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [canon, variants] of Object.entries(VARIANTS)) {
    map.set(canon, canon);
    for (const v of variants) map.set(fold(v), canon);
  }
  return map;
})();

/** Canonical form of a Quran reference: no leading zeros, no spaces around the colon. */
const VERSE_PAIR = /(?<![\d:])0*(\d{1,3})\s*:\s*0*(\d{1,3})(?:\s*[-\u2013\u2014]\s*0*(\d{1,3}))?(?![\d:])/g;

export function normalizeText(input: string): string {
  let s = input.normalize("NFKC");
  s = s
    .replace(ARABIC_INDIC, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(EXTENDED_ARABIC_INDIC, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/[\u200c\u200d]/g, "");
  s = foldLetters(s);
  s = s.replace(VERSE_PAIR, (_m, a: string, b: string, c: string | undefined) => `${Number(a)}:${Number(b)}${c ? `-${Number(c)}` : ""}`);
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  s = s.replace(/[\p{L}\p{N}]+/gu, (token) => TOKEN_MAP.get(token) ?? token);
  return s.replace(/\s+/g, " ").trim();
}

/** Normalizes a lexicon entry with the same rules as the text it will be matched against. */
export const normalizeTerm = normalizeText;

/** Word list of a normalized string. */
export function words(normalized: string): string[] {
  return normalized.match(/[\p{L}\p{N}]+/gu) ?? [];
}

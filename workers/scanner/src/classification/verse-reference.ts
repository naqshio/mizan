import { normalizeText, normalizeTerm } from "./normalize";

export interface VerseRef {
  surah: number;
  ayahStart: number;
  ayahEnd: number;
}

const MAX_SURAH = 114;
const MAX_AYAH = 286; // the longest surah (Al-Baqarah)
const MAX_RANGE = 60;

/** "9:5" or "9:4-6". */
export function formatRef(ref: VerseRef): string {
  return ref.ayahEnd > ref.ayahStart ? `${ref.surah}:${ref.ayahStart}-${ref.ayahEnd}` : `${ref.surah}:${ref.ayahStart}`;
}

export function parseRefText(text: string): VerseRef | null {
  const m = /^(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/.exec(text.trim());
  return m ? validRef(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined) : null;
}

export function refsOverlap(a: VerseRef, b: VerseRef): boolean {
  return a.surah === b.surah && a.ayahStart <= b.ayahEnd && b.ayahStart <= a.ayahEnd;
}

function validRef(surah: number, start: number, end?: number): VerseRef | null {
  const last = end ?? start;
  if (surah < 1 || surah > MAX_SURAH || start < 1 || start > MAX_AYAH || last < start || last > MAX_AYAH || last - start > MAX_RANGE) return null;
  return { surah, ayahStart: start, ayahEnd: last };
}

/** Surah number by name (base names without the "al-" article), as written in the six scan languages. */
const SURAH_NAMES: Readonly<Record<number, readonly string[]>> = {
  1: ["fatiha", "fatihah"],
  2: ["baqarah", "baqara", "bakara", "baqarat"],
  3: ["imran", "ali imran", "al imran"],
  4: ["nisa", "nisaa", "nisa'"],
  5: ["maidah", "maida", "maide", "maaidah", "ma'idah"],
  6: ["anam", "an'am", "anaam"],
  7: ["araf", "a'raf", "aaraf"],
  8: ["anfal", "enfal"],
  9: ["tawbah", "tawba", "taubah", "tevbe", "tawbe", "tauba", "barae", "baraat", "bara'ah"],
  10: ["yunus", "yunus"],
  11: ["hud"],
  12: ["yusuf", "yousuf"],
  16: ["nahl"],
  17: ["isra", "israa", "bani israil"],
  18: ["kahf", "kehf"],
  19: ["maryam", "meryem"],
  20: ["taha", "ta ha", "ta-ha"],
  24: ["nur", "noor", "nour"],
  25: ["furqan", "furkan"],
  29: ["ankabut", "ankebut"],
  33: ["ahzab", "ahzap"],
  47: ["muhammad", "muhammed"],
  48: ["fath", "feth"],
  49: ["hujurat", "hucurat"],
  57: ["hadid", "hadiyd"],
  60: ["mumtahanah", "mumtahana", "mumtehine", "mumtahina"],
  112: ["ikhlas", "ihlas", "ikhlaas"],
};

const SURAH_BY_NAME: ReadonlyMap<string, number> = (() => {
  const map = new Map<string, number>();
  for (const [n, names] of Object.entries(SURAH_NAMES)) for (const name of names) map.set(normalizeTerm(name).replace(/['\u2019]/g, ""), Number(n));
  return map;
})();

const ARTICLE = String.raw`(?:(?:al|an|at|ar|as|ad|ash|az|ul|el|ed|et)[-\s']?)?`;
const SURAH_WORD = [normalizeTerm("surah"), "sura", "surat", "sourate", "sure", "soora", "surra", normalizeTerm("سورة"), normalizeTerm("سوره"), normalizeTerm("سورہ")].join("|");
const AYAH_WORD = [
  "ayah", "ayat", "aya", "ayet", "verse", "verses", "verset", "versets", "v", "ayaat", normalizeTerm("آية"), normalizeTerm("آیت"), normalizeTerm("آیه"), normalizeTerm("اية"),
].join("|");
const QURAN_HINT = ["quran", "q", "qs", "surah", "sura", "surat", "sourate", "sure", "ayah", "ayat", "ayet", "verse", "verset", "bible", normalizeTerm("سورة"), normalizeTerm("سوره"), normalizeTerm("آية"), normalizeTerm("قرآن"), normalizeTerm("القرآن"), normalizeTerm("آیت")]
  .filter((w) => w !== "bible")
  .join("|");

const NUM = String.raw`(\d{1,3})`;
const RANGE_TAIL = String.raw`(?:\s*-\s*(\d{1,3}))?`;
const NAME_ALT = [...SURAH_BY_NAME.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

// "quran 9:5", "q 9:5-6", "surah 9:5", "سورة 9:5"
const HINTED_PAIR = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${QURAN_HINT})[\s.:,()\[\]-]{0,12}${NUM}:${NUM}${RANGE_TAIL}(?![\d:])`, "gu");
// "surah tawbah 9:5" / "surah tawbah verse 5" / "surat at-taubah ayat 5"
const NAMED = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(?:${SURAH_WORD})[\s.,-]{1,3}${ARTICLE}(${NAME_ALT})(?![\p{L}])(?:[\s.,()-]{0,4}(?:(?:${AYAH_WORD})[\s.]{0,3})?${NUM}(?::${NUM})?${RANGE_TAIL})?`,
  "gu",
);
// Turkish: "tevbe suresi 5. ayet"
const TURKISH = new RegExp(String.raw`(?<![\p{L}\p{N}])${ARTICLE}(${NAME_ALT})\s+suresi[\s,]{0,3}${NUM}\.?\s*(?:${AYAH_WORD})?`, "gu");
// "sourate 9 verset 5", "surah 9 ayah 5-6"
const NUMBERED = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:${SURAH_WORD})[\s.,-]{1,3}${NUM}[\s.,-]{1,3}(?:${AYAH_WORD})[\s.]{0,3}${NUM}${RANGE_TAIL}`, "gu");

/**
 * Quran references in a text, in order of appearance, without duplicates. A bare "9:5" counts only
 * when a Quran word (quran, surah, ayah, verse, sourate, ...) sits just before it: otherwise it
 * may be a time or a score.
 */
export function extractVerseRefs(text: string): VerseRef[] {
  const norm = normalizeText(text);
  const found: { index: number; ref: VerseRef }[] = [];
  const push = (index: number, ref: VerseRef | null) => {
    if (ref) found.push({ index, ref });
  };

  for (const m of norm.matchAll(HINTED_PAIR)) push(m.index ?? 0, validRef(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined));

  for (const m of norm.matchAll(NAMED)) {
    const surah = SURAH_BY_NAME.get((m[1] ?? "").replace(/['\u2019]/g, ""));
    if (!surah) continue;
    const a = m[2] ? Number(m[2]) : undefined;
    const b = m[3] ? Number(m[3]) : undefined;
    const c = m[4] ? Number(m[4]) : undefined;
    if (a !== undefined && b !== undefined) {
      // "surah tawbah 9:5": the pair wins only if it agrees with the named surah.
      if (a === surah) push(m.index ?? 0, validRef(surah, b, c));
    } else if (a !== undefined) {
      push(m.index ?? 0, validRef(surah, a, b));
    }
  }

  for (const m of norm.matchAll(TURKISH)) {
    const surah = SURAH_BY_NAME.get((m[1] ?? "").replace(/['\u2019]/g, ""));
    if (surah) push(m.index ?? 0, validRef(surah, Number(m[2])));
  }

  for (const m of norm.matchAll(NUMBERED)) push(m.index ?? 0, validRef(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined));

  const seen = new Set<string>();
  return found
    .sort((x, y) => x.index - y.index)
    .map((f) => f.ref)
    .filter((r) => {
      const k = formatRef(r);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

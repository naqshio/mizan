import { describe, expect, it } from "vitest";
import { excerpt, fingerprint, matchKey, normalizeForDisplay } from "./normalize";

const SAMPLES = [
  "Islam was spread by the sword!!",
  "  “Kill them wherever you find them” — Quran 2:191 ",
  "إِنَّ اللَّهَ مَعَ الصَّابِرِينَ",
  "یہ حدیث صحیح نہیں ہے",
  "Check this https://example.com/x @someone #Islam",
  "Café naïve résumé",
  "١٢٣ ۴۵۶",
];

describe("matchKey", () => {
  it.each(SAMPLES)("is idempotent for %s", (s) => {
    expect(matchKey(matchKey(s))).toBe(matchKey(s));
  });

  it("ignores case, whitespace and punctuation", () => {
    expect(matchKey("Islam   was spread by THE sword!!")).toBe(matchKey("islam was spread, by the sword."));
  });

  it("ignores Arabic diacritics and tatweel", () => {
    expect(matchKey("إِنَّ اللَّهَ مَعَ الصَّابِرِينَ")).toBe(matchKey("ان الله مع الصابرين"));
    expect(matchKey("اللـــه")).toBe(matchKey("الله"));
  });

  it("folds Urdu and Arabic letter variants", () => {
    expect(matchKey("کتاب")).toBe(matchKey("كتاب"));
    expect(matchKey("علی")).toBe(matchKey("علي"));
  });

  it("maps Arabic-Indic digits to ASCII", () => {
    expect(matchKey("١٢٣ ۴۵۶")).toBe("123 456");
  });

  it("drops URLs and mentions but keeps hashtag words", () => {
    expect(matchKey("Check this https://example.com/x @someone #Islam")).toBe("check this islam");
  });

  it("removes Latin accents", () => {
    expect(matchKey("Café naïve")).toBe("cafe naive");
  });
});

describe("fingerprint", () => {
  it("is stable across trivial edits", async () => {
    expect(await fingerprint("Islam was spread by the sword")).toBe(await fingerprint("  islam WAS spread by the sword! "));
  });
  it("is a 64-character hex digest", async () => {
    expect(await fingerprint("anything")).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("display helpers", () => {
  it("collapses whitespace without changing letters", () => {
    expect(normalizeForDisplay("  a \n\t b ")).toBe("a b");
  });
  it("truncates on word boundaries", () => {
    expect(excerpt("one two three four five", 12)).toBe("one two…");
    expect(excerpt("short", 12)).toBe("short");
  });
});

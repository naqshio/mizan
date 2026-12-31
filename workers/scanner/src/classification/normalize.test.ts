import { describe, expect, it } from "vitest";
import { normalizeText, words } from "./normalize";

describe("normalizeText", () => {
  it("folds case, accents and Unicode forms", () => {
    expect(normalizeText("  Café  ÉPÉE  ")).toBe("cafe sword");
    expect(normalizeText("ＱＵＲＡＮ")).toBe("quran");
  });

  it("removes Arabic diacritics and folds letter variants", () => {
    expect(normalizeText("إِنَّ اللَّهَ مَعَ الصَّابِرِينَ")).toBe(normalizeText("ان الله مع الصابرين"));
    expect(normalizeText("اللـــه")).toBe("allah");
    expect(normalizeText("علی")).toBe(normalizeText("علي"));
  });

  it("maps Arabic-Indic and Persian digits to ASCII", () => {
    expect(normalizeText("٩:٥")).toBe("9:5");
    expect(normalizeText("۹:۵")).toBe("9:5");
  });

  it("writes Quran references in one form", () => {
    expect(normalizeText("Quran 09:05")).toBe("quran 9:5");
    expect(normalizeText("quran 9 : 5")).toBe("quran 9:5");
    expect(normalizeText("surah 2:190–193")).toBe("surah 2:190-193");
    expect(normalizeText("see 002:0191 here")).toBe("see 2:191 here");
  });

  it("does not rewrite longer time or number patterns", () => {
    expect(normalizeText("at 12:30:45 sharp")).toBe("at 12:30:45 sharp");
  });

  it("canonicalizes spellings of Quran, Muslim, terrorist and sword", () => {
    expect(normalizeText("Qur'an, Quraan and Koran")).toBe("quran, quran and quran");
    expect(normalizeText("Musalman musalmaan Muslims müslümanlar")).toBe("muslim muslim muslim muslim");
    expect(normalizeText("dehshatgard, dehshat gard, Terrorists")).toBe("terrorist, terrorist, terrorist");
    expect(normalizeText("talwar talwaar épée pedang kılıç")).toBe("talwar talwar sword sword sword");
  });

  it("canonicalizes Roman Urdu variants", () => {
    expect(normalizeText("Kaafir ko qatl karo, yeh hukum hai")).toBe("kafir ko qatal karo, yeh hukm hai");
    expect(normalizeText("Islam talwar se phela")).toBe("islam talwar se phaila");
    expect(normalizeText("nahin nahee nai")).toBe("nahi nahi nahi");
  });

  it("keeps Urdu and Arabic script terms matchable", () => {
    expect(normalizeText("دہشت گرد")).toBe("terrorist");
    expect(normalizeText("كل المسلمين إرهابيون")).toBe("كل muslim terrorist");
  });

  it("is idempotent", () => {
    for (const s of ["Quran 09:05 kill them", "Musalman dehshatgard hain", "الإسلام انتشر بالسيف", "l'islam s'est répandu par l'épée"]) {
      expect(normalizeText(normalizeText(s))).toBe(normalizeText(s));
    }
  });

  it("lists words", () => {
    expect(words("a b:c, d-e")).toEqual(["a", "b", "c", "d", "e"]);
  });
});

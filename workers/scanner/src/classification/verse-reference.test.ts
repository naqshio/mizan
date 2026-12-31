import { describe, expect, it } from "vitest";
import { extractVerseRefs, formatRef, parseRefText, refsOverlap } from "./verse-reference";

const refs = (t: string) => extractVerseRefs(t).map(formatRef);

describe("extractVerseRefs", () => {
  it("reads references with a Quran word before them", () => {
    expect(refs("Quran 9:5 says it all")).toEqual(["9:5"]);
    expect(refs("see Q 8:12 and (Qur'an 47:4)")).toEqual(["8:12", "47:4"]);
    expect(refs("Surah 2:190-193")).toEqual(["2:190-193"]);
  });

  it("normalizes zero padding and Arabic digits", () => {
    expect(refs("quran 09:05")).toEqual(["9:5"]);
    expect(refs("القرآن ٩:٥")).toEqual(["9:5"]);
    expect(refs("سورة 9:5")).toEqual(["9:5"]);
  });

  it("ignores bare numbers that could be times or scores", () => {
    expect(refs("meet at 9:05 tomorrow")).toEqual([]);
    expect(refs("the score was 4:2")).toEqual([]);
  });

  it("reads surah names with a verse number in five languages", () => {
    expect(refs("surah tawbah 9:5")).toEqual(["9:5"]);
    expect(refs("Surah At-Tawbah verse 5")).toEqual(["9:5"]);
    expect(refs("surat at-taubah ayat 5")).toEqual(["9:5"]);
    expect(refs("Surah al-Anfal ayah 12")).toEqual(["8:12"]);
    expect(refs("tevbe suresi 5. ayet")).toEqual(["9:5"]);
    expect(refs("sourate 9 verset 5")).toEqual(["9:5"]);
  });

  it("rejects a surah name that disagrees with the numbers", () => {
    expect(refs("surah tawbah 8:12")).toEqual([]);
  });

  it("rejects impossible references", () => {
    expect(refs("quran 200:5")).toEqual([]);
    expect(refs("quran 2:900")).toEqual([]);
    expect(refs("quran 2:10-5")).toEqual([]);
  });

  it("removes duplicates and keeps order", () => {
    expect(refs("quran 9:5, surah 9 verse 5 and quran 2:191")).toEqual(["9:5", "2:191"]);
  });
});

describe("reference helpers", () => {
  it("parses and formats", () => {
    expect(parseRefText("9:4-6")).toEqual({ surah: 9, ayahStart: 4, ayahEnd: 6 });
    expect(parseRefText("nope")).toBeNull();
    expect(formatRef({ surah: 9, ayahStart: 5, ayahEnd: 5 })).toBe("9:5");
  });
  it("detects overlap within a surah", () => {
    const a = parseRefText("9:4-6")!;
    expect(refsOverlap(a, parseRefText("9:5")!)).toBe(true);
    expect(refsOverlap(a, parseRefText("9:7")!)).toBe(false);
    expect(refsOverlap(a, parseRefText("8:5")!)).toBe(false);
  });
});

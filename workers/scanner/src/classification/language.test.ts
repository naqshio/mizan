import { describe, expect, it } from "vitest";
import { detectLanguage } from "./language";

describe("detectLanguage", () => {
  const cases: [string, string][] = [
    ["Islam was spread by the sword and they are all violent", "en"],
    ["L'islam s'est répandu par l'épée et tous les musulmans sont violents", "fr"],
    ["Islam disebarkan dengan pedang dan semua muslim adalah teroris", "id"],
    ["Bütün müslümanlar terörist ve islam kılıçla yayıldı", "tr"],
    ["Islam talwar ke zor par phaila hai aur sab musalman dehshatgard hain", "ur-latn"],
    ["اسلام تلوار کے زور سے پھیلا اور یہ سب کو معلوم ہے", "ur"],
    ["الإسلام انتشر بالسيف وهذا ما يقوله الجميع في كل مكان", "ar"],
  ];
  it.each(cases)("detects %s as %s", (text, expected) => {
    expect(detectLanguage(text).language).toBe(expected);
  });

  it("returns unknown for very short or ambiguous text", () => {
    expect(detectLanguage("ok").language).toBe("unknown");
    expect(detectLanguage("12345 ???").language).toBe("unknown");
  });

  it("reports a confidence between 0 and 1", () => {
    const g = detectLanguage("The quran says that all of them are in the book");
    expect(g.confidence).toBeGreaterThan(0.5);
    expect(g.confidence).toBeLessThanOrEqual(1);
  });
});

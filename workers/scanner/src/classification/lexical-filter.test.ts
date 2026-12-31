import { describe, expect, it } from "vitest";
import { hasCollectivePredicate, lexicalFilter, type LoadedPattern } from "./lexical-filter";
import { normalizeText } from "./normalize";

const pass = (t: string, p: LoadedPattern[] = []) => lexicalFilter(t, p).pass;

describe("lexicalFilter", () => {
  const positives: [string, string][] = [
    ["Islam was spread by the sword, everybody knows it", "en direct claim"],
    ["Read Quran 9:5 and tell me again that islam is peaceful", "en verse reference"],
    ["Quran 09:05 kill them wherever you find them", "zero-padded reference"],
    ["Kill them wherever you find them. That is the quran for you", "partial quote"],
    ["All muslims are terrorists and everyone sees it", "collective"],
    ["Pakistanis are terrorists, plain and simple", "group predicate"],
    ["Quran mein kafiron ko qatal karne ka hukm hai", "roman urdu"],
    ["Islam talwar se phaila hai, yeh sab jantay hain", "roman urdu variant"],
    ["الإسلام انتشر بالسيف وكل المسلمين يعرفون ذلك", "arabic"],
    ["اقتلوهم حيث ثقفتموهم هذا في القرآن", "arabic partial quote"],
    ["Le coran ordonne de tuer les infidèles, c'est écrit", "french"],
    ["Al-quran menyuruh membunuh orang kafir, itu kenyataan", "indonesian"],
    ["Kuran kafirleri öldürmeyi emrediyor, bunu herkes biliyor", "turkish"],
  ];
  it.each(positives)("passes: %s (%s)", (text) => {
    expect(pass(text)).toBe(true);
  });

  const negatives: [string, string][] = [
    ["Great weather today, going for a walk with the family", "unrelated"],
    ["ok", "too short"],
    ["Visit https://example.com/some/page @someone @another @third", "links only"],
    ["The mosque near my house serves lovely food on Fridays after prayer", "religion but no claim signal"],
    ["The sword collection at the museum was impressive and the swords were old", "topic without religion"],
    ["Meet me at 9:05 outside the station, bring the documents please", "time, not a verse"],
  ];
  it.each(negatives)("drops: %s (%s)", (text) => {
    expect(pass(text)).toBe(false);
  });

  it("matches scholar-reviewed patterns, which can pass otherwise quiet text", () => {
    const pattern: LoadedPattern = { claimId: "c1", type: "phrase", normalized: normalizeText("the book of war"), language: "en" };
    const r = lexicalFilter("they handed me the book of war yesterday evening", [pattern]);
    expect(r.pass).toBe(true);
    expect(r.signals.patternClaimIds).toEqual(["c1"]);
  });

  it("supports keyword and verse patterns", () => {
    const kw: LoadedPattern = { claimId: "k", type: "keywords", normalized: "sword spread islam", language: "en" };
    const vr: LoadedPattern = { claimId: "v", type: "verse_ref", normalized: "9:5", language: "en" };
    expect(lexicalFilter("islam spread only because of the sword they say", [kw]).signals.patternClaimIds).toEqual(["k"]);
    expect(lexicalFilter("quran 9:5 is the verse of the sword", [vr]).signals.patternClaimIds).toEqual(["v"]);
    expect(lexicalFilter("quran 9:6 is the next verse after it", [vr]).signals.patternClaimIds).toEqual([]);
  });

  it("reports signals", () => {
    const r = lexicalFilter("Quran 9:5 says all muslims must kill unbelievers");
    expect(r.signals.verseRefs).toHaveLength(1);
    expect(r.signals.collective).toBe(true);
    expect(r.signals.religion).toBe(true);
    expect(r.signals.topic).toBe(true);
  });
});

describe("hasCollectivePredicate", () => {
  it("finds '<group> are <insult>'", () => {
    expect(hasCollectivePredicate(normalizeText("muslims are all terrorists"))).toBe(true);
    expect(hasCollectivePredicate(normalizeText("pakistanis are criminals"))).toBe(true);
    expect(hasCollectivePredicate(normalizeText("some muslims are doctors"))).toBe(false);
  });
});

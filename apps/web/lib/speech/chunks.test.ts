import { describe, expect, it } from "vitest";
import { pickVoice, speechChunks, speechLang } from "./chunks";

describe("speechChunks", () => {
  it("splits on sentence ends, including Arabic and Urdu marks", () => {
    expect(speechChunks("One. Two? یہ تین ہے۔ چار")).toEqual(["One.", "Two?", "یہ تین ہے۔", "چار"]);
  });
  it("breaks very long sentences on word boundaries", () => {
    const chunks = speechChunks("word ".repeat(200), 50);
    expect(chunks.every((c) => c.length <= 50)).toBe(true);
    expect(chunks.join(" ").split(" ")).toHaveLength(200);
  });
  it("returns nothing for empty text", () => {
    expect(speechChunks("   ")).toEqual([]);
  });
});

describe("voices", () => {
  const voices = [{ lang: "en-GB" }, { lang: "ar-EG" }, { lang: "ur_PK" }];
  it("maps MIZAN languages to BCP 47 tags", () => {
    expect(speechLang("ur")).toBe("ur-PK");
  });
  it("prefers exact tags and falls back to the base language", () => {
    expect(pickVoice(voices, "ur")).toEqual({ lang: "ur_PK" });
    expect(pickVoice(voices, "ar")).toEqual({ lang: "ar-EG" });
    expect(pickVoice(voices, "tr")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { en, messagesFor } from "./messages";
import { directionOf, resolveLocale } from "./locale";

describe("resolveLocale", () => {
  it("prefers the cookie", () => {
    expect(resolveLocale("ur", "fr-FR,fr;q=0.9")).toBe("ur");
  });
  it("uses Accept-Language quality ordering", () => {
    expect(resolveLocale(undefined, "de-DE;q=0.9,tr;q=0.8,ar;q=0.95")).toBe("ar");
  });
  it("falls back to English", () => {
    expect(resolveLocale("xx", "de-DE")).toBe("en");
    expect(resolveLocale(undefined, null)).toBe("en");
  });
});

describe("messages", () => {
  it("falls back to English per key", () => {
    expect(messagesFor("ur")["footer.motto"]).toBe(en["footer.motto"]);
    expect(messagesFor("ur")["nav.verify"]).not.toBe(en["nav.verify"]);
  });
  it("sets RTL for Urdu and Arabic only", () => {
    expect(directionOf("ur")).toBe("rtl");
    expect(directionOf("ar")).toBe("rtl");
    expect(directionOf("fr")).toBe("ltr");
  });
});

import { describe, expect, it } from "vitest";
import { assessContext } from "./context";
import { extractVerseRefs } from "./verse-reference";

describe("assessContext", () => {
  it("accepts a self-contained post", () => {
    expect(assessContext({ text: "Islam was spread by the sword and everybody knows it is true", kind: "post" }).complete).toBe(true);
  });

  it("rejects a short pointing reply without its parent", () => {
    expect(assessContext({ text: "Exactly, this is true", kind: "comment" })).toEqual({ complete: false, reason: "reply points at a post that was not captured" });
    expect(assessContext({ text: "yeh bilkul sahi hai", kind: "comment" }).complete).toBe(false);
    expect(assessContext({ text: "هذا صحيح", kind: "comment" }).complete).toBe(false);
  });

  it("accepts the same reply when the parent text is known", () => {
    expect(assessContext({ text: "Exactly, this is true", kind: "comment", parentText: "Islam was spread by the sword, everybody knows it" }).complete).toBe(true);
  });

  it("rejects very short comments without a parent, unless they cite a verse", () => {
    expect(assessContext({ text: "so violent", kind: "comment" }).complete).toBe(false);
    const text = "Quran 9:5";
    expect(assessContext({ text, kind: "comment", verseRefs: extractVerseRefs(text) }).complete).toBe(true);
  });

  it("rejects text that is cut off", () => {
    expect(assessContext({ text: "Islam was spread by the sword and then they said…", kind: "post" })).toEqual({ complete: false, reason: "text is cut off" });
  });

  it("does not treat a long cut-off post as incomplete", () => {
    expect(assessContext({ text: `${"word ".repeat(45)}...`, kind: "post" }).complete).toBe(true);
  });
});

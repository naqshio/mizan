import { describe, expect, it } from "vitest";
import { hashtagFor, parseOgDescription, shortcodeFrom } from "./instagram";

describe("instagram helpers", () => {
  it("parses og:description captions", () => {
    expect(parseOgDescription('1,204 likes, 33 comments - some.user on March 1, 2026: "Islam was spread by the sword #history"')).toEqual({
      author: "some.user",
      caption: "Islam was spread by the sword #history",
    });
  });
  it("falls back to the raw text", () => {
    expect(parseOgDescription("A caption only")).toEqual({ author: null, caption: "A caption only" });
  });
  it("builds hashtags and shortcodes", () => {
    expect(hashtagFor("#Islam Facts")).toBe("islamfacts");
    expect(shortcodeFrom("/reel/Cx1abcDEF/")).toEqual({ kind: "reel", code: "Cx1abcDEF" });
    expect(shortcodeFrom("/explore/")).toBeNull();
  });
});

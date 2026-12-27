import { describe, expect, it } from "vitest";
import { splitPassage } from "./segments";

describe("splitPassage", () => {
  it("splits on stored offsets", () => {
    expect(splitPassage("abcdef", 2, 4)).toEqual({ before: "ab", fragment: "cd", after: "ef" });
  });
  it("clamps out-of-range offsets", () => {
    expect(splitPassage("abc", -5, 99)).toEqual({ before: "", fragment: "abc", after: "" });
    expect(splitPassage("abc", 2, 1)).toEqual({ before: "ab", fragment: "", after: "c" });
  });
});

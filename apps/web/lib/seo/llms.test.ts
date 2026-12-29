import { describe, expect, it } from "vitest";
import { buildLlmsFullTxt, buildLlmsTxt } from "./llms";

const site = "https://mizan.example";
const input = {
  site,
  claims: [{ slug: "quran-9-5", claimText: "The Quran [9:5] orders\nkilling", verdictLabel: "Out of context", summary: "Read 9:4-6.", publishedAt: "2026-01-02T00:00:00Z" }],
  sources: [{ slug: "quran-9-5-abcd1234", reference: "Quran 9:5", workTitle: "The Quran" }],
  courses: [{ slug: "reading-in-context", title: "Reading in context", summary: "How to read a verse.", level: "Beginner" }],
};

describe("llms.txt", () => {
  it("starts with the required H1 and summary blockquote", () => {
    const txt = buildLlmsTxt(input);
    expect(txt.startsWith("# MIZAN\n\n> ")).toBe(true);
  });
  it("lists canonical URLs and keeps links well formed", () => {
    const txt = buildLlmsTxt(input);
    expect(txt).toContain("- [The Quran 9:5 orders killing](https://mizan.example/claims/quran-9-5): Out of context");
    expect(txt).toContain("(https://mizan.example/sources/quran-9-5-abcd1234)");
    expect(txt).toContain("(https://mizan.example/courses/reading-in-context)");
  });
  it("says so when nothing is published", () => {
    expect(buildLlmsTxt({ site, claims: [], sources: [], courses: [] })).toContain("No verdicts have been published yet.");
  });
  it("includes summaries in the full version", () => {
    expect(buildLlmsFullTxt(input)).toContain("Read 9:4-6.");
  });
});

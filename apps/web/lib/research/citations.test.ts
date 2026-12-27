import { describe, expect, it } from "vitest";
import { formatCitation, toCsv, type CitableClaim } from "./citations";

const claim: CitableClaim = {
  slug: "no-compulsion",
  title: "Islam was spread by force",
  author: "Dr. A Scholar",
  publishedAt: "2026-03-05T10:00:00Z",
  url: "https://mizan.example/claims/no-compulsion",
};
const accessed = new Date("2026-04-01T00:00:00Z");

describe("formatCitation", () => {
  it("formats BibTeX", () => {
    const b = formatCitation(claim, "bibtex", accessed);
    expect(b).toContain("@misc{mizan_no_compulsion,");
    expect(b).toContain("year = {2026}");
    expect(b).toContain("note = {Accessed 2026-04-01}");
  });
  it("formats RIS with CRLF line endings", () => {
    const r = formatCitation(claim, "ris", accessed);
    expect(r.startsWith("TY  - ELEC\r\n")).toBe(true);
    expect(r).toContain("UR  - https://mizan.example/claims/no-compulsion");
  });
  it("formats APA and Chicago", () => {
    expect(formatCitation(claim, "apa", accessed)).toBe(
      "Dr. A Scholar. (2026, March 5). Islam was spread by force. MIZAN, NAQSHIO. https://mizan.example/claims/no-compulsion",
    );
    expect(formatCitation(claim, "chicago", accessed)).toContain("“Islam was spread by force.”");
  });
  it("escapes BibTeX special characters", () => {
    expect(formatCitation({ ...claim, title: "50% & more" }, "bibtex", accessed)).toContain("50\\% \\& more");
  });
});

describe("toCsv", () => {
  it("quotes and neutralizes formulas", () => {
    expect(toCsv([{ a: "x,y", b: "=SUM(A1)", c: null }])).toBe('a,b,c\r\n"x,y",\'=SUM(A1),');
  });
  it("returns empty for no rows", () => {
    expect(toCsv([])).toBe("");
  });
});

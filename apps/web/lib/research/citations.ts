export type CitationStyle = "bibtex" | "ris" | "apa" | "chicago";

export interface CitableClaim {
  slug: string;
  title: string;
  author: string | null;
  publishedAt: string;
  url: string;
}

const PUBLISHER = "MIZAN, NAQSHIO";

function date(iso: string): Date {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? new Date(0) : d;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function bibtexEscape(s: string): string {
  return s.replace(/([{}%&$#_\\])/g, "\\$1");
}

/** F13 citation export for a claim permalink. `accessed` defaults to today (UTC). */
export function formatCitation(c: CitableClaim, style: CitationStyle, accessed = new Date()): string {
  const d = date(c.publishedAt);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = d.getUTCDate();
  const acc = accessed.toISOString().slice(0, 10);
  const author = c.author ?? "MIZAN scholar review";
  switch (style) {
    case "bibtex":
      return [
        `@misc{mizan_${c.slug.replace(/-/g, "_")},`,
        `  title = {${bibtexEscape(c.title)}},`,
        `  author = {${bibtexEscape(author)}},`,
        `  howpublished = {${PUBLISHER}},`,
        `  year = {${y}},`,
        `  month = {${MONTHS[m]?.slice(0, 3).toLowerCase() ?? ""}},`,
        `  url = {${c.url}},`,
        `  note = {Accessed ${acc}}`,
        "}",
      ].join("\n");
    case "ris":
      return ["TY  - ELEC", `TI  - ${c.title}`, `AU  - ${author}`, `PB  - ${PUBLISHER}`, `PY  - ${y}`, `DA  - ${d.toISOString().slice(0, 10).replace(/-/g, "/")}`, `UR  - ${c.url}`, `Y2  - ${acc}`, "ER  - "].join("\r\n");
    case "apa":
      return `${author}. (${y}, ${MONTHS[m]} ${day}). ${c.title}. ${PUBLISHER}. ${c.url}`;
    case "chicago":
      return `${author}. “${c.title}.” ${PUBLISHER}, ${MONTHS[m]} ${day}, ${y}. ${c.url}.`;
  }
}

export const CITATION_MIME: Record<CitationStyle, string> = {
  bibtex: "application/x-bibtex; charset=utf-8",
  ris: "application/x-research-info-systems; charset=utf-8",
  apa: "text/plain; charset=utf-8",
  chicago: "text/plain; charset=utf-8",
};

export const CITATION_EXT: Record<CitationStyle, string> = { bibtex: "bib", ris: "ris", apa: "txt", chicago: "txt" };

/** RFC 4180 CSV with formula-injection protection for spreadsheet users. */
export function toCsv(rows: readonly Record<string, string | number | null>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0] ?? {});
  const cell = (v: string | number | null) => {
    let s = v === null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => cell(r[h] ?? null)).join(","))].join("\r\n");
}

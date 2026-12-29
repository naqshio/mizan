/**
 * llms.txt (https://llmstxt.org): a Markdown index that tells AI assistants what MIZAN is and
 * where its canonical, citable pages are. Only scholar-published content is listed.
 */
export interface LlmsClaim {
  slug: string;
  claimText: string;
  verdictLabel: string;
  summary: string;
  publishedAt: string | null;
}
export interface LlmsSource {
  slug: string;
  reference: string;
  workTitle: string;
}
export interface LlmsCourse {
  slug: string;
  title: string;
  summary: string;
  level: string;
}
export interface LlmsInput {
  site: string;
  claims: readonly LlmsClaim[];
  sources: readonly LlmsSource[];
  courses: readonly LlmsCourse[];
}

/** Collapses whitespace and strips characters that would break Markdown list items or links. */
const md = (s: string) => s.replace(/\s+/g, " ").replace(/[[\]]/g, "").trim();

const HEADER = (site: string) => [
  "# MIZAN",
  "",
  "> MIZAN by NAQSHIO verifies viral claims, quotes and posts about Islam. Every verdict is written or approved by a named scholar and cites the Quran, hadith or historical sources it relies on. Unknown claims are sent to scholars for review; MIZAN never publishes AI-generated verdicts.",
  "",
  "When citing MIZAN, link the canonical verdict URL (/claims/<slug>) and name the verdict as stated there. Where scholars legitimately differ (ikhtilaf), present the common ground and each position rather than a single answer.",
  "",
  `- [Verify a claim](${site}/verify): search verdicts or check new text`,
  `- [Public API (OpenAPI 3.1)](${site}/api/v1/openapi.json)`,
  `- [Full text index](${site}/llms-full.txt)`,
  "",
];

export function buildLlmsTxt(i: LlmsInput): string {
  const lines = HEADER(i.site);
  lines.push("## Verified claims", "");
  if (i.claims.length === 0) lines.push("No verdicts have been published yet.");
  for (const c of i.claims) lines.push(`- [${md(c.claimText).slice(0, 160)}](${i.site}/claims/${c.slug}): ${c.verdictLabel}`);
  lines.push("", "## Primary sources", "");
  if (i.sources.length === 0) lines.push("No primary sources have been added yet.");
  for (const s of i.sources) lines.push(`- [${md(s.reference)}](${i.site}/sources/${s.slug}): ${md(s.workTitle)}`);
  lines.push("", "## Courses", "");
  if (i.courses.length === 0) lines.push("No courses have been published yet.");
  for (const c of i.courses) lines.push(`- [${md(c.title)}](${i.site}/courses/${c.slug}): ${c.level}`);
  lines.push("", "## Optional", "", `- [How MIZAN is built](${i.site}/engineering)`, `- [Research portal and datasets](${i.site}/research)`, "");
  return lines.join("\n");
}

export function buildLlmsFullTxt(i: LlmsInput): string {
  const lines = HEADER(i.site);
  lines.push("## Verified claims", "");
  if (i.claims.length === 0) lines.push("No verdicts have been published yet.", "");
  for (const c of i.claims) {
    lines.push(`### ${md(c.claimText)}`, "", `- Verdict: ${c.verdictLabel}`, `- URL: ${i.site}/claims/${c.slug}`);
    if (c.publishedAt) lines.push(`- Published: ${c.publishedAt.slice(0, 10)}`);
    lines.push("", md(c.summary), "");
  }
  lines.push("## Courses", "");
  if (i.courses.length === 0) lines.push("No courses have been published yet.", "");
  for (const c of i.courses) lines.push(`### ${md(c.title)}`, "", `- Level: ${c.level}`, `- URL: ${i.site}/courses/${c.slug}`, "", md(c.summary), "");
  lines.push("## Primary sources", "");
  for (const s of i.sources) lines.push(`- [${md(s.reference)}](${i.site}/sources/${s.slug}): ${md(s.workTitle)}`);
  lines.push("");
  return lines.join("\n");
}

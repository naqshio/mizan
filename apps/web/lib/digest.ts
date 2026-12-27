import "server-only";
import { z } from "zod";
import { ClaimClass, Verdict, type AnalyticsOverview } from "@mizan/shared";
import { loadOverview } from "@/lib/analytics/overview";
import { claimUrls } from "@/lib/claims/repo";
import { createAnonSupabase } from "@/lib/supabase/server";

const Row = z.object({
  slug: z.string(),
  claim_text: z.string(),
  verdict: Verdict,
  claim_class: ClaimClass,
  verdict_summary: z.record(z.string(), z.string()),
  published_at: z.string(),
  citations: z.array(z.object({ position: z.number(), source: z.object({ reference: z.string() }).nullable() })),
});

export interface DigestItem {
  slug: string;
  claimText: string;
  verdict: z.infer<typeof Verdict>;
  claimClass: z.infer<typeof ClaimClass>;
  summary: string;
  reference: string | null;
  url: string;
  publishedAt: string;
}

export interface Digest {
  from: string;
  to: string;
  items: DigestItem[];
  overview: AnalyticsOverview;
  live: boolean;
}

/** F14: the last 7 days of published verdicts plus weekly activity counts. */
export async function loadDigest(now = new Date()): Promise<Digest> {
  const to = now;
  const from = new Date(now.getTime() - 7 * 86_400_000);
  const supabase = createAnonSupabase();
  const overview = await loadOverview(7);
  if (!supabase) return { from: from.toISOString(), to: to.toISOString(), items: [], overview: overview.data, live: false };

  const { data } = await supabase
    .from("verified_claims")
    .select("slug, claim_text, verdict, claim_class, verdict_summary, published_at, citations:claim_citations(position, source:primary_sources(reference))")
    .eq("status", "published")
    .gte("published_at", from.toISOString())
    .order("published_at", { ascending: false })
    .limit(50);
  const items = z
    .array(Row)
    .catch([])
    .parse(data)
    .map((r) => ({
      slug: r.slug,
      claimText: r.claim_text,
      verdict: r.verdict,
      claimClass: r.claim_class,
      summary: r.verdict_summary.en ?? "",
      reference: [...r.citations].sort((a, b) => a.position - b.position)[0]?.source?.reference ?? null,
      url: claimUrls(r.slug).pageUrl,
      publishedAt: r.published_at,
    }));
  return { from: from.toISOString(), to: to.toISOString(), items, overview: overview.data, live: overview.live };
}

export function digestText(d: Digest): string {
  const range = `${d.from.slice(0, 10)} to ${d.to.slice(0, 10)}`;
  const header = [
    "MIZAN Weekly Digest",
    range,
    "",
    `Verdicts published this week: ${d.items.length}`,
    `Posts scanned: ${d.overview.scanned} · Auto-replies: ${d.overview.replied} · Alerts resolved by scholars: ${d.overview.resolved_alerts}`,
    "",
  ];
  if (d.items.length === 0) return [...header, "No new verdicts were published this week.", ""].join("\n");
  const body = d.items.flatMap((i, n) => [`${n + 1}. ${i.claimText}`, `   ${i.summary}`, ...(i.reference ? [`   Source: ${i.reference}`] : []), `   ${i.url}`, ""]);
  return [...header, ...body, "Engineered by NAQSHIO"].join("\n");
}

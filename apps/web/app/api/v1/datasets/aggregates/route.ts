import type { NextRequest } from "next/server";
import { z } from "zod";
import { problemResponse } from "@/lib/api/problem";
import { loadSeries, rangeForDays } from "@/lib/analytics/series";
import { ipRateLimit } from "@/lib/rate-limit";
import { toCsv } from "@/lib/research/citations";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const Query = z.object({
  format: z.enum(["csv", "json"]).default("csv"),
  days: z.coerce.number().int().min(1).max(365).default(30),
});
const limiter = ipRateLimit({ bucket: "dataset", limit: 20, windowSeconds: 3600 });

/** F13 aggregate dataset export: daily counts per narrative category. No posts, URLs or authors. */
export async function GET(req: NextRequest): Promise<Response> {
  const q = Query.safeParse(Object.fromEntries(req.nextUrl.searchParams));
  if (!q.success) return problemResponse("validation", "Invalid dataset request");
  const limit = await limiter(req);
  if (!limit.ok) return problemResponse("rate-limited", undefined, {}, { "retry-after": String(limit.retryAfterSeconds) });
  const supabase = createAnonSupabase();
  if (!supabase) return problemResponse("not-configured");

  const range = rangeForDays(q.data.days);
  try {
    const [mis, pulse] = await Promise.all([loadSeries(supabase, "misinformation", range, "day"), loadSeries(supabase, "islamophobia", range, "day")]);
    const rows = [
      ...mis.map((r) => ({ day: r.bucket.slice(0, 10), kind: "misinformation", category: r.category_slug, detected: r.detected, auto_replied: r.replied, matched_verified: r.verified })),
      ...pulse.map((r) => ({ day: r.bucket.slice(0, 10), kind: "islamophobia", category: r.category_slug, detected: r.detected, auto_replied: r.replied, matched_verified: r.verified })),
    ];
    const meta = {
      source: "MIZAN by NAQSHIO",
      generated_at: new Date().toISOString(),
      range: { from: range.from.toISOString(), to: range.to.toISOString() },
      note: "Aggregates only. Categories with fewer than 5 events per day are merged into 'other'.",
    };
    const filename = `mizan-aggregates-${q.data.days}d.${q.data.format}`;
    const headers = { "content-disposition": `attachment; filename="${filename}"`, "access-control-allow-origin": "*", "cache-control": "public, s-maxage=900" };
    if (q.data.format === "json") return Response.json({ meta, rows }, { headers });
    return new Response(rows.length ? toCsv(rows) : "day,kind,category,detected,auto_replied,matched_verified", {
      headers: { ...headers, "content-type": "text/csv; charset=utf-8" },
    });
  } catch {
    return problemResponse("upstream", "Analytics are temporarily unavailable");
  }
}

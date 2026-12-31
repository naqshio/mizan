import "server-only";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";
import { RecentRow, Summary } from "./intelligence";

export type IntelligenceResult =
  | { status: "ok"; summary: Summary; recent: RecentRow[] }
  | { status: "not-configured" }
  | { status: "error"; message: string };

const RECENT_LIMIT = 30;

/** Reads the aggregates and the latest classifications with the reviewer's own session, so row-level security applies. */
export async function loadIntelligence(days: number, reviewerId: string): Promise<IntelligenceResult> {
  const supabase = await createServerSupabase();
  if (!supabase) return { status: "not-configured" };

  const [summary, recent] = await Promise.all([
    supabase.rpc("scanner_intelligence_summary", { p_days: days }),
    supabase
      .from("classification_results")
      .select(
        "id, stance, safety_category, decision, decision_reason, created_at, item:scanned_events(excerpt, url, platform), claim:verified_claims(slug), feedback:review_feedback(verdict)",
      )
      .eq("feedback.reviewer_id", reviewerId)
      .order("created_at", { ascending: false })
      .limit(RECENT_LIMIT),
  ]);
  if (summary.error) return { status: "error", message: summary.error.message };
  if (recent.error) return { status: "error", message: recent.error.message };

  const parsedSummary = Summary.safeParse(summary.data);
  const parsedRecent = z.array(RecentRow).safeParse(recent.data);
  if (!parsedSummary.success || !parsedRecent.success) return { status: "error", message: "Unexpected scanner data shape" };
  return { status: "ok", summary: parsedSummary.data, recent: parsedRecent.data };
}

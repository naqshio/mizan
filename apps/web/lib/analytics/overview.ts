import "server-only";
import { AnalyticsOverview, EMPTY_OVERVIEW } from "@mizan/shared";
import { createAnonSupabase } from "@/lib/supabase/server";

export interface OverviewResult {
  data: AnalyticsOverview;
  /** False when the database is not configured or unreachable; the zeros are then not live. */
  live: boolean;
}

export async function loadOverview(days = 30): Promise<OverviewResult> {
  const supabase = createAnonSupabase();
  if (!supabase) return { data: EMPTY_OVERVIEW, live: false };
  const to = new Date();
  const from = new Date(to.getTime() - days * 86_400_000);
  const { data, error } = await supabase.rpc("analytics_overview", { p_from: from.toISOString(), p_to: to.toISOString() });
  if (error) return { data: EMPTY_OVERVIEW, live: false };
  const parsed = AnalyticsOverview.safeParse(data);
  return parsed.success ? { data: parsed.data, live: true } : { data: EMPTY_OVERVIEW, live: false };
}

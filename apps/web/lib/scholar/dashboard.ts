import "server-only";
import { ScholarDashboard, type DashboardWindow } from "@mizan/shared";
import { createServerSupabase } from "@/lib/supabase/server";

export type DashboardResult =
  | { status: "ok"; data: ScholarDashboard }
  | { status: "not-configured" }
  | { status: "error"; message: string };

export async function loadDashboard(window: DashboardWindow): Promise<DashboardResult> {
  const supabase = await createServerSupabase();
  if (!supabase) return { status: "not-configured" };
  const { data, error } = await supabase.rpc("scholar_dashboard", { p_window: window });
  if (error) return { status: "error", message: error.message };
  const parsed = ScholarDashboard.safeParse(data);
  return parsed.success ? { status: "ok", data: parsed.data } : { status: "error", message: "Unexpected dashboard data" };
}

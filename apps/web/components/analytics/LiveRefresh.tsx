"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getBrowserSupabase } from "@/lib/supabase/browser";

/**
 * Re-renders the analytics when the scanner finishes a run (Realtime on worker_runs), with a
 * 60-second polling fallback (R3.4). worker_runs rows are not public, so the realtime event only
 * arrives for scholars; everyone else relies on polling.
 */
export function LiveRefresh({ intervalMs = 60_000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, intervalMs);
    const supabase = getBrowserSupabase();
    const channel = supabase
      ?.channel("analytics-runs")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "worker_runs" }, () => router.refresh())
      .subscribe();
    return () => {
      clearInterval(timer);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [router, intervalMs]);
  return null;
}

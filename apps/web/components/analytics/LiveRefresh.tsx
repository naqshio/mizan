"use client";

import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Re-renders the analytics when the scanner finishes a run (Realtime on worker_runs), with a
 * 60-second polling fallback (R3.4). worker_runs rows are not public, so the realtime event only
 * arrives for scholars; everyone else relies on polling.
 *
 * The Supabase client is imported lazily after mount so it stays out of the home page's
 * initial JavaScript (NFR-5 bundle budget).
 */
export function LiveRefresh({ intervalMs = 60_000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    let supabase: SupabaseClient | null = null;
    let channel: RealtimeChannel | null = null;
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, intervalMs);

    void import("@/lib/supabase/browser").then(({ getBrowserSupabase }) => {
      if (cancelled) return;
      supabase = getBrowserSupabase();
      channel =
        supabase
          ?.channel("analytics-runs")
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "worker_runs" }, () => router.refresh())
          .subscribe() ?? null;
    });

    return () => {
      cancelled = true;
      clearInterval(timer);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [router, intervalMs]);
  return null;
}

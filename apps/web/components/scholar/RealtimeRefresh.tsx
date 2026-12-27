"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getBrowserSupabase } from "@/lib/supabase/browser";

/** Refreshes the current server-rendered page when rows in `table` change (Supabase Realtime). */
export function RealtimeRefresh({ table, channel }: { table: string; channel: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = supabase
      .channel(channel)
      .on("postgres_changes", { event: "*", schema: "public", table }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => router.refresh(), 500);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(sub);
    };
  }, [router, table, channel]);
  return null;
}

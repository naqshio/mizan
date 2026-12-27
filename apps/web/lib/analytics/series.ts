import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { PlatformRow, RegionRow, SeriesRow, SpikeRow, type NarrativeKind } from "@mizan/shared";

export interface Range {
  from: Date;
  to: Date;
}

export function rangeForDays(days: number, now = new Date()): Range {
  return { from: new Date(now.getTime() - days * 86_400_000), to: now };
}

export async function loadSeries(s: SupabaseClient, kind: NarrativeKind, r: Range, bucket: "hour" | "day" | "week") {
  const { data, error } = await s.rpc("analytics_series", { p_kind: kind, p_from: r.from.toISOString(), p_to: r.to.toISOString(), p_bucket: bucket });
  if (error) throw new Error(error.message);
  return z.array(SeriesRow).parse(data);
}

export async function loadPlatforms(s: SupabaseClient, kind: NarrativeKind, r: Range) {
  const { data, error } = await s.rpc("analytics_platforms", { p_kind: kind, p_from: r.from.toISOString(), p_to: r.to.toISOString() });
  if (error) throw new Error(error.message);
  return z.array(PlatformRow).parse(data);
}

export async function loadRegions(s: SupabaseClient, r: Range) {
  const { data, error } = await s.rpc("analytics_regions", { p_from: r.from.toISOString(), p_to: r.to.toISOString() });
  if (error) throw new Error(error.message);
  return z.array(RegionRow).parse(data);
}

export async function loadSpikes(s: SupabaseClient, kind: NarrativeKind) {
  const { data, error } = await s.rpc("analytics_spikes", { p_kind: kind });
  if (error) throw new Error(error.message);
  return z.array(SpikeRow).parse(data);
}

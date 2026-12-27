import { z } from "zod";
import { ContentKind, DashboardWindow, Platform } from "./primitives";

const Count = z.coerce.number().int().nonnegative();

export const AnalyticsOverview = z.object({
  scanned: Count,
  replied: Count,
  resolved_alerts: Count,
  pending_alerts: Count,
  published_claims: Count,
  citations: Count,
  scholars: Count,
});
export type AnalyticsOverview = z.infer<typeof AnalyticsOverview>;

export const SeriesRow = z.object({
  bucket: z.string(),
  category_slug: z.string(),
  detected: Count,
  replied: Count,
  verified: Count,
});
export type SeriesRow = z.infer<typeof SeriesRow>;

export const PlatformRow = z.object({ platform: Platform, detected: Count, replied: Count, verified: Count });
export type PlatformRow = z.infer<typeof PlatformRow>;

export const RegionRow = z.object({ region_code: z.string().length(2), detected: Count });
export type RegionRow = z.infer<typeof RegionRow>;

export const SpikeRow = z.object({
  category_slug: z.string(),
  last_24h: Count,
  baseline_daily: z.coerce.number().nonnegative(),
  ratio: z.coerce.number().nonnegative().nullable(),
});
export type SpikeRow = z.infer<typeof SpikeRow>;

export const ScholarDashboard = z.object({
  window: DashboardWindow,
  scanned_total: Count,
  scanned_by_kind: z.record(ContentKind, Count),
  scanned_by_platform: z.record(Platform, Count),
  auto_replies: Count,
  pending_alerts: Count,
  my_published: Count,
  my_resolved: Count,
  my_downstream_replies: Count,
  awaiting_my_approval: Count,
});
export type ScholarDashboard = z.infer<typeof ScholarDashboard>;

export const EngineeringTelemetry = z.object({
  runs_30d: Count,
  success_30d: Count,
  partial_30d: Count,
  failed_30d: Count,
  last_run: z
    .object({
      started_at: z.string(),
      finished_at: z.string().nullable(),
      status: z.enum(["running", "success", "partial", "failed"]),
      dry_run: z.boolean(),
      stats: z.record(z.string(), z.unknown()),
      error_count: Count,
    })
    .nullable(),
});
export type EngineeringTelemetry = z.infer<typeof EngineeringTelemetry>;

/** Empty values used when the database is not configured or has no rows (honest zeros). */
export const EMPTY_OVERVIEW: AnalyticsOverview = {
  scanned: 0,
  replied: 0,
  resolved_alerts: 0,
  pending_alerts: 0,
  published_claims: 0,
  citations: 0,
  scholars: 0,
};

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { Platform } from "@mizan/shared";

export const AlertRow = z.object({
  id: z.string().uuid(),
  fingerprint: z.string(),
  sample_text: z.string(),
  sample_url: z.string().nullable(),
  platform: Platform.nullable(),
  origin: z.enum(["scanner", "verifier", "report"]),
  occurrence_count: z.number(),
  best_score: z.number().nullable(),
  status: z.enum(["pending", "claimed", "resolved", "dismissed"]),
  claimed_by: z.string().uuid().nullable(),
  claimed_until: z.string().nullable(),
  created_at: z.string(),
  last_seen_at: z.string(),
  best_candidate: z.object({ slug: z.string(), claim_text: z.string() }).nullable(),
  category: z.object({ slug: z.string(), label: z.record(z.string(), z.string()) }).nullable(),
});
export type AlertRow = z.infer<typeof AlertRow>;

const SELECT =
  "id, fingerprint, sample_text, sample_url, platform, origin, occurrence_count, best_score, status, claimed_by, claimed_until, created_at, last_seen_at, best_candidate:verified_claims!scholar_alerts_best_candidate_id_fkey(slug, claim_text), category:narrative_categories(slug, label)";

export async function listOpenAlerts(supabase: SupabaseClient, limit = 50): Promise<AlertRow[]> {
  const { data, error } = await supabase
    .from("scholar_alerts")
    .select(SELECT)
    .in("status", ["pending", "claimed"])
    .order("occurrence_count", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`alert queue failed: ${error.message}`);
  return z.array(AlertRow).parse(data);
}

export async function getAlert(supabase: SupabaseClient, id: string): Promise<AlertRow | null> {
  const { data } = await supabase.from("scholar_alerts").select(SELECT).eq("id", id).maybeSingle();
  const parsed = AlertRow.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/** Lock state from the viewer's perspective (R7.5). */
export function lockState(alert: Pick<AlertRow, "status" | "claimed_by" | "claimed_until">, viewerId: string, now = Date.now()) {
  if (alert.status !== "claimed" || !alert.claimed_until) return "open" as const;
  if (Date.parse(alert.claimed_until) <= now) return "open" as const;
  return alert.claimed_by === viewerId ? ("mine" as const) : ("locked" as const);
}

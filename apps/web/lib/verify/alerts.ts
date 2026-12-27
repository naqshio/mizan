import "server-only";
import type { NextRequest } from "next/server";
import { z } from "zod";
import type { Candidate } from "@mizan/shared";
import { ipRateLimit } from "@/lib/rate-limit";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { isAlertEligible } from "./eligibility";

// A visitor can raise at most 10 new review requests per hour.
const alertLimiter = ipRateLimit({ bucket: "verifier-alert", limit: 10, windowSeconds: 3600 });

export interface QueueAlertInput {
  text: string;
  fingerprint: string;
  sourceUrl: string | null;
  best: Candidate | null;
}

/**
 * Queues an unmatched claim for scholar review (R2.3). Duplicates collapse into the open alert for
 * the same fingerprint (occurrence_count++). Returns true when the claim is in the queue.
 */
export async function queueVerifierAlert(req: NextRequest, input: QueueAlertInput): Promise<boolean> {
  if (!isAlertEligible(input.text)) return false;
  const admin = createAdminSupabase();
  if (!admin) return false;
  const decision = await alertLimiter(req);
  if (!decision.ok) return false;

  const { data, error } = await admin.rpc("upsert_scholar_alert", {
    p_fingerprint: input.fingerprint,
    p_sample: input.text,
    p_sample_url: input.sourceUrl,
    p_platform: null,
    p_origin: "verifier",
    p_event: null,
    p_category: null,
    p_best: input.best?.claimId ?? null,
    p_score: input.best?.similarity ?? null,
  });
  if (error) {
    console.warn("[verify] alert not queued", error.message);
    return false;
  }
  return z.string().uuid().safeParse(data).success;
}

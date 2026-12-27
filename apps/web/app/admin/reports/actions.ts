"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fingerprint } from "@mizan/shared";
import type { FormState } from "@/components/ui/form";
import { getSessionUser, hasRole } from "@/lib/auth";
import { failure, formString, success } from "@/lib/forms";
import { createAdminSupabase } from "@/lib/supabase/admin";

const Input = z.object({ id: z.string().uuid(), op: z.enum(["triaged", "rejected", "send_to_scholars"]) });

export async function triageReportAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user || !hasRole(user, "super_admin") || user.mustChangePassword) return failure("Not authorized.");
  const parsed = Input.safeParse({ id: formString(form, "id"), op: formString(form, "op") });
  if (!parsed.success) return failure("Invalid request.");
  const admin = createAdminSupabase();
  if (!admin) return failure("Unavailable: the service role key is not configured.");

  const { data } = await admin.from("community_reports").select("description, url").eq("id", parsed.data.id).maybeSingle();
  const report = z.object({ description: z.string(), url: z.string().nullable() }).safeParse(data);
  if (!report.success) return failure("Report not found.");

  if (parsed.data.op === "send_to_scholars") {
    const { error } = await admin.rpc("upsert_scholar_alert", {
      p_fingerprint: await fingerprint(report.data.description),
      p_sample: report.data.description,
      p_sample_url: report.data.url?.startsWith("https://") ? report.data.url : null,
      p_platform: null,
      p_origin: "report",
      p_event: null,
      p_category: null,
      p_best: null,
      p_score: null,
    });
    if (error) return failure("The alert could not be created.");
  }
  const status = parsed.data.op === "send_to_scholars" ? "actioned" : parsed.data.op;
  const { error } = await admin
    .from("community_reports")
    .update({ status, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq("id", parsed.data.id);
  if (error) return failure("The report could not be updated.");
  revalidatePath("/admin/reports");
  return success(parsed.data.op === "send_to_scholars" ? "Sent to the scholar alert queue." : `Marked ${status}.`);
}

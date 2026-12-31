"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/ui/form";
import { getSessionUser, hasRole } from "@/lib/auth";
import { failure, formString, success } from "@/lib/forms";
import { FeedbackVerdictSchema } from "@/lib/scanner/intelligence";
import { createServerSupabase } from "@/lib/supabase/server";

const Input = z.object({ id: z.string().uuid(), verdict: FeedbackVerdictSchema });

/**
 * Saves the signed-in reviewer's verdict on one classification (one verdict per reviewer; sending
 * another replaces it). It writes with the reviewer's own session, so row-level security decides:
 * only scholars and super admins, and only as themselves.
 */
export async function submitFeedbackAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user || !hasRole(user, "scholar") || user.mustChangePassword) return failure("Not authorized.");
  const parsed = Input.safeParse({ id: formString(form, "id"), verdict: formString(form, "verdict") });
  if (!parsed.success) return failure("Invalid request.");
  const supabase = await createServerSupabase();
  if (!supabase) return failure("Unavailable: the database is not configured.");

  const { error } = await supabase
    .from("review_feedback")
    .upsert({ classification_id: parsed.data.id, reviewer_id: user.id, verdict: parsed.data.verdict }, { onConflict: "classification_id,reviewer_id" });
  if (error) return failure("The feedback could not be saved.");
  revalidatePath("/admin/scanner-intelligence");
  revalidatePath("/scholar/scanner-intelligence");
  return success("Saved.");
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/ui/form";
import { getSessionUser, hasRole } from "@/lib/auth";
import { failure, formString, success } from "@/lib/forms";
import { announcePages } from "@/lib/seo/indexnow";
import { createServerSupabase } from "@/lib/supabase/server";

const ReviewInput = z.object({
  claimId: z.string().uuid(),
  lang: z.enum(["ur", "ar", "fr", "id", "tr"]),
  summary: z.string().trim().min(1).max(8000),
});

/** A scholar edits and approves a machine translation; the public label then disappears (R2.29). */
export async function reviewTranslationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user || !hasRole(user, "scholar") || user.mustChangePassword) return failure("Not authorized.");
  const parsed = ReviewInput.safeParse({ claimId: formString(form, "claimId"), lang: formString(form, "lang"), summary: formString(form, "summary") });
  if (!parsed.success) return failure("The translation text is required.");
  const supabase = await createServerSupabase();
  if (!supabase) return failure("Unavailable: the database is not configured.");
  const { data: updated, error } = await supabase
    .from("claim_translations")
    .update({ summary: parsed.data.summary, machine_translated: false, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq("claim_id", parsed.data.claimId)
    .eq("lang", parsed.data.lang)
    .select("claim:verified_claims(slug)")
    .maybeSingle();
  if (error) return failure("The review could not be saved.");
  const claim = z.object({ claim: z.object({ slug: z.string() }) }).safeParse(updated);
  // A reviewed translation changes what the claim page shows in that language.
  if (claim.success) announcePages([`/claims/${claim.data.claim.slug}`]);
  revalidatePath("/scholar/translations");
  return success("Translation reviewed and published without the machine-translation label.");
}

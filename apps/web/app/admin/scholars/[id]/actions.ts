"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/ui/form";
import { getSessionUser, hasRole } from "@/lib/auth";
import { failure, formString, success } from "@/lib/forms";
import { generateTemporaryPassword } from "@/lib/password";
import { createAdminSupabase } from "@/lib/supabase/admin";

const LifecycleInput = z.object({
  id: z.string().uuid(),
  op: z.enum(["deactivate", "reactivate", "reset_password"]),
});

// Supabase bans are durations; 100 years is effectively permanent until reactivated.
const BAN_FOREVER = "876000h";

export async function scholarLifecycleAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await getSessionUser();
  if (!actor || !hasRole(actor, "super_admin") || actor.mustChangePassword) return failure("Not authorized.");

  const parsed = LifecycleInput.safeParse({ id: formString(form, "id"), op: formString(form, "op") });
  if (!parsed.success) return failure("Invalid request.");
  const { id, op } = parsed.data;
  if (id === actor.id) return failure("You cannot change your own account here.");

  const admin = createAdminSupabase();
  if (!admin) return failure("Unavailable: the service role key is not configured.");

  const { data: target, error: targetError } = await admin.from("profiles").select("role").eq("id", id).maybeSingle();
  const role = z.object({ role: z.string() }).safeParse(target);
  if (targetError || !role.success) return failure("Scholar not found.");
  if (role.data.role !== "scholar") return failure("Only scholar accounts can be managed here.");

  let message: string;
  if (op === "deactivate" || op === "reactivate") {
    const active = op === "reactivate";
    const { error: banError } = await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : BAN_FOREVER });
    if (banError) return failure("The sign-in status could not be changed.");
    const { error } = await admin.from("profiles").update({ is_active: active }).eq("id", id);
    if (error) return failure("The profile could not be updated.");
    message = active
      ? "Account reactivated. The scholar can sign in again."
      : "Account deactivated. Existing sessions can no longer refresh and new sign-ins are blocked.";
  } else {
    const password = generateTemporaryPassword();
    const { error: pwError } = await admin.auth.admin.updateUserById(id, { password });
    if (pwError) return failure("The password could not be reset.");
    const { error } = await admin.from("profiles").update({ must_change_password: true }).eq("id", id);
    if (error) return failure("Password reset, but the change-on-login flag could not be set.");
    message = `New temporary password (shown once): ${password}`;
  }

  await admin.from("audit_log").insert({ actor_id: actor.id, action: `scholar_${op}`, entity: "profiles", entity_id: id });
  revalidatePath("/admin");
  revalidatePath(`/admin/scholars/${id}`);
  return success(message);
}

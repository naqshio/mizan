"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { School } from "@mizan/shared";
import { buildInviteText, type InviteState } from "@/lib/admin/invite";
import { deliverWelcomeEmail, loginUrl } from "@/lib/admin/welcome";
import { getSessionUser, hasRole } from "@/lib/auth";
import { formString } from "@/lib/forms";
import { SCHOOL_LABELS } from "@/lib/labels";
import { generateTemporaryPassword } from "@/lib/password";
import { createAdminSupabase } from "@/lib/supabase/admin";

const Target = z.object({
  title: z.string(),
  specialization: z.string(),
  school: School,
  profile: z.object({ full_name: z.string(), email: z.string(), is_active: z.boolean(), role: z.string() }),
});

const fail = (message: string): InviteState => ({ ok: false, message, invite: null });

/**
 * Send / resend the welcome email. Temporary passwords are never stored, so each invite sets a new
 * one (invalidating the previous one) and forces a change at first sign-in. Without Resend, or if
 * sending fails, the credentials are returned once for the admin to copy into a private message.
 */
export async function sendWelcomeAction(_prev: InviteState, form: FormData): Promise<InviteState> {
  const actor = await getSessionUser();
  if (!actor || !hasRole(actor, "super_admin") || actor.mustChangePassword) return fail("Not authorized.");
  const id = z.string().uuid().safeParse(formString(form, "id"));
  if (!id.success) return fail("Invalid scholar.");
  const admin = createAdminSupabase();
  if (!admin) return fail("Unavailable: the service role key is not configured.");

  const { data } = await admin
    .from("scholars")
    .select("title, specialization, school, profile:profiles!scholars_id_fkey(full_name, email, is_active, role)")
    .eq("id", id.data)
    .maybeSingle();
  const target = Target.safeParse(data);
  if (!target.success || target.data.profile.role !== "scholar") return fail("Scholar not found.");
  if (!target.data.profile.is_active) return fail("Reactivate this account before sending an invite.");

  const password = generateTemporaryPassword();
  const { error: pwError } = await admin.auth.admin.updateUserById(id.data, { password });
  if (pwError) return fail("A new temporary password could not be set.");
  const { error: flagError } = await admin.from("profiles").update({ must_change_password: true }).eq("id", id.data);
  if (flagError) return fail("Password set, but the change-on-login flag could not be saved. Try again.");
  await admin.from("audit_log").insert({ actor_id: actor.id, action: "scholar_invite_reset", entity: "profiles", entity_id: id.data });
  revalidatePath("/admin");

  const { profile, title, specialization, school } = target.data;
  const delivery = await deliverWelcomeEmail(admin, actor.id, id.data, {
    fullName: profile.full_name,
    title,
    specialization,
    schoolLabel: SCHOOL_LABELS[school],
    email: profile.email,
    temporaryPassword: password,
  });
  if (delivery.status === "sent") {
    return { ok: true, message: `Welcome email sent to ${profile.email} with a new temporary password.`, invite: null };
  }
  const invite = buildInviteText({ name: `${title} ${profile.full_name}`, email: profile.email, temporaryPassword: password, loginUrl: loginUrl() });
  return {
    ok: delivery.status === "not-configured",
    message:
      delivery.status === "failed"
        ? `The email could not be sent (${delivery.error}). A new temporary password was set; copy the invite below and share it privately.`
        : "A new temporary password was set. Copy the invite below and share it privately. It is shown only once.",
    invite,
  };
}

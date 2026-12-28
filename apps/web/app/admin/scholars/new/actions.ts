"use server";

import { revalidatePath } from "next/cache";
import { ProvisionScholarInput } from "@mizan/shared";
import type { FormState } from "@/components/ui/form";
import { provisionScholar, supabaseProvisioningGateway } from "@/lib/admin/provision";
import { deliverWelcomeEmail } from "@/lib/admin/welcome";
import { SCHOOL_LABELS } from "@/lib/labels";
import { getSessionUser, hasRole } from "@/lib/auth";
import { failure, fieldErrorsFrom, formString, success } from "@/lib/forms";
import { createAdminSupabase } from "@/lib/supabase/admin";

export async function provisionScholarAction(_prev: FormState, form: FormData): Promise<FormState> {
  const actor = await getSessionUser();
  if (!actor || !hasRole(actor, "super_admin") || actor.mustChangePassword) return failure("Not authorized.");

  const parsed = ProvisionScholarInput.safeParse({
    fullName: formString(form, "fullName"),
    title: formString(form, "title"),
    specialization: formString(form, "specialization"),
    school: formString(form, "school"),
    institution: formString(form, "institution"),
    email: formString(form, "email"),
    temporaryPassword: formString(form, "temporaryPassword"),
  });
  if (!parsed.success) return failure("Check the highlighted fields.", fieldErrorsFrom(parsed.error));

  const admin = createAdminSupabase();
  if (!admin) return failure("Provisioning is unavailable: the service role key is not configured.");

  const result = await provisionScholar(supabaseProvisioningGateway(admin), parsed.data, actor.id);
  if (!result.ok) return failure(result.error);

  revalidatePath("/admin");
  const delivery = await deliverWelcomeEmail(admin, actor.id, result.userId, {
    fullName: parsed.data.fullName,
    title: parsed.data.title,
    specialization: parsed.data.specialization,
    schoolLabel: SCHOOL_LABELS[parsed.data.school],
    email: parsed.data.email,
    temporaryPassword: parsed.data.temporaryPassword,
  });
  if (delivery.status === "sent") {
    return success(`Account created and the welcome email with sign-in details was sent to ${parsed.data.email}.`);
  }
  if (delivery.status === "failed") {
    return success(
      `Account created, but the welcome email failed (${delivery.error}). Share the temporary password privately, or use "Copy credentials invite" in the scholar list.`,
    );
  }
  return success(
    `Account created for ${parsed.data.email}. Email is not configured, so share the temporary password through a private channel; it must be changed at first sign-in.`,
  );
}

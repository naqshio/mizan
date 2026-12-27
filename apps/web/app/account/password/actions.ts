"use server";

import { redirect } from "next/navigation";
import { PasswordChangeInput } from "@mizan/shared";
import type { FormState } from "@/components/ui/form";
import { getSessionUser } from "@/lib/auth";
import { failure, fieldErrorsFrom, formString } from "@/lib/forms";
import { createServerSupabase } from "@/lib/supabase/server";

export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = PasswordChangeInput.safeParse({
    password: formString(form, "password"),
    confirm: formString(form, "confirm"),
  });
  if (!parsed.success) return failure("Check the highlighted fields.", fieldErrorsFrom(parsed.error));

  const supabase = await createServerSupabase();
  const user = await getSessionUser();
  if (!supabase || !user) return failure("Your session has expired. Sign in again.");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return failure("The password could not be updated. Choose a different password.");

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", user.id);
  if (profileError) return failure("Password updated, but your profile could not be refreshed. Try again.");

  redirect(user.role === "super_admin" ? "/admin" : "/scholar/dashboard");
}

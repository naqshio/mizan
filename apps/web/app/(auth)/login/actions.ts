"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/ui/form";
import { safeNextPath } from "@/lib/access";
import { AppRole } from "@/lib/auth";
import { failure, fieldErrorsFrom, formString } from "@/lib/forms";
import { createServerSupabase } from "@/lib/supabase/server";

const SignInInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password").max(128),
  next: z.string().optional(),
});

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = SignInInput.safeParse({
    email: formString(form, "email"),
    password: formString(form, "password"),
    next: formString(form, "next"),
  });
  if (!parsed.success) return failure("Check the highlighted fields.", fieldErrorsFrom(parsed.error));

  const supabase = await createServerSupabase();
  if (!supabase) return failure("Sign-in is not available: the database is not configured yet.");

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  // One generic message for every failure, so the form does not reveal which accounts exist.
  if (error || !data.user) return failure("Email or password is incorrect.");

  // Role decides the default landing page: Super Admin Console or Scholar Dashboard.
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  const role = AppRole.safeParse((profile as { role?: unknown } | null)?.role);

  redirect(safeNextPath(parsed.data.next, role.success ? role.data : null));
}

export async function signOut(): Promise<void> {
  const supabase = await createServerSupabase();
  if (supabase) await supabase.auth.signOut();
  redirect("/login");
}

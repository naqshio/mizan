import "server-only";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";

export const AppRole = z.enum(["super_admin", "scholar"]);
export type AppRole = z.infer<typeof AppRole>;

const ProfileRow = z.object({
  id: z.string().uuid(),
  role: AppRole,
  full_name: z.string(),
  email: z.string(),
  is_active: z.boolean(),
  must_change_password: z.boolean(),
});

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  isActive: boolean;
  mustChangePassword: boolean;
}

/** The signed-in user with their profile, or null (signed out, inactive or Supabase not configured). */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, role, full_name, email, is_active, must_change_password")
    .eq("id", auth.user.id)
    .maybeSingle();
  const parsed = ProfileRow.safeParse(data);
  if (!parsed.success || !parsed.data.is_active) return null;
  return {
    id: parsed.data.id,
    email: parsed.data.email,
    fullName: parsed.data.full_name,
    role: parsed.data.role,
    isActive: parsed.data.is_active,
    mustChangePassword: parsed.data.must_change_password,
  };
}

export function hasRole(user: Pick<SessionUser, "role"> | null, required: AppRole): boolean {
  if (!user) return false;
  if (required === "scholar") return user.role === "scholar" || user.role === "super_admin";
  return user.role === "super_admin";
}

/** Server Component / Server Action guard. Redirects instead of rendering protected content. */
export async function requireRole(required: AppRole): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/account/password");
  if (!hasRole(user, required)) redirect("/");
  return user;
}

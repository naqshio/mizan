import "server-only";
import { z } from "zod";
import { School } from "@mizan/shared";
import { createServerSupabase } from "@/lib/supabase/server";

const ScholarListRow = z.object({
  id: z.string().uuid(),
  title: z.string(),
  specialization: z.string(),
  school: School,
  institution: z.string(),
  public_slug: z.string(),
  created_at: z.string(),
  profile: z.object({ full_name: z.string(), email: z.string(), is_active: z.boolean() }).nullable(),
});
export type ScholarListRow = z.infer<typeof ScholarListRow>;

export type ListResult<T> = { status: "ok"; rows: T[] } | { status: "not-configured" } | { status: "error"; message: string };

export async function listScholars(): Promise<ListResult<ScholarListRow>> {
  const supabase = await createServerSupabase();
  if (!supabase) return { status: "not-configured" };
  const { data, error } = await supabase
    .from("scholars")
    .select(
      "id, title, specialization, school, institution, public_slug, created_at, profile:profiles!scholars_id_fkey(full_name, email, is_active)",
    )
    .order("created_at", { ascending: false });
  if (error) return { status: "error", message: error.message };
  const parsed = z.array(ScholarListRow).safeParse(data);
  return parsed.success ? { status: "ok", rows: parsed.data } : { status: "error", message: "Unexpected scholar data shape" };
}

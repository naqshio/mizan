import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

export async function listCategories(s: SupabaseClient): Promise<{ id: string; label: string }[]> {
  const { data } = await s.from("narrative_categories").select("id, slug, label").order("slug");
  return z
    .array(z.object({ id: z.string().uuid(), slug: z.string(), label: z.record(z.string(), z.string()) }))
    .catch([])
    .parse(data)
    .map((c) => ({ id: c.id, label: c.label.en ?? c.slug }));
}

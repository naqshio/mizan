"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sha256Hex } from "@mizan/shared";
import type { FormState } from "@/components/ui/form";
import { generateApiKey } from "@/lib/api-keys";
import { getSessionUser, hasRole } from "@/lib/auth";
import { failure, fieldErrorsFrom, formString, success } from "@/lib/forms";
import { createServerSupabase } from "@/lib/supabase/server";

const CreateInput = z.object({
  ownerLabel: z.string().trim().min(2).max(120),
  dailyLimit: z.coerce.number().int().min(10).max(100_000),
});

async function adminContext() {
  const user = await getSessionUser();
  if (!user || !hasRole(user, "super_admin") || user.mustChangePassword) return null;
  const supabase = await createServerSupabase();
  return supabase ? { user, supabase } : null;
}

export async function createApiKeyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await adminContext();
  if (!ctx) return failure("Not authorized.");
  const parsed = CreateInput.safeParse({ ownerLabel: formString(form, "ownerLabel"), dailyLimit: formString(form, "dailyLimit") });
  if (!parsed.success) return failure("Check the highlighted fields.", fieldErrorsFrom(parsed.error));

  const { prefix, key } = generateApiKey();
  const { error } = await ctx.supabase.from("api_keys").insert({
    owner_label: parsed.data.ownerLabel,
    key_prefix: prefix,
    key_hash: await sha256Hex(key),
    daily_limit: parsed.data.dailyLimit,
    created_by: ctx.user.id,
  });
  if (error) return failure("The key could not be created.");
  await ctx.supabase.from("audit_log").insert({ actor_id: ctx.user.id, action: "create_api_key", entity: "api_keys", entity_id: prefix });
  revalidatePath("/admin/api-keys");
  return success(`API key for ${parsed.data.ownerLabel} (shown once): ${key}`);
}

export async function revokeApiKeyAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await adminContext();
  if (!ctx) return failure("Not authorized.");
  const id = z.string().uuid().safeParse(formString(form, "id"));
  if (!id.success) return failure("Invalid key.");
  const { error } = await ctx.supabase.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id.data);
  if (error) return failure("The key could not be revoked.");
  await ctx.supabase.from("audit_log").insert({ actor_id: ctx.user.id, action: "revoke_api_key", entity: "api_keys", entity_id: id.data });
  revalidatePath("/admin/api-keys");
  return success("Key revoked.");
}

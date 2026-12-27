"use server";

import { revalidatePath } from "next/cache";
import { PrimarySourceInput, SourceInput } from "@mizan/shared";
import type { FormState } from "@/components/ui/form";
import { getSessionUser, hasRole } from "@/lib/auth";
import { failure, fieldErrorsFrom, formString, success } from "@/lib/forms";
import { createServerSupabase } from "@/lib/supabase/server";

async function scholarClient() {
  const user = await getSessionUser();
  if (!user || !hasRole(user, "scholar") || user.mustChangePassword) return null;
  const supabase = await createServerSupabase();
  return supabase ? { user, supabase } : null;
}

export async function createSourceAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await scholarClient();
  if (!ctx) return failure("Not authorized.");
  const parsed = SourceInput.safeParse({
    name: formString(form, "name"),
    url: formString(form, "url"),
    license: formString(form, "license"),
  });
  if (!parsed.success) return failure("Check the highlighted fields.", fieldErrorsFrom(parsed.error));
  const { error } = await ctx.supabase.from("sources").insert({
    name: parsed.data.name,
    url: parsed.data.url ?? null,
    license: parsed.data.license,
    created_by: ctx.user.id,
  });
  if (error) return failure(error.code === "23505" ? "A collection with this name already exists." : "Could not save the collection.");
  revalidatePath("/scholar/sources");
  return success(`Collection "${parsed.data.name}" added.`);
}

export async function createPrimarySourceAction(_prev: FormState, form: FormData): Promise<FormState> {
  const ctx = await scholarClient();
  if (!ctx) return failure("Not authorized.");
  const raw: Record<string, string | undefined> = {};
  for (const key of [
    "kind", "sourceId", "reference", "workTitle", "author", "language", "textOriginal", "translationLang",
    "translation", "grading", "grader", "chain", "matn", "asbabAlNuzul", "surah", "ayah", "eraYearCe",
  ]) {
    const value = formString(form, key);
    raw[key] = value === "" ? undefined : value;
  }
  const parsed = PrimarySourceInput.safeParse(raw);
  if (!parsed.success) return failure("Check the highlighted fields.", fieldErrorsFrom(parsed.error));
  const v = parsed.data;
  const { error } = await ctx.supabase.from("primary_sources").insert({
    kind: v.kind,
    source_id: v.sourceId,
    reference: v.reference,
    work_title: v.workTitle,
    author: v.author ?? null,
    language: v.language,
    text_original: v.textOriginal,
    text_translation: v.translation ? { [v.translationLang]: v.translation } : {},
    grading: v.grading ?? null,
    grader: v.grader ?? null,
    chain: v.chain ?? null,
    matn: v.matn ?? null,
    asbab_al_nuzul: v.asbabAlNuzul ?? null,
    surah: v.surah ?? null,
    ayah: v.ayah ?? null,
    era_year_ce: v.eraYearCe ?? null,
    created_by: ctx.user.id,
  });
  if (error) return failure(error.code === "23505" ? "This reference already exists for that work." : "Could not save the source.");
  revalidatePath("/scholar/sources");
  return success(`${v.reference} added to primary sources.`);
}

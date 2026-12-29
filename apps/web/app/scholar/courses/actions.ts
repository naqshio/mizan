"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Slug } from "@mizan/shared";
import type { FormState } from "@/components/ui/form";
import { getSessionUser, hasRole } from "@/lib/auth";
import { CourseLevel, Quiz, parseQuizText } from "@/lib/courses/schema";
import { failure, fieldErrorsFrom, formString, success } from "@/lib/forms";
import { announcePages } from "@/lib/seo/indexnow";
import { createServerSupabase } from "@/lib/supabase/server";

async function ctx() {
  const user = await getSessionUser();
  if (!user || !hasRole(user, "scholar") || user.mustChangePassword) return null;
  const supabase = await createServerSupabase();
  return supabase ? { user, supabase } : null;
}

const CourseInput = z.object({
  slug: Slug,
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(10).max(600),
  level: CourseLevel,
  estimatedMinutes: z.coerce.number().int().min(1).max(600).optional(),
  syllabus: z.string().max(4000).optional(),
});

export async function createCourseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const c = await ctx();
  if (!c) return failure("Not authorized.");
  const parsed = CourseInput.safeParse({
    slug: formString(form, "slug"),
    title: formString(form, "title"),
    summary: formString(form, "summary"),
    level: formString(form, "level"),
    estimatedMinutes: formString(form, "estimatedMinutes") || undefined,
    syllabus: formString(form, "syllabus"),
  });
  if (!parsed.success) return failure("Check the highlighted fields.", fieldErrorsFrom(parsed.error));
  const { error } = await c.supabase.from("courses").insert({
    slug: parsed.data.slug,
    title: { en: parsed.data.title },
    summary: { en: parsed.data.summary },
    level: parsed.data.level,
    estimated_minutes: parsed.data.estimatedMinutes ?? null,
    syllabus_outline: (parsed.data.syllabus ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 30),
    author_id: c.user.id,
  });
  if (error) return failure(error.code === "23505" ? "That slug is taken." : "The course could not be created.");
  revalidatePath("/scholar/courses");
  return success("Course created as a draft.");
}

const LessonInput = z.object({
  courseId: z.string().uuid(),
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(20).max(20000),
  quizText: z.string().max(10000).optional(),
  claimSlug: z.string().optional(),
  module: z.string().trim().min(2).max(120).optional(),
});

export async function addLessonAction(_prev: FormState, form: FormData): Promise<FormState> {
  const c = await ctx();
  if (!c) return failure("Not authorized.");
  const parsed = LessonInput.safeParse({
    courseId: formString(form, "courseId"),
    title: formString(form, "title"),
    body: formString(form, "body"),
    quizText: formString(form, "quizText"),
    claimSlug: formString(form, "claimSlug") || undefined,
    module: formString(form, "module") || undefined,
  });
  if (!parsed.success) return failure("Check the highlighted fields.", fieldErrorsFrom(parsed.error));
  const quiz = Quiz.safeParse(parseQuizText(parsed.data.quizText ?? ""));
  if (!quiz.success) return failure("The quiz could not be read. Star (*) the correct option in each question.");

  let claimId: string | null = null;
  if (parsed.data.claimSlug) {
    const { data } = await c.supabase.from("verified_claims").select("id").eq("slug", parsed.data.claimSlug).eq("status", "published").maybeSingle();
    const row = z.object({ id: z.string().uuid() }).safeParse(data);
    if (!row.success) return failure("No published claim has that slug.");
    claimId = row.data.id;
  }
  const { count } = await c.supabase.from("lessons").select("id", { count: "exact", head: true }).eq("course_id", parsed.data.courseId);
  const { error } = await c.supabase.from("lessons").insert({
    course_id: parsed.data.courseId,
    position: count ?? 0,
    title: { en: parsed.data.title },
    body: { en: parsed.data.body },
    quiz: quiz.data,
    module: parsed.data.module ?? null,
    claim_id: claimId,
  });
  if (error) return failure("The lesson could not be added.");
  revalidatePath("/scholar/courses");
  return success("Lesson added.");
}

export async function publishCourseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const c = await ctx();
  if (!c) return failure("Not authorized.");
  const id = z.string().uuid().safeParse(formString(form, "courseId"));
  if (!id.success) return failure("Invalid course.");
  const { count } = await c.supabase.from("lessons").select("id", { count: "exact", head: true }).eq("course_id", id.data);
  if (!count) return failure("Add at least one lesson before publishing.");
  const { data: published, error } = await c.supabase
    .from("courses")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", id.data)
    .select("slug")
    .maybeSingle();
  if (error) return failure("The course could not be published.");
  const slug = z.object({ slug: z.string() }).safeParse(published);
  if (slug.success) announcePages([`/courses/${slug.data.slug}`, "/courses"]);
  revalidatePath("/scholar/courses");
  revalidatePath("/courses");
  return success("Course published.");
}

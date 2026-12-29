import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { CourseLevel, Quiz } from "./schema";

const Localized = z.record(z.string(), z.string());

export const CourseRow = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: Localized,
  summary: Localized,
  status: z.enum(["draft", "in_review", "published", "retired"]),
  published_at: z.string().nullable(),
  level: CourseLevel.catch("beginner"),
  estimated_minutes: z.number().nullable(),
  syllabus_outline: z.array(z.string()).catch([]),
  author: z.object({ display_name: z.string(), title: z.string(), public_slug: z.string() }).nullable(),
});
export type CourseRow = z.infer<typeof CourseRow>;

export const LessonRow = z.object({
  id: z.string().uuid(),
  position: z.number(),
  title: Localized,
  body: Localized,
  quiz: Quiz.catch([]),
  module: z.string().nullable(),
  claim: z.object({ slug: z.string() }).nullable(),
});
export type LessonRow = z.infer<typeof LessonRow>;

const COURSE_SELECT =
  "id, slug, title, summary, status, published_at, level, estimated_minutes, syllabus_outline, author:scholars(display_name, title, public_slug)";

export async function listPublishedCourses(s: SupabaseClient): Promise<CourseRow[]> {
  const { data } = await s.from("courses").select(COURSE_SELECT).eq("status", "published").order("published_at", { ascending: false });
  return z.array(CourseRow).catch([]).parse(data);
}

export async function getCourseWithLessons(s: SupabaseClient, slug: string): Promise<{ course: CourseRow; lessons: LessonRow[] } | null> {
  const { data } = await s.from("courses").select(COURSE_SELECT).eq("slug", slug).maybeSingle();
  const course = CourseRow.safeParse(data);
  if (!course.success) return null;
  const { data: lessons } = await s
    .from("lessons")
    .select("id, position, title, body, quiz, module, claim:verified_claims(slug)")
    .eq("course_id", course.data.id)
    .order("position");
  return { course: course.data, lessons: z.array(LessonRow).catch([]).parse(lessons) };
}

import { z } from "zod";
import { AddLessonForm, CreateCourseForm, PublishCourseButton } from "@/components/scholar/CourseForms";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { requireRole } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

const Row = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.record(z.string(), z.string()),
  status: z.string(),
  lessons: z.array(z.object({ id: z.string() })),
});

export default async function ScholarCoursesPage() {
  const [user, supabase] = await Promise.all([requireRole("scholar"), createServerSupabase()]);
  if (!supabase) return <NotConfigured feature="Course authoring" />;
  const { data } = await supabase.from("courses").select("id, slug, title, status, lessons(id)").eq("author_id", user.id).order("created_at", { ascending: false });
  const courses = z.array(Row).catch([]).parse(data);

  return (
    <div className="grid gap-10 lg:grid-cols-3">
      <section className="flex flex-col gap-6 lg:col-span-2" aria-labelledby="my-courses">
        <h1 id="my-courses" className="font-serif text-3xl">Your courses</h1>
        {courses.length === 0 ? <EmptyState title="No courses yet">Create a draft course, add lessons, then publish it.</EmptyState> : null}
        {courses.map((c) => (
          <article key={c.id} className="flex flex-col gap-4 rounded-lg border border-line bg-ink p-5">
            <h2 className="text-lg font-semibold text-ivory">
              {c.title.en} <span className="text-sm text-mist">· {c.status} · {c.lessons.length} lessons</span>
            </h2>
            {c.status !== "published" ? (
              <>
                <AddLessonForm courseId={c.id} />
                <PublishCourseButton courseId={c.id} />
              </>
            ) : (
              <a href={`/courses/${c.slug}`} className="text-sm text-gold">View published course</a>
            )}
          </article>
        ))}
      </section>
      <section className="flex flex-col gap-4" aria-labelledby="new-course">
        <h2 id="new-course" className="text-lg font-semibold">New course</h2>
        <CreateCourseForm />
      </section>
    </div>
  );
}

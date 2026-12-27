import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonQuiz } from "@/components/courses/LessonQuiz";
import { NotConfigured } from "@/components/ui/states";
import { pickText } from "@/lib/claims/localize";
import { getCourseWithLessons } from "@/lib/courses/repo";
import { getLocale } from "@/lib/i18n/server";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) notFound();
  const supabase = createAnonSupabase();
  if (!supabase) return <div className="mx-auto max-w-3xl px-6 py-16"><NotConfigured feature="Courses" /></div>;
  const data = await getCourseWithLessons(supabase, slug);
  if (!data || data.course.status !== "published") notFound();
  const { lang } = await getLocale();

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-16">
      <header className="flex flex-col gap-2">
        <Link href="/courses" className="text-sm text-gold">← All courses</Link>
        <h1 className="font-serif text-4xl text-ivory">{pickText(data.course.title, lang)}</h1>
        <p className="text-mist">{pickText(data.course.summary, lang)}</p>
      </header>
      <ol className="flex flex-col gap-10">
        {data.lessons.map((l, i) => (
          <li key={l.id} className="flex flex-col gap-4">
            <h2 className="font-serif text-2xl text-ivory">
              <span className="me-2 text-gold">{i + 1}.</span>
              {pickText(l.title, lang)}
            </h2>
            <div dir="auto" className="whitespace-pre-line leading-relaxed text-ivory">{pickText(l.body, lang)}</div>
            {l.claim ? (
              <Link href={`/claims/${l.claim.slug}`} className="text-sm text-gold underline-offset-4 hover:underline">
                Related verdict with sources
              </Link>
            ) : null}
            <LessonQuiz courseSlug={data.course.slug} lessonId={l.id} quiz={l.quiz} />
          </li>
        ))}
      </ol>
    </article>
  );
}

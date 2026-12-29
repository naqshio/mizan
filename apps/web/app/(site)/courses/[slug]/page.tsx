import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { JsonLd } from "@/components/seo/JsonLd";
import { getSiteUrl } from "@/lib/env";
import { courseGraph } from "@/lib/seo/jsonld";
import { pageMetadata } from "@/lib/seo/metadata";
import { notFound } from "next/navigation";
import { CertificateClaim, CourseProgressBar, CourseProgressProvider, MarkLessonRead } from "@/components/courses/CourseProgress";
import { LessonQuiz } from "@/components/courses/LessonQuiz";
import { ReadAloudButton } from "@/components/ui/ReadAloudButton";
import { NotConfigured } from "@/components/ui/states";
import { pickText } from "@/lib/claims/localize";
import { getCourseWithLessons } from "@/lib/courses/repo";
import { LEVEL_LABELS } from "@/lib/courses/schema";
import { getLocale } from "@/lib/i18n/server";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const loadCourse = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) return null;
  const supabase = createAnonSupabase();
  if (!supabase) return undefined;
  const data = await getCourseWithLessons(supabase, slug);
  return data && data.course.status === "published" ? data : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await loadCourse(slug);
  if (!data) return { title: "Course", robots: { index: false } };
  const title = pickText(data.course.title, "en");
  return pageMetadata({ path: `/courses/${data.course.slug}`, title: `${title} · MIZAN Academy`, description: pickText(data.course.summary, "en").slice(0, 200) });
}

export default async function CoursePage({ params }: Props) {
  const { slug } = await params;
  const [data, { lang }] = await Promise.all([loadCourse(slug), getLocale()]);
  if (data === undefined) return <div className="mx-auto max-w-3xl px-6 py-16"><NotConfigured feature="Courses" /></div>;
  if (!data) notFound();
  const { course, lessons } = data;
  const title = pickText(course.title, lang);
  const hasModules = lessons.some((l) => l.module);
  const LessonHeading = hasModules ? "h3" : "h2";

  return (
    <CourseProgressProvider courseSlug={course.slug} courseTitle={title} lessonIds={lessons.map((l) => l.id)}>
      <article className="mx-auto flex max-w-3xl flex-col gap-10 px-6 py-16">
        <JsonLd data={courseGraph(getSiteUrl(), course, lessons, title, pickText(course.summary, lang), lang)} />
        <header className="flex flex-col gap-4">
          <Link href="/courses" className="text-sm text-gold underline underline-offset-4">← All courses</Link>
          <p className="flex flex-wrap gap-2 text-xs uppercase tracking-widest">
            <span className="rounded-full border border-gold px-3 py-1 text-gold">{LEVEL_LABELS[course.level]}</span>
            {course.estimated_minutes ? <span className="rounded-full border border-line px-3 py-1 text-mist">About {course.estimated_minutes} minutes</span> : null}
            <span className="rounded-full border border-line px-3 py-1 text-mist">{lessons.length} lessons</span>
          </p>
          <h1 className="font-serif text-4xl text-ivory">{title}</h1>
          <p className="text-mist">{pickText(course.summary, lang)}</p>
          {course.author ? <p className="text-sm text-mist">By {course.author.title} {course.author.display_name}</p> : null}
          {course.syllabus_outline.length > 0 ? (
            <div className="rounded-xl border border-line bg-ink p-5">
              <h2 className="text-sm font-semibold uppercase tracking-widest text-gold">Syllabus</h2>
              <ul className="mt-2 list-disc ps-5 text-ivory">
                {course.syllabus_outline.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <CourseProgressBar />
        </header>
        <ol className="flex flex-col gap-10">
          {lessons.map((l, i) => {
            const lessonTitle = pickText(l.title, lang);
            const body = pickText(l.body, lang);
            const newModule = hasModules && l.module && l.module !== lessons[i - 1]?.module;
            return (
              <li key={l.id} className="flex flex-col gap-4">
                {newModule ? <h2 className="border-b border-line pb-2 text-sm font-semibold uppercase tracking-widest text-gold">{l.module}</h2> : null}
                <LessonHeading className="font-serif text-2xl text-ivory">
                  <span className="me-2 text-gold">{i + 1}.</span>
                  {lessonTitle}
                </LessonHeading>
                <ReadAloudButton text={`${lessonTitle}. ${body}`} lang={lang} label="Listen to this lesson" />
                <div dir="auto" className="whitespace-pre-line leading-relaxed text-ivory">{body}</div>
                {l.claim ? (
                  <Link href={`/claims/${l.claim.slug}`} className="text-sm text-gold underline underline-offset-4">
                    Related verdict with sources
                  </Link>
                ) : null}
                {l.quiz.length > 0 ? <LessonQuiz lessonId={l.id} quiz={l.quiz} /> : <MarkLessonRead lessonId={l.id} />}
              </li>
            );
          })}
        </ol>
        <CertificateClaim />
      </article>
    </CourseProgressProvider>
  );
}

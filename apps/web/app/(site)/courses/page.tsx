import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import Link from "next/link";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { pickText } from "@/lib/claims/localize";
import { listPublishedCourses } from "@/lib/courses/repo";
import { LEVEL_LABELS } from "@/lib/courses/schema";
import { getLocale } from "@/lib/i18n/server";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/courses", title: "MIZAN Academy courses", description: "Structured courses by MIZAN scholars on reading sources in context, hadith authentication and media literacy, with verifiable certificates." });
}

export default async function CoursesPage() {
  const supabase = createAnonSupabase();
  const { lang } = await getLocale();
  const courses = supabase ? await listPublishedCourses(supabase) : null;
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-16" aria-labelledby="courses-heading">
      <header>
        <h1 id="courses-heading" className="font-serif text-4xl text-ivory">Micro-courses</h1>
        <p className="mt-2 text-mist">
          MIZAN Academy: structured courses written by MIZAN scholars on reading sources, context and evidence. Complete a
          course to earn a verifiable certificate.
        </p>
      </header>
      {courses === null ? <NotConfigured feature="Courses" /> : null}
      {courses && courses.length === 0 ? <EmptyState title="No courses published yet">Scholar-written courses will appear here.</EmptyState> : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {courses?.map((c) => (
          <li key={c.id}>
            <Link href={`/courses/${c.slug}`} className="flex h-full flex-col gap-2 rounded-xl border border-line bg-ink p-5 hover:border-gold">
              <span className="text-xs uppercase tracking-widest text-gold">
                {LEVEL_LABELS[c.level]}
                {c.estimated_minutes ? ` · ${c.estimated_minutes} min` : ""}
              </span>
              <span className="font-serif text-xl text-ivory">{pickText(c.title, lang)}</span>
              <span className="text-sm text-mist">{pickText(c.summary, lang)}</span>
              {c.author ? <span className="text-xs text-mist">{c.author.title} {c.author.display_name}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

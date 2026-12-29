import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { Timeline } from "@/components/timeline/Timeline";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { listTimeline } from "@/lib/claims/timeline";
import { getLocale } from "@/lib/i18n/server";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/timeline", title: "Historical context timeline", description: "The dated events behind verses and narrations that are often quoted without their setting." });
}

export default async function TimelinePage() {
  const supabase = createAnonSupabase();
  const { lang } = await getLocale();
  const events = supabase ? await listTimeline(supabase) : null;
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-16" aria-labelledby="timeline-heading">
      <header>
        <h1 id="timeline-heading" className="font-serif text-4xl text-ivory">Historical context</h1>
        <p className="mt-2 text-mist">The events behind verses and narrations that are often quoted without their setting.</p>
      </header>
      {events === null ? <NotConfigured feature="The timeline" /> : null}
      {events && events.length === 0 ? (
        <EmptyState title="No events recorded yet">Scholars add dated events with their sources; they will appear here in order.</EmptyState>
      ) : null}
      {events && events.length > 0 ? <Timeline events={events} lang={lang} /> : null}
    </section>
  );
}

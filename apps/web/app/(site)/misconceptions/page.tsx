import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import Link from "next/link";
import { EmptyState, ErrorNotice, NotConfigured } from "@/components/ui/states";
import { listPublishedClaims } from "@/lib/claims/list";
import { getLocale } from "@/lib/i18n/server";
import { CLAIM_CLASS_LABELS, VERDICT_LABELS } from "@/lib/labels";
import { createAnonSupabase } from "@/lib/supabase/server";
import type { ClaimListResponse } from "@mizan/shared";

export const dynamic = "force-dynamic";
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/misconceptions", title: "Common misconceptions about Islam", description: "Frequently repeated claims about Islam, each answered by a named scholar with Quran, hadith and historical sources." });
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function MisconceptionsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 120) : "";
  const cursor = typeof sp.cursor === "string" ? sp.cursor : undefined;
  const supabase = createAnonSupabase();
  const { lang } = await getLocale();

  let page: ClaimListResponse | null = null;
  let failed = false;
  if (supabase) {
    try {
      page = await listPublishedClaims(supabase, { q, cursor, limit: 20, lang, misconceptionsOnly: true });
    } catch {
      failed = true;
    }
  }

  return (
    <section className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-16" aria-labelledby="lib-heading">
      <header className="flex flex-col gap-2">
        <h1 id="lib-heading" className="font-serif text-4xl text-ivory">Common misconceptions</h1>
        <p className="text-mist">Frequently repeated claims about Islam, each answered by a scholar with primary sources.</p>
      </header>
      <form role="search" className="flex gap-3" action="/misconceptions">
        <label htmlFor="lib-q" className="sr-only">Search misconceptions</label>
        <input id="lib-q" name="q" type="search" defaultValue={q} placeholder="Search, e.g. jihad, women, apostasy" className="min-h-12 flex-1 rounded-full border border-line bg-ink px-5 text-ivory" />
        <button type="submit" className="min-h-12 rounded-full bg-gold px-6 font-semibold text-obsidian">Search</button>
      </form>
      {!supabase ? <NotConfigured feature="The misconception library" /> : null}
      {failed ? <ErrorNotice message="The library could not be loaded. Try again shortly." /> : null}
      {page && page.items.length === 0 ? (
        <EmptyState title={q ? `No misconceptions match “${q}”` : "The library is empty"}>
          Claims that scholars mark as common misconceptions are listed here.
        </EmptyState>
      ) : null}
      {page && page.items.length > 0 ? (
        <ul className="flex flex-col gap-4">
          {page.items.map((c) => (
            <li key={c.slug}>
              <Link href={`/claims/${c.slug}`} className="flex flex-col gap-2 rounded-xl border border-line bg-ink p-5 hover:border-gold">
                <span className="text-xs uppercase tracking-widest text-gold">
                  {VERDICT_LABELS[c.verdict]} · {CLAIM_CLASS_LABELS[c.claimClass]}
                </span>
                <span dir="auto" className="font-serif text-xl text-ivory">{c.claimText}</span>
                <span dir="auto" className="text-mist">{c.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {page?.nextCursor ? (
        <Link href={`/misconceptions?${new URLSearchParams({ ...(q ? { q } : {}), cursor: page.nextCursor }).toString()}`} className="self-center rounded-full border border-line px-6 py-3 text-ivory">
          Next page
        </Link>
      ) : null}
    </section>
  );
}

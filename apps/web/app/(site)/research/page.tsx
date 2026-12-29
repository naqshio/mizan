import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import Link from "next/link";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { listPublishedClaims } from "@/lib/claims/list";
import { getLocale } from "@/lib/i18n/server";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/research", title: "Research portal", description: "Citation exports, stable permalinks and aggregate datasets of scholar-verified claims for students, researchers and journalists." });
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const STYLES = [
  ["bibtex", "BibTeX"],
  ["ris", "RIS"],
  ["apa", "APA"],
  ["chicago", "Chicago"],
] as const;

export default async function ResearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const supabase = createAnonSupabase();
  const { lang } = await getLocale();
  const list = supabase ? await listPublishedClaims(supabase, { q, limit: 25, lang }).catch(() => null) : null;

  return (
    <section className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16" aria-labelledby="research-heading">
      <header className="flex flex-col gap-2">
        <h1 id="research-heading" className="font-serif text-4xl text-ivory">Research portal</h1>
        <p className="text-mist">
          Stable permalinks, citation exports and aggregate datasets for students, researchers and journalists. Every
          verdict links to its primary sources and reviewing scholar.
        </p>
      </header>

      <section aria-labelledby="datasets-heading" className="flex flex-col gap-3 rounded-xl border border-line bg-ink p-6">
        <h2 id="datasets-heading" className="text-lg font-semibold text-ivory">Aggregate datasets</h2>
        <p className="text-sm text-mist">
          Daily counts of detected narratives, auto-replies and verified matches by category. No post text, URLs or
          account data. Small categories are merged to protect privacy.
        </p>
        <ul className="flex flex-wrap gap-3 text-sm">
          {[7, 30, 90, 365].map((d) => (
            <li key={d} className="flex gap-2">
              <a href={`/api/v1/datasets/aggregates?days=${d}&format=csv`} className="rounded-full border border-line px-4 py-2 text-ivory hover:border-gold">{d} days CSV</a>
              <a href={`/api/v1/datasets/aggregates?days=${d}&format=json`} className="rounded-full border border-line px-4 py-2 text-ivory hover:border-gold">JSON</a>
            </li>
          ))}
        </ul>
        <p className="text-sm text-mist">
          Programmatic access: <Link href="/developers" className="text-gold underline underline-offset-4">Public API and OpenAPI spec</Link>.
        </p>
      </section>

      <section aria-labelledby="cite-heading" className="flex flex-col gap-4">
        <h2 id="cite-heading" className="text-lg font-semibold text-ivory">Cite a verdict</h2>
        <form role="search" action="/research" className="flex gap-3">
          <label htmlFor="research-q" className="sr-only">Search verdicts</label>
          <input id="research-q" name="q" type="search" defaultValue={q} className="min-h-12 flex-1 rounded-full border border-line bg-ink px-5 text-ivory" placeholder="Search verdicts" />
          <button type="submit" className="min-h-12 rounded-full bg-gold px-6 font-semibold text-obsidian">Search</button>
        </form>
        {!supabase ? <NotConfigured feature="The research portal" /> : null}
        {list && list.items.length === 0 ? <EmptyState title="No published verdicts found">Published verdicts can be cited from here.</EmptyState> : null}
        <ul className="flex flex-col gap-3">
          {list?.items.map((c) => (
            <li key={c.slug} className="flex flex-col gap-2 rounded-lg border border-line bg-ink p-4">
              <Link href={`/claims/${c.slug}`} className="text-ivory hover:text-gold">{c.claimText}</Link>
              <p className="text-xs text-mist">Permalink: <code>{c.pageUrl}</code></p>
              <p className="flex flex-wrap gap-2 text-sm">
                {STYLES.map(([style, label]) => (
                  <a key={style} href={`/api/v1/claims/${c.slug}/cite?style=${style}`} className="rounded-full border border-line px-3 py-1 text-ivory hover:border-gold">
                    {label}
                  </a>
                ))}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

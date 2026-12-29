import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import Link from "next/link";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { ReelScriptView } from "@/components/tools/ReelScriptView";
import { listPublishedClaims } from "@/lib/claims/list";
import { getLocale } from "@/lib/i18n/server";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/tools/reel-script", title: "Reel script generator", description: "Turn a scholar-verified answer into a 15, 30 or 60 second script with its source line." });
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ReelScriptPage({ searchParams }: Props) {
  const sp = await searchParams;
  const slug = typeof sp.slug === "string" && /^[a-z0-9-]{3,90}$/.test(sp.slug) ? sp.slug : null;
  const q = typeof sp.q === "string" ? sp.q : "";
  const supabase = createAnonSupabase();
  const { lang } = await getLocale();
  const list = supabase && !slug ? await listPublishedClaims(supabase, { q, limit: 20, lang }).catch(() => null) : null;

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-16" aria-labelledby="script-heading">
      <header className="flex flex-col gap-2">
        <h1 id="script-heading" className="font-serif text-4xl text-ivory">Reel script generator</h1>
        <p className="text-mist">
          A 15, 30 or 60 second script with a hook, three beats and the source line, assembled from a scholar-verified
          answer. It adds no new claims.
        </p>
      </header>
      {!supabase ? <NotConfigured feature="The script generator" /> : null}
      {slug ? (
        <>
          <p className="text-sm text-mist">
            Claim: <Link href={`/claims/${slug}`} className="text-gold underline underline-offset-4">{slug.replace(/-/g, " ")}</Link> ·{" "}
            <Link href="/tools/reel-script" className="text-gold underline underline-offset-4">choose another</Link>
          </p>
          <ReelScriptView slug={slug} />
        </>
      ) : (
        <>
          <form role="search" action="/tools/reel-script" className="flex gap-3">
            <label htmlFor="script-q" className="sr-only">Find a verified claim</label>
            <input id="script-q" name="q" type="search" defaultValue={q} className="min-h-12 flex-1 rounded-full border border-line bg-ink px-5 text-ivory" placeholder="Find a verified claim" />
            <button type="submit" className="min-h-12 rounded-full bg-gold px-6 font-semibold text-obsidian">Search</button>
          </form>
          {list && list.items.length === 0 ? <EmptyState title="No published claims found">Scripts can be made from any scholar-published claim.</EmptyState> : null}
          <ul className="flex flex-col gap-2">
            {list?.items.map((c) => (
              <li key={c.slug}>
                <Link href={`/tools/reel-script?slug=${c.slug}`} className="block rounded-lg border border-line bg-ink p-4 text-ivory hover:border-gold">
                  {c.claimText}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

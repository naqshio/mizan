import type { Metadata } from "next";
import Link from "next/link";
import { Verifier } from "@/components/workspace/Verifier";
import { EmptyState } from "@/components/ui/states";
import { listPublishedClaims } from "@/lib/claims/list";
import { getLocale } from "@/lib/i18n/server";
import { CLAIM_CLASS_LABELS, VERDICT_LABELS } from "@/lib/labels";
import { pageMetadata } from "@/lib/seo/metadata";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    path: "/verify",
    title: "Verify a claim about Islam",
    description: "Search scholar-verified verdicts or paste a viral forward, quote or post to check it against primary sources.",
  });
}

/** Search target for the WebSite SearchAction: /verify?q=… */
export default async function VerifySearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 400) : "";
  const { t, lang } = await getLocale();
  const supabase = createAnonSupabase();
  const results = q && supabase ? await listPublishedClaims(supabase, { q: q.slice(0, 120), limit: 10, lang }).catch(() => null) : null;

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-10 px-6 py-16" aria-labelledby="verify-heading">
      <header className="flex flex-col gap-2">
        <h1 id="verify-heading" className="font-serif text-4xl text-ivory">{t["verify.heading"]}</h1>
        <p className="text-mist">Search published verdicts, or paste the full text to run the verifier.</p>
      </header>
      {q ? (
        <section aria-labelledby="results-heading" className="flex flex-col gap-3">
          <h2 id="results-heading" className="text-lg font-semibold text-ivory">Verdicts matching “{q}”</h2>
          {results && results.items.length === 0 ? <EmptyState title="No published verdict matches yet">Run the verifier below; unknown claims go to scholar review.</EmptyState> : null}
          <ul className="flex flex-col gap-3">
            {results?.items.map((c) => (
              <li key={c.slug}>
                <Link href={`/claims/${c.slug}`} className="flex flex-col gap-1 rounded-xl border border-line bg-ink p-5 hover:border-gold">
                  <span className="text-xs uppercase tracking-widest text-gold">{VERDICT_LABELS[c.verdict]} · {CLAIM_CLASS_LABELS[c.claimClass]}</span>
                  <span dir="auto" className="text-ivory">{c.claimText}</span>
                  <span dir="auto" className="text-sm text-mist">{c.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <Verifier
        initialText={q}
        labels={{
          placeholder: t["verify.placeholder"],
          submit: t["verify.submit"],
          checking: t["verify.checking"],
          matched: t["verify.matched"],
          possible: t["verify.possible"],
          unknown: t["verify.unknown"],
          unknownBody: t["verify.unknownBody"],
          paused: t["verify.paused"],
          sources: t["common.sources"],
        }}
      />
    </section>
  );
}

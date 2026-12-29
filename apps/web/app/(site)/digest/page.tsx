import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import Link from "next/link";
import { PrintButton } from "@/components/site/PrintButton";
import { loadDigest } from "@/lib/digest";
import { VERDICT_LABELS, formatCount } from "@/lib/labels";

export const dynamic = "force-dynamic";
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/digest", title: "Weekly digest", description: "A printable weekly summary of scholar-verified verdicts for mosques and community groups." });
}

export default async function DigestPage() {
  const d = await loadDigest();
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-8 px-6 py-16 print:max-w-none print:bg-white print:p-0 print:text-black">
      <header className="flex flex-col gap-3">
        <p className="text-sm uppercase tracking-[0.3em] text-gold print:text-black">Mosque and community digest</p>
        <h1 className="font-serif text-4xl text-ivory print:text-black">This week on MIZAN</h1>
        <p className="text-mist print:text-black">
          {d.from.slice(0, 10)} to {d.to.slice(0, 10)}
        </p>
        <div className="flex flex-wrap gap-3 print:hidden">
          <PrintButton />
          <a href="/digest.txt" className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-ivory">Plain text (WhatsApp)</a>
        </div>
      </header>
      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Verdicts published", d.items.length],
          ["Posts scanned", d.overview.scanned],
          ["Alerts resolved", d.overview.resolved_alerts],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line p-4 print:border-black">
            <dt className="text-xs uppercase tracking-wider text-mist print:text-black">{label}</dt>
            <dd className="font-serif text-3xl text-ivory print:text-black">{formatCount(Number(value))}</dd>
          </div>
        ))}
      </dl>
      {!d.live ? <p className="text-sm text-mist">The database is not connected on this deployment, so the counts are not live.</p> : null}
      {d.items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-6 text-ivory print:text-black">No new verdicts were published this week.</p>
      ) : (
        <ol className="flex flex-col gap-6">
          {d.items.map((i) => (
            <li key={i.slug} className="flex flex-col gap-2 break-inside-avoid border-b border-line pb-6 print:border-black">
              <p className="text-xs uppercase tracking-widest text-gold print:text-black">{VERDICT_LABELS[i.verdict]}</p>
              <h2 dir="auto" className="font-serif text-2xl text-ivory print:text-black">{i.claimText}</h2>
              <p dir="auto" className="text-ivory print:text-black">{i.summary}</p>
              {i.reference ? <p className="text-sm text-mist print:text-black">Source: {i.reference}</p> : null}
              <Link href={`/claims/${i.slug}`} className="text-sm text-gold print:text-black">{i.url}</Link>
            </li>
          ))}
        </ol>
      )}
      <footer className="text-sm text-mist print:text-black">MIZAN · Engineered by NAQSHIO</footer>
    </article>
  );
}

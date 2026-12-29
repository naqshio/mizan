import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SourceCard } from "@/components/claim/SourceCard";
import { NotConfigured } from "@/components/ui/states";
import { getSourcePage } from "@/lib/claims/sources";
import { getLocale } from "@/lib/i18n/server";
import { VERDICT_LABELS, formatDate } from "@/lib/labels";
import { pageMetadata } from "@/lib/seo/metadata";
import { JsonLd } from "@/components/seo/JsonLd";
import { getSiteUrl } from "@/lib/env";
import { breadcrumbList } from "@/lib/seo/jsonld";

// Rendered per request because the page language comes from the visitor (?lang, cookie, header).
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const KIND: Record<string, string> = { quran: "Quran", hadith: "Hadith", tafsir: "Tafsir", history: "Historical source", scholarly_work: "Scholarly work" };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getSourcePage(slug);
  if (!page) return { title: "Primary source", robots: { index: false } };
  const s = page.source;
  const translation = s.text_translation.en ?? "";
  return pageMetadata({
    path: `/sources/${s.slug}`,
    title: `${s.reference}: ${KIND[s.kind] ?? "Source"} text and context`,
    description: (translation || `${s.reference} from ${s.work_title}, with context and the scholar-verified claims that cite it.`).slice(0, 200),
    type: "article",
  });
}

export default async function SourcePage({ params }: Props) {
  const { slug } = await params;
  const page = await getSourcePage(slug);
  if (page === undefined) return <div className="mx-auto max-w-4xl px-6 py-16"><NotConfigured feature="Source pages" /></div>;
  if (!page) notFound();
  const { lang } = await getLocale();
  const s = page.source;

  return (
    <article className="mx-auto flex max-w-4xl flex-col gap-10 px-6 py-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Quotation",
              "@id": `${getSiteUrl()}/sources/${s.slug}#text`,
              text: s.text_original,
              inLanguage: s.language,
              isPartOf: { "@type": "CreativeWork", name: s.work_title, ...(s.author ? { author: s.author } : {}) },
              ...(s.collection?.license ? { license: s.collection.license } : {}),
            },
            breadcrumbList(getSiteUrl(), [
              { name: "MIZAN", path: "/" },
              { name: s.reference, path: `/sources/${s.slug}` },
            ]),
          ],
        }}
      />
      <header className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="text-sm text-mist">
          <Link href="/" className="hover:text-gold">MIZAN</Link> <span aria-hidden="true">/</span> Primary sources <span aria-hidden="true">/</span> {s.reference}
        </nav>
        <p className="text-sm uppercase tracking-[0.3em] text-gold">{KIND[s.kind] ?? "Primary source"}</p>
        <h1 className="font-serif text-4xl text-ivory">{s.reference}</h1>
        <p className="text-mist">
          {s.work_title}
          {s.author ? ` · ${s.author}` : ""}
          {s.era_year_ce !== null ? ` · ${s.era_year_ce < 0 ? `${Math.abs(s.era_year_ce)} BCE` : `${s.era_year_ce} CE`}` : ""}
        </p>
      </header>

      <SourceCard source={s} lang={lang} />

      {s.kind === "quran" && s.surah && s.ayah ? (
        <p className="text-sm text-mist">
          Compare classical commentary on this ayah in the{" "}
          <Link href={`/quran/${s.surah}/${s.ayah}`} className="text-gold underline underline-offset-4">tafsir explorer</Link>.
        </p>
      ) : null}

      <section aria-labelledby="citing-heading" className="flex flex-col gap-4">
        <h2 id="citing-heading" className="font-serif text-2xl text-ivory">Scholar-verified claims citing this source</h2>
        {page.claims.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-6 text-mist">No published verdict cites this source yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {page.claims.map((c) => (
              <li key={c.slug}>
                <Link href={`/claims/${c.slug}`} className="flex flex-col gap-1 rounded-xl border border-line bg-ink p-5 hover:border-gold">
                  <span className="text-xs uppercase tracking-widest text-gold">{VERDICT_LABELS[c.verdict]}</span>
                  <span dir="auto" className="text-ivory">{c.claimText}</span>
                  {c.publishedAt ? <span className="text-xs text-mist">Verified {formatDate(c.publishedAt)}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}

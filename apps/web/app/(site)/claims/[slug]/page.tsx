import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Slug } from "@mizan/shared";
import { FiqhPerspectives } from "@/components/claim/FiqhPerspectives";
import { MissingContextDiff } from "@/components/claim/MissingContextDiff";
import { NarrativePanels } from "@/components/claim/NarrativePanels";
import { ScholarBadge } from "@/components/claim/ScholarBadge";
import { SourceCard } from "@/components/claim/SourceCard";
import { ReadAloudButton } from "@/components/ui/ReadAloudButton";
import { TranslationsPanel } from "@/components/claim/TranslationsPanel";
import { Timeline } from "@/components/timeline/Timeline";
import { listTimeline } from "@/lib/claims/timeline";
import { NotConfigured } from "@/components/ui/states";
import { claimSummaryText, claimUrls, getPublishedClaim } from "@/lib/claims/repo";
import { getLocale } from "@/lib/i18n/server";
import { CLAIM_CLASS_LABELS, VERDICT_LABELS, formatDate } from "@/lib/labels";
import { createAnonSupabase } from "@/lib/supabase/server";
import { pageMetadata } from "@/lib/seo/metadata";
import { JsonLd } from "@/components/seo/JsonLd";
import { claimGraph } from "@/lib/seo/jsonld";
import { getSiteUrl } from "@/lib/env";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

/** Shared by generateMetadata and the page, so the claim is fetched once per request. */
const load = cache(async (slug: string) => {
  if (!Slug.safeParse(slug).success) return null;
  const supabase = createAnonSupabase();
  return supabase ? getPublishedClaim(supabase, slug) : undefined;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const claim = await load(slug);
  if (!claim) return { title: "Claim", robots: { index: false } };
  const { cardUrl } = claimUrls(claim.slug);
  return pageMetadata({
    path: `/claims/${claim.slug}`,
    title: claim.claim_text.length > 70 ? `${claim.claim_text.slice(0, 67)}…` : claim.claim_text,
    description: claimSummaryText(claim, "en").slice(0, 200),
    image: { url: cardUrl, width: 1200, height: 630 },
    type: "article",
  });
}

export default async function ClaimPage({ params }: Props) {
  const { slug } = await params;
  const claim = await load(slug);
  if (claim === undefined) return <NotConfigured feature="Claim pages" />;
  if (!claim) notFound();

  const scholar = claim.approver ?? claim.author;
  const firstReference = claim.citations[0]?.source?.reference ?? null;
  const supabase = createAnonSupabase();
  const [{ lang, t }, timeline] = await Promise.all([
    getLocale(),
    supabase ? listTimeline(supabase, { claimId: claim.id, limit: 50 }) : Promise.resolve([]),
  ]);

  return (
    <article className="mx-auto flex max-w-5xl flex-col gap-12 px-6 py-16">
      <JsonLd data={claimGraph(getSiteUrl(), claim, claimSummaryText(claim, lang), lang)} />
      <header className="flex flex-col gap-4">
        <nav aria-label="Breadcrumb" className="text-sm text-mist">
          <Link href="/#workspace" className="hover:text-gold">Workspace</Link> <span aria-hidden="true">/</span> Claim
        </nav>
        <p className="flex flex-wrap gap-2 text-xs uppercase tracking-widest">
          <span className="rounded-full border border-gold px-3 py-1 text-gold">{VERDICT_LABELS[claim.verdict]}</span>
          <span className="rounded-full border border-line px-3 py-1 text-mist">{CLAIM_CLASS_LABELS[claim.claim_class]}</span>
        </p>
        <h1 dir="auto" className="font-serif text-4xl leading-tight text-ivory md:text-5xl">
          {claim.claim_text}
        </h1>
        <p dir="auto" className="text-xl leading-relaxed text-ivory">
          {claimSummaryText(claim, lang)}
        </p>
        <ReadAloudButton text={`${claim.claim_text}. ${claimSummaryText(claim, lang)}`} lang={lang} label="Listen / Read aloud" />
        {scholar ? (
          <p className="text-sm text-mist">
            Verified by{" "}
            <Link href={`/scholars/${scholar.public_slug}`} className="text-ivory underline-offset-4 hover:underline">
              {scholar.title} {scholar.display_name}
            </Link>
            , {scholar.institution}
            {claim.published_at ? ` · ${formatDate(claim.published_at)}` : ""}
          </p>
        ) : null}
      </header>

      {claim.viral_fragment && claim.source_passage && claim.fragment_start !== null && claim.fragment_end !== null ? (
        <MissingContextDiff
          lang={lang}
          viralFragment={claim.viral_fragment}
          sourcePassage={claim.source_passage}
          fragmentStart={claim.fragment_start}
          fragmentEnd={claim.fragment_end}
          reference={firstReference}
        />
      ) : null}

      <FiqhPerspectives claim={claim} lang={lang} />

      <NarrativePanels claim={claim} lang={lang} />

      <section aria-labelledby="sources-heading" className="flex flex-col gap-4">
        <h2 id="sources-heading" className="font-serif text-2xl text-ivory">
          Primary sources
        </h2>
        {claim.citations.map((c) => (c.source ? <SourceCard key={c.source.id} source={c.source} lang={lang} note={c.note} /> : null))}
      </section>

      {timeline.length > 0 ? (
        <section aria-labelledby="timeline-heading" className="flex flex-col gap-4">
          <h2 id="timeline-heading" className="font-serif text-2xl text-ivory">
            Historical context
          </h2>
          <Timeline events={timeline} lang={lang} showClaimLinks={false} />
        </section>
      ) : null}

      <TranslationsPanel claim={claim} machineLabel={t["common.machineTranslated"]} />

      <section aria-labelledby="verification-heading" className="flex flex-col gap-4">
        <h2 id="verification-heading" className="font-serif text-2xl text-ivory">
          Verification
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {claim.author ? <ScholarBadge scholar={claim.author} role="Author" /> : null}
          {claim.approver && claim.approver.id !== claim.author?.id ? <ScholarBadge scholar={claim.approver} role="Approved by" /> : null}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={claimUrls(claim.slug).cardUrl} className="inline-flex min-h-11 items-center rounded-full bg-gold px-5 font-semibold text-obsidian">
            Download evidence card
          </a>
          <a href={`${claimUrls(claim.slug).cardUrl}?format=portrait`} className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-ivory">
            Portrait (stories)
          </a>
          <a href={`${claimUrls(claim.slug).cardUrl}?format=svg`} className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-ivory">
            SVG
          </a>
        </div>
      </section>
    </article>
  );
}

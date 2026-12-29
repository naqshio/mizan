import type { Verdict } from "@mizan/shared";
import type { ClaimDetail, ScholarCard } from "@/lib/claims/repo";
import type { CourseRow, LessonRow } from "@/lib/courses/repo";
import { LEVEL_LABELS } from "@/lib/courses/schema";
import { VERDICT_LABELS } from "@/lib/labels";

type Node = Record<string, unknown>;

/**
 * JSON for a <script type="application/ld+json"> body. Escapes characters that could close the
 * script element or break parsing, so database text can never inject markup.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export const orgId = (site: string) => `${site}/#naqshio`;
export const mizanId = (site: string) => `${site}/#mizan`;

export function siteGraph(site: string): Node {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": orgId(site),
        name: "NAQSHIO",
        slogan: "Engineering a lasting impact",
        url: `${site}/engineering`,
      },
      {
        "@type": "Organization",
        "@id": mizanId(site),
        name: "MIZAN",
        url: site,
        logo: `${site}/api/og/page?t=MIZAN`,
        description: "Primary-source verification of claims about Islam, reviewed by named scholars.",
        parentOrganization: { "@id": orgId(site) },
        sameAs: ["https://github.com/naqshio/mizan"],
      },
      {
        "@type": "WebSite",
        "@id": `${site}/#website`,
        name: "MIZAN",
        url: site,
        publisher: { "@id": mizanId(site) },
        inLanguage: ["en", "ur", "ar", "fr", "id", "tr"],
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${site}/verify?q={search_term_string}` },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

export function breadcrumbList(site: string, items: readonly { name: string; path: string }[]): Node {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, name: item.name, item: `${site}${item.path}` })),
  };
}

/** 1-5 truthfulness scale for ClaimReview (5 = accurate as stated, 1 = false). */
export const VERDICT_RATING: Record<Verdict, number> = {
  authentic: 5,
  sound: 5,
  unsupported: 2,
  out_of_context: 2,
  distorted: 2,
  misattributed: 1,
  fabricated: 1,
};

function person(site: string, s: ScholarCard): Node {
  return {
    "@type": "Person",
    name: `${s.title} ${s.display_name}`.trim(),
    jobTitle: s.title,
    affiliation: { "@type": "Organization", name: s.institution },
    url: `${site}/scholars/${s.public_slug}`,
  };
}

export function claimGraph(site: string, claim: ClaimDetail, summary: string, lang: string): Node {
  const url = `${site}/claims/${claim.slug}`;
  const scholar = claim.approver ?? claim.author;
  const author = scholar ? person(site, scholar) : { "@id": mizanId(site) };
  const published = claim.published_at ?? claim.updated_at;
  const citation = claim.citations.flatMap((c) =>
    c.source ? [{ "@type": "CreativeWork", name: c.source.reference, isPartOf: c.source.work_title, url: `${site}/sources/${c.source.slug}` }] : [],
  );
  const faq = [{ "@type": "Question", name: `Is it true that ${claim.claim_text.replace(/[.?!]+$/, "")}?`, acceptedAnswer: { "@type": "Answer", text: summary } }];
  if (claim.claim_class === "ikhtilafi" && claim.common_ground?.en) {
    faq.push({ "@type": "Question", name: "What do scholars agree on?", acceptedAnswer: { "@type": "Answer", text: claim.common_ground.en } });
  }
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ClaimReview",
        "@id": `${url}#review`,
        url,
        claimReviewed: claim.claim_text,
        datePublished: published,
        dateModified: claim.updated_at,
        inLanguage: lang,
        author,
        publisher: { "@id": mizanId(site) },
        itemReviewed: { "@type": "Claim", name: claim.claim_text },
        reviewRating: {
          "@type": "Rating",
          ratingValue: VERDICT_RATING[claim.verdict],
          bestRating: 5,
          worstRating: 1,
          alternateName: VERDICT_LABELS[claim.verdict],
        },
        citation,
      },
      {
        "@type": "ScholarlyArticle",
        "@id": `${url}#article`,
        headline: claim.claim_text.slice(0, 110),
        abstract: summary,
        url,
        datePublished: published,
        dateModified: claim.updated_at,
        inLanguage: lang,
        author,
        publisher: { "@id": mizanId(site) },
        citation,
        isAccessibleForFree: true,
      },
      { "@type": "FAQPage", "@id": `${url}#faq`, url, mainEntity: faq },
      breadcrumbList(site, [
        { name: "MIZAN", path: "/" },
        claim.is_misconception ? { name: "Misconceptions", path: "/misconceptions" } : { name: "Verify", path: "/verify" },
        { name: claim.claim_text.slice(0, 80), path: `/claims/${claim.slug}` },
      ]),
    ],
  };
}

function isoMinutes(m: number | null): string | undefined {
  return m ? `PT${m}M` : undefined;
}

export function courseGraph(site: string, course: CourseRow, lessons: readonly LessonRow[], title: string, summary: string, lang: string): Node {
  const url = `${site}/courses/${course.slug}`;
  const workload = isoMinutes(course.estimated_minutes);
  const syllabus = course.syllabus_outline.length > 0 ? course.syllabus_outline : lessons.map((l) => l.title.en ?? "").filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Course",
        "@id": `${url}#course`,
        name: title,
        description: summary,
        url,
        inLanguage: lang,
        educationalLevel: LEVEL_LABELS[course.level],
        provider: { "@id": mizanId(site) },
        ...(course.author ? { author: { "@type": "Person", name: `${course.author.title} ${course.author.display_name}`.trim(), url: `${site}/scholars/${course.author.public_slug}` } } : {}),
        ...(workload ? { timeRequired: workload } : {}),
        syllabusSections: syllabus.map((name) => ({ "@type": "Syllabus", name })),
        numberOfCredits: 0,
        educationalCredentialAwarded: "MIZAN Academy certificate of completion",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: 0, priceCurrency: "USD", category: "Free", url },
        hasCourseInstance: {
          "@type": "CourseInstance",
          courseMode: "Online",
          ...(workload ? { courseWorkload: workload } : {}),
          inLanguage: lang,
        },
        ...(course.published_at ? { datePublished: course.published_at } : {}),
      },
      breadcrumbList(site, [
        { name: "MIZAN", path: "/" },
        { name: "Academy", path: "/courses" },
        { name: title, path: `/courses/${course.slug}` },
      ]),
    ],
  };
}

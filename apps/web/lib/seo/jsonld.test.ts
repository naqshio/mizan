import { describe, expect, it } from "vitest";
import type { ClaimDetail } from "@/lib/claims/repo";
import { VERDICT_RATING, claimGraph, serializeJsonLd, siteGraph } from "./jsonld";

const site = "https://mizan.example";

const claim: ClaimDetail = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "music-consensus",
  claim_text: "All scholars agree music is forbidden </script><script>alert(1)</script>",
  claim_class: "ikhtilafi",
  verdict: "distorted",
  verdict_summary: { en: "There is no consensus." },
  common_ground: { en: "Obscene lyrics are impermissible." },
  counter_narrative: null,
  individual_vs_religion: null,
  viral_fragment: null,
  source_passage: null,
  fragment_start: null,
  fragment_end: null,
  is_misconception: true,
  individual_act: false,
  agreeing_schools: [],
  content_hash: null,
  published_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-02T00:00:00Z",
  category: null,
  author: { id: "22222222-2222-4222-8222-222222222222", display_name: "A Scholar", title: "Dr.", institution: "Institute", school: "maliki", public_slug: "a-scholar" },
  approver: null,
  citations: [],
  perspectives: [],
  translations: [],
};

describe("serializeJsonLd", () => {
  it("cannot close the script element", () => {
    const out = serializeJsonLd({ x: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<");
    expect(JSON.parse(out)).toEqual({ x: "</script><script>alert(1)</script>" });
  });
});

describe("graphs", () => {
  it("declares the search action on /verify", () => {
    const g = siteGraph(site) as { "@graph": { "@type": string; potentialAction?: { target: { urlTemplate: string } } }[] };
    expect(g["@graph"].find((n) => n["@type"] === "WebSite")?.potentialAction?.target.urlTemplate).toBe(`${site}/verify?q={search_term_string}`);
  });

  it("builds ClaimReview, ScholarlyArticle, FAQPage and BreadcrumbList for a claim", () => {
    const g = claimGraph(site, claim, "There is no consensus.", "en") as { "@graph": Record<string, unknown>[] };
    expect(g["@graph"].map((n) => n["@type"])).toEqual(["ClaimReview", "ScholarlyArticle", "FAQPage", "BreadcrumbList"]);
    const review = g["@graph"][0] as { reviewRating: { ratingValue: number; alternateName: string }; author: { name: string } };
    expect(review.reviewRating).toMatchObject({ ratingValue: VERDICT_RATING.distorted, alternateName: "Distorted" });
    expect(review.author.name).toBe("Dr. A Scholar");
    const faq = g["@graph"][2] as { mainEntity: unknown[] };
    expect(faq.mainEntity).toHaveLength(2);
  });
});

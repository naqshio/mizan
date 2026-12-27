import type { PublicClaim, ScholarCredential } from "@mizan/shared";
import { claimUrls, type ClaimDetail, type ScholarCard } from "./repo";

function credential(s: ScholarCard | null): ScholarCredential | null {
  return s ? { name: s.display_name, title: s.title, institution: s.institution, slug: s.public_slug } : null;
}

export function toPublicClaim(c: ClaimDetail): PublicClaim {
  return {
    slug: c.slug,
    claimText: c.claim_text,
    claimClass: c.claim_class,
    verdict: c.verdict,
    summary: c.verdict_summary,
    commonGround: c.common_ground,
    agreeingSchools: c.agreeing_schools,
    perspectives: c.perspectives.map((p) => ({ school: p.school, position: p.position_text, citationIds: p.citation_ids })),
    citations: c.citations.flatMap((cit) =>
      cit.source
        ? [
            {
              id: cit.source.id,
              kind: cit.source.kind,
              reference: cit.source.reference,
              workTitle: cit.source.work_title,
              author: cit.source.author,
              grading: cit.source.grading,
              grader: cit.source.grader,
              textOriginal: cit.source.text_original,
              translation: cit.source.text_translation,
              license: cit.source.collection?.license ?? null,
              note: cit.note,
            },
          ]
        : [],
    ),
    author: credential(c.author),
    approvedBy: credential(c.approver),
    publishedAt: c.published_at ?? c.updated_at,
    contentHash: c.content_hash,
    ...claimUrls(c.slug),
  };
}

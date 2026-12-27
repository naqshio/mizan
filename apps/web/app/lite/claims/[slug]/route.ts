import type { NextRequest } from "next/server";
import { Slug } from "@mizan/shared";
import { pickText } from "@/lib/claims/localize";
import { orderBySchool } from "@/lib/claims/perspectives";
import { claimSummaryText, getPublishedClaim } from "@/lib/claims/repo";
import { CLAIM_CLASS_LABELS, SCHOOL_LABELS, VERDICT_LABELS } from "@/lib/labels";
import { escapeHtml, liteLayout, liteResponse } from "@/lib/lite/html";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await ctx.params;
  const supabase = createAnonSupabase();
  const claim = Slug.safeParse(slug).success && supabase ? await getPublishedClaim(supabase, slug) : null;
  if (!claim) return liteResponse(liteLayout({ title: "Not found", body: "<h1>Claim not found</h1>" }), { status: 404 });

  const e = escapeHtml;
  const ground = claim.common_ground ? `<h2>Common ground</h2><p dir="auto">${e(pickText(claim.common_ground, "en"))}</p>` : "";
  const perspectives = orderBySchool(claim.perspectives)
    .map((p) => `<div class="box"><strong>${e(SCHOOL_LABELS[p.school])}</strong><p dir="auto">${e(pickText(p.position_text, "en"))}</p></div>`)
    .join("");
  const sources = claim.citations
    .flatMap((c) =>
      c.source
        ? [`<div class="box"><strong>${e(c.source.reference)}</strong> <span class="muted">${e(c.source.work_title)}</span><p lang="${e(c.source.language)}" dir="auto">${e(c.source.text_original)}</p>${c.source.text_translation.en ? `<p dir="auto">${e(c.source.text_translation.en)}</p>` : ""}${c.source.kind === "hadith" ? `<p class="muted">Grading: ${e(c.source.grading ?? "Grading not recorded")}</p>` : ""}</div>`]
        : [],
    )
    .join("");
  const scholar = claim.approver ?? claim.author;
  const body = `<p class="muted">${e(VERDICT_LABELS[claim.verdict])} · ${e(CLAIM_CLASS_LABELS[claim.claim_class])}</p><h1 dir="auto">${e(claim.claim_text)}</h1><p dir="auto">${e(claimSummaryText(claim, "en"))}</p>${scholar ? `<p class="muted">Verified by ${e(`${scholar.title} ${scholar.display_name}`)}, ${e(scholar.institution)}</p>` : ""}${ground}${perspectives}<h2>Primary sources</h2>${sources}`;
  return liteResponse(liteLayout({ title: claim.claim_text.slice(0, 60), body }));
}

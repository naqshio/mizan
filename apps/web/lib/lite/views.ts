import type { VerifyResponse } from "@mizan/shared";
import { VERDICT_LABELS } from "@/lib/labels";
import { escapeHtml } from "./html";

export function verifyForm(value = ""): string {
  return `<h1>Check a forward, quote or post</h1><form method="post" action="/lite"><label for="q">Paste the text or a public post link</label><textarea id="q" name="q" rows="6" maxlength="4000" required dir="auto">${escapeHtml(value)}</textarea><p><button type="submit">Verify</button></p></form>`;
}

export function verifyResult(r: VerifyResponse): string {
  if (r.claim) {
    const c = r.claim;
    const scholar = c.approvedBy ? `<p class="muted">Verified by ${escapeHtml(`${c.approvedBy.title} ${c.approvedBy.name}`)}, ${escapeHtml(c.approvedBy.institution)}</p>` : "";
    const sources = c.citations.length ? `<p><strong>Sources:</strong> ${c.citations.map((s) => escapeHtml(s.reference)).join("; ")}</p>` : "";
    return `<div class="box"><p class="ok"><strong>${r.status === "matched" ? "Scholar-verified" : "Possible match"}</strong> · ${escapeHtml(VERDICT_LABELS[c.verdict])}</p><h2 dir="auto">${escapeHtml(c.claimText)}</h2><p dir="auto">${escapeHtml(c.summary)}</p>${scholar}${sources}<p><a href="/lite/claims/${escapeHtml(c.slug)}">Full context</a></p></div>`;
  }
  const note =
    r.status === "paused"
      ? "AI assistance is paused, so only exact database matches are shown."
      : "MIZAN has no scholar-approved verdict for this yet. It has been sent for scholar review. MIZAN never shows AI guesses as verdicts.";
  return `<div class="box"><p class="warn"><strong>Not yet verified</strong></p><p>${note}</p></div>`;
}

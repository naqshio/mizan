import type { Language } from "@mizan/shared";
import { pickText } from "@/lib/claims/localize";
import { orderBySchool } from "@/lib/claims/perspectives";
import type { ClaimDetail } from "@/lib/claims/repo";
import { SCHOOL_LABELS } from "@/lib/labels";

/**
 * N03 Ijma vs. Ikhtilaf. Consensus claims show one verdict and the schools in agreement;
 * jurisprudential differences show Common Ground first, then each school's position with its own
 * citations, side by side and in a fixed order.
 */
export function FiqhPerspectives({ claim, lang }: { claim: ClaimDetail; lang: Language }) {
  const references = new Map(claim.citations.flatMap((c) => (c.source ? [[c.source.id, c.source.reference] as const] : [])));

  if (claim.claim_class === "muttafiqa") {
    const schools = orderBySchool(claim.agreeing_schools.map((school) => ({ school })));
    return (
      <section aria-labelledby="fiqh-heading" className="flex flex-col gap-4 rounded-xl border border-jade/50 bg-ink p-6">
        <h2 id="fiqh-heading" className="font-serif text-2xl text-ivory">
          Muttafiqa · Scholarly consensus
        </h2>
        <p className="text-mist">
          This is a matter on which the major schools agree. MIZAN shows one unified answer.
        </p>
        {schools.length > 0 ? (
          <ul aria-label="Schools in agreement" className="flex flex-wrap gap-2">
            {schools.map(({ school }) => (
              <li key={school} className="rounded-full border border-jade/60 px-3 py-1 text-sm text-jade">
                {SCHOOL_LABELS[school]}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    );
  }

  const perspectives = orderBySchool(claim.perspectives);
  return (
    <section aria-labelledby="fiqh-heading" className="flex flex-col gap-6">
      <div>
        <h2 id="fiqh-heading" className="font-serif text-2xl text-ivory">
          Ikhtilaf · Legitimate scholarly difference
        </h2>
        <p className="text-mist">
          The schools of fiqh reach different conclusions here, each from its own evidence. They are presented side by
          side, in alphabetical order, without ranking.
        </p>
      </div>
      {claim.common_ground ? (
        <div className="rounded-xl border border-gold/60 bg-ink p-6">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-gold">Common ground</h3>
          <p dir="auto" className="mt-2 text-lg leading-relaxed text-ivory">
            {pickText(claim.common_ground, lang)}
          </p>
        </div>
      ) : null}
      <ul className="grid gap-4 md:grid-cols-2">
        {perspectives.map((p) => (
          <li key={p.school} className="flex flex-col gap-3 rounded-xl border border-line bg-ink p-5">
            <h3 className="font-semibold text-ivory">{SCHOOL_LABELS[p.school]}</h3>
            <p dir="auto" className="leading-relaxed text-mist">
              {pickText(p.position_text, lang)}
            </p>
            <p className="text-xs text-mist">
              Evidence:{" "}
              {p.citation_ids.map((id, i) => (
                <span key={id}>
                  {i > 0 ? ", " : ""}
                  <a href={`#source-${id}`} className="text-gold underline-offset-4 hover:underline">
                    {references.get(id) ?? "Source"}
                  </a>
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

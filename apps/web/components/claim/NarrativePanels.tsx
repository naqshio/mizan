import type { Language } from "@mizan/shared";
import { pickText } from "@/lib/claims/localize";
import type { ClaimDetail } from "@/lib/claims/repo";

/**
 * A04 Individual vs. Religion and A05 Respectful Counter-Narrative. Both render only scholar-approved
 * text stored on the claim; nothing here is generated at request time.
 */
export function NarrativePanels({ claim, lang }: { claim: ClaimDetail; lang: Language }) {
  const translation = claim.translations.find((t) => t.lang === lang);
  const counter = translation?.counter_narrative ?? (claim.counter_narrative ? pickText(claim.counter_narrative, lang) : null);
  const separation = claim.individual_act && claim.individual_vs_religion ? pickText(claim.individual_vs_religion, lang) : null;
  if (!counter && !separation) return null;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {separation ? (
        <section aria-labelledby="individual-heading" className="flex flex-col gap-3 rounded-xl border border-line bg-ink p-6">
          <h2 id="individual-heading" className="font-serif text-2xl text-ivory">
            The person and the teaching
          </h2>
          <p className="text-sm text-mist">
            What an individual did is separated from what the religion teaches, with the sources for each.
          </p>
          <p dir="auto" className="leading-relaxed text-ivory">
            {separation}
          </p>
        </section>
      ) : null}
      {counter ? (
        <section aria-labelledby="counter-heading" className="flex flex-col gap-3 rounded-xl border border-gold/50 bg-ink p-6">
          <h2 id="counter-heading" className="font-serif text-2xl text-ivory">
            A respectful response
          </h2>
          <p className="text-sm text-mist">Approved by the reviewing scholar for sharing. It argues from shared values and sources, never insult.</p>
          <p dir="auto" className="whitespace-pre-line leading-relaxed text-ivory">
            {counter}
          </p>
        </section>
      ) : null}
    </div>
  );
}

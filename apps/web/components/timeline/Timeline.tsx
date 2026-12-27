import Link from "next/link";
import type { Language } from "@mizan/shared";
import { pickText } from "@/lib/claims/localize";
import { formatYear, type TimelineEvent } from "@/lib/claims/timeline";

/** F07 Historical Context Timeline. Each event cites a primary source. */
export function Timeline({ events, lang, showClaimLinks = true }: { events: TimelineEvent[]; lang: Language; showClaimLinks?: boolean }) {
  return (
    <ol className="relative flex flex-col gap-6 border-s border-gold/40 ps-6">
      {events.map((e) => (
        <li key={e.id} className="relative">
          <span aria-hidden="true" className="absolute -start-[1.95rem] top-1.5 h-3 w-3 rounded-full bg-gold" />
          <p className="text-sm font-semibold text-gold">{formatYear(e.year_ce, e.year_ah)}</p>
          <h3 dir="auto" className="text-lg text-ivory">{pickText(e.title, lang)}</h3>
          <p dir="auto" className="mt-1 leading-relaxed text-mist">{pickText(e.body, lang)}</p>
          <p className="mt-1 text-xs text-mist">
            {e.source ? `Source: ${e.source.reference}` : null}
            {showClaimLinks && e.claim ? (
              <>
                {" · "}
                <Link href={`/claims/${e.claim.slug}`} className="text-gold underline-offset-4 hover:underline">Related verdict</Link>
              </>
            ) : null}
          </p>
        </li>
      ))}
    </ol>
  );
}

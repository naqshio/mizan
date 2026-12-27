import type { AnalyticsOverview } from "@mizan/shared";
import { formatCount } from "@/lib/labels";
import { SceneFrame } from "../SceneFrame";

export function Scene05Evidence({ overview, live }: { overview: AnalyticsOverview; live: boolean }) {
  const stats = [
    { label: "Scholar-verified claims", value: overview.published_claims },
    { label: "Primary-source citations", value: overview.citations },
    { label: "Reviewing scholars", value: overview.scholars },
    { label: "Posts scanned (30 days)", value: overview.scanned },
  ];
  return (
    <SceneFrame
      index={4}
      number="05"
      kicker="The Evidence"
      title="Put the line back. Show the source."
      aside={
        <div className="flex flex-col gap-3">
          <dl className="grid grid-cols-2 gap-3">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl border border-line bg-ink/90 p-5">
                <dt className="text-xs uppercase tracking-wider text-mist">{s.label}</dt>
                <dd className="mt-2 font-serif text-4xl tabular-nums text-ivory">{formatCount(s.value)}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-mist">
            {live
              ? "Live counts from the MIZAN database. A zero means nothing has been published or scanned yet."
              : "The database is not connected on this deployment, so these counts are not live."}
          </p>
        </div>
      }
    >
      <p>
        Every MIZAN verdict is written or approved by a named scholar and linked to the Quran, hadith or historical
        record it relies on, with the surrounding text.
      </p>
      <p>
        Where scholars agree, you see one answer. Where the schools of fiqh legitimately differ, you see the common
        ground first, then each position with its own evidence.
      </p>
    </SceneFrame>
  );
}

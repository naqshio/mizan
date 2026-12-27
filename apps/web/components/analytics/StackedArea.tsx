import { pivotSeries, stackedAreas } from "@/lib/analytics/chart";
import type { SeriesRow } from "@mizan/shared";
import { formatCount } from "@/lib/labels";

const PALETTE = ["#D6B46E", "#3CC79A", "#F06A6A", "#A3ADA8", "#8FB8DE", "#C9A0DC", "#E8C07D", "#6FCF97"];
const W = 640;
const H = 220;

function label(slug: string, labels: Record<string, string>): string {
  return labels[slug] ?? slug.replace(/-/g, " ");
}

/** Server-rendered SVG chart with a data table alternative (R3.5). No client JavaScript. */
export function StackedArea({ rows, labels, title, unit }: { rows: SeriesRow[]; labels: Record<string, string>; title: string; unit: string }) {
  const pivot = pivotSeries(rows);
  const { paths, max } = stackedAreas(pivot, W, H);
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="text-sm font-semibold text-ivory">{title}</figcaption>
      {pivot.buckets.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-6 text-sm text-mist">0 {unit} recorded in this period.</p>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-desc`} className="h-auto w-full rounded-lg border border-line bg-ink">
            <desc id={`${id}-desc`}>
              {title}: peak of {formatCount(max)} {unit} per interval across {pivot.categories.length} categories. The table below lists every value.
            </desc>
            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="#24302F" strokeWidth={1} />
            ))}
            {paths.map((p, i) => (
              <path key={p.category} d={p.d} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.75} stroke="#0B1010" strokeWidth={0.5} />
            ))}
          </svg>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-mist" aria-label="Legend">
            {pivot.categories.map((c, i) => (
              <li key={c} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />
                {label(c, labels)}
              </li>
            ))}
          </ul>
          <details className="text-sm">
            <summary className="cursor-pointer text-mist">Show data table</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left">
                <caption className="sr-only">{title}</caption>
                <thead>
                  <tr className="text-mist">
                    <th scope="col" className="py-1 pe-4">Period</th>
                    {pivot.categories.map((c) => (
                      <th key={c} scope="col" className="py-1 pe-4">{label(c, labels)}</th>
                    ))}
                    <th scope="col" className="py-1">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {pivot.buckets.map((b, bi) => (
                    <tr key={b} className="border-t border-line">
                      <th scope="row" className="py-1 pe-4 font-normal text-mist">{b.slice(0, 16).replace("T", " ")}</th>
                      {pivot.values.map((row, ci) => (
                        <td key={ci} className="py-1 pe-4 tabular-nums">{formatCount(row[bi] ?? 0)}</td>
                      ))}
                      <td className="py-1 tabular-nums">{formatCount(pivot.totals[bi] ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </figure>
  );
}

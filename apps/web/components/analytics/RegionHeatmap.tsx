import type { RegionRow } from "@mizan/shared";
import { formatCount } from "@/lib/labels";

const names = new Intl.DisplayNames(["en"], { type: "region" });

function regionName(code: string): string {
  if (code === "ZZ") return "Unattributed";
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Regional heatmap as an intensity grid (R3.6). Regions come only from public, platform-provided
 * signals; everything else is counted as "Unattributed". Buckets under 5 are suppressed by the RPC.
 */
export function RegionHeatmap({ rows }: { rows: RegionRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.detected));
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="text-sm font-semibold text-ivory">Regional heatmap</figcaption>
      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-6 text-sm text-mist">0 regions with at least 5 detections in this period.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map((r) => {
            const intensity = r.detected / max;
            return (
              <li
                key={r.region_code}
                className="flex flex-col rounded-lg border border-line p-3"
                style={{ background: `rgba(214, 180, 110, ${(0.08 + intensity * 0.5).toFixed(2)})` }}
              >
                <span className="text-sm text-ivory">{regionName(r.region_code)}</span>
                <span className="font-serif text-2xl tabular-nums text-ivory">{formatCount(r.detected)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </figure>
  );
}

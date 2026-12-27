import { formatCount } from "@/lib/labels";

export interface BarItem {
  key: string;
  label: string;
  value: number;
  secondary?: { label: string; value: number }[];
}

/** Horizontal bars rendered as an accessible list; the numbers are always visible as text. */
export function BarList({ items, title, empty }: { items: BarItem[]; title: string; empty: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="text-sm font-semibold text-ivory">{title}</figcaption>
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-6 text-sm text-mist">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <li key={i.key} className="flex flex-col gap-1">
              <div className="flex justify-between text-sm">
                <span className="text-ivory">{i.label}</span>
                <span className="tabular-nums text-mist">
                  {formatCount(i.value)}
                  {i.secondary?.map((s) => ` · ${s.label} ${formatCount(s.value)}`).join("")}
                </span>
              </div>
              <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-gold" style={{ width: `${(i.value / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

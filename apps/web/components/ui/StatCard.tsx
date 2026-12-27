import { formatCount } from "@/lib/labels";

export function StatCard({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="rounded-lg border border-line bg-ink p-5">
      <p className="text-xs uppercase tracking-wider text-mist">{label}</p>
      <p className="mt-2 font-serif text-4xl tabular-nums text-ivory">{formatCount(value)}</p>
      {note ? <p className="mt-1 text-xs text-mist">{note}</p> : null}
    </div>
  );
}

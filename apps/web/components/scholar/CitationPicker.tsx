"use client";

import { useEffect, useId, useState } from "react";
import type { PrimarySourceSummary } from "@mizan/shared";

/**
 * Searchable multi-select of primary sources. Selected ids are submitted as repeated hidden
 * inputs named `name`, so it works inside plain server-action forms.
 */
export function CitationPicker({
  name,
  label,
  initial = [],
  onChange,
}: {
  name: string;
  label: string;
  initial?: PrimarySourceSummary[];
  onChange?: (selected: PrimarySourceSummary[]) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PrimarySourceSummary[]>([]);
  const [selected, setSelected] = useState<PrimarySourceSummary[]>(initial);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("loading");
      try {
        const res = await fetch(`/api/scholar/sources?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { items: PrimarySourceSummary[] };
        setResults(body.items);
        setStatus("idle");
      } catch (error) {
        if (!controller.signal.aborted) {
          console.warn("[citation-picker] search failed", error);
          setStatus("error");
        }
      }
    }, 250);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query]);

  const update = (next: PrimarySourceSummary[]) => {
    setSelected(next);
    onChange?.(next);
  };
  const toggle = (item: PrimarySourceSummary) => {
    update(selected.some((s) => s.id === item.id) ? selected.filter((s) => s.id !== item.id) : [...selected, item]);
  };

  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-line p-4">
      <legend className="px-1 text-sm font-medium text-ivory">{label}</legend>
      {selected.map((s) => (
        <input key={s.id} type="hidden" name={name} value={s.id} />
      ))}
      {selected.length > 0 ? (
        <ul aria-label="Selected citations" className="flex flex-wrap gap-2">
          {selected.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => toggle(s)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-gold px-3 text-sm text-gold"
                aria-label={`Remove ${s.reference}`}
              >
                {s.reference} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-mist">No citations attached yet.</p>
      )}
      <label htmlFor={id} className="text-sm text-mist">
        Search by reference or work title
      </label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="min-h-11 rounded-md border border-line bg-ink px-3 text-ivory"
        placeholder="e.g. Quran 5:32, Sahih Muslim"
      />
      <p aria-live="polite" className="text-xs text-mist">
        {status === "loading" ? "Searching…" : status === "error" ? "Search is unavailable right now." : `${results.length} results`}
      </p>
      <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
        {results.map((r) => {
          const checked = selected.some((s) => s.id === r.id);
          return (
            <li key={r.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded px-2 hover:bg-line">
                <input type="checkbox" checked={checked} onChange={() => toggle(r)} className="h-5 w-5 accent-gold" />
                <span className="text-ivory">{r.reference}</span>
                <span className="text-sm text-mist">
                  {r.work_title} · {r.kind}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

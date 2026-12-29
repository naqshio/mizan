"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PrimarySourceSummary } from "@mizan/shared";
import { CitationPicker } from "./CitationPicker";

export interface BatchDraft {
  id: string;
  claimText: string;
  classLabel: string;
  multiPerspective: boolean;
  createdLabel: string;
}

interface Result {
  draftId: string;
  ok: boolean;
  slug: string | null;
  status: string | null;
  error: string | null;
}

/**
 * Multi-select review: tick reviewed consensus drafts, attach primary sources to each, then
 * publish them together. Each draft is still validated and published individually on the server.
 */
export function BatchPublish({ drafts }: { drafts: BatchDraft[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Record<string, PrimarySourceSummary[]>>({});
  const [autoReply, setAutoReply] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ids = Object.keys(selected);
  const missingSources = ids.filter((id) => (selected[id]?.length ?? 0) === 0);
  const canPublish = ids.length > 0 && missingSources.length === 0 && !busy;

  function toggle(id: string, on: boolean) {
    setSelected((prev) => {
      const next = { ...prev };
      if (on) next[id] = prev[id] ?? [];
      else delete next[id];
      return next;
    });
  }

  async function publish() {
    setBusy(true);
    setError(null);
    setResults(null);
    const res = await fetch("/api/scholar/drafts/publish-batch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: ids.map((draftId) => ({ draftId, sourceIds: (selected[draftId] ?? []).map((s) => s.id) })), autoReplyEnabled: autoReply }),
    }).catch(() => null);
    const body = res ? ((await res.json().catch(() => null)) as { results?: Result[]; detail?: string } | null) : null;
    setBusy(false);
    if (!res?.ok || !body?.results) {
      setError(body?.detail ?? "The batch could not be published.");
      return;
    }
    setResults(body.results);
    const published = new Set(body.results.filter((r) => r.ok).map((r) => r.draftId));
    setSelected((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !published.has(id))));
    router.refresh();
  }

  const titleOf = (id: string) => drafts.find((d) => d.id === id)?.claimText ?? id;

  return (
    <div className="flex flex-col gap-4">
      {drafts.length === 0 ? null : (
        <ul className="flex flex-col gap-3">
          {drafts.map((d) => {
            const isSelected = d.id in selected;
            return (
              <li key={d.id} className={`flex flex-col gap-3 rounded-lg border bg-ink p-4 ${isSelected ? "border-gold" : "border-line"}`}>
                <div className="flex flex-wrap items-start gap-3">
                  <label className="flex min-h-11 flex-1 cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={d.multiPerspective}
                      onChange={(e) => toggle(d.id, e.target.checked)}
                      className="mt-1 h-5 w-5 accent-gold"
                      aria-describedby={`draft-meta-${d.id}`}
                    />
                    <span className="flex flex-col gap-1">
                      <span className="text-ivory">{d.claimText}</span>
                      <span id={`draft-meta-${d.id}`} className="text-xs text-mist">
                        {d.classLabel} · draft since {d.createdLabel}
                        {d.multiPerspective ? " · needs each school's position, publish it in the studio" : ""}
                      </span>
                    </span>
                  </label>
                  <Link href={`/scholar/studio/drafts/${d.id}`} className="inline-flex min-h-11 items-center text-sm text-gold underline underline-offset-4">
                    Open in studio
                  </Link>
                </div>
                {isSelected ? (
                  <CitationPicker
                    name={`batch-${d.id}`}
                    label="Primary sources for this draft (at least one)"
                    onChange={(list) => setSelected((prev) => ({ ...prev, [d.id]: list }))}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-col gap-3 rounded-lg border border-line p-4">
        <label className="flex min-h-11 items-center gap-2 text-ivory">
          <input type="checkbox" checked={autoReply} onChange={(e) => setAutoReply(e.target.checked)} className="accent-gold" />
          Allow the scanner to auto-reply with these verdicts
        </label>
        <p className="text-xs text-mist" aria-live="polite">
          {ids.length} selected
          {missingSources.length > 0 ? ` · ${missingSources.length} still need a primary source` : ""}
        </p>
        <button type="button" disabled={!canPublish} onClick={() => void publish()} className="min-h-12 self-start rounded-full bg-gold px-6 font-semibold text-obsidian disabled:opacity-50">
          {busy ? "Publishing…" : "Batch Approve & Publish Selected Drafts"}
        </button>
        {error ? <p role="alert" className="text-sm text-crimson">{error}</p> : null}
        {results ? (
          <ul aria-label="Batch results" className="flex flex-col gap-1 text-sm">
            {results.map((r) => (
              <li key={r.draftId} className={r.ok ? "text-jade" : "text-crimson"}>
                {r.ok ? "✓" : "✗"} {titleOf(r.draftId)}
                {r.ok && r.slug ? (
                  <>
                    {" · "}
                    {r.status === "in_review" ? "awaiting second approval" : <Link href={`/claims/${r.slug}`} className="underline underline-offset-4">published</Link>}
                  </>
                ) : (
                  ` · ${r.error ?? "failed"}`
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

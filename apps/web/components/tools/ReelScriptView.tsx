"use client";

import { useState } from "react";

interface Script {
  duration: number;
  hook: string;
  beats: string[];
  sourceLine: string;
  cta: string;
  wordCount: number;
  estimatedSeconds: number;
}

export function ReelScriptView({ slug }: { slug: string }) {
  const [duration, setDuration] = useState<15 | 30 | 60>(30);
  const [script, setScript] = useState<Script | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function generate(d: 15 | 30 | 60) {
    setDuration(d);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/script", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, duration: d, lang: document.documentElement.lang || "en" }),
      });
      const body = (await res.json()) as Script & { detail?: string };
      if (!res.ok) setError(body.detail ?? "Script generation failed.");
      else setScript(body);
    } finally {
      setBusy(false);
    }
  }

  const text = script ? [script.hook, ...script.beats, script.sourceLine, script.cta].filter(Boolean).join("\n\n") : "";

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Duration" className="flex gap-2">
        {([15, 30, 60] as const).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={duration === d && script !== null}
            disabled={busy}
            onClick={() => generate(d)}
            className={`min-h-11 rounded-full border px-5 ${duration === d && script ? "border-gold bg-gold text-obsidian" : "border-line text-ivory"}`}
          >
            {d}s
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {error ? <p role="alert" className="text-crimson">{error}</p> : null}
        {script ? (
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-ink p-5">
            <p className="text-xs text-mist">
              {script.wordCount} words · about {script.estimatedSeconds}s spoken · built only from the scholar-approved text
            </p>
            <pre className="whitespace-pre-wrap font-sans text-ivory" dir="auto">{text}</pre>
            <button type="button" onClick={() => navigator.clipboard.writeText(text)} className="min-h-11 self-start rounded-full border border-line px-4 text-sm text-ivory">
              Copy script
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

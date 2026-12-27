"use client";

import Link from "next/link";
import { useId, useState, type ChangeEvent } from "react";
import { formatSeconds } from "@/lib/transcript";

interface Finding {
  text: string;
  start: number | null;
  end: number | null;
  status: "matched" | "possible_match" | "not_yet_verified" | "paused";
  slug: string | null;
  verdict: string | null;
  summary: string | null;
  similarity: number | null;
}
interface Result {
  segments: number;
  splitter: "ai" | "sentences";
  findings: Finding[];
}

const STATUS: Record<Finding["status"], { label: string; tone: string }> = {
  matched: { label: "Scholar-verified answer available", tone: "border-jade text-jade" },
  possible_match: { label: "Possibly related verdict", tone: "border-gold text-gold" },
  not_yet_verified: { label: "Not yet verified", tone: "border-line text-mist" },
  paused: { label: "AI paused: exact matches only", tone: "border-line text-mist" },
};

const MAX_BYTES = 200 * 1024;

export function TranscriptAnalyzer() {
  const id = useId();
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    setError(null);
    if (!/\.(srt|vtt|txt)$/i.test(file.name)) return setError("Choose a .srt, .vtt or .txt file.");
    if (file.size > MAX_BYTES) return setError("The file is larger than 200 KB.");
    setBusy(true);
    try {
      const content = await file.text();
      const res = await fetch("/api/v1/transcript", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content, filename: file.name, lang: document.documentElement.lang || "en" }),
      });
      const body = (await res.json()) as Result & { detail?: string };
      if (!res.ok) setError(body.detail ?? "Analysis failed.");
      else setResult(body);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="font-semibold text-ivory">
          Caption or transcript file (.srt, .vtt, .txt · max 200 KB)
        </label>
        <input id={id} type="file" accept=".srt,.vtt,.txt,text/plain,text/vtt" onChange={onFile} disabled={busy} className="text-ivory file:me-4 file:min-h-11 file:rounded-full file:border-0 file:bg-gold file:px-5 file:font-semibold file:text-obsidian" />
      </div>
      <div aria-live="polite" aria-busy={busy}>
        {busy ? <p className="text-mist">Analyzing captions…</p> : null}
        {error ? <p role="alert" className="text-crimson">{error}</p> : null}
        {result ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-mist">
              {result.segments} caption segments · {result.findings.length} checkable claims ·{" "}
              {result.splitter === "ai" ? "claims extracted with AI assistance" : "claims extracted by sentence"}
            </p>
            {result.findings.length === 0 ? <p className="text-ivory">No checkable claims were found in this file.</p> : null}
            <ol className="flex flex-col gap-3">
              {result.findings.map((f, i) => (
                <li key={i} className="flex flex-col gap-2 rounded-xl border border-line bg-ink p-4">
                  <p className="flex flex-wrap items-center gap-3 text-xs">
                    {f.start !== null ? <span className="font-mono text-mist">{formatSeconds(f.start)}–{formatSeconds(f.end)}</span> : null}
                    <span className={`rounded-full border px-2 py-0.5 ${STATUS[f.status].tone}`}>{STATUS[f.status].label}</span>
                  </p>
                  <p dir="auto" className="text-ivory">“{f.text}”</p>
                  {f.summary ? <p dir="auto" className="text-sm text-mist">{f.summary}</p> : null}
                  {f.slug ? (
                    <Link href={`/claims/${f.slug}`} className="text-sm text-gold underline-offset-4 hover:underline">
                      Open the verdict and sources
                    </Link>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </div>
  );
}

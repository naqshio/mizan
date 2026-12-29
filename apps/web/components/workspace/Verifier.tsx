"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import type { VerifyResponse } from "@mizan/shared";
import { ReadAloudButton } from "@/components/ui/ReadAloudButton";
import { VERDICT_LABELS } from "@/lib/labels";

export interface VerifierLabels {
  placeholder: string;
  submit: string;
  checking: string;
  matched: string;
  possible: string;
  unknown: string;
  unknownBody: string;
  paused: string;
  sources: string;
}

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "result"; data: VerifyResponse; lang: string };

const URL_ONLY = /^https?:\/\/\S+$/i;

const QUOTE_LABELS: Record<NonNullable<VerifyResponse["quote"]>["verdict"], string> = {
  authentic: "Authentic quote",
  misattributed: "Misattributed",
  fabricated: "Fabricated quote",
  out_of_context: "Quoted out of context",
  unverified: "Quote not yet verified",
};

function ConfidenceAudit({ data }: { data: VerifyResponse }) {
  const rows: [string, string][] = [
    ["Match method", data.method === "none" ? "No match" : data.method],
    ["Similarity", data.similarity === null ? "n/a" : `${Math.round(data.similarity * 100)}%`],
    ["Primary citations", String(data.audit.citationCount)],
    ["Scholar approvals", String(data.audit.approvals)],
    ["Last reviewed", data.audit.lastReviewedAt ? new Date(data.audit.lastReviewedAt).toUTCString() : "n/a"],
    ["Sent to scholar review", data.audit.alertQueued ? "Yes" : "No"],
    ["AI used for this lookup", data.audit.aiUsed ? "Embedding only (no verdict)" : "No (database only)"],
  ];
  return (
    <details className="rounded-lg border border-line bg-obsidian p-4" open>
      <summary className="cursor-pointer text-sm font-semibold text-ivory">Confidence audit</summary>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-line/60 py-1">
            <dt className="text-mist">{k}</dt>
            <dd className="text-ivory">{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function Result({ data, labels, lang }: { data: VerifyResponse; labels: VerifierLabels; lang: string }) {
  const claim = data.claim;
  const statusLabel =
    data.status === "matched" ? labels.matched : data.status === "possible_match" ? labels.possible : data.status === "paused" ? labels.paused : labels.unknown;
  const tone = data.status === "matched" ? "border-jade text-jade" : data.status === "possible_match" ? "border-gold text-gold" : "border-line text-mist";

  return (
    <div className="flex flex-col gap-5">
      <p className={`inline-flex w-fit items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold ${tone}`}>
        <span aria-hidden="true">{data.status === "matched" ? "✓" : data.status === "possible_match" ? "≈" : "?"}</span>
        {statusLabel}
      </p>

      {data.quote ? (
        <p className="text-sm text-ivory">
          <span className="font-semibold">{QUOTE_LABELS[data.quote.verdict]}</span>
          {data.quote.attributedTo ? <span className="text-mist"> · attributed to {data.quote.attributedTo}</span> : null}
        </p>
      ) : null}

      {claim ? (
        <article className="flex flex-col gap-4 rounded-xl border border-line bg-ink p-6">
          <p className="text-xs uppercase tracking-widest text-gold">Verdict · {VERDICT_LABELS[claim.verdict]}</p>
          <h3 dir="auto" className="font-serif text-2xl text-ivory">
            {claim.claimText}
          </h3>
          <p dir="auto" className="leading-relaxed text-ivory">
            {claim.summary}
          </p>
          <ReadAloudButton text={`${claim.claimText}. ${claim.summary}`} lang={lang} label="Listen / Read aloud" />
          {claim.approvedBy ? (
            <p className="text-sm text-mist">
              Verified by{" "}
              <Link href={`/scholars/${claim.approvedBy.slug}`} className="text-ivory underline-offset-4 hover:underline">
                {claim.approvedBy.title} {claim.approvedBy.name}
              </Link>
              , {claim.approvedBy.institution} · {new Date(claim.publishedAt).toLocaleDateString()}
            </p>
          ) : null}
          {claim.citations.length > 0 ? (
            <div>
              <p className="text-sm font-semibold text-ivory">{labels.sources}</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {claim.citations.map((c) => (
                  <li key={c.id} className="rounded-full border border-line px-3 py-1 text-sm text-mist">
                    {c.reference}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Link href={`/claims/${claim.slug}`} className="inline-flex min-h-11 items-center rounded-full bg-gold px-5 font-semibold text-obsidian">
              Full context and sources
            </Link>
            <a href={claim.cardUrl} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center rounded-full border border-line px-5 text-ivory">
              Evidence card
            </a>
          </div>
        </article>
      ) : (
        <div className="rounded-xl border border-dashed border-line p-6">
          <p className="text-ivory">{data.status === "paused" ? labels.paused : labels.unknownBody}</p>
          <div className="mt-3">
            <ReadAloudButton text={data.status === "paused" ? labels.paused : labels.unknownBody} lang={lang} label="Listen / Read aloud" />
          </div>
          {data.candidates.length > 0 ? (
            <div className="mt-4">
              <p className="text-sm text-mist">Related published claims:</p>
              <ul className="mt-2 flex flex-col gap-1">
                {data.candidates.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/claims/${c.slug}`} className="text-sm text-gold underline-offset-4 hover:underline">
                      {c.slug.replace(/-/g, " ")}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
      <ConfidenceAudit data={data} />
    </div>
  );
}

export function Verifier({ labels, initialText = "" }: { labels: VerifierLabels; initialText?: string }) {
  const id = useId();
  const [input, setInput] = useState(initialText);
  const [state, setState] = useState<State>({ kind: "idle" });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = input.trim();
    if (value.length < 8) {
      setState({ kind: "error", message: "Paste at least a full sentence or a post link." });
      return;
    }
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/v1/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(URL_ONLY.test(value) ? { url: value, lang: document.documentElement.lang || "en" } : { text: value.slice(0, 4000), lang: document.documentElement.lang || "en" }),
      });
      const body = (await res.json()) as VerifyResponse | { detail?: string; title?: string };
      if (!res.ok || !("status" in body) || typeof body.status !== "string") {
        const problem = body as { detail?: string; title?: string };
        setState({ kind: "error", message: problem.detail ?? problem.title ?? "Verification failed. Try again." });
        return;
      }
      setState({ kind: "result", data: body as VerifyResponse, lang: document.documentElement.lang || "en" });
    } catch {
      setState({ kind: "error", message: "Network error. Check your connection and try again." });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor={id} className="sr-only">
          {labels.placeholder}
        </label>
        <textarea
          id={id}
          dir="auto"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={4000}
          rows={5}
          placeholder={labels.placeholder}
          className="w-full rounded-xl border border-line bg-ink p-4 text-lg text-ivory placeholder:text-mist"
        />
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs text-mist">{input.length}/4000</span>
          <button
            type="submit"
            disabled={state.kind === "loading"}
            className="min-h-12 rounded-full bg-gold px-8 font-semibold text-obsidian disabled:opacity-60"
          >
            {state.kind === "loading" ? labels.checking : labels.submit}
          </button>
        </div>
      </form>
      <div aria-live="polite" aria-busy={state.kind === "loading"}>
        {state.kind === "error" ? (
          <p role="alert" className="text-crimson">
            {state.message}
          </p>
        ) : null}
        {state.kind === "result" ? <Result data={state.data} labels={labels} lang={state.lang} /> : null}
      </div>
    </div>
  );
}

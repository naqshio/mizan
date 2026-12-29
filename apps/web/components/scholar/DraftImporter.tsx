"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ChangeEvent } from "react";

const EXAMPLE = `{
  "drafts": [
    {
      "slug": "example-viral-claim",
      "claimText": "The claim exactly as it circulates",
      "claimClass": "muttafiqa",
      "verdict": "distorted",
      "summary": "What the primary sources say, in plain language.",
      "counterNarrative": "Optional respectful response.",
      "categorySlug": "misquoted-verse",
      "isMisconception": true,
      "reviewNotes": "Sources to attach before publishing."
    }
  ]
}`;

type State = { kind: "idle" } | { kind: "busy" } | { kind: "error"; message: string } | { kind: "done"; inserted: number; skipped: string[] };

/** Structured JSON bulk-draft uploader. Drafts stay private until reviewed and published. */
export function DraftImporter() {
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) return setState({ kind: "error", message: "The file is larger than 512 KB." });
    setText(await file.text());
  }

  async function submit() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setState({ kind: "error", message: "This is not valid JSON." });
      return;
    }
    const body = Array.isArray(parsed) ? { drafts: parsed } : parsed;
    setState({ kind: "busy" });
    const res = await fetch("/api/scholar/drafts/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const out = res ? ((await res.json().catch(() => null)) as { inserted?: number; skipped?: string[]; detail?: string; issues?: { path: string; message: string }[] } | null) : null;
    if (!res?.ok || typeof out?.inserted !== "number") {
      const issue = out?.issues?.[0];
      setState({ kind: "error", message: issue ? `${issue.path.replace(/^body\./, "")}: ${issue.message}` : out?.detail ?? "The import failed." });
      return;
    }
    setState({ kind: "done", inserted: out.inserted, skipped: out.skipped ?? [] });
    setText("");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={`${id}-file`} className="text-sm font-medium text-ivory">
        Upload a .json file or paste drafts below (up to 50 per import)
      </label>
      <input id={`${id}-file`} type="file" accept=".json,application/json" onChange={onFile} className="text-ivory file:me-4 file:min-h-11 file:rounded-full file:border-0 file:bg-line file:px-4 file:text-ivory" />
      <label htmlFor={`${id}-json`} className="sr-only">
        Drafts JSON
      </label>
      <textarea
        id={`${id}-json`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={10}
        spellCheck={false}
        placeholder={EXAMPLE}
        className="rounded-md border border-line bg-ink p-3 font-mono text-xs text-ivory"
      />
      <details className="text-sm text-mist">
        <summary className="cursor-pointer">Format</summary>
        <p className="mt-2">
          Required: slug, claimText, claimClass (muttafiqa or ikhtilafi), verdict, summary. Optional: commonGround,
          counterNarrative, individualVsReligion, individualAct, viralFragment, categorySlug, isMisconception, reviewNotes.
          Existing slugs are skipped. Primary sources are attached when you publish.
        </p>
        <pre tabIndex={0} role="region" aria-label="Example import file" className="mt-2 overflow-x-auto rounded-md border border-line bg-ink p-3 text-xs text-ivory">
          {EXAMPLE}
        </pre>
      </details>
      <button type="button" disabled={!text.trim() || state.kind === "busy"} onClick={() => void submit()} className="min-h-11 self-start rounded-full border border-gold px-5 text-sm text-gold disabled:opacity-50">
        {state.kind === "busy" ? "Importing…" : "Import drafts"}
      </button>
      <p aria-live="polite" className={state.kind === "error" ? "text-sm text-crimson" : "text-sm text-jade"}>
        {state.kind === "error" ? state.message : null}
        {state.kind === "done" ? `${state.inserted} drafts imported${state.skipped.length ? `; skipped existing slugs: ${state.skipped.join(", ")}` : ""}.` : null}
      </p>
    </div>
  );
}

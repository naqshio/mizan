"use client";

import { useState, type FormEvent } from "react";
import { REPORT_CATEGORIES } from "@mizan/shared/constants";

const LABELS: Record<(typeof REPORT_CATEGORIES)[number], string> = {
  misinformation: "Misinformation about Islam",
  islamophobia: "Anti-Muslim hate or dehumanization",
  fake_quote: "Fake or misattributed quote",
  other: "Something else",
};

export function ReportForm() {
  const [status, setStatus] = useState<{ kind: "idle" | "sending" | "done" | "error"; message?: string }>({ kind: "idle" });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const url = String(data.get("url") ?? "").trim();
    setStatus({ kind: "sending" });
    const res = await fetch("/api/v1/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...(url ? { url } : {}),
        description: String(data.get("description") ?? ""),
        category: String(data.get("category") ?? "other"),
        website: String(data.get("website") ?? ""),
      }),
    }).catch(() => null);
    if (res?.ok) {
      setStatus({ kind: "done", message: "Thank you. The report is in the private review queue." });
      e.currentTarget.reset();
      return;
    }
    const body = res ? ((await res.json().catch(() => null)) as { detail?: string; issues?: { message: string }[] } | null) : null;
    setStatus({ kind: "error", message: body?.issues?.[0]?.message ?? body?.detail ?? "The report could not be sent." });
  }

  const field = "min-h-11 rounded-md border border-line bg-ink px-3 py-2 text-ivory";
  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="r-url" className="text-sm font-medium">Link to the post (optional)</label>
        <input id="r-url" name="url" type="url" inputMode="url" className={field} placeholder="https://" />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="r-cat" className="text-sm font-medium">What kind of problem is it?</label>
        <select id="r-cat" name="category" className={field} defaultValue="misinformation">
          {REPORT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{LABELS[c]}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="r-desc" className="text-sm font-medium">What does it claim? (10-2000 characters)</label>
        <textarea id="r-desc" name="description" required minLength={10} maxLength={2000} rows={5} dir="auto" className={field} />
      </div>
      {/* Honeypot: hidden from people and assistive tech; bots tend to fill it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="r-website">Website</label>
        <input id="r-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <p aria-live="polite" className={status.kind === "error" ? "text-crimson" : "text-jade"}>{status.message ?? ""}</p>
      <button type="submit" disabled={status.kind === "sending"} className="min-h-12 self-start rounded-full bg-gold px-8 font-semibold text-obsidian disabled:opacity-60">
        {status.kind === "sending" ? "Sending…" : "Send report"}
      </button>
    </form>
  );
}

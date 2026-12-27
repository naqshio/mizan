"use client";

import { useState, type FormEvent } from "react";
import { BUDGET_BANDS } from "@mizan/shared/constants";

const BUDGET_LABELS: Record<(typeof BUDGET_BANDS)[number], string> = {
  under_5k: "Under USD 5k",
  "5k_25k": "USD 5k to 25k",
  "25k_100k": "USD 25k to 100k",
  over_100k: "Over USD 100k",
  not_sure: "Not sure yet",
};

export function InquiryForm() {
  const [state, setState] = useState<{ kind: "idle" | "sending" | "done" | "error"; message?: string }>({ kind: "idle" });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const organization = String(d.get("organization") ?? "").trim();
    setState({ kind: "sending" });
    const res = await fetch("/api/v1/inquiries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: String(d.get("name") ?? ""),
        email: String(d.get("email") ?? ""),
        ...(organization ? { organization } : {}),
        budgetBand: String(d.get("budgetBand") ?? "not_sure"),
        message: String(d.get("message") ?? ""),
        website: String(d.get("website") ?? ""),
      }),
    }).catch(() => null);
    if (res?.ok) {
      form.reset();
      setState({ kind: "done", message: "Thank you. NAQSHIO will reply by email." });
      return;
    }
    const body = res ? ((await res.json().catch(() => null)) as { detail?: string; issues?: { message: string; path: string }[] } | null) : null;
    const issue = body?.issues?.[0];
    setState({ kind: "error", message: issue ? `${issue.path.replace("body.", "")}: ${issue.message}` : body?.detail ?? "The inquiry could not be sent." });
  }

  const field = "min-h-11 rounded-md border border-line bg-ink px-3 py-2 text-ivory";
  return (
    <form onSubmit={submit} className="relative grid gap-4 md:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="iq-name" className="text-sm font-medium">Name</label>
        <input id="iq-name" name="name" required minLength={2} maxLength={120} autoComplete="name" className={field} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="iq-email" className="text-sm font-medium">Email</label>
        <input id="iq-email" name="email" type="email" required autoComplete="email" className={field} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="iq-org" className="text-sm font-medium">Organization (optional)</label>
        <input id="iq-org" name="organization" maxLength={160} autoComplete="organization" className={field} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="iq-budget" className="text-sm font-medium">Budget</label>
        <select id="iq-budget" name="budgetBand" defaultValue="not_sure" className={field}>
          {BUDGET_BANDS.map((b) => (
            <option key={b} value={b}>{BUDGET_LABELS[b]}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5 md:col-span-2">
        <label htmlFor="iq-msg" className="text-sm font-medium">What would you like to build? (20-4000 characters)</label>
        <textarea id="iq-msg" name="message" required minLength={20} maxLength={4000} rows={6} className={field} />
      </div>
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="iq-website">Website</label>
        <input id="iq-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-3 md:col-span-2">
        <p aria-live="polite" className={state.kind === "error" ? "text-crimson" : "text-jade"}>{state.message ?? ""}</p>
        <button type="submit" disabled={state.kind === "sending"} className="min-h-12 self-start rounded-full bg-gold px-8 font-semibold text-obsidian disabled:opacity-60">
          {state.kind === "sending" ? "Sending…" : "Commission NAQSHIO"}
        </button>
      </div>
    </form>
  );
}

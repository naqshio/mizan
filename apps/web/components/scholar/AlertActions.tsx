"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Lock = "open" | "mine" | "locked";

export function AlertActions({ id, lock }: { id: string; lock: Lock }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function act(action: "claim" | "release" | "dismiss", reason?: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/scholar/alerts/${id}/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(reason ? { reason } : {}),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null;
        setMessage(body?.detail ?? "The action failed.");
        return;
      }
      if (action === "claim") router.push(`/scholar/studio/${id}`);
      else router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const button = "min-h-11 rounded-full border px-4 text-sm disabled:opacity-60";
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {lock === "open" ? (
          <button type="button" disabled={busy} onClick={() => act("claim")} className={`${button} border-gold bg-gold text-obsidian`}>
            Resolve
          </button>
        ) : null}
        {lock === "mine" ? (
          <>
            <Link href={`/scholar/studio/${id}`} className={`${button} inline-flex items-center border-gold text-gold`}>
              Continue in studio
            </Link>
            <button type="button" disabled={busy} onClick={() => act("release")} className={`${button} border-line text-ivory`}>
              Release
            </button>
          </>
        ) : null}
        {lock === "locked" ? <span className="text-sm text-mist">Another scholar is working on this</span> : null}
        {lock !== "locked" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const reason = window.prompt("Why should this alert be dismissed? (spam, not a claim, duplicate…)");
              if (reason && reason.trim().length >= 5) void act("dismiss", reason.trim());
            }}
            className={`${button} border-line text-mist`}
          >
            Dismiss
          </button>
        ) : null}
      </div>
      {message ? (
        <p role="alert" className="text-xs text-crimson">
          {message}
        </p>
      ) : null}
    </div>
  );
}

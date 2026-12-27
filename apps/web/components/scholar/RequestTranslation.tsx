"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const LANGS = [
  ["ur", "Urdu"],
  ["ar", "Arabic"],
  ["fr", "French"],
  ["id", "Indonesian"],
  ["tr", "Turkish"],
] as const;

export function RequestTranslation({ slug, existing }: { slug: string; existing: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {LANGS.filter(([code]) => !existing.includes(code)).map(([code, name]) => (
          <button
            key={code}
            type="button"
            disabled={busy !== null}
            onClick={async () => {
              setBusy(code);
              setError(null);
              const res = await fetch("/api/scholar/drafts/translate", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ slug, lang: code }),
              });
              setBusy(null);
              if (!res.ok) {
                const body = (await res.json().catch(() => null)) as { detail?: string } | null;
                setError(body?.detail ?? "Translation failed");
                return;
              }
              router.refresh();
            }}
            className="min-h-11 rounded-full border border-line px-4 text-sm text-ivory disabled:opacity-60"
          >
            {busy === code ? "Translating…" : `Machine-translate to ${name}`}
          </button>
        ))}
      </div>
      {error ? <p role="alert" className="text-xs text-crimson">{error}</p> : null}
    </div>
  );
}

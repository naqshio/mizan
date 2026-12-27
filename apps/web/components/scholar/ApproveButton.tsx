"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ApproveButton({ id }: { id: string }) {
  const router = useRouter();
  const [autoReply, setAutoReply] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex min-h-11 items-center gap-2 text-sm text-ivory">
        <input type="checkbox" checked={autoReply} onChange={(e) => setAutoReply(e.target.checked)} className="accent-gold" />
        Allow auto-replies
      </label>
      <button
        type="button"
        onClick={async () => {
          const res = await fetch(`/api/scholar/claims/${id}/approve`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ autoReply }),
          });
          if (res.ok) router.refresh();
          else setError("Approval failed.");
        }}
        className="min-h-11 rounded-full bg-gold px-5 font-semibold text-obsidian"
      >
        Approve and publish
      </button>
      {error ? <span role="alert" className="text-xs text-crimson">{error}</span> : null}
    </div>
  );
}

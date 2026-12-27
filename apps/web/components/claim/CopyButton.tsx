"use client";

import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
      className="min-h-11 rounded-full border border-line px-4 text-sm text-ivory hover:border-gold"
    >
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}

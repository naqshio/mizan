"use client";

import { useEffect, useState } from "react";

/**
 * Persistent floating pill that jumps past Act I (R1.3). Moves keyboard focus to the workspace
 * landmark, not just the scroll position, and hides once the workspace is on screen.
 */
export function SkipToWorkspace({ label, targetId = "workspace" }: { label: string; targetId?: string }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setHidden(Boolean(entry && entry.boundingClientRect.top < window.innerHeight * 0.5)), {
      threshold: [0, 0.1],
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  return (
    <a
      href={`#${targetId}`}
      onClick={(e) => {
        const target = document.getElementById(targetId);
        if (!target) return;
        e.preventDefault();
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        target.focus({ preventScroll: true });
        history.replaceState(null, "", `#${targetId}`);
      }}
      aria-hidden={hidden ? true : undefined}
      tabIndex={hidden ? -1 : 0}
      className={`fixed bottom-6 right-6 z-50 inline-flex min-h-12 items-center gap-2 rounded-full border border-gold/70 bg-obsidian/90 px-5 text-sm font-semibold text-gold shadow-lg backdrop-blur transition-[opacity,transform] duration-300 ease-mizan hover:bg-gold hover:text-obsidian rtl:left-6 rtl:right-auto ${
        hidden ? "pointer-events-none translate-y-4 opacity-0" : "opacity-100"
      }`}
    >
      {label}
      <span aria-hidden="true">↓</span>
    </a>
  );
}

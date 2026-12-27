"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { isActiveTab, type ConsoleNavItem } from "./console-tabs";

export type { ConsoleNavItem };

/**
 * Instant console tabs with stale-while-revalidate, built on the Next.js client router cache
 * (no extra data library and no duplicate API endpoints):
 *
 * 1. Warm: every tab's full server payload is prefetched when the nav mounts, and again on hover
 *    or focus, so a tab click renders from memory without a server round trip.
 * 2. Serve stale: next.config.ts `experimental.staleTimes` keeps visited and prefetched tabs
 *    in the client cache, so switching back and forth is instant.
 * 3. Revalidate: after a tab renders from cache, router.refresh() fetches fresh counts in a
 *    background transition. The visible page stays interactive and client state (half-filled
 *    studio forms) is preserved; React swaps in the new numbers when they arrive.
 *
 * Server actions call revalidatePath, which also invalidates the affected cached tabs.
 */

/** Tabs revalidated more recently than this are not refetched on arrival. */
const FRESH_MS = 10_000;
/** Returning to the browser tab after this long refreshes the current console page. */
const FOCUS_STALE_MS = 30_000;

const revalidatedAt = new Map<string, number>();
// The first console render after a full page load is server-rendered and therefore fresh.
let booted = false;

export function useConsoleRevalidation(): void {
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();

  useEffect(() => {
    const now = Date.now();
    const last = revalidatedAt.get(pathname) ?? 0;
    revalidatedAt.set(pathname, now);
    if (!booted) {
      booted = true;
      return;
    }
    if (now - last < FRESH_MS) return;
    startTransition(() => router.refresh());
  }, [pathname, router]);

  useEffect(() => {
    const onVisible = () => {
      if (document.hidden) return;
      const last = revalidatedAt.get(pathname) ?? 0;
      if (Date.now() - last < FOCUS_STALE_MS) return;
      revalidatedAt.set(pathname, Date.now());
      startTransition(() => router.refresh());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [pathname, router]);
}

export function ConsoleNav({ items, label }: { items: readonly ConsoleNavItem[]; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  useConsoleRevalidation();

  // Warm every tab in the background once the nav is on screen.
  useEffect(() => {
    const warm = () => {
      for (const item of items) router.prefetch(item.href);
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(warm, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 200);
    return () => clearTimeout(id);
  }, [items, router]);

  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-1">
        {items.map((item) => {
          const active = isActiveTab(pathname, item.href, items);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                prefetch={true}
                aria-current={active ? "page" : undefined}
                onPointerEnter={() => router.prefetch(item.href)}
                onFocus={() => router.prefetch(item.href)}
                className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm transition-colors ${
                  active ? "bg-gold text-obsidian" : "text-ivory hover:bg-line"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}


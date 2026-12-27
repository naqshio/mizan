import Link from "next/link";
import { DASHBOARD_WINDOWS, type DashboardWindow } from "@mizan/shared";

export const WINDOW_LABELS: Record<DashboardWindow, string> = {
  "1h": "Last 1 hour",
  "24h": "24 hours",
  "7d": "7 days",
  "30d": "30 days",
  all: "All time",
};

export function WindowFilter({ current, basePath }: { current: DashboardWindow; basePath: string }) {
  return (
    <nav aria-label="Time window">
      <ul className="flex flex-wrap gap-2">
        {DASHBOARD_WINDOWS.map((w) => {
          const active = w === current;
          return (
            <li key={w}>
              <Link
                href={`${basePath}?window=${w}`}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${
                  active ? "border-gold bg-gold text-obsidian" : "border-line text-ivory hover:bg-line"
                }`}
              >
                {WINDOW_LABELS[w]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

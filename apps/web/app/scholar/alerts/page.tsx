import { AlertActions } from "@/components/scholar/AlertActions";
import { RealtimeRefresh } from "@/components/scholar/RealtimeRefresh";
import { EmptyState, ErrorNotice, NotConfigured } from "@/components/ui/states";
import { requireRole } from "@/lib/auth";
import { PLATFORM_LABELS, formatCount, formatDate } from "@/lib/labels";
import { listOpenAlerts, lockState, type AlertRow } from "@/lib/scholar/alerts";
import { createServerSupabase } from "@/lib/supabase/server";

const ORIGIN_LABELS: Record<AlertRow["origin"], string> = {
  scanner: "Scanner",
  verifier: "Public verifier",
  report: "Community report",
};

export default async function AlertsPage() {
  const [user, supabase] = await Promise.all([requireRole("scholar"), createServerSupabase()]);
  if (!supabase) return <NotConfigured feature="The alert queue" />;

  let alerts: AlertRow[] = [];
  let failure: string | null = null;
  try {
    alerts = await listOpenAlerts(supabase);
  } catch (error) {
    failure = error instanceof Error ? error.message : "Unknown error";
  }

  return (
    <div className="flex flex-col gap-6">
      <RealtimeRefresh table="scholar_alerts" channel="scholar-alert-queue" />
      <header>
        <h1 className="font-serif text-3xl">Alert queue</h1>
        <p className="text-mist">
          Claims MIZAN could not match to a published verdict. Nothing here is replied to until a scholar publishes a
          verified response. Ordered by how often the claim was seen.
        </p>
      </header>
      {failure ? <ErrorNotice message={failure} /> : null}
      {!failure && alerts.length === 0 ? (
        <EmptyState title="The queue is empty">New unknown claims from the scanner and public verifier will appear here.</EmptyState>
      ) : null}
      <ol className="flex flex-col gap-4">
        {alerts.map((a) => (
          <li key={a.id} className="rounded-lg border border-line bg-ink p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="text-xs uppercase tracking-wider text-mist">
                  {ORIGIN_LABELS[a.origin]}
                  {a.platform ? ` · ${PLATFORM_LABELS[a.platform]}` : ""} · seen {formatCount(a.occurrence_count)}×
                  {a.category ? ` · ${a.category.label.en ?? a.category.slug}` : ""}
                </p>
                <blockquote dir="auto" className="whitespace-pre-line text-ivory">
                  {a.sample_text}
                </blockquote>
                {a.sample_url ? (
                  <a href={a.sample_url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-gold underline-offset-4 hover:underline">
                    Open original post
                  </a>
                ) : null}
                {a.best_candidate ? (
                  <p className="text-sm text-mist">
                    Closest published claim ({Math.round((a.best_score ?? 0) * 100)}%): {a.best_candidate.claim_text}
                  </p>
                ) : null}
                <p className="text-xs text-mist">
                  First seen {formatDate(a.created_at)} · last seen {formatDate(a.last_seen_at)}
                </p>
              </div>
              <AlertActions id={a.id} lock={lockState(a, user.id)} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

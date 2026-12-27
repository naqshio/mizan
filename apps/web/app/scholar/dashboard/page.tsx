import { DashboardWindow } from "@mizan/shared";
import { WINDOW_LABELS, WindowFilter } from "@/components/scholar/WindowFilter";
import { StatCard } from "@/components/ui/StatCard";
import { ErrorNotice, NotConfigured } from "@/components/ui/states";
import { ContributionsSection, QueuePreview, RepliesSection } from "@/components/scholar/DashboardSections";
import { RealtimeRefresh } from "@/components/scholar/RealtimeRefresh";
import { requireRole } from "@/lib/auth";
import { myContributions, recentReplies } from "@/lib/scholar/activity";
import { listOpenAlerts } from "@/lib/scholar/alerts";
import { loadDashboard } from "@/lib/scholar/dashboard";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function ScholarDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const window = DashboardWindow.catch("24h").parse(params.window);
  const [user, supabase] = await Promise.all([requireRole("scholar"), createServerSupabase()]);
  const [result, replies, myReplies, alerts, contributions] = await Promise.all([
    loadDashboard(window),
    supabase ? recentReplies(supabase, window) : Promise.resolve([]),
    supabase ? recentReplies(supabase, window, { authorId: user.id, limit: 10 }) : Promise.resolve([]),
    supabase ? listOpenAlerts(supabase, 5).catch(() => []) : Promise.resolve([]),
    supabase ? myContributions(supabase, user.id, window) : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <RealtimeRefresh table="scholar_alerts" channel="scholar-dashboard" />
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="font-serif text-3xl">Dashboard</h1>
          <p className="text-mist">Live counts from the scanner, auto-replies and the scholar alert queue.</p>
        </div>
        <WindowFilter current={window} basePath="/scholar/dashboard" />
      </header>

      {result.status === "not-configured" ? <NotConfigured feature="The dashboard" /> : null}
      {result.status === "error" ? <ErrorNotice message={`Could not load the dashboard: ${result.message}`} /> : null}
      {result.status === "ok" ? (
        <>
          <section aria-labelledby="totals-heading" className="flex flex-col gap-4">
            <h2 id="totals-heading" className="text-lg font-semibold">
              Platform activity · {WINDOW_LABELS[window]}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Items scanned" value={result.data.scanned_total} />
              <StatCard label="Posts" value={result.data.scanned_by_kind.post ?? 0} />
              <StatCard label="Reels and videos" value={(result.data.scanned_by_kind.reel ?? 0) + (result.data.scanned_by_kind.video ?? 0)} />
              <StatCard label="Comments" value={result.data.scanned_by_kind.comment ?? 0} />
              <StatCard label="Auto-replies sent" value={result.data.auto_replies} />
              <StatCard label="Pending alerts" value={result.data.pending_alerts} note="Current queue, all time" />
              <StatCard label="Awaiting second approval" value={result.data.awaiting_my_approval} />
            </div>
          </section>
          <section aria-labelledby="mine-heading" className="flex flex-col gap-4">
            <h2 id="mine-heading" className="text-lg font-semibold">
              Your contributions · {WINDOW_LABELS[window]}
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Verdicts published" value={result.data.my_published} />
              <StatCard label="Alerts resolved" value={result.data.my_resolved} />
              <StatCard label="Replies using your verdicts" value={result.data.my_downstream_replies} />
            </div>
          </section>
          <div className="grid gap-8 lg:grid-cols-2">
            <RepliesSection replies={replies} title="Auto-replies sent" empty="No auto-replies in this period" />
            <QueuePreview alerts={alerts} />
          </div>
          <div className="grid gap-8 lg:grid-cols-2">
            <ContributionsSection rows={contributions} />
            <RepliesSection replies={myReplies} title="Replies that used your verdicts" empty="None of your verdicts were used in this period" />
          </div>
        </>
      ) : null}
    </div>
  );
}

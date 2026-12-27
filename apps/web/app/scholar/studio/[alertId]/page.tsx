import { notFound } from "next/navigation";
import { z } from "zod";
import { Studio } from "@/components/scholar/Studio";
import { NotConfigured } from "@/components/ui/states";
import { requireRole } from "@/lib/auth";
import { PLATFORM_LABELS, formatCount, formatDate } from "@/lib/labels";
import { getAlert, lockState } from "@/lib/scholar/alerts";
import { listCategories } from "@/lib/scholar/categories";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function StudioAlertPage({ params }: { params: Promise<{ alertId: string }> }) {
  const { alertId } = await params;
  if (!z.string().uuid().safeParse(alertId).success) notFound();
  const [user, supabase] = await Promise.all([requireRole("scholar"), createServerSupabase()]);
  if (!supabase) return <NotConfigured feature="The studio" />;
  const [alert, categories] = await Promise.all([getAlert(supabase, alertId), listCategories(supabase)]);
  if (!alert) notFound();
  const lock = lockState(alert, user.id);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <h1 className="font-serif text-3xl">Resolve alert and train MIZAN</h1>
        <div className="rounded-lg border border-line bg-ink p-5">
          <p className="text-xs uppercase tracking-wider text-mist">
            {alert.platform ? PLATFORM_LABELS[alert.platform] : alert.origin} · seen {formatCount(alert.occurrence_count)}× · first {formatDate(alert.created_at)}
          </p>
          <blockquote dir="auto" className="mt-2 whitespace-pre-line text-ivory">{alert.sample_text}</blockquote>
          {alert.sample_url ? (
            <a href={alert.sample_url} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-block text-sm text-gold">Inspect the original post</a>
          ) : null}
        </div>
      </header>
      {alert.status === "resolved" || alert.status === "dismissed" ? (
        <p className="text-mist">This alert is already {alert.status}.</p>
      ) : lock === "mine" ? (
        <Studio alertId={alert.id} initialText={alert.sample_text} categories={categories} />
      ) : (
        <p role="status" className="rounded-lg border border-line p-5 text-mist">
          {lock === "locked"
            ? "Another scholar holds this alert for up to 30 minutes."
            : "Claim this alert from the queue first, so two scholars do not work on it at once."}
        </p>
      )}
    </div>
  );
}

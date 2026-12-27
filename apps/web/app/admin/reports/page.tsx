import { z } from "zod";
import { TriageButtons } from "@/components/admin/TriageButtons";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { formatDate } from "@/lib/labels";
import { createServerSupabase } from "@/lib/supabase/server";

const Row = z.object({
  id: z.string().uuid(),
  url: z.string().nullable(),
  description: z.string(),
  category: z.string(),
  status: z.enum(["new", "triaged", "actioned", "rejected"]),
  created_at: z.string(),
});

export default async function ReportsPage() {
  const supabase = await createServerSupabase();
  if (!supabase) return <NotConfigured feature="Community reports" />;
  const { data } = await supabase
    .from("community_reports")
    .select("id, url, description, category, status, created_at")
    .in("status", ["new", "triaged"])
    .order("created_at", { ascending: false })
    .limit(100);
  const reports = z.array(Row).catch([]).parse(data);

  return (
    <section className="flex flex-col gap-6" aria-labelledby="reports-heading">
      <h1 id="reports-heading" className="font-serif text-3xl">Community reports</h1>
      {reports.length === 0 ? <EmptyState title="No open reports">New reports from the public form appear here.</EmptyState> : null}
      <ul className="flex flex-col gap-4">
        {reports.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 rounded-lg border border-line bg-ink p-5">
            <p className="text-xs uppercase tracking-wider text-mist">{r.category} · {r.status} · {formatDate(r.created_at)}</p>
            <p dir="auto" className="whitespace-pre-line text-ivory">{r.description}</p>
            {r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-gold">{r.url}</a> : null}
            <TriageButtons id={r.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}

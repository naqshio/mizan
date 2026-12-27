import { z } from "zod";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { formatDate } from "@/lib/labels";
import { createServerSupabase } from "@/lib/supabase/server";

const Row = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string(),
  organization: z.string().nullable(),
  budget_band: z.string(),
  message: z.string(),
  status: z.string(),
  created_at: z.string(),
});

export default async function InquiriesPage() {
  const supabase = await createServerSupabase();
  if (!supabase) return <NotConfigured feature="Project inquiries" />;
  const { data } = await supabase
    .from("project_inquiries")
    .select("id, name, email, organization, budget_band, message, status, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = z.array(Row).catch([]).parse(data);
  return (
    <section className="flex flex-col gap-6" aria-labelledby="inq-heading">
      <h1 id="inq-heading" className="font-serif text-3xl">Commission inquiries</h1>
      {rows.length === 0 ? <EmptyState title="No inquiries yet">Submissions from the Commission NAQSHIO form appear here.</EmptyState> : null}
      <ul className="flex flex-col gap-4">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 rounded-lg border border-line bg-ink p-5">
            <p className="text-ivory">
              {r.name}
              {r.organization ? ` · ${r.organization}` : ""} · <a href={`mailto:${r.email}`} className="text-gold">{r.email}</a>
            </p>
            <p className="text-xs uppercase tracking-wider text-mist">{r.budget_band} · {r.status} · {formatDate(r.created_at)}</p>
            <p className="whitespace-pre-line text-ivory">{r.message}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

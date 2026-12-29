import Link from "next/link";
import { z } from "zod";
import { ApproveButton } from "@/components/scholar/ApproveButton";
import { BatchPublish } from "@/components/scholar/BatchPublish";
import { DraftImporter } from "@/components/scholar/DraftImporter";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { requireRole } from "@/lib/auth";
import { CLAIM_CLASS_LABELS, formatDate } from "@/lib/labels";
import { listDrafts } from "@/lib/scholar/drafts";
import { createServerSupabase } from "@/lib/supabase/server";

const Pending = z.object({
  id: z.string().uuid(),
  claim_text: z.string(),
  verdict_summary: z.record(z.string(), z.string()),
  author_id: z.string().uuid(),
  created_at: z.string(),
  author: z.object({ display_name: z.string() }).nullable(),
});
const Held = z.object({ id: z.string().uuid(), sample_text: z.string(), claimed_until: z.string().nullable() });

export default async function StudioIndex() {
  const [user, supabase] = await Promise.all([requireRole("scholar"), createServerSupabase()]);
  if (!supabase) return <NotConfigured feature="The studio" />;
  const [pendingRes, heldRes, drafts] = await Promise.all([
    supabase
      .from("verified_claims")
      .select("id, claim_text, verdict_summary, author_id, created_at, author:scholars!verified_claims_author_id_fkey(display_name)")
      .eq("status", "in_review")
      .neq("author_id", user.id)
      .order("created_at"),
    supabase.from("scholar_alerts").select("id, sample_text, claimed_until").eq("status", "claimed").eq("claimed_by", user.id),
    listDrafts(supabase),
  ]);
  const pending = z.array(Pending).catch([]).parse(pendingRes.data);
  const held = z.array(Held).catch([]).parse(heldRes.data);

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl">Studio</h1>
          <p className="text-mist">Resolve alerts, approve colleagues&apos; high-sensitivity verdicts, or publish a new one.</p>
        </div>
        <Link href="/scholar/studio/new" className="inline-flex min-h-11 items-center rounded-full bg-gold px-5 font-semibold text-obsidian">New verdict</Link>
      </header>
      <section className="flex flex-col gap-4" aria-labelledby="held-heading">
        <h2 id="held-heading" className="text-lg font-semibold">Alerts you are working on</h2>
        {held.length === 0 ? <EmptyState title="None">Claim an alert from the queue to start.</EmptyState> : null}
        <ul className="flex flex-col gap-2">
          {held.map((a) => (
            <li key={a.id}>
              <Link href={`/scholar/studio/${a.id}`} className="block rounded-lg border border-line bg-ink p-4 text-ivory hover:border-gold">
                {a.sample_text.slice(0, 200)}
                {a.claimed_until ? <span className="block text-xs text-mist">Held until {formatDate(a.claimed_until)}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-4" aria-labelledby="drafts-heading">
        <h2 id="drafts-heading" className="text-lg font-semibold">Drafts awaiting review</h2>
        <p className="text-sm text-mist">
          Open a draft to review it in full, or tick reviewed consensus drafts, attach their primary sources and publish them
          together.
        </p>
        {drafts.length === 0 ? <EmptyState title="No drafts">Starter, imported and saved drafts appear here until a scholar publishes them.</EmptyState> : null}
        <BatchPublish
          drafts={drafts.map((d) => ({
            id: d.id,
            claimText: d.claim_text,
            classLabel: CLAIM_CLASS_LABELS[d.claim_class],
            multiPerspective: d.claim_class === "ikhtilafi",
            createdLabel: formatDate(d.created_at),
          }))}
        />
      </section>
      <section className="flex flex-col gap-4" aria-labelledby="import-heading">
        <h2 id="import-heading" className="text-lg font-semibold">Bulk draft upload</h2>
        <DraftImporter />
      </section>
      <section className="flex flex-col gap-4" aria-labelledby="approve-heading">
        <h2 id="approve-heading" className="text-lg font-semibold">Awaiting your approval</h2>
        {pending.length === 0 ? <EmptyState title="Nothing to approve">High-sensitivity verdicts from other scholars appear here.</EmptyState> : null}
        <ul className="flex flex-col gap-4">
          {pending.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 rounded-lg border border-line bg-ink p-5">
              <p className="font-serif text-xl text-ivory">{p.claim_text}</p>
              <p className="text-mist">{p.verdict_summary.en}</p>
              <p className="text-xs text-mist">By {p.author?.display_name ?? "a scholar"} · {formatDate(p.created_at)}</p>
              <ApproveButton id={p.id} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

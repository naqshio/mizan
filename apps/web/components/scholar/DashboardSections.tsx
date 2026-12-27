import Link from "next/link";
import type { AlertRow } from "@/lib/scholar/alerts";
import type { ReplyRow } from "@/lib/scholar/activity";
import { PLATFORM_LABELS, formatCount, formatDate } from "@/lib/labels";
import { EmptyState } from "@/components/ui/states";

export function RepliesSection({ replies, title, empty }: { replies: ReplyRow[]; title: string; empty: string }) {
  return (
    <section className="flex flex-col gap-4" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {replies.length === 0 ? <EmptyState title={empty} /> : null}
      <ul className="flex flex-col gap-3">
        {replies.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 rounded-lg border border-line bg-ink p-4">
            <p className="text-xs uppercase tracking-wider text-mist">
              {PLATFORM_LABELS[r.platform]} · {r.posted_at ? formatDate(r.posted_at) : "pending"}
              {r.claim ? (
                <>
                  {" · "}
                  <Link href={`/claims/${r.claim.slug}`} className="normal-case text-gold">verdict</Link>
                </>
              ) : null}
            </p>
            <p dir="auto" className="whitespace-pre-line text-ivory">{r.reply_text}</p>
            <p className="flex flex-wrap gap-4 text-sm">
              {r.reply_url ? <a href={r.reply_url} target="_blank" rel="noopener noreferrer nofollow" className="text-gold">Live reply</a> : null}
              {r.event ? <a href={r.event.url} target="_blank" rel="noopener noreferrer nofollow" className="text-mist">Original post</a> : null}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function QueuePreview({ alerts }: { alerts: AlertRow[] }) {
  return (
    <section className="flex flex-col gap-4" aria-labelledby="queue-preview">
      <div className="flex items-center justify-between">
        <h2 id="queue-preview" className="text-lg font-semibold">Pending unknown alerts</h2>
        <Link href="/scholar/alerts" className="text-sm text-gold">Open the queue</Link>
      </div>
      {alerts.length === 0 ? <EmptyState title="No pending alerts" /> : null}
      <ul className="flex flex-col gap-2">
        {alerts.map((a) => (
          <li key={a.id} className="rounded-lg border border-line bg-ink p-4">
            <p dir="auto" className="line-clamp-2 text-ivory">{a.sample_text}</p>
            <p className="text-xs text-mist">seen {formatCount(a.occurrence_count)}× · {a.status}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ContributionsSection({ rows }: { rows: { slug: string; claim_text: string; status: string; published_at: string | null; replies: { count: number }[] }[] }) {
  return (
    <section className="flex flex-col gap-4" aria-labelledby="contrib-heading">
      <h2 id="contrib-heading" className="text-lg font-semibold">Your verdicts and their impact</h2>
      {rows.length === 0 ? <EmptyState title="No verdicts in this period" /> : null}
      <ul className="flex flex-col gap-2">
        {rows.map((c) => (
          <li key={c.slug} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-ink p-4">
            <Link href={`/claims/${c.slug}`} className="text-ivory hover:text-gold">{c.claim_text}</Link>
            <span className="text-sm text-mist">
              {c.status === "in_review" ? "Awaiting second approval" : c.published_at ? formatDate(c.published_at) : ""} ·{" "}
              {formatCount(c.replies[0]?.count ?? 0)} replies sent (all time)
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

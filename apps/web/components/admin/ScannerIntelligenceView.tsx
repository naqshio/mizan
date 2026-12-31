import Link from "next/link";
import type { ReactNode } from "react";
import { FeedbackButtons } from "@/components/admin/FeedbackButtons";
import { EmptyState, ErrorNotice, NotConfigured } from "@/components/ui/states";
import { formatDate } from "@/lib/labels";
import {
  DAY_OPTIONS,
  FAMILY_ORDER,
  SAFETY_ORDER,
  STANCE_ORDER,
  pct,
  quotaMeters,
  runMode,
  topReasons,
  total,
  withAllKeys,
  type CountRow,
  type Summary,
} from "@/lib/scanner/intelligence";
import type { IntelligenceResult } from "@/lib/scanner/intelligence-data";

const OUTBOX_ORDER = ["shadow", "queued", "sending", "sent", "skipped", "skipped_stale", "failed", "cancelled"] as const;

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-lg border border-line bg-ink p-5">
      <div>
        <h2 id={id} className="font-serif text-xl">{title}</h2>
        {note ? <p className="text-sm text-mist">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Count table with a bar showing each row's share of the total. The numbers carry the meaning; the bar is decoration. */
function CountTable({ caption, rows, label }: { caption: string; rows: CountRow[]; label: (key: string) => string }) {
  const sum = total(rows);
  return (
    <table className="w-full text-left text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="text-mist">
        <tr>
          <th scope="col" className="py-2 pr-4">Name</th>
          <th scope="col" className="py-2 pr-4 text-right">Count</th>
          <th scope="col" className="py-2 pr-4 text-right">Share</th>
          <th scope="col" className="w-1/3 py-2"><span className="sr-only">Bar</span></th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-t border-line">
            <td className="py-2 pr-4 font-mono text-xs text-ivory">{label(r.key)}</td>
            <td className="py-2 pr-4 text-right tabular-nums">{r.count}</td>
            <td className="py-2 pr-4 text-right tabular-nums text-mist">{pct(r.count, sum)}%</td>
            <td className="py-2" aria-hidden="true">
              <div className="h-2 rounded-full bg-obsidian">
                <div className="h-2 rounded-full bg-gold" style={{ width: `${pct(r.count, sum)}%` }} />
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const MODE_TONE = { shadow: "text-gold", dry_run: "text-gold", live: "text-jade", none: "text-mist" } as const;

function ModeSection({ summary }: { summary: Summary }) {
  const mode = runMode(summary.last_run);
  const outbox = withAllKeys(summary.outbox, OUTBOX_ORDER);
  return (
    <Section id="mode-heading" title="Shadow mode and live replies" note={mode.detail}>
      <p className={`text-lg font-semibold ${MODE_TONE[mode.mode]}`}>
        {mode.label}
        {summary.last_run ? <span className="ml-3 text-sm font-normal text-mist">Last run {formatDate(summary.last_run.started_at)} · {summary.last_run.status}</span> : null}
      </p>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Responses by outbox status</caption>
        <thead className="text-mist">
          <tr>
            {outbox.map((r) => (
              <th key={r.key} scope="col" className="py-2 pr-4 font-mono text-xs font-normal">{r.key}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-line">
            {outbox.map((r) => (
              <td key={r.key} className="py-2 pr-4 tabular-nums">{r.count}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="text-xs text-mist">
        <span className="font-mono">shadow</span> rows are responses that would have been sent. They stay unsent when shadow mode is switched off.
      </p>
    </Section>
  );
}

function QuotaSection({ summary }: { summary: Summary }) {
  const meters = quotaMeters(summary.youtube_quota);
  return (
    <Section id="quota-heading" title="YouTube daily quota" note="Counted per Pacific day. YouTube stops for the day when either cap is reached.">
      {summary.youtube_quota === null ? <p className="text-sm text-mist">No YouTube usage recorded today.</p> : null}
      <ul className="flex flex-col gap-4">
        {meters.map((m) => (
          <li key={m.label} className="flex flex-col gap-1">
            <label htmlFor={`meter-${m.unit}`} className="text-sm text-ivory">
              {m.label}: <span className="tabular-nums">{m.used}</span>{m.cap === null ? "" : <> of <span className="tabular-nums">{m.cap}</span></>} {m.unit}
            </label>
            <progress id={`meter-${m.unit}`} className="h-2 w-full" value={m.pct} max={100} aria-valuetext={`${m.pct} percent used`} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function FamilySection({ summary }: { summary: Summary }) {
  const rows = FAMILY_ORDER.map((family) => summary.families.find((f) => f.family === family) ?? { family, classified: 0, assertions: 0, queued: 0, escalated: 0, safety: 0 });
  return (
    <Section id="family-heading" title="Query family performance" note="Of the items each family surfaced, how many were claims being asserted and what the gate did with them.">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Classified items by query family</caption>
          <thead className="text-mist">
            <tr>
              <th scope="col" className="py-2 pr-4">Family</th>
              <th scope="col" className="py-2 pr-4 text-right">Classified</th>
              <th scope="col" className="py-2 pr-4 text-right">Asserting a claim</th>
              <th scope="col" className="py-2 pr-4 text-right">Assertion rate</th>
              <th scope="col" className="py-2 pr-4 text-right">Response queued</th>
              <th scope="col" className="py-2 pr-4 text-right">To scholars</th>
              <th scope="col" className="py-2 text-right">Safety review</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.family} className="border-t border-line">
                <th scope="row" className="py-2 pr-4 font-mono text-xs font-normal text-ivory">{f.family}</th>
                <td className="py-2 pr-4 text-right tabular-nums">{f.classified}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{f.assertions}</td>
                <td className="py-2 pr-4 text-right tabular-nums text-mist">{f.classified === 0 ? "n/a" : `${pct(f.assertions, f.classified)}%`}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{f.queued}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{f.escalated}</td>
                <td className="py-2 text-right tabular-nums">{f.safety}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function RecentSection({ recent }: { recent: Extract<IntelligenceResult, { status: "ok" }>["recent"] }) {
  return (
    <Section id="recent-heading" title="Review recent classifications" note="Your verdicts train the next version of the classifier. One verdict per item; choosing another replaces it.">
      {recent.length === 0 ? <EmptyState title="Nothing classified yet">Classified items appear here after the next scanner run.</EmptyState> : null}
      <ul className="flex flex-col gap-4">
        {recent.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 rounded-lg border border-line p-4">
            <p className="text-xs uppercase tracking-wider text-mist">
              {r.item?.platform ?? "unknown"} · {formatDate(r.created_at)} · <span className="font-mono">{r.stance}</span> · <span className="font-mono">{r.decision}</span>
              {r.safety_category !== "NONE" ? <span className="text-crimson"> · {r.safety_category}</span> : null}
              {r.claim ? <> · claim <span className="font-mono">{r.claim.slug}</span></> : null}
            </p>
            {r.item?.excerpt ? <p dir="auto" className="whitespace-pre-line text-ivory">{r.item.excerpt}</p> : <p className="text-sm text-mist">Excerpt no longer stored.</p>}
            <p className="text-sm text-mist">Reason: {r.decision_reason}</p>
            {r.item?.url ? (
              <a href={r.item.url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-gold underline underline-offset-4">Open the original post</a>
            ) : null}
            <FeedbackButtons id={r.id} current={r.feedback[0]?.verdict ?? null} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Shared by /admin/scanner-intelligence and /scholar/scanner-intelligence. */
export function ScannerIntelligenceView({ result, days, basePath }: { result: IntelligenceResult; days: number; basePath: string }) {
  return (
    <section aria-labelledby="intel-heading" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="intel-heading" className="font-serif text-3xl">Scanner intelligence</h1>
          <p className="text-mist">What the scanner classified, what it skipped and why, and what it would have sent.</p>
        </div>
        <nav aria-label="Time window" className="flex gap-2">
          {DAY_OPTIONS.map((d) => (
            <Link
              key={d}
              href={`${basePath}?days=${d}`}
              aria-current={d === days ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${d === days ? "border-gold bg-gold text-obsidian" : "border-line text-ivory"}`}
            >
              {d === 1 ? "24 hours" : `${d} days`}
            </Link>
          ))}
        </nav>
      </div>

      {result.status === "not-configured" ? <NotConfigured feature="Scanner intelligence" /> : null}
      {result.status === "error" ? <ErrorNotice message={`Could not load scanner data: ${result.message}`} /> : null}
      {result.status === "ok" ? (
        <>
          <ModeSection summary={result.summary} />
          <div className="grid gap-6 lg:grid-cols-2">
            <Section id="stance-heading" title="Stance distribution" note="What the author of each post was doing with the claim.">
              <CountTable caption="Classifications by stance" rows={withAllKeys(result.summary.stances, STANCE_ORDER)} label={(k) => k} />
            </Section>
            <Section id="safety-heading" title="Safety escalations" note="Posts sent to safety review. These are never answered.">
              <CountTable caption="Safety escalations by category" rows={withAllKeys(result.summary.safety, SAFETY_ORDER)} label={(k) => k} />
            </Section>
          </div>
          <Section id="skip-heading" title="Top skip reasons" note="Why items were skipped or held back instead of answered.">
            {result.summary.reasons.length === 0 ? (
              <p className="text-sm text-mist">No skipped or held items in this window.</p>
            ) : (
              <CountTable
                caption="Most common skip and hold reasons"
                rows={topReasons(result.summary.reasons).map((r) => ({ key: r.label, count: r.count }))}
                label={(k) => k}
              />
            )}
          </Section>
          <FamilySection summary={result.summary} />
          <QuotaSection summary={result.summary} />
          <RecentSection recent={result.recent} />
        </>
      ) : null}
    </section>
  );
}

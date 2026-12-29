import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { InquiryForm } from "@/components/engineering/InquiryForm";
import { loadTelemetry } from "@/lib/analytics/telemetry";
import { formatCount, formatDate } from "@/lib/labels";

export const dynamic = "force-dynamic";
export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/engineering", title: "How MIZAN is built", description: "Retrieval pipeline, row-level security model and autonomous worker telemetry of MIZAN. Engineered by NAQSHIO." });
}

const PIPELINE = [
  ["Normalize", "Unicode NFKC, Arabic diacritic and letter-variant folding, URL and mention stripping, then SHA-256 fingerprint."],
  ["Exact match", "Fingerprint lookup against published verdicts and the scholar quote index. Costs zero AI tokens."],
  ["Cache", "Embeddings and drafts are stored in PostgreSQL by input hash, so a repeated question never calls a model twice."],
  ["Semantic match", "768-dimension embeddings searched with pgvector HNSW. Above 0.90 is a match, 0.75 to 0.90 a possible match."],
  ["Retrieve, never generate", "Only scholar-published verdicts are returned. Unknown claims become deduplicated scholar alerts."],
  ["Publish", "One PostgreSQL transaction stores the verdict, citations, perspectives and embedding and closes the alert."],
];

const RLS = [
  ["Published verdicts, sources", "Public read", "Scholar read", "Write through publish RPC", "Super Admin all"],
  ["Drafts, alerts, scanned events", "No access", "Read", "RPC only", "All"],
  ["Embeddings, AI cache, rate limits", "No access", "No access", "No access", "Service role only"],
  ["Inquiries, reports", "Insert through validated API", "Reports read", "No access", "All"],
];

const STACK = [
  ["Next.js 15 on Vercel", "App Router, server components, route handlers, Satori evidence cards"],
  ["Supabase PostgreSQL", "pgvector, pg_trgm, row-level security on every table, Realtime"],
  ["Gemini and Groq free tiers", "Embeddings and drafting with daily token budgets and automatic fallback"],
  ["GitHub Actions", "Scanner every 30 minutes, CI with pgTAP security tests"],
];

export default async function EngineeringPage() {
  const telemetry = await loadTelemetry();
  const last = telemetry?.last_run ?? null;

  return (
    <article className="mx-auto flex max-w-6xl flex-col gap-20 px-6 py-16">
      <header className="flex flex-col gap-4">
        <p className="text-sm uppercase tracking-[0.3em] text-gold">Act IV · Engineered by NAQSHIO</p>
        <h1 className="font-serif text-5xl leading-tight text-ivory">How MIZAN is built</h1>
        <p className="max-w-3xl text-lg text-mist">
          A verification platform where the machine retrieves and the scholars decide. Every number on this site is read
          from PostgreSQL; when there is nothing to show, it shows zero.
        </p>
      </header>

      <section aria-labelledby="pipeline-heading" className="flex flex-col gap-6">
        <h2 id="pipeline-heading" className="font-serif text-3xl text-ivory">Retrieval pipeline</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {PIPELINE.map(([title, body], i) => (
            <li key={title} className="flex flex-col gap-2 rounded-xl border border-line bg-ink p-5">
              <span className="font-serif text-2xl text-gold">{String(i + 1).padStart(2, "0")}</span>
              <span className="font-semibold text-ivory">{title}</span>
              <span className="text-sm text-mist">{body}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="rls-heading" className="flex flex-col gap-6">
        <h2 id="rls-heading" className="font-serif text-3xl text-ivory">Security model</h2>
        <p className="max-w-3xl text-mist">
          Row-level security is enabled on every table and verified in CI with pgTAP. Public sign-up is disabled; scholar
          accounts are provisioned by the Super Admin. Public analytics come from aggregate-only functions.
        </p>
        <div tabIndex={0} role="region" aria-label="Access by role table" className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Access by role</caption>
            <thead className="bg-ink text-mist">
              <tr>
                {["Data", "Visitor", "Scholar", "Scholar writes", "Admin / service"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {RLS.map(([data, ...cells]) => (
                <tr key={data} className="border-t border-line">
                  <th scope="row" className="px-4 py-3 font-medium text-ivory">{data}</th>
                  {cells.map((c, i) => (
                    <td key={i} className="px-4 py-3 text-mist">{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="telemetry-heading" className="flex flex-col gap-6">
        <h2 id="telemetry-heading" className="font-serif text-3xl text-ivory">Autonomous worker telemetry</h2>
        {telemetry === null ? (
          <p className="rounded-lg border border-dashed border-line p-6 text-mist">Telemetry is unavailable: the database is not connected on this deployment.</p>
        ) : (
          <>
            <dl className="grid gap-3 sm:grid-cols-4">
              {[
                ["Runs (30 days)", telemetry.runs_30d],
                ["Successful", telemetry.success_30d],
                ["Partial", telemetry.partial_30d],
                ["Failed", telemetry.failed_30d],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-line bg-ink p-4">
                  <dt className="text-xs uppercase tracking-wider text-mist">{label}</dt>
                  <dd className="font-serif text-3xl tabular-nums text-ivory">{formatCount(Number(value))}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-mist">
              {last
                ? `Last run ${formatDate(last.started_at)} · status ${last.status}${last.dry_run ? " (dry run)" : ""} · ${last.error_count} errors`
                : "The scanner has not run yet."}
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="stack-heading" className="flex flex-col gap-6">
        <h2 id="stack-heading" className="font-serif text-3xl text-ivory">Zero-cost infrastructure</h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {STACK.map(([title, body]) => (
            <li key={title} className="rounded-xl border border-line bg-ink p-5">
              <p className="font-semibold text-ivory">{title}</p>
              <p className="text-sm text-mist">{body}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-mist">
          Source code: <a href="https://github.com/naqshio/mizan" className="text-gold underline underline-offset-4">github.com/naqshio/mizan</a>
        </p>
      </section>

      <section id="commission" aria-labelledby="commission-heading" className="flex flex-col gap-6 rounded-2xl border border-gold/50 p-8">
        <h2 id="commission-heading" className="font-serif text-3xl text-ivory">Commission NAQSHIO</h2>
        <p className="max-w-2xl text-mist">
          NAQSHIO designs and builds systems like this one. Tell us about your project; we reply by email. Engineering a
          lasting impact.
        </p>
        <InquiryForm />
      </section>
    </article>
  );
}

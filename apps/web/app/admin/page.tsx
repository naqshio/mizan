import Link from "next/link";
import { EmptyState, ErrorNotice, NotConfigured } from "@/components/ui/states";
import { InviteButton } from "@/components/admin/InviteButton";
import { listScholars } from "@/lib/admin/scholars";
import { readServerEnv } from "@/lib/env.server";
import { SCHOOL_LABELS, formatDate } from "@/lib/labels";

export default async function AdminHome() {
  const result = await listScholars();
  const emailEnabled = readServerEnv("RESEND_API_KEY") !== null;

  return (
    <section aria-labelledby="scholars-heading" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="scholars-heading" className="font-serif text-3xl">
            Scholars
          </h1>
          <p className="text-mist">Private accounts provisioned for verified scholars and professors.</p>
        </div>
        <Link href="/admin/scholars/new" className="inline-flex min-h-11 items-center rounded-full bg-gold px-5 font-semibold text-obsidian">
          Provision scholar
        </Link>
      </div>

      {result.status === "not-configured" ? <NotConfigured feature="Scholar management" /> : null}
      {result.status === "error" ? <ErrorNotice message={`Could not load scholars: ${result.message}`} /> : null}
      {result.status === "ok" && result.rows.length === 0 ? (
        <EmptyState title="No scholars provisioned yet">Provisioned accounts will be listed here.</EmptyState>
      ) : null}
      {result.status === "ok" && result.rows.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Provisioned scholars ({result.rows.length})</caption>
            <thead className="bg-ink text-mist">
              <tr>
                <th scope="col" className="px-4 py-3">Name</th>
                <th scope="col" className="px-4 py-3">School</th>
                <th scope="col" className="px-4 py-3">Institution</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">Created</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <span className="block text-ivory">{s.title} {s.profile?.full_name ?? "Unknown"}</span>
                    <span className="block text-mist">{s.profile?.email ?? ""} · {s.specialization}</span>
                  </td>
                  <td className="px-4 py-3">{SCHOOL_LABELS[s.school]}</td>
                  <td className="px-4 py-3">{s.institution}</td>
                  <td className="px-4 py-3">
                    {s.profile?.is_active ? <span className="text-jade">Active</span> : <span className="text-crimson">Inactive</span>}
                  </td>
                  <td className="px-4 py-3 text-mist">{formatDate(s.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-2">
                      {s.profile?.is_active ? (
                        <InviteButton id={s.id} name={`${s.title} ${s.profile.full_name}`} emailEnabled={emailEnabled} />
                      ) : null}
                      <Link href={`/admin/scholars/${s.id}`} className="text-gold underline underline-offset-4">
                        Manage
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo/metadata";
import { ReportForm } from "@/components/report/ReportForm";

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ path: "/report", title: "Report a misleading post", description: "Send misleading or hateful posts about Islam to the private MIZAN scholar review queue." });
}

export default function ReportPage() {
  return (
    <section className="relative mx-auto flex max-w-2xl flex-col gap-8 px-6 py-16" aria-labelledby="report-heading">
      <header className="flex flex-col gap-2">
        <h1 id="report-heading" className="font-serif text-4xl text-ivory">Report a post</h1>
        <p className="text-mist">
          Send a misleading or hateful post to the MIZAN review team. Reports are private and never published. Your IP
          address is not stored; only a salted hash is kept to limit abuse.
        </p>
      </header>
      <ReportForm />
    </section>
  );
}

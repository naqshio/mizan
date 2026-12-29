import type { Metadata } from "next";
import Link from "next/link";
import { NotConfigured } from "@/components/ui/states";
import { pickText } from "@/lib/claims/localize";
import { findCertificate } from "@/lib/courses/certificates-repo";
import { LEVEL_LABELS } from "@/lib/courses/schema";
import { formatDate } from "@/lib/labels";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify a certificate", robots: { index: false } };

export default async function CertificatePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const lookup = await findCertificate(code.toUpperCase());

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-16" aria-labelledby="cert-heading">
      <h1 id="cert-heading" className="font-serif text-4xl text-ivory">
        Certificate verification
      </h1>
      <p className="text-mist">
        ID <code className="text-ivory">{code.toUpperCase()}</code>
      </p>
      {lookup.status === "not-configured" ? <NotConfigured feature="Certificate verification" /> : null}
      {lookup.status === "missing" ? (
        <div className="rounded-xl border border-crimson bg-ink p-6">
          <p className="font-semibold text-crimson">✗ No certificate with this ID</p>
          <p className="mt-2 text-ivory">MIZAN Academy has not issued a certificate with this ID. Check the code for typing mistakes.</p>
        </div>
      ) : null}
      {lookup.status === "found" ? (
        <>
          <div className="flex flex-col gap-2 rounded-xl border border-jade bg-ink p-6">
            <p className="font-semibold text-jade">✓ Authentic MIZAN Academy certificate</p>
            <p className="text-ivory">
              Issued to <strong>{lookup.certificate.learner_name}</strong> for completing{" "}
              <Link href={`/courses/${lookup.certificate.course.slug}`} className="text-gold underline underline-offset-4">
                {pickText(lookup.certificate.course.title, "en")}
              </Link>{" "}
              ({LEVEL_LABELS[lookup.certificate.course.level]}) on {formatDate(lookup.certificate.completed_at)}.
            </p>
            <p className="text-sm text-mist">
              Completion means every lesson was finished and every quiz answered correctly. It is a learning record, not a
              scholarly qualification.
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated image, no optimization needed */}
          <img
            src={`/api/og/certificate/${lookup.certificate.certificate_code}`}
            alt={`Certificate of completion for ${lookup.certificate.learner_name}`}
            width={1600}
            height={1131}
            className="h-auto w-full rounded-xl border border-line"
          />
          <a
            href={`/api/og/certificate/${lookup.certificate.certificate_code}?download=1`}
            download
            className="inline-flex min-h-12 items-center self-start rounded-full bg-gold px-8 font-semibold text-obsidian"
          >
            Download certificate
          </a>
        </>
      ) : null}
    </section>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { School, Verdict } from "@mizan/shared";
import { ScholarBadge } from "@/components/claim/ScholarBadge";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { VERDICT_LABELS, formatDate } from "@/lib/labels";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const Scholar = z.object({
  id: z.string().uuid(),
  display_name: z.string(),
  title: z.string(),
  specialization: z.string(),
  institution: z.string(),
  school: School,
  public_slug: z.string(),
});
const ClaimRow = z.object({ slug: z.string(), claim_text: z.string(), verdict: Verdict, published_at: z.string() });

export default async function ScholarPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) notFound();
  const supabase = createAnonSupabase();
  if (!supabase) return <div className="mx-auto max-w-4xl px-6 py-16"><NotConfigured feature="Scholar profiles" /></div>;

  const { data } = await supabase
    .from("scholars")
    .select("id, display_name, title, specialization, institution, school, public_slug")
    .eq("public_slug", slug)
    .maybeSingle();
  const scholar = Scholar.safeParse(data);
  if (!scholar.success) notFound();

  const { data: claimsData } = await supabase
    .from("verified_claims")
    .select("slug, claim_text, verdict, published_at")
    .eq("status", "published")
    .or(`author_id.eq.${scholar.data.id},approved_by.eq.${scholar.data.id}`)
    .order("published_at", { ascending: false })
    .limit(50);
  const claims = z.array(ClaimRow).catch([]).parse(claimsData);

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-16" aria-labelledby="scholar-heading">
      <h1 id="scholar-heading" className="font-serif text-4xl text-ivory">
        {scholar.data.title} {scholar.data.display_name}
      </h1>
      <ScholarBadge scholar={scholar.data} role="Author" />
      <p className="text-mist">Specialization: {scholar.data.specialization}</p>
      <h2 className="text-lg font-semibold text-ivory">Published verdicts</h2>
      {claims.length === 0 ? (
        <EmptyState title="No published verdicts yet">Verdicts this scholar writes or approves will be listed here.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {claims.map((c) => (
            <li key={c.slug} className="rounded-lg border border-line bg-ink p-4">
              <Link href={`/claims/${c.slug}`} className="text-ivory hover:text-gold">{c.claim_text}</Link>
              <p className="text-sm text-mist">
                {VERDICT_LABELS[c.verdict]} · {formatDate(c.published_at)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

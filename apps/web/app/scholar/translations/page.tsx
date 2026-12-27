import Link from "next/link";
import { z } from "zod";
import { RequestTranslation } from "@/components/scholar/RequestTranslation";
import { TranslationReviewForm } from "@/components/scholar/TranslationReviewForm";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { createServerSupabase } from "@/lib/supabase/server";

const Row = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  claim_text: z.string(),
  translations: z.array(z.object({ lang: z.string(), summary: z.string(), machine_translated: z.boolean() })),
});

export default async function TranslationsPage() {
  const supabase = await createServerSupabase();
  if (!supabase) return <NotConfigured feature="Translation review" />;
  const { data } = await supabase
    .from("verified_claims")
    .select("id, slug, claim_text, translations:claim_translations(lang, summary, machine_translated)")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .limit(30);
  const claims = z.array(Row).catch([]).parse(data);

  return (
    <div className="flex flex-col gap-8">
      <header>
        <h1 className="font-serif text-3xl">Translations</h1>
        <p className="text-mist">
          Machine translations are shown publicly with a “pending review” label until a scholar approves them here.
        </p>
      </header>
      {claims.length === 0 ? <EmptyState title="No published claims yet">Published claims will be listed here for translation.</EmptyState> : null}
      <ul className="flex flex-col gap-6">
        {claims.map((c) => (
          <li key={c.id} className="flex flex-col gap-4 rounded-lg border border-line bg-ink p-5">
            <Link href={`/claims/${c.slug}`} className="font-serif text-xl text-ivory hover:text-gold">{c.claim_text}</Link>
            <RequestTranslation slug={c.slug} existing={c.translations.map((t) => t.lang)} />
            {c.translations.filter((t) => t.machine_translated).map((t) => (
              <TranslationReviewForm key={t.lang} claimId={c.id} lang={t.lang} summary={t.summary} />
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

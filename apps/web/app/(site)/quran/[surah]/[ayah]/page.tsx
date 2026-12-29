import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SourceCard } from "@/components/claim/SourceCard";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { PrimarySourceRow } from "@/lib/claims/repo";
import { getLocale } from "@/lib/i18n/server";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const Params = z.object({ surah: z.coerce.number().int().min(1).max(114), ayah: z.coerce.number().int().min(1).max(286) });
const COLUMNS =
  "id, slug, kind, reference, work_title, author, language, text_original, text_translation, grading, grader, chain, matn, asbab_al_nuzul, surah, ayah, era_year_ce, collection:sources(name, url, license)";
const MAX_COLUMNS = 3;

type Props = {
  params: Promise<{ surah: string; ayah: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Side-by-side tafsir explorer for one ayah (R2.22). Choose up to three works with ?t=id,id,id. */
export default async function AyahPage({ params, searchParams }: Props) {
  const parsed = Params.safeParse(await params);
  if (!parsed.success) notFound();
  const { surah, ayah } = parsed.data;
  const sp = await searchParams;
  const supabase = createAnonSupabase();
  if (!supabase) return <div className="mx-auto max-w-5xl px-6 py-16"><NotConfigured feature="The tafsir explorer" /></div>;
  const { lang } = await getLocale();

  const { data } = await supabase.from("primary_sources").select(COLUMNS).eq("surah", surah).eq("ayah", ayah).in("kind", ["quran", "tafsir"]);
  const rows = z.array(PrimarySourceRow).catch([]).parse(data);
  const verse = rows.filter((r) => r.kind === "quran");
  const tafsir = rows.filter((r) => r.kind === "tafsir").sort((a, b) => a.work_title.localeCompare(b.work_title));

  const requested = typeof sp.t === "string" ? sp.t.split(",").filter(Boolean) : [];
  const selected = (requested.length > 0 ? tafsir.filter((t) => requested.includes(t.id)) : tafsir).slice(0, MAX_COLUMNS);
  const selectedIds = new Set(selected.map((s) => s.id));
  const toggleHref = (id: string) => {
    const next = selectedIds.has(id) ? [...selectedIds].filter((x) => x !== id) : [...selectedIds, id].slice(-MAX_COLUMNS);
    return `/quran/${surah}/${ayah}${next.length ? `?t=${next.join(",")}` : ""}`;
  };

  return (
    <section className="mx-auto flex max-w-7xl flex-col gap-8 px-6 py-16" aria-labelledby="ayah-heading">
      <header className="flex flex-col gap-2">
        <p className="text-sm uppercase tracking-[0.3em] text-gold">Tafsir explorer</p>
        <h1 id="ayah-heading" className="font-serif text-4xl text-ivory">
          Quran {surah}:{ayah}
        </h1>
        <nav aria-label="Neighbouring ayat" className="flex gap-4 text-sm">
          {ayah > 1 ? <Link href={`/quran/${surah}/${ayah - 1}`} className="text-gold">← {surah}:{ayah - 1}</Link> : null}
          <Link href={`/quran/${surah}/${ayah + 1}`} className="text-gold">{surah}:{ayah + 1} →</Link>
        </nav>
      </header>
      {verse.length === 0 ? (
        <EmptyState title="This ayah has not been added yet">
          Scholars add Quran text from licensed sources. Once added, the text, translation and occasion of revelation appear here.
        </EmptyState>
      ) : (
        verse.map((v) => <SourceCard key={v.id} source={v} lang={lang} />)
      )}
      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-ivory">Classical tafsir</h2>
        {tafsir.length === 0 ? (
          <EmptyState title="No tafsir recorded for this ayah">Tafsir excerpts added by scholars will appear here for comparison.</EmptyState>
        ) : (
          <>
            <ul aria-label="Choose up to three tafsir works" className="flex flex-wrap gap-2">
              {tafsir.map((t) => (
                <li key={t.id}>
                  <Link
                    href={toggleHref(t.id)}
                    aria-pressed={selectedIds.has(t.id)}
                    className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm ${selectedIds.has(t.id) ? "border-gold bg-gold text-obsidian" : "border-line text-ivory"}`}
                  >
                    {t.work_title}
                  </Link>
                </li>
              ))}
            </ul>
            <div className={`grid gap-4 ${selected.length >= 3 ? "lg:grid-cols-3" : selected.length === 2 ? "md:grid-cols-2" : ""}`}>
              {selected.map((t) => (
                <SourceCard key={t.id} source={t} lang={lang} />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

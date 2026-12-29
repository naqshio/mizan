import Link from "next/link";
import type { Language } from "@mizan/shared";
import { ReadAloudButton } from "@/components/ui/ReadAloudButton";
import { pickText } from "@/lib/claims/localize";
import type { PrimarySourceRow } from "@/lib/claims/repo";

const KIND_LABELS: Record<PrimarySourceRow["kind"], string> = {
  quran: "Quran",
  hadith: "Hadith",
  tafsir: "Tafsir",
  history: "Historical source",
  scholarly_work: "Scholarly work",
};

/** One primary source with its original text, translation and provenance (A03/F10, A09/F01). */
export function SourceCard({ source, lang, note }: { source: PrimarySourceRow; lang: Language; note?: string | null }) {
  const translation = pickText(source.text_translation, lang);
  return (
    <article id={`source-${source.id}`} className="flex flex-col gap-4 rounded-xl border border-line bg-ink p-5 target:border-gold">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-ivory">
          <span className="me-2 rounded-full border border-gold/60 px-2 py-0.5 text-xs uppercase tracking-wider text-gold">{KIND_LABELS[source.kind]}</span>
          {source.reference}
        </h3>
        <p className="text-sm text-mist">
          {source.work_title}
          {source.author ? ` · ${source.author}` : ""}
        </p>
      </header>
      <p lang={source.language} dir="auto" className="font-naskh text-2xl leading-loose text-ivory">
        {source.text_original}
      </p>
      {translation ? (
        <p dir="auto" className="leading-relaxed text-mist">
          {translation}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <ReadAloudButton text={source.text_original} lang={source.language} label="Listen to the original" />
        {translation ? <ReadAloudButton text={translation} lang={lang} label="Listen to the translation" /> : null}
      </div>
      {source.kind === "hadith" ? (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-mist">Grading</dt>
            <dd className="text-ivory">{source.grading ? `${source.grading}${source.grader ? ` (${source.grader})` : ""}` : "Grading not recorded"}</dd>
          </div>
          {source.chain ? (
            <div className="sm:col-span-2">
              <dt className="text-mist">Chain (isnad)</dt>
              <dd dir="auto" className="text-ivory">{source.chain}</dd>
            </div>
          ) : null}
          {source.matn ? (
            <div className="sm:col-span-2">
              <dt className="text-mist">Matn</dt>
              <dd dir="auto" className="text-ivory">{source.matn}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {source.kind === "quran" && source.asbab_al_nuzul ? (
        <div className="rounded-lg border border-line p-4">
          <p className="text-xs uppercase tracking-widest text-gold">Asbab al-Nuzul · Occasion of revelation</p>
          <p dir="auto" className="mt-2 text-sm leading-relaxed text-ivory">{source.asbab_al_nuzul}</p>
        </div>
      ) : null}
      {note ? <p className="text-sm italic text-mist">Scholar note: {note}</p> : null}
      <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-mist">
        <span>
          {source.collection ? `${source.collection.name} · License: ${source.collection.license}` : "Collection not recorded"}
          {" · "}
          <Link href={`/sources/${source.slug}`} className="text-gold underline underline-offset-4">
            Source page
          </Link>
        </span>
        {source.kind === "quran" && source.surah && source.ayah ? (
          <Link href={`/quran/${source.surah}/${source.ayah}`} className="text-gold underline-offset-4 hover:underline">
            Compare tafsir for {source.surah}:{source.ayah}
          </Link>
        ) : null}
      </footer>
    </article>
  );
}

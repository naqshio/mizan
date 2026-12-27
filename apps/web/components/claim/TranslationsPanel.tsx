import type { Language } from "@mizan/shared";
import { pickText } from "@/lib/claims/localize";
import { claimUrls, type ClaimDetail } from "@/lib/claims/repo";
import { LANGUAGE_NAMES, directionOf, isLanguage } from "@/lib/i18n/locale";
import { CopyButton } from "./CopyButton";

/** A07/F04 multilingual response pack: original English plus every stored translation. */
export function TranslationsPanel({ claim, machineLabel }: { claim: ClaimDetail; machineLabel: string }) {
  const entries: { lang: Language; text: string; machine: boolean }[] = [
    { lang: "en", text: pickText(claim.verdict_summary, "en"), machine: false },
    ...claim.translations.flatMap((t) => {
      const lang = t.lang;
      return isLanguage(lang) && lang !== "en" ? [{ lang, text: t.summary, machine: t.machine_translated }] : [];
    }),
  ];
  const { pageUrl } = claimUrls(claim.slug);
  const pack = entries.map((e) => `[${LANGUAGE_NAMES[e.lang]}]${e.machine ? ` (${machineLabel})` : ""}\n${e.text}`).join("\n\n") + `\n\n${pageUrl}`;

  return (
    <section aria-labelledby="translations-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="translations-heading" className="font-serif text-2xl text-ivory">
          Response pack
        </h2>
        <CopyButton text={pack} label="Copy all languages" />
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {entries.map((e) => (
          <li key={e.lang} lang={e.lang} dir={directionOf(e.lang)} className="flex flex-col gap-2 rounded-xl border border-line bg-ink p-5">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gold">
              {LANGUAGE_NAMES[e.lang]}
              {e.machine ? <span className="rounded-full border border-line px-2 py-0.5 text-xs font-normal text-mist">{machineLabel}</span> : null}
            </p>
            <p className="leading-relaxed text-ivory">{e.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

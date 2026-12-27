import Link from "next/link";
import type { Language } from "@mizan/shared";
import type { Messages } from "@/lib/i18n/messages";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function SiteHeader({ t, lang }: { t: Messages; lang: Language }) {
  const links = [
    { href: "/#workspace", label: t["nav.verify"] },
    { href: "/misconceptions", label: t["nav.library"] },
    { href: "/research", label: t["nav.research"] },
    { href: "/courses", label: t["nav.learn"] },
    { href: "/#radar", label: t["nav.radar"] },
    { href: "/extension", label: t["nav.extension"] },
    { href: "/engineering", label: t["nav.engineering"] },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-obsidian/85 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3">
        <Link href="/" className="flex items-baseline gap-3">
          <span className="font-serif text-2xl tracking-wide text-gold">MIZAN</span>
          <span className="hidden text-xs uppercase tracking-[0.2em] text-mist sm:inline">{t["site.tagline"]}</span>
        </Link>
        <nav aria-label="Primary">
          <ul className="flex flex-wrap items-center gap-1">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm text-ivory hover:bg-line">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <a href="/lite" className="inline-flex min-h-11 items-center rounded-full border border-line px-3 text-xs text-mist hover:text-ivory">
            {t["nav.lowBandwidth"]}
          </a>
          <LanguageSwitcher current={lang} label={t["nav.language"]} />
        </div>
      </div>
    </header>
  );
}

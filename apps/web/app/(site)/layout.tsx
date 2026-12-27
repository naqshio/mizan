import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { getLocale } from "@/lib/i18n/server";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { t, lang } = await getLocale();
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-gold focus:px-4 focus:py-2 focus:text-obsidian"
      >
        {t["skip.content"]}
      </a>
      <SiteHeader t={t} lang={lang} />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <SiteFooter t={t} />
    </>
  );
}

import Link from "next/link";
import type { Messages } from "@/lib/i18n/messages";

export function SiteFooter({ t }: { t: Messages }) {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-12 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-2">
          <p className="font-serif text-xl text-gold">MIZAN</p>
          <p className="max-w-md text-sm text-mist">
            Scholar-verified answers with primary sources. Unknown claims go to scholars for review; MIZAN never presents
            AI guesses as verdicts.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <li><Link href="/report" className="text-ivory hover:text-gold">{t["nav.report"]}</Link></li>
            <li><Link href="/developers" className="text-ivory hover:text-gold">{t["footer.api"]}</Link></li>
            <li><Link href="/developers#extension" className="text-ivory hover:text-gold">{t["footer.extension"]}</Link></li>
            <li><Link href="/login" className="text-ivory hover:text-gold">{t["footer.scholars"]}</Link></li>
          </ul>
        </nav>
        <Link href="/engineering" className="group flex flex-col items-start gap-1 md:items-end">
          <span className="text-sm font-semibold tracking-wide text-ivory group-hover:text-gold">{t["footer.engineeredBy"]}</span>
          <span className="text-xs text-mist">{t["footer.motto"]}</span>
        </Link>
      </div>
    </footer>
  );
}

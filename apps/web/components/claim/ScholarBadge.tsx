import Link from "next/link";
import type { School } from "@mizan/shared";
import { SCHOOL_LABELS } from "@/lib/labels";

export interface BadgeScholar {
  display_name: string;
  title: string;
  institution: string;
  school: School;
  public_slug: string;
}

/** F17 scholar verification badge. Shows only credentials stored on the scholar profile (R2.20). */
export function ScholarBadge({ scholar, role }: { scholar: BadgeScholar; role: "Author" | "Approved by" }) {
  return (
    <Link
      href={`/scholars/${scholar.public_slug}`}
      className="flex items-center gap-4 rounded-xl border border-gold/50 bg-ink p-4 hover:border-gold"
    >
      <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald font-serif text-lg text-ivory">
        ✓
      </span>
      <span className="flex flex-col">
        <span className="text-xs uppercase tracking-widest text-gold">{role} · Verified scholar</span>
        <span className="text-ivory">
          {scholar.title} {scholar.display_name}
        </span>
        <span className="text-sm text-mist">
          {scholar.institution} · {SCHOOL_LABELS[scholar.school]}
        </span>
      </span>
    </Link>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "./SignOutButton";

export interface NavItem {
  href: string;
  label: string;
}

export function ConsoleShell({
  title,
  user,
  nav,
  children,
}: {
  title: string;
  user: { fullName: string; role: string };
  nav: NavItem[];
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-gold focus:px-4 focus:py-2 focus:text-obsidian">
        Skip to content
      </a>
      <header className="border-b border-line bg-ink">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="font-serif text-xl text-gold">
              MIZAN
            </Link>
            <span className="text-sm text-mist">{title}</span>
          </div>
          <nav aria-label={`${title} navigation`}>
            <ul className="flex flex-wrap gap-1">
              {nav.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} prefetch={true} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm text-ivory hover:bg-line">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-3">
            <span className="text-sm text-mist">
              {user.fullName} · {user.role === "super_admin" ? "Super Admin" : "Scholar"}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-6 py-10">
        {children}
      </main>
    </div>
  );
}

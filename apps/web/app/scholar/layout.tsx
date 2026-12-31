import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ConsoleShell } from "@/components/admin/ConsoleShell";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Scholar · MIZAN", robots: { index: false } };
export const dynamic = "force-dynamic";

const NAV = [
  { href: "/scholar/dashboard", label: "Dashboard" },
  { href: "/scholar/alerts", label: "Alert queue" },
  { href: "/scholar/scanner-intelligence", label: "Scanner" },
  { href: "/scholar/sources", label: "Primary sources" },
  { href: "/scholar/studio", label: "Studio" },
  { href: "/scholar/translations", label: "Translations" },
  { href: "/scholar/courses", label: "Courses" },
];

export default async function ScholarLayout({ children }: { children: ReactNode }) {
  const user = await requireRole("scholar");
  const nav = user.role === "super_admin" ? [...NAV, { href: "/admin", label: "Admin" }] : NAV;
  return (
    <ConsoleShell title={user.role === "super_admin" ? "MIZAN Super Admin Console" : "MIZAN Scholar Dashboard"} user={user} nav={nav}>
      {children}
    </ConsoleShell>
  );
}

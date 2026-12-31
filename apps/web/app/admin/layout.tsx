import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ConsoleShell } from "@/components/admin/ConsoleShell";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin · MIZAN", robots: { index: false } };
export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin", label: "Scholars" },
  { href: "/admin/scholars/new", label: "Provision" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/scanner-intelligence", label: "Scanner" },
  { href: "/admin/inquiries", label: "Inquiries" },
  { href: "/admin/api-keys", label: "API keys" },
  { href: "/scholar/dashboard", label: "Scholar view" },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireRole("super_admin");
  return (
    <ConsoleShell title="MIZAN Super Admin Console" user={user} nav={NAV}>
      {children}
    </ConsoleShell>
  );
}

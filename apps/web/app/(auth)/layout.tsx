import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site/SiteFooter";
import { getLocale } from "@/lib/i18n/server";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = await getLocale();
  return (
    <>
      {children}
      <SiteFooter t={t} />
    </>
  );
}

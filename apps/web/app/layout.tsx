import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/seo/JsonLd";
import { fontVariables } from "@/lib/design/fonts";
import { siteGraph } from "@/lib/seo/jsonld";
import { getSiteUrl } from "@/lib/env";
import { getLocale } from "@/lib/i18n/server";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: { default: "MIZAN · Primary-source verification", template: "%s · MIZAN" },
  description:
    "Check viral forwards, quotes and posts about Islam against scholar-verified verdicts with Quran, hadith and historical sources. Engineered by NAQSHIO.",
  applicationName: "MIZAN",
  authors: [{ name: "NAQSHIO" }],
  openGraph: { type: "website", siteName: "MIZAN" },
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } } : {}),
  },
};

export const viewport: Viewport = { themeColor: "#0B1010", colorScheme: "dark" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { lang, dir } = await getLocale();
  return (
    <html lang={lang} dir={dir} className={fontVariables}>
      <body>
        <JsonLd data={siteGraph(getSiteUrl())} />
        {children}
      </body>
    </html>
  );
}

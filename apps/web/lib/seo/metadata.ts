import "server-only";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { Language } from "@mizan/shared";
import { isLanguage } from "@/lib/i18n/locale";
import { languageAlternates, localizedPath } from "./urls";

export const LANG_HEADER = "x-mizan-lang";

/** Language pinned by `?lang=` on this request (set by middleware), or null for the x-default URL. */
export async function requestLangParam(): Promise<Language | null> {
  const value = (await headers()).get(LANG_HEADER);
  return isLanguage(value) ? value : null;
}

export function pageOgImage(title: string, subtitle?: string): string {
  const params = new URLSearchParams({ t: title.slice(0, 120) });
  if (subtitle) params.set("s", subtitle.slice(0, 200));
  return `/api/og/page?${params.toString()}`;
}

export interface PageMetadataInput {
  path: string;
  title: string;
  description: string;
  /** Absolute or root-relative social image; defaults to the generic MIZAN page card. */
  image?: { url: string; width: number; height: number };
  type?: "website" | "article";
}

/**
 * Canonical + hreflang + social metadata for a public page. Each language variant is its own
 * canonical URL (`?lang=xx`); the parameter-free URL is x-default.
 */
export async function pageMetadata(input: PageMetadataInput): Promise<Metadata> {
  const lang = await requestLangParam();
  const image = input.image ?? { url: pageOgImage(input.title, input.description), width: 1200, height: 630 };
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: localizedPath(input.path, lang), languages: languageAlternates(input.path) },
    openGraph: {
      type: input.type ?? "website",
      siteName: "MIZAN",
      title: input.title,
      description: input.description,
      url: localizedPath(input.path, lang),
      images: [image],
      ...(lang ? { locale: lang } : {}),
    },
    twitter: { card: "summary_large_image", title: input.title, description: input.description, images: [image.url] },
  };
}

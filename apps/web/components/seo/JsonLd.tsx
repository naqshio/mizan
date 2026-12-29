import { serializeJsonLd } from "@/lib/seo/jsonld";

/** Structured data block. The body is escaped by serializeJsonLd, so database text cannot break out. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}

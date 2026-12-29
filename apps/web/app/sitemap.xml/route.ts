import { getSiteUrl } from "@/lib/env";
import { buildSitemapIndex, xmlResponse } from "@/lib/seo/sitemap";

export const dynamic = "force-dynamic";

export function GET(): Response {
  return xmlResponse(buildSitemapIndex(getSiteUrl(), [{ name: "static" }, { name: "claims" }, { name: "sources" }, { name: "courses" }]));
}

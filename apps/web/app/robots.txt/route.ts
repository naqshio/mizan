import { getSiteUrl } from "@/lib/env";
import { buildRobotsTxt } from "@/lib/seo/robots";

export const dynamic = "force-dynamic";

/** Route handler instead of robots.ts so the file can also point AI assistants to /llms.txt. */
export function GET(): Response {
  return new Response(buildRobotsTxt(getSiteUrl()), {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=86400" },
  });
}

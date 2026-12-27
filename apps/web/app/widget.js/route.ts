import { WIDGET_JS } from "@/lib/widget/source";

export const dynamic = "force-static";

export function GET(): Response {
  return new Response(WIDGET_JS, {
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=86400",
      "access-control-allow-origin": "*",
      "x-content-type-options": "nosniff",
    },
  });
}

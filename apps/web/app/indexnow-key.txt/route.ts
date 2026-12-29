import { indexNowKey } from "@/lib/seo/indexnow";

export const dynamic = "force-dynamic";

/** IndexNow ownership file: its body must be exactly the key (passed as keyLocation). */
export function GET(): Response {
  const key = indexNowKey();
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}

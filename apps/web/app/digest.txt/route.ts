import { digestText, loadDigest } from "@/lib/digest";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return new Response(digestText(await loadDigest()), {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, s-maxage=900" },
  });
}

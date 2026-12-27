import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { NotConfigured } from "@/components/ui/states";
import { cardHash, isCardHash } from "@/lib/cards/hash";
import { readServerEnv } from "@/lib/env.server";
import { formatDate } from "@/lib/labels";
import { createAnonSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify an evidence card", robots: { index: false } };

const Row = z.object({ slug: z.string(), claim_text: z.string(), content_hash: z.string(), published_at: z.string() });
const BATCH = 1000;
const MAX_ROWS = 20_000;

/**
 * Recomputes card hashes for published claims until one matches. HMAC-SHA256 is cheap, so even
 * tens of thousands of claims verify in well under a second.
 */
async function findClaimByHash(hash: string, secret: string) {
  const supabase = createAnonSupabase();
  if (!supabase) return { status: "not-configured" as const };
  for (let offset = 0; offset < MAX_ROWS; offset += BATCH) {
    const { data, error } = await supabase
      .from("verified_claims")
      .select("slug, claim_text, content_hash, published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .range(offset, offset + BATCH - 1);
    if (error) return { status: "error" as const };
    const rows = z.array(Row).catch([]).parse(data);
    for (const row of rows) {
      if ((await cardHash(secret, row.slug, row.content_hash, row.published_at)) === hash) return { status: "found" as const, row };
    }
    if (rows.length < BATCH) break;
  }
  return { status: "missing" as const };
}

export default async function VerifyHashPage({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const secret = readServerEnv("CARD_SECRET");
  if (!secret) return <div className="mx-auto max-w-3xl px-6 py-16"><NotConfigured feature="Card verification" /></div>;

  const result = isCardHash(hash) ? await findClaimByHash(hash, secret) : { status: "missing" as const };

  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-16" aria-labelledby="verify-heading">
      <h1 id="verify-heading" className="font-serif text-4xl text-ivory">
        Evidence card verification
      </h1>
      <p className="text-mist">
        Code <code className="text-ivory">#{hash}</code>
      </p>
      {result.status === "found" ? (
        <div className="flex flex-col gap-3 rounded-xl border border-jade bg-ink p-6">
          <p className="font-semibold text-jade">✓ Authentic MIZAN card</p>
          <p className="text-ivory">This code matches the current, scholar-published version of:</p>
          <p dir="auto" className="font-serif text-2xl text-ivory">{result.row.claim_text}</p>
          <p className="text-sm text-mist">Published {formatDate(result.row.published_at)}</p>
          <Link href={`/claims/${result.row.slug}`} className="text-gold underline-offset-4 hover:underline">
            Open the full verdict and sources
          </Link>
        </div>
      ) : result.status === "not-configured" ? (
        <NotConfigured feature="Card verification" />
      ) : (
        <div className="flex flex-col gap-3 rounded-xl border border-crimson bg-ink p-6">
          <p className="font-semibold text-crimson">✗ No matching card</p>
          <p className="text-ivory">
            This code does not match any published MIZAN verdict. The card may have been edited, or the verdict was updated
            after the card was made. Search for the claim in the workspace to see the current version.
          </p>
        </div>
      )}
    </section>
  );
}

import { notFound, permanentRedirect } from "next/navigation";

/**
 * /misconceptions/[slug] is an alias. Every verdict has one canonical URL, /claims/[slug], which
 * evidence cards, citations, the widget and the extension already link to; a permanent redirect
 * keeps search signals on that single URL instead of splitting them across duplicates.
 */
export default async function MisconceptionAlias({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) notFound();
  permanentRedirect(`/claims/${slug}`);
}

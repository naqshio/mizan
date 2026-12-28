import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Studio } from "@/components/scholar/Studio";
import { NotConfigured } from "@/components/ui/states";
import { listCategories } from "@/lib/scholar/categories";
import { getDraft, toStudioDraft } from "@/lib/scholar/drafts";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function DraftReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const supabase = await createServerSupabase();
  if (!supabase) return <NotConfigured feature="The studio" />;
  const [draft, categories] = await Promise.all([getDraft(supabase, id), listCategories(supabase)]);
  if (!draft) notFound();
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href="/scholar/studio" className="text-sm text-gold underline underline-offset-4">
          ← Studio
        </Link>
        <h1 className="font-serif text-3xl">Review draft</h1>
        <p className="text-mist">
          This draft is private. Correct it, attach primary sources from licensed collections and, for multi-perspective
          fiqh, add each school&apos;s position. Publishing replaces the draft with your verdict.
        </p>
      </header>
      <Studio alertId={null} initialText={draft.claim_text} categories={categories} draft={toStudioDraft(draft)} />
    </div>
  );
}

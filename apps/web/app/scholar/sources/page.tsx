import { z } from "zod";
import { PrimarySourceSummary } from "@mizan/shared";
import { CitationPicker } from "@/components/scholar/CitationPicker";
import { PrimarySourceForm, SourceCollectionForm } from "@/components/scholar/SourceForms";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { createServerSupabase } from "@/lib/supabase/server";

const Collection = z.object({ id: z.string().uuid(), name: z.string(), license: z.string() });

export default async function SourcesPage() {
  const supabase = await createServerSupabase();
  if (!supabase) return <NotConfigured feature="Primary source management" />;

  const [collectionsRes, recentRes] = await Promise.all([
    supabase.from("sources").select("id, name, license").order("name"),
    supabase.from("primary_sources").select("id, kind, reference, work_title").order("created_at", { ascending: false }).limit(10),
  ]);
  const collections = z.array(Collection).catch([]).parse(collectionsRes.data);
  const recent = z.array(PrimarySourceSummary).catch([]).parse(recentRes.data);

  return (
    <div className="flex flex-col gap-10">
      <header>
        <h1 className="font-serif text-3xl">Primary sources</h1>
        <p className="text-mist">
          Quran, hadith, tafsir and historical references that verdicts cite. Every entry belongs to a collection with a
          recorded license.
        </p>
      </header>

      <section aria-labelledby="browse-heading" className="flex flex-col gap-4">
        <h2 id="browse-heading" className="text-lg font-semibold">Browse</h2>
        {recent.length === 0 ? (
          <EmptyState title="No primary sources yet">Add a licensed collection, then add references to it below.</EmptyState>
        ) : (
          <CitationPicker name="preview" label="Search the source index" />
        )}
      </section>

      <section aria-labelledby="collection-heading" className="grid gap-8 lg:grid-cols-3">
        <div className="flex flex-col gap-4">
          <h2 id="collection-heading" className="text-lg font-semibold">Add a collection</h2>
          <SourceCollectionForm />
          {collections.length > 0 ? (
            <ul className="flex flex-col gap-2 text-sm">
              {collections.map((c) => (
                <li key={c.id} className="rounded border border-line p-3">
                  <span className="block text-ivory">{c.name}</span>
                  <span className="block text-mist">License: {c.license}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="flex flex-col gap-4 lg:col-span-2">
          <h2 className="text-lg font-semibold">Add a primary source</h2>
          {collections.length === 0 ? (
            <EmptyState title="Add a collection first">Each reference must belong to a licensed collection.</EmptyState>
          ) : (
            <PrimarySourceForm collections={collections} />
          )}
        </div>
      </section>
    </div>
  );
}

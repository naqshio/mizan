import { Studio } from "@/components/scholar/Studio";
import { NotConfigured } from "@/components/ui/states";
import { listCategories } from "@/lib/scholar/categories";
import { createServerSupabase } from "@/lib/supabase/server";

export default async function NewVerdictPage() {
  const supabase = await createServerSupabase();
  if (!supabase) return <NotConfigured feature="The studio" />;
  const categories = await listCategories(supabase);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-serif text-3xl">New verdict</h1>
      <p className="text-mist">Publish a verdict proactively, without waiting for an alert.</p>
      <Studio alertId={null} initialText="" categories={categories} />
    </div>
  );
}

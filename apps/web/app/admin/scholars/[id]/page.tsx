import { notFound } from "next/navigation";
import { z } from "zod";
import { School } from "@mizan/shared";
import { LifecycleControls } from "@/components/admin/LifecycleControls";
import { NotConfigured } from "@/components/ui/states";
import { SCHOOL_LABELS, formatDate } from "@/lib/labels";
import { createServerSupabase } from "@/lib/supabase/server";

const Row = z.object({
  id: z.string().uuid(),
  title: z.string(),
  specialization: z.string(),
  school: School,
  institution: z.string(),
  public_slug: z.string(),
  created_at: z.string(),
  profile: z.object({ full_name: z.string(), email: z.string(), is_active: z.boolean(), must_change_password: z.boolean() }).nullable(),
});

export default async function ScholarDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const supabase = await createServerSupabase();
  if (!supabase) return <NotConfigured feature="Scholar management" />;

  const { data } = await supabase
    .from("scholars")
    .select(
      "id, title, specialization, school, institution, public_slug, created_at, profile:profiles!scholars_id_fkey(full_name, email, is_active, must_change_password)",
    )
    .eq("id", id)
    .maybeSingle();
  const parsed = Row.safeParse(data);
  if (!parsed.success || !parsed.data.profile) notFound();
  const s = parsed.data;
  const profile = parsed.data.profile;

  return (
    <section aria-labelledby="scholar-heading" className="flex max-w-3xl flex-col gap-8">
      <div>
        <h1 id="scholar-heading" className="font-serif text-3xl">
          {s.title} {profile.full_name}
        </h1>
        <p className="text-mist">{profile.email}</p>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2">
        {[
          ["Specialization", s.specialization],
          ["School of thought", SCHOOL_LABELS[s.school]],
          ["Institution", s.institution],
          ["Public profile", `/scholars/${s.public_slug}`],
          ["Status", profile.is_active ? "Active" : "Inactive"],
          ["Password", profile.must_change_password ? "Temporary (change pending)" : "Set by scholar"],
          ["Created", formatDate(s.created_at)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line bg-ink p-4">
            <dt className="text-xs uppercase tracking-wider text-mist">{label}</dt>
            <dd className="mt-1 text-ivory">{value}</dd>
          </div>
        ))}
      </dl>
      <LifecycleControls id={s.id} isActive={profile.is_active} />
    </section>
  );
}

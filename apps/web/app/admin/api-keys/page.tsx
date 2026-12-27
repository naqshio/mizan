import { z } from "zod";
import { CreateApiKeyForm, RevokeApiKeyButton } from "@/components/admin/ApiKeyForms";
import { EmptyState, NotConfigured } from "@/components/ui/states";
import { formatCount, formatDate } from "@/lib/labels";
import { createServerSupabase } from "@/lib/supabase/server";

const KeyRow = z.object({
  id: z.string().uuid(),
  owner_label: z.string(),
  key_prefix: z.string(),
  daily_limit: z.number(),
  revoked_at: z.string().nullable(),
  created_at: z.string(),
});

export default async function ApiKeysPage() {
  const supabase = await createServerSupabase();
  if (!supabase) return <NotConfigured feature="API key management" />;
  const { data } = await supabase
    .from("api_keys")
    .select("id, owner_label, key_prefix, daily_limit, revoked_at, created_at")
    .order("created_at", { ascending: false });
  const keys = z.array(KeyRow).catch([]).parse(data);

  return (
    <div className="grid gap-10 lg:grid-cols-3">
      <section aria-labelledby="keys-heading" className="flex flex-col gap-4 lg:col-span-2">
        <h1 id="keys-heading" className="font-serif text-3xl">Public API keys</h1>
        <p className="text-mist">
          Keys raise the limits of <code>/api/v1/verify</code> for partners. Anonymous requests are limited per IP address.
        </p>
        {keys.length === 0 ? (
          <EmptyState title="No API keys issued">Keys you create will be listed here by prefix. The secret is shown only once.</EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-ink p-4">
                <div>
                  <p className="text-ivory">{k.owner_label}</p>
                  <p className="text-sm text-mist">
                    <code>{k.key_prefix}…</code> · {formatCount(k.daily_limit)}/day · created {formatDate(k.created_at)}
                  </p>
                </div>
                {k.revoked_at ? <span className="text-sm text-crimson">Revoked {formatDate(k.revoked_at)}</span> : <RevokeApiKeyButton id={k.id} />}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="new-key-heading" className="flex flex-col gap-4">
        <h2 id="new-key-heading" className="text-lg font-semibold">Issue a key</h2>
        <CreateApiKeyForm />
      </section>
    </div>
  );
}

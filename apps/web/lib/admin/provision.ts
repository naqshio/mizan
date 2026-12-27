import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProvisionScholarInput } from "@mizan/shared";
import { scholarSlug } from "@/lib/password";

export interface ProvisioningGateway {
  createAuthUser(email: string, password: string, fullName: string): Promise<{ id: string } | { error: string }>;
  deleteAuthUser(id: string): Promise<void>;
  insertProfile(row: { id: string; full_name: string; email: string }): Promise<string | null>;
  insertScholar(row: {
    id: string;
    display_name: string;
    title: string;
    specialization: string;
    school: string;
    institution: string;
    public_slug: string;
    created_by: string;
  }): Promise<string | null>;
  audit(entry: { actor_id: string; action: string; entity: string; entity_id: string; meta: Record<string, unknown> }): Promise<void>;
}

export type ProvisionResult = { ok: true; userId: string; slug: string } | { ok: false; error: string };

/**
 * Creates the auth user, profile and scholar rows (R6.2). Any failure after the auth user exists
 * deletes that user so no half-provisioned account remains.
 */
export async function provisionScholar(
  gateway: ProvisioningGateway,
  input: ProvisionScholarInput,
  actorId: string,
): Promise<ProvisionResult> {
  const created = await gateway.createAuthUser(input.email, input.temporaryPassword, input.fullName);
  if ("error" in created) return { ok: false, error: created.error };

  const rollback = async (error: string): Promise<ProvisionResult> => {
    await gateway.deleteAuthUser(created.id);
    return { ok: false, error };
  };

  const profileError = await gateway.insertProfile({ id: created.id, full_name: input.fullName, email: input.email });
  if (profileError) return rollback(`Profile could not be created: ${profileError}`);

  const slug = scholarSlug(input.fullName);
  const scholarError = await gateway.insertScholar({
    id: created.id,
    display_name: input.fullName,
    title: input.title,
    specialization: input.specialization,
    school: input.school,
    institution: input.institution,
    public_slug: slug,
    created_by: actorId,
  });
  if (scholarError) return rollback(`Scholar record could not be created: ${scholarError}`);

  await gateway.audit({
    actor_id: actorId,
    action: "provision_scholar",
    entity: "scholars",
    entity_id: created.id,
    meta: { school: input.school, institution: input.institution },
  });
  return { ok: true, userId: created.id, slug };
}

export function supabaseProvisioningGateway(admin: SupabaseClient): ProvisioningGateway {
  return {
    async createAuthUser(email, password, fullName) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (error || !data.user) {
        const exists = error?.message.toLowerCase().includes("already") ?? false;
        return { error: exists ? "An account with this email already exists." : "The account could not be created." };
      }
      return { id: data.user.id };
    },
    async deleteAuthUser(id) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) console.error("[provision] rollback failed for auth user", id, error.message);
    },
    async insertProfile(row) {
      const { error } = await admin
        .from("profiles")
        .insert({ ...row, role: "scholar", is_active: true, must_change_password: true });
      return error ? error.message : null;
    },
    async insertScholar(row) {
      const { error } = await admin.from("scholars").insert(row);
      return error ? error.message : null;
    },
    async audit(entry) {
      const { error } = await admin.from("audit_log").insert(entry);
      if (error) console.error("[provision] audit insert failed", error.message);
    },
  };
}

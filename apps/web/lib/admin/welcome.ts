import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { buildWelcomeEmail, type WelcomeEmailInput } from "@/lib/email/welcome";
import { getSiteUrl } from "@/lib/env";

export type WelcomeDelivery = { status: "sent" } | { status: "not-configured" } | { status: "failed"; error: string };

export function loginUrl(): string {
  return `${getSiteUrl()}/login`;
}

/** Emails the welcome message via SMTP or Resend when configured, and records the attempt in audit_log. */
export async function deliverWelcomeEmail(
  admin: SupabaseClient,
  actorId: string,
  scholarId: string,
  input: Omit<WelcomeEmailInput, "loginUrl">,
): Promise<WelcomeDelivery> {
  if (!emailConfigured()) return { status: "not-configured" };
  const mail = buildWelcomeEmail({ ...input, loginUrl: loginUrl() });
  const { provider, result } = await sendEmail({ to: input.email, ...mail });
  await admin.from("audit_log").insert({
    actor_id: actorId,
    action: result.ok ? "welcome_email_sent" : "welcome_email_failed",
    entity: "profiles",
    entity_id: scholarId,
    meta: result.ok ? { provider, id: result.id } : { provider, error: result.error.slice(0, 300) },
  });
  return result.ok ? { status: "sent" } : { status: "failed", error: result.error };
}

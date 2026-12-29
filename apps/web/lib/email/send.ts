import "server-only";
import { resendConfigured, sendEmail as sendViaResend } from "./resend";
import { sendViaSmtp, smtpConfig } from "./smtp";
import type { EmailMessage, SendResult } from "./types";

export type EmailProvider = "smtp" | "resend";

/** Delivery order: SMTP (Gmail App Password) first, then Resend, otherwise none. */
export function activeEmailProvider(): EmailProvider | null {
  if (smtpConfig()) return "smtp";
  if (resendConfigured()) return "resend";
  return null;
}

export function emailConfigured(): boolean {
  return activeEmailProvider() !== null;
}

export async function sendEmail(msg: EmailMessage): Promise<{ provider: EmailProvider | null; result: SendResult }> {
  const provider = activeEmailProvider();
  if (provider === "smtp") return { provider, result: await sendViaSmtp(msg) };
  if (provider === "resend") return { provider, result: await sendViaResend(msg) };
  return { provider: null, result: { ok: false, error: "No email provider is configured" } };
}

import "server-only";
import { readServerEnv } from "@/lib/env.server";
import type { EmailMessage, SendResult } from "./types";

/**
 * SMTP delivery, defaulting to Gmail with a Google App Password (free, no custom domain needed).
 * Gmail requires 2-Step Verification for App Passwords, sends as the signed-in account (or a
 * verified alias), and allows about 500 messages a day on a personal account.
 */
export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export function smtpConfig(): SmtpConfig | null {
  const user = readServerEnv("SMTP_USER");
  const rawPass = readServerEnv("SMTP_PASS");
  if (!user || !rawPass) return null;
  const port = readServerEnv("SMTP_PORT") ?? 465;
  return {
    host: readServerEnv("SMTP_HOST") ?? "smtp.gmail.com",
    port,
    // 465 is implicit TLS; other ports (587) upgrade with STARTTLS.
    secure: port === 465,
    user,
    // Google shows App Passwords in groups of four ("abcd efgh ijkl mnop"); spaces are not part of it.
    pass: rawPass.replace(/\s+/g, ""),
    from: readServerEnv("SMTP_FROM") ?? `NAQSHIO × MIZAN <${user}>`,
  };
}

export interface MailTransport {
  sendMail(message: { from: string; to: string; subject: string; html: string; text: string }): Promise<{ messageId?: string }>;
}

export type TransportFactory = (config: SmtpConfig) => Promise<MailTransport>;

const nodemailerTransport: TransportFactory = async (c) => {
  const nodemailer = await import("nodemailer");
  return nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.secure,
    requireTLS: !c.secure,
    auth: { user: c.user, pass: c.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
};

export async function sendViaSmtp(msg: EmailMessage, createTransport: TransportFactory = nodemailerTransport): Promise<SendResult> {
  const config = smtpConfig();
  if (!config) return { ok: false, error: "SMTP_USER / SMTP_PASS are not configured" };
  try {
    const transport = await createTransport(config);
    const info = await transport.sendMail({ from: config.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text });
    return { ok: true, id: info.messageId ?? "smtp" };
  } catch (error) {
    // Never echo credentials: report only the SMTP error message (Gmail codes such as 535 are useful).
    const message = error instanceof Error ? error.message.replace(config.pass, "[redacted]") : "SMTP error";
    return { ok: false, error: `SMTP: ${message.slice(0, 200)}` };
  }
}

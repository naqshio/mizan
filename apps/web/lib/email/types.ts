export type SendResult = { ok: true; id: string } | { ok: false; error: string };

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

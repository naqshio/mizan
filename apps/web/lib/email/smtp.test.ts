import { afterEach, describe, expect, it, vi } from "vitest";
import { activeEmailProvider } from "./send";
import { sendViaSmtp, smtpConfig, type MailTransport } from "./smtp";

const fakePass = () => "x".repeat(4) + " " + "y".repeat(4) + " " + "z".repeat(8);
const msg = { to: "scholar@example.org", subject: "Welcome", html: "<p>h</p>", text: "t" };

describe("SMTP email", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("defaults to Gmail over implicit TLS and strips App Password spaces", () => {
    vi.stubEnv("SMTP_USER", "mizan.admin@gmail.com");
    vi.stubEnv("SMTP_PASS", fakePass());
    expect(smtpConfig()).toEqual({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      user: "mizan.admin@gmail.com",
      pass: fakePass().replace(/\s+/g, ""),
      from: "NAQSHIO × MIZAN <mizan.admin@gmail.com>",
    });
  });

  it("uses STARTTLS on other ports and honours SMTP_FROM", () => {
    vi.stubEnv("SMTP_USER", "mizan.admin@gmail.com");
    vi.stubEnv("SMTP_PASS", fakePass());
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_FROM", "MIZAN <alias@example.org>");
    expect(smtpConfig()).toMatchObject({ port: 587, secure: false, from: "MIZAN <alias@example.org>" });
  });

  it("prefers SMTP over Resend, then Resend, then nothing", () => {
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASS", "");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(activeEmailProvider()).toBeNull();
    vi.stubEnv("RESEND_API_KEY", "re_" + "k".repeat(12));
    expect(activeEmailProvider()).toBe("resend");
    vi.stubEnv("SMTP_USER", "mizan.admin@gmail.com");
    vi.stubEnv("SMTP_PASS", fakePass());
    expect(activeEmailProvider()).toBe("smtp");
  });

  it("sends the HTML and text parts from the configured sender", async () => {
    vi.stubEnv("SMTP_USER", "mizan.admin@gmail.com");
    vi.stubEnv("SMTP_PASS", fakePass());
    const sendMail = vi.fn<MailTransport["sendMail"]>(async () => ({ messageId: "<id@gmail>" }));
    expect(await sendViaSmtp(msg, async () => ({ sendMail }))).toEqual({ ok: true, id: "<id@gmail>" });
    expect(sendMail).toHaveBeenCalledWith({ from: "NAQSHIO × MIZAN <mizan.admin@gmail.com>", ...msg });
  });

  it("reports errors without leaking the password", async () => {
    vi.stubEnv("SMTP_USER", "mizan.admin@gmail.com");
    vi.stubEnv("SMTP_PASS", fakePass());
    const pass = fakePass().replace(/\s+/g, "");
    const result = await sendViaSmtp(msg, async () => ({
      sendMail: async () => {
        throw new Error(`535 auth failed for ${pass}`);
      },
    }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("535");
      expect(result.error).not.toContain(pass);
    }
  });

  it("is not configured without credentials", async () => {
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASS", "");
    expect((await sendViaSmtp(msg, vi.fn())).ok).toBe(false);
  });
});

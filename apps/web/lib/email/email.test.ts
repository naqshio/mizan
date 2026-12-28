import { afterEach, describe, expect, it, vi } from "vitest";
import { generateTemporaryPassword } from "@/lib/password";
import { DEFAULT_FROM, sendEmail } from "./resend";
import { buildWelcomeEmail } from "./welcome";

const temp = generateTemporaryPassword();
const input = {
  fullName: "Amina <Khan>",
  title: "Dr.",
  specialization: "Hadith sciences",
  schoolLabel: "Hanafi (Deobandi)",
  email: "scholar@example.org",
  temporaryPassword: temp,
  loginUrl: "https://mizan.example/login",
};

describe("buildWelcomeEmail", () => {
  const mail = buildWelcomeEmail(input);
  it("includes every credential and the sign-in link", () => {
    for (const part of ["Hadith sciences", "Hanafi (Deobandi)", "scholar@example.org", temp, "https://mizan.example/login"]) {
      expect(mail.html).toContain(part);
      expect(mail.text).toContain(part);
    }
  });
  it("escapes user-provided values in HTML", () => {
    expect(mail.html).toContain("Amina &lt;Khan&gt;");
    expect(mail.html).not.toContain("<Khan>");
  });
  it("reminds the scholar to change the password and signs off as NAQSHIO", () => {
    expect(mail.text).toContain("choose a new password");
    expect(mail.html).toContain("Engineered by NAQSHIO");
    expect(mail.html).toContain("Engineering a lasting impact");
  });
});

describe("sendEmail", () => {
  afterEach(() => vi.unstubAllEnvs());
  const msg = { to: "a@example.org", subject: "s", html: "<p>h</p>", text: "t" };

  it("reports when Resend is not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await sendEmail(msg, vi.fn())).toEqual({ ok: false, error: "RESEND_API_KEY is not configured" });
  });

  it("posts to Resend with the default sender", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_0123456789");
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "email_1" }), { status: 200 }));
    expect(await sendEmail(msg, fetchImpl)).toEqual({ ok: true, id: "email_1" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(String(init.body))).toMatchObject({ from: DEFAULT_FROM, to: ["a@example.org"] });
  });

  it("surfaces Resend errors", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_0123456789");
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ message: "domain not verified" }), { status: 403 }));
    expect(await sendEmail(msg, fetchImpl)).toEqual({ ok: false, error: "Resend 403: domain not verified" });
  });
});

import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in · MIZAN", robots: { index: false } };

const NOTICES: Record<string, string> = {
  inactive: "This account is inactive. Contact the MIZAN administrator.",
  "not-configured": "Sign-in is unavailable until the database is configured.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/scholar/dashboard";
  const notice = typeof params.e === "string" ? NOTICES[params.e] : undefined;

  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <p className="text-sm uppercase tracking-[0.2em] text-gold">MIZAN</p>
        <h1 className="font-serif text-4xl">Scholar sign in</h1>
        <p className="text-mist">
          Accounts are issued by the MIZAN administrator to verified scholars. There is no public registration.
        </p>
      </header>
      {notice ? (
        <p role="status" className="rounded-md border border-line bg-ink p-3 text-sm text-ivory">
          {notice}
        </p>
      ) : null}
      <LoginForm next={next} />
    </main>
  );
}

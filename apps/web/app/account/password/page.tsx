import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/auth/PasswordForm";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Set your password · MIZAN", robots: { index: false } };

export default async function PasswordPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-4xl">Set your password</h1>
        <p className="text-mist">
          {user.mustChangePassword
            ? "Your account was created with a temporary password. Choose a new one to continue."
            : "Choose a new password for your account."}
        </p>
      </header>
      <PasswordForm />
    </main>
  );
}

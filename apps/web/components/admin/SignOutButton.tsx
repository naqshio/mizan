import { signOut } from "@/app/(auth)/login/actions";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <button type="submit" className="min-h-11 rounded-full border border-line px-4 text-sm text-mist hover:text-ivory">
        Sign out
      </button>
    </form>
  );
}

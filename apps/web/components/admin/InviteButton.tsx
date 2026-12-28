"use client";

import { useActionState } from "react";
import { sendWelcomeAction } from "@/app/admin/actions";
import { CopyButton } from "@/components/claim/CopyButton";
import { initialInviteState } from "@/lib/admin/invite";

export function InviteButton({ id, name, emailEnabled }: { id: string; name: string; emailEnabled: boolean }) {
  const [state, action, pending] = useActionState(sendWelcomeAction, initialInviteState);
  return (
    <div className="flex flex-col gap-2">
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <button
          type="submit"
          disabled={pending}
          onClick={(e) => {
            if (!window.confirm(`This sets a new temporary password for ${name}; the previous one stops working. Continue?`)) e.preventDefault();
          }}
          className="min-h-11 whitespace-nowrap rounded-full border border-gold px-4 text-sm text-gold disabled:opacity-60"
        >
          {pending ? "Working…" : emailEnabled ? "Send / Resend welcome email" : "Copy credentials invite"}
        </button>
      </form>
      {state.message ? (
        <p aria-live="polite" className={`max-w-xs text-xs ${state.ok ? "text-jade" : "text-crimson"}`}>
          {state.message}
        </p>
      ) : null}
      {state.invite ? (
        <div className="flex max-w-xs flex-col gap-2">
          <label className="sr-only" htmlFor={`invite-${id}`}>
            Invite for {name}
          </label>
          <textarea id={`invite-${id}`} readOnly rows={7} value={state.invite} className="rounded-md border border-line bg-obsidian p-2 text-xs text-ivory" />
          <CopyButton text={state.invite} label="Copy invite" />
        </div>
      ) : null}
    </div>
  );
}

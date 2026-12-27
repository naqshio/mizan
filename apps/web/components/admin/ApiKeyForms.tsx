"use client";

import { useActionState } from "react";
import { createApiKeyAction, revokeApiKeyAction } from "@/app/admin/api-keys/actions";
import { Field, FormMessage, SubmitButton, initialFormState } from "@/components/ui/form";

export function CreateApiKeyForm() {
  const [state, action] = useActionState(createApiKeyAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field label="Owner (organization or developer)" name="ownerLabel" required error={state.fieldErrors.ownerLabel} />
      <Field label="Daily request limit" name="dailyLimit" type="number" min={10} defaultValue={1000} required error={state.fieldErrors.dailyLimit} />
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Creating…">Create key</SubmitButton>
    </form>
  );
}

export function RevokeApiKeyButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(revokeApiKeyAction, initialFormState);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="min-h-11 rounded-full border border-crimson px-4 text-sm text-crimson">
        Revoke
      </button>
      {state.message && !state.ok ? <span role="alert" className="text-xs text-crimson">{state.message}</span> : null}
    </form>
  );
}

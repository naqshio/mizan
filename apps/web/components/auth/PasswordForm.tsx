"use client";

import { useActionState } from "react";
import { changePassword } from "@/app/account/password/actions";
import { Field, FormMessage, SubmitButton, initialFormState } from "@/components/ui/form";

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={14}
        required
        hint="At least 14 characters with upper and lower case letters and a digit."
        error={state.fieldErrors.password}
      />
      <Field
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={state.fieldErrors.confirm}
      />
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Saving…">Set password</SubmitButton>
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";
import { SCHOOLS } from "@mizan/shared/constants";
import { provisionScholarAction } from "@/app/admin/scholars/new/actions";
import { Field, FormMessage, SubmitButton, initialFormState } from "@/components/ui/form";
import { SCHOOL_LABELS } from "@/lib/labels";
import { generateTemporaryPassword } from "@/lib/password";

export function ProvisionForm() {
  const [state, action] = useActionState(provisionScholarAction, initialFormState);
  const [password, setPassword] = useState("");
  const errors = state.fieldErrors;

  return (
    <form action={action} className="grid gap-5 md:grid-cols-2" noValidate>
      <Field label="Full name" name="fullName" required autoComplete="off" error={errors.fullName} />
      <Field label="Title" name="title" required placeholder="Mufti, Dr., Prof., Shaykh" error={errors.title} />
      <Field label="Specialization" name="specialization" required error={errors.specialization} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="school" className="text-sm font-medium text-ivory">
          School of thought (Maktab)
        </label>
        <select
          id="school"
          name="school"
          required
          defaultValue=""
          aria-invalid={errors.school ? true : undefined}
          className="min-h-11 rounded-md border border-line bg-ink px-3 text-ivory"
        >
          <option value="" disabled>
            Select…
          </option>
          {SCHOOLS.map((s) => (
            <option key={s} value={s}>
              {SCHOOL_LABELS[s]}
            </option>
          ))}
        </select>
        {errors.school ? (
          <p className="text-xs text-crimson" role="alert">
            {errors.school}
          </p>
        ) : null}
      </div>
      <Field label="Institution" name="institution" required error={errors.institution} />
      <Field label="Email" name="email" type="email" required autoComplete="off" error={errors.email} />
      <div className="flex flex-col gap-2 md:col-span-2">
        <Field
          label="Temporary password"
          name="temporaryPassword"
          type="text"
          required
          autoComplete="new-password"
          spellCheck={false}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint="At least 14 characters. The scholar must change it at first sign-in."
          error={errors.temporaryPassword}
        />
        <button
          type="button"
          onClick={() => setPassword(generateTemporaryPassword())}
          className="min-h-11 self-start rounded-full border border-line px-4 text-sm text-ivory hover:bg-line"
        >
          Generate secure password
        </button>
      </div>
      <div className="flex flex-col gap-3 md:col-span-2">
        <FormMessage state={state} />
        <SubmitButton pendingLabel="Provisioning…">Create scholar account</SubmitButton>
      </div>
    </form>
  );
}

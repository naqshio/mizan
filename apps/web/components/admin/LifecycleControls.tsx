"use client";

import { useActionState } from "react";
import { scholarLifecycleAction } from "@/app/admin/scholars/[id]/actions";
import { FormMessage, initialFormState } from "@/components/ui/form";

export function LifecycleControls({ id, isActive }: { id: string; isActive: boolean }) {
  const [state, action, pending] = useActionState(scholarLifecycleAction, initialFormState);
  const button = "min-h-11 rounded-full border px-5 text-sm disabled:opacity-60";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <form action={action}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="op" value={isActive ? "deactivate" : "reactivate"} />
          <button
            type="submit"
            disabled={pending}
            className={`${button} ${isActive ? "border-crimson text-crimson" : "border-jade text-jade"}`}
          >
            {isActive ? "Deactivate account" : "Reactivate account"}
          </button>
        </form>
        <form action={action}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="op" value="reset_password" />
          <button type="submit" disabled={pending} className={`${button} border-line text-ivory`}>
            Reset password
          </button>
        </form>
      </div>
      <FormMessage state={state} />
    </div>
  );
}

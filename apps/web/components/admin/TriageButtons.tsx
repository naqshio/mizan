"use client";

import { useActionState } from "react";
import { triageReportAction } from "@/app/admin/reports/actions";
import { initialFormState } from "@/components/ui/form";

export function TriageButtons({ id }: { id: string }) {
  const [state, action, pending] = useActionState(triageReportAction, initialFormState);
  const ops = [
    ["send_to_scholars", "Send to scholars", "border-gold text-gold"],
    ["triaged", "Mark triaged", "border-line text-ivory"],
    ["rejected", "Reject", "border-crimson text-crimson"],
  ] as const;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {ops.map(([op, label, tone]) => (
          <form key={op} action={action}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="op" value={op} />
            <button type="submit" disabled={pending} className={`min-h-11 rounded-full border px-4 text-sm ${tone}`}>{label}</button>
          </form>
        ))}
      </div>
      {state.message ? <p aria-live="polite" className={state.ok ? "text-xs text-jade" : "text-xs text-crimson"}>{state.message}</p> : null}
    </div>
  );
}

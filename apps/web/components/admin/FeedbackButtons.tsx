"use client";

import { useActionState } from "react";
import { submitFeedbackAction } from "@/app/admin/scanner-intelligence/actions";
import { initialFormState } from "@/components/ui/form";
import { FEEDBACK_VERDICTS } from "@/lib/scanner/intelligence";

/** Four one-click verdicts on a classification. The reviewer's current verdict is marked pressed. */
export function FeedbackButtons({ id, current }: { id: string; current: string | null }) {
  const [state, action, pending] = useActionState(submitFeedbackAction, initialFormState);
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Review this classification" className="flex flex-wrap gap-2">
        {FEEDBACK_VERDICTS.map((v) => {
          const active = current === v.value;
          return (
            <form key={v.value} action={action}>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="verdict" value={v.value} />
              <button
                type="submit"
                disabled={pending}
                aria-pressed={active}
                className={`min-h-11 rounded-full border px-4 text-sm ${active ? "border-gold bg-gold text-obsidian" : "border-line text-ivory"}`}
              >
                {v.label}
              </button>
            </form>
          );
        })}
      </div>
      {state.message ? (
        <p aria-live="polite" className={state.ok ? "text-xs text-jade" : "text-xs text-crimson"}>
          {state.message}
        </p>
      ) : null}
    </div>
  );
}

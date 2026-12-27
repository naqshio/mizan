"use client";

import { useActionState } from "react";
import { reviewTranslationAction } from "@/app/scholar/translations/actions";
import { FormMessage, SubmitButton, TextArea, initialFormState } from "@/components/ui/form";

export function TranslationReviewForm({ claimId, lang, summary }: { claimId: string; lang: string; summary: string }) {
  const [state, action] = useActionState(reviewTranslationAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="claimId" value={claimId} />
      <input type="hidden" name="lang" value={lang} />
      <TextArea label={`Translation (${lang})`} name="summary" defaultValue={summary} lang={lang} dir="auto" required />
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Saving…">Approve translation</SubmitButton>
    </form>
  );
}

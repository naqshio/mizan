"use client";

import { useActionState } from "react";
import { createPrimarySourceAction, createSourceAction } from "@/app/scholar/sources/actions";
import { Field, FormMessage, SubmitButton, TextArea, initialFormState } from "@/components/ui/form";

export function SourceCollectionForm() {
  const [state, action] = useActionState(createSourceAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field label="Collection name" name="name" required error={state.fieldErrors.name} />
      <Field label="URL" name="url" type="url" error={state.fieldErrors.url} />
      <Field
        label="License or public-domain status"
        name="license"
        required
        hint="Required. Text from a collection without a recorded license is never published."
        error={state.fieldErrors.license}
      />
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Saving…">Add collection</SubmitButton>
    </form>
  );
}

const KINDS = [
  ["quran", "Quran"],
  ["hadith", "Hadith"],
  ["tafsir", "Tafsir"],
  ["history", "Historical source"],
  ["scholarly_work", "Scholarly work"],
] as const;

export function PrimarySourceForm({ collections }: { collections: { id: string; name: string }[] }) {
  const [state, action] = useActionState(createPrimarySourceAction, initialFormState);
  const e = state.fieldErrors;
  const select = "min-h-11 rounded-md border border-line bg-ink px-3 text-ivory";
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2" noValidate>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="ps-kind" className="text-sm font-medium">Type</label>
        <select id="ps-kind" name="kind" required className={select} defaultValue="hadith">
          {KINDS.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="ps-source" className="text-sm font-medium">Collection</label>
        <select id="ps-source" name="sourceId" required className={select} defaultValue="">
          <option value="" disabled>Select a licensed collection…</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        {e.sourceId ? <p className="text-xs text-crimson" role="alert">{e.sourceId}</p> : null}
      </div>
      <Field label="Reference" name="reference" required placeholder="Sahih al-Bukhari 1" error={e.reference} />
      <Field label="Work title" name="workTitle" required error={e.workTitle} />
      <Field label="Author" name="author" error={e.author} />
      <Field label="Original language (ISO code)" name="language" defaultValue="ar" maxLength={2} error={e.language} />
      <div className="md:col-span-2">
        <TextArea label="Original text" name="textOriginal" required dir="auto" error={e.textOriginal} />
      </div>
      <Field label="Translation language" name="translationLang" defaultValue="en" maxLength={2} error={e.translationLang} />
      <div className="md:col-span-2">
        <TextArea label="Translation" name="translation" dir="auto" error={e.translation} />
      </div>
      <Field label="Hadith grading" name="grading" error={e.grading} />
      <Field label="Graded by" name="grader" error={e.grader} />
      <div className="md:col-span-2">
        <TextArea label="Chain (isnad)" name="chain" dir="auto" error={e.chain} />
      </div>
      <div className="md:col-span-2">
        <TextArea label="Matn" name="matn" dir="auto" error={e.matn} />
      </div>
      <Field label="Surah" name="surah" inputMode="numeric" error={e.surah} />
      <Field label="Ayah" name="ayah" inputMode="numeric" error={e.ayah} />
      <div className="md:col-span-2">
        <TextArea label="Asbab al-Nuzul (occasion of revelation)" name="asbabAlNuzul" dir="auto" error={e.asbabAlNuzul} />
      </div>
      <Field label="Year (CE)" name="eraYearCe" inputMode="numeric" error={e.eraYearCe} />
      <div className="flex flex-col gap-3 md:col-span-2">
        <FormMessage state={state} />
        <SubmitButton pendingLabel="Saving…">Add primary source</SubmitButton>
      </div>
    </form>
  );
}

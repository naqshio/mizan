"use client";

import { useActionState } from "react";
import { addLessonAction, createCourseAction, publishCourseAction } from "@/app/scholar/courses/actions";
import { Field, FormMessage, SubmitButton, TextArea, initialFormState } from "@/components/ui/form";
import { COURSE_LEVELS, LEVEL_LABELS } from "@/lib/courses/schema";

export function CreateCourseForm() {
  const [state, action] = useActionState(createCourseAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <Field label="Title" name="title" required error={state.fieldErrors.title} />
      <Field label="URL slug" name="slug" required pattern="[a-z0-9-]{3,90}" hint="Lowercase letters, digits and dashes" error={state.fieldErrors.slug} />
      <TextArea label="Summary" name="summary" required error={state.fieldErrors.summary} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="course-level" className="text-sm font-medium text-ivory">Level</label>
        <select id="course-level" name="level" defaultValue="beginner" className="min-h-11 rounded-md border border-line bg-ink px-3 text-ivory">
          {COURSE_LEVELS.map((l) => (
            <option key={l} value={l}>{LEVEL_LABELS[l]}</option>
          ))}
        </select>
      </div>
      <Field label="Estimated minutes" name="estimatedMinutes" type="number" min={1} max={600} error={state.fieldErrors.estimatedMinutes} />
      <TextArea label="Syllabus outline (one item per line)" name="syllabus" />
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Creating…">Create draft course</SubmitButton>
    </form>
  );
}

export function AddLessonForm({ courseId }: { courseId: string }) {
  const [state, action] = useActionState(addLessonAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="courseId" value={courseId} />
      <Field label="Module (optional, groups lessons)" name="module" error={state.fieldErrors.module} />
      <Field label="Lesson title" name="title" required error={state.fieldErrors.title} />
      <TextArea label="Lesson text" name="body" required dir="auto" error={state.fieldErrors.body} />
      <TextArea
        label="Quiz (optional): question, then options on separate lines; star (*) the correct option; '?' line for an explanation; blank line between questions"
        name="quizText"
      />
      <Field label="Related claim slug (optional)" name="claimSlug" error={state.fieldErrors.claimSlug} />
      <FormMessage state={state} />
      <SubmitButton pendingLabel="Adding…">Add lesson</SubmitButton>
    </form>
  );
}

export function PublishCourseButton({ courseId }: { courseId: string }) {
  const [state, action] = useActionState(publishCourseAction, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="courseId" value={courseId} />
      <SubmitButton pendingLabel="Publishing…">Publish course</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

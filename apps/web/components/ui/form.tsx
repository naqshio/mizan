"use client";

import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { useId } from "react";
import { useFormStatus } from "react-dom";

export interface FormState {
  ok: boolean;
  message: string | null;
  fieldErrors: Record<string, string>;
}

export const initialFormState: FormState = { ok: false, message: null, fieldErrors: {} };

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  name: string;
  error?: string | undefined;
  hint?: string;
}

export function Field({ label, name, error, hint, ...input }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ivory">
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="min-h-11 rounded-md border border-line bg-ink px-3 py-2 text-ivory placeholder:text-mist focus-visible:outline-gold"
        {...input}
      />
      {hint ? (
        <p id={hintId} className="text-xs text-mist">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-xs text-crimson" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  name: string;
  error?: string | undefined;
}

export function TextArea({ label, name, error, ...input }: TextAreaProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ivory">
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="min-h-32 rounded-md border border-line bg-ink px-3 py-2 text-ivory placeholder:text-mist"
        {...input}
      />
      {error ? (
        <p id={errorId} className="text-xs text-crimson" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, pendingLabel }: { children: ReactNode; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className="min-h-11 rounded-full bg-gold px-6 py-2 font-semibold text-obsidian transition-opacity disabled:opacity-60"
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

/** Polite live region for form-level status messages. */
export function FormMessage({ state }: { state: FormState }) {
  if (!state.message) return <p className="sr-only" aria-live="polite" />;
  return (
    <p aria-live="polite" role={state.ok ? "status" : "alert"} className={state.ok ? "text-jade" : "text-crimson"}>
      {state.message}
    </p>
  );
}

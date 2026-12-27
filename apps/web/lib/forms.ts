import type { z } from "zod";
import type { FormState } from "@/components/ui/form";

/** Converts a ZodError into per-field messages for FormState. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

export function failure(message: string, fieldErrors: Record<string, string> = {}): FormState {
  return { ok: false, message, fieldErrors };
}

export function success(message: string): FormState {
  return { ok: true, message, fieldErrors: {} };
}

export function formString(form: FormData, key: string): string | undefined {
  const value = form.get(key);
  return typeof value === "string" ? value : undefined;
}

import { z } from "zod";

/** Name printed on a certificate: letters, marks, digits, spaces and common name punctuation only (no links). */
export const LearnerName = z
  .string()
  .trim()
  .min(2, "Enter at least 2 characters")
  .max(80)
  .regex(/^[\p{L}\p{M}\p{N} .'’-]+$/u, "Use letters, spaces, apostrophes, dots and hyphens only");

const CODE = /^MZN-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/;

export function isCertificateCode(value: string): boolean {
  return CODE.test(value);
}

/** Random, unguessable certificate id: MZN-XXXX-XXXX-XXXX (48 bits). */
export function generateCertificateCode(): string {
  const bytes = new Uint8Array(6);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `MZN-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

export interface LessonForCompletion {
  id: string;
  quiz: readonly { answer: number }[];
}

export type CompletionCheck = { ok: true } | { ok: false; reason: string };

/**
 * A course is complete when every lesson is marked done and every quiz answer matches.
 * Run on the server against the published lessons before a certificate is issued.
 */
export function validateCompletion(lessons: readonly LessonForCompletion[], answers: Readonly<Record<string, readonly number[]>>): CompletionCheck {
  if (lessons.length === 0) return { ok: false, reason: "This course has no lessons yet" };
  for (const lesson of lessons) {
    const given = answers[lesson.id];
    if (!given) return { ok: false, reason: "Complete every lesson first" };
    if (given.length !== lesson.quiz.length || lesson.quiz.some((q, i) => given[i] !== q.answer)) {
      return { ok: false, reason: "Some quiz answers are not correct yet. Review the lessons and try again." };
    }
  }
  return { ok: true };
}

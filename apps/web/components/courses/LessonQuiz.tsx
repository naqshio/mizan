"use client";

import { useEffect, useState } from "react";
import type { QuizQuestion } from "@/lib/courses/schema";
import { useCourseProgress } from "./CourseProgress";

/** Lesson quiz. Answering every question correctly marks the lesson complete (stored locally). */
export function LessonQuiz({ lessonId, quiz }: { lessonId: string; quiz: QuizQuestion[] }) {
  const { done, record } = useCourseProgress();
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const finished = done[lessonId] !== undefined;

  const allCorrect = quiz.length > 0 && quiz.every((q, i) => answers[i] === q.answer);
  useEffect(() => {
    if (allCorrect && !finished) record(lessonId, quiz.map((q) => q.answer));
  }, [allCorrect, finished, lessonId, quiz, record]);

  if (quiz.length === 0) return null;
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-obsidian p-5">
      <p className="text-sm font-semibold text-gold" aria-live="polite">
        {finished ? "✓ Lesson complete" : "Check your understanding"}
      </p>
      {quiz.map((q, qi) => (
        <fieldset key={qi} className="flex flex-col gap-2">
          <legend className="mb-2 text-ivory">{q.question}</legend>
          {q.options.map((o, oi) => {
            const chosen = answers[qi] === oi;
            const correct = chosen && oi === q.answer;
            return (
              <label
                key={oi}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded border px-3 ${chosen ? (correct ? "border-jade" : "border-crimson") : "border-line"}`}
              >
                <input type="radio" name={`${lessonId}-${qi}`} checked={chosen} onChange={() => setAnswers((a) => ({ ...a, [qi]: oi }))} className="h-5 w-5 accent-gold" />
                <span className="text-ivory">{o}</span>
                {chosen ? <span className={correct ? "text-sm text-jade" : "text-sm text-crimson"}>{correct ? "Correct" : "Try again"}</span> : null}
              </label>
            );
          })}
          {answers[qi] === q.answer && q.explanation ? <p className="text-sm text-mist">{q.explanation}</p> : null}
        </fieldset>
      ))}
    </div>
  );
}

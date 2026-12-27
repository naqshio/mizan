"use client";

import { useEffect, useState } from "react";
import type { QuizQuestion } from "@/lib/courses/schema";

const KEY = "mizan-course-progress";

type Progress = Record<string, Record<string, boolean>>;

function readProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Progress) : {};
  } catch {
    return {};
  }
}

/** Quiz with progress kept in localStorage for anonymous learners (R2.36). Nothing is sent to the server. */
export function LessonQuiz({ courseSlug, lessonId, quiz }: { courseSlug: string; lessonId: string; quiz: QuizQuestion[] }) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);

  useEffect(() => {
    setDone(Boolean(readProgress()[courseSlug]?.[lessonId]));
  }, [courseSlug, lessonId]);

  const allCorrect = quiz.length > 0 && quiz.every((q, i) => answers[i] === q.answer);
  useEffect(() => {
    if (!allCorrect) return;
    const p = readProgress();
    p[courseSlug] = { ...(p[courseSlug] ?? {}), [lessonId]: true };
    localStorage.setItem(KEY, JSON.stringify(p));
    setDone(true);
  }, [allCorrect, courseSlug, lessonId]);

  if (quiz.length === 0) return null;
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-obsidian p-5">
      <p className="text-sm font-semibold text-gold">{done ? "✓ Lesson complete" : "Check your understanding"}</p>
      {quiz.map((q, qi) => (
        <fieldset key={qi} className="flex flex-col gap-2">
          <legend className="mb-2 text-ivory">{q.question}</legend>
          {q.options.map((o, oi) => {
            const chosen = answers[qi] === oi;
            const correct = chosen && oi === q.answer;
            return (
              <label key={oi} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded border px-3 ${chosen ? (correct ? "border-jade" : "border-crimson") : "border-line"}`}>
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

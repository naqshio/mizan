import { z } from "zod";

export const COURSE_LEVELS = ["beginner", "intermediate", "research"] as const;
export const CourseLevel = z.enum(COURSE_LEVELS);
export type CourseLevel = z.infer<typeof CourseLevel>;
export const LEVEL_LABELS: Record<CourseLevel, string> = { beginner: "Beginner", intermediate: "Intermediate", research: "Research" };

export const QuizQuestion = z.object({
  question: z.string().trim().min(5).max(500),
  options: z.array(z.string().trim().min(1).max(200)).min(2).max(5),
  answer: z.number().int().min(0),
  explanation: z.string().trim().max(1000).optional(),
});
export type QuizQuestion = z.infer<typeof QuizQuestion>;

export const Quiz = z
  .array(QuizQuestion)
  .max(10)
  .refine((qs) => qs.every((q) => q.answer < q.options.length), { message: "Each answer must point to an option" });

/** Parses the simple authoring format: one question per block, options as lines, correct one prefixed with '*'. */
export function parseQuizText(text: string): QuizQuestion[] {
  return text
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length >= 3)
    .map((lines) => {
      const [question = "", ...rest] = lines;
      const explanationLine = rest.find((l) => l.startsWith("?"));
      const optionLines = rest.filter((l) => !l.startsWith("?"));
      const answer = Math.max(0, optionLines.findIndex((l) => l.startsWith("*")));
      return {
        question,
        options: optionLines.map((l) => l.replace(/^\*\s*/, "")),
        answer,
        ...(explanationLine ? { explanation: explanationLine.replace(/^\?\s*/, "") } : {}),
      };
    });
}

import { describe, expect, it } from "vitest";
import { Quiz, parseQuizText } from "./schema";

describe("parseQuizText", () => {
  it("parses questions, options, the starred answer and explanation", () => {
    const quiz = parseQuizText(`What should you check first?
The number of shares
*The primary source
The profile picture
? Popularity is not evidence.

Who verifies MIZAN verdicts?
*Named scholars
An AI model`);
    expect(quiz).toHaveLength(2);
    expect(quiz[0]).toEqual({
      question: "What should you check first?",
      options: ["The number of shares", "The primary source", "The profile picture"],
      answer: 1,
      explanation: "Popularity is not evidence.",
    });
    expect(Quiz.safeParse(quiz).success).toBe(true);
  });

  it("rejects answers outside the options", () => {
    expect(Quiz.safeParse([{ question: "Valid question?", options: ["a", "b"], answer: 3 }]).success).toBe(false);
  });
});

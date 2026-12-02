import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  buildMultipleChoiceStudentPayload,
  evaluateMultipleChoiceSubmission,
} from "../evaluator";
import { MultipleChoiceGame } from "../MultipleChoiceGame";
import { multipleChoiceConfigSchema } from "../schema";

const SAMPLE_CONFIG = multipleChoiceConfigSchema.parse({
  questions: [
    {
      id: "q1",
      prompt: "Which fraction equals 0.5?",
      options: ["1/4", "1/2", "3/4"],
      correctIndex: 1,
      feedback: "1 divided by 2 equals 0.5.",
    },
    {
      id: "q2",
      prompt: "Which planet is known as the Red Planet?",
      options: ["Mars", "Venus"],
      correctIndex: 0,
      feedback: "Iron oxide gives Mars its reddish color.",
    },
  ],
});

describe("Multiple Choice Challenge template", () => {
  it("strips correctIndex and feedback from student payload", () => {
    const payload = buildMultipleChoiceStudentPayload(SAMPLE_CONFIG);
    expect(payload.questions[0]).toEqual({
      id: "q1",
      prompt: "Which fraction equals 0.5?",
      options: ["1/4", "1/2", "3/4"],
    });
    expect("correctIndex" in payload.questions[0]!).toBe(false);
    expect("feedback" in payload.questions[0]!).toBe(false);
  });

  it("evaluates submissions accurately and rejects out-of-range or incomplete answers", () => {
    const passRes = evaluateMultipleChoiceSubmission(
      SAMPLE_CONFIG,
      {
        template: "multiple_choice",
        answers: { q1: 1, q2: 0 },
      },
      70
    );
    expect(passRes.scorePercent).toBe(100);
    expect(passRes.passed).toBe(true);
    expect(passRes.itemFeedback[0]?.feedback).toContain("0.5");

    const failRes = evaluateMultipleChoiceSubmission(
      SAMPLE_CONFIG,
      {
        template: "multiple_choice",
        answers: { q1: 0, q2: 1 },
      },
      70
    );
    expect(failRes.scorePercent).toBe(0);
    expect(failRes.passed).toBe(false);

    expect(() =>
      evaluateMultipleChoiceSubmission(SAMPLE_CONFIG, {
        template: "multiple_choice",
        answers: { q1: 1 },
      })
    ).toThrow("Answer every question");

    expect(() =>
      evaluateMultipleChoiceSubmission(SAMPLE_CONFIG, {
        template: "multiple_choice",
        answers: { q1: 99, q2: 0 },
      })
    ).toThrow("out of range");
  });

  it("renders accessible options and submits selected answers", () => {
    const payload = buildMultipleChoiceStudentPayload(SAMPLE_CONFIG);
    const onSubmit = vi.fn();

    render(
      <MultipleChoiceGame
        payload={payload}
        isSubmitting={false}
        result={null}
        onSubmit={onSubmit}
        onRetry={vi.fn()}
      />
    );

    fireEvent.click(screen.getByLabelText("1/2"));
    fireEvent.click(screen.getByLabelText("Mars"));
    fireEvent.click(screen.getByRole("button", { name: "Submit Answers" }));

    expect(onSubmit).toHaveBeenCalledWith({
      template: "multiple_choice",
      answers: { q1: 1, q2: 0 },
    });
  });
});

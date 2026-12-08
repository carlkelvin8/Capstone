"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import type { MiniGameEvaluationResult } from "./evaluator";
import type {
  MultipleChoiceStudentPayload,
  MultipleChoiceSubmission,
} from "./schema";

interface MultipleChoiceGameProps {
  payload: MultipleChoiceStudentPayload;
  isSubmitting: boolean;
  result: MiniGameEvaluationResult | null;
  onSubmit: (submission: MultipleChoiceSubmission) => void;
  onRetry: () => void;
}

export function MultipleChoiceGame({
  payload,
  isSubmitting,
  result,
  onSubmit,
  onRetry,
}: MultipleChoiceGameProps) {
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const allAnswered = payload.questions.every(
    (q) => answers[q.id] !== undefined
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allAnswered) return;
    onSubmit({ template: "multiple_choice", answers });
  }

  function handleRetry() {
    setAnswers({});
    onRetry();
  }

  const feedbackById = new Map(
    (result?.itemFeedback ?? []).map((f) => [f.itemId, f])
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-sm">
      <div className="space-y-3">
        {payload.questions.map((question, qIdx) => {
          const fb = feedbackById.get(question.id);
          return (
            <fieldset
              key={question.id}
              className="space-y-2 rounded-lg border p-3.5"
              disabled={Boolean(result) || isSubmitting}
            >
              <legend className="font-medium">
                {qIdx + 1}. {question.prompt}
              </legend>
              <div className="space-y-1.5">
                {question.options.map((opt, optIdx) => (
                  <label
                    key={optIdx}
                    className={`flex items-center gap-2.5 rounded px-2 py-1 text-sm cursor-pointer transition-all duration-150 ${
                      answers[question.id] === optIdx
                        ? "bg-primary/10 ring-1 ring-primary/40 translate-x-0.5"
                        : "hover:bg-muted/40 hover:translate-x-0.5"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`mc-${question.id}`}
                      checked={answers[question.id] === optIdx}
                      onChange={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [question.id]: optIdx,
                        }))
                      }
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
              {fb ? (
                <div
                  className={`rounded px-2.5 py-2 text-sm leading-relaxed transition-all ${
                    fb.correct
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ql-mini-pop"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300 ql-mini-shake"
                  }`}
                >
                  <span className="font-semibold">
                    {fb.correct ? "Correct." : "Incorrect."}
                  </span>{" "}
                  {fb.feedback ? (
                    <span className="text-muted-foreground">{fb.feedback}</span>
                  ) : null}
                </div>
              ) : null}
            </fieldset>
          );
        })}
      </div>

      <p role="status">{result ? `${result.correctItems} of ${result.totalItems} correct.` : ""}</p>
      <div className="flex justify-end">
        {result ? (
          !result.passed ? (
            <Button type="button" size="sm" onClick={handleRetry}>
              Retry Challenge
            </Button>
          ) : null
        ) : (
          <Button
            type="submit"
            size="sm"
            disabled={!allAnswered || isSubmitting}
          >
            {isSubmitting ? "Checking..." : "Submit Answers"}
          </Button>
        )}
      </div>
    </form>
  );
}

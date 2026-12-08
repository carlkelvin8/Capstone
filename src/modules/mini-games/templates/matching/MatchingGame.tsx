"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import type { MiniGameEvaluationResult } from "../multiple-choice/evaluator";
import type { MatchingStudentPayload, MatchingSubmission } from "./schema";

interface MatchingGameProps {
  payload: MatchingStudentPayload;
  isSubmitting: boolean;
  result: MiniGameEvaluationResult | null;
  onSubmit: (submission: MatchingSubmission) => void;
  onRetry: () => void;
}

export function MatchingGame({
  payload,
  isSubmitting,
  result,
  onSubmit,
  onRetry,
}: MatchingGameProps) {
  const [matches, setMatches] = useState<Record<string, string>>({});

  const allMatched = payload.leftItems.every((item) => Boolean(matches[item.id]));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allMatched) return;
    onSubmit({ template: "matching", matches });
  }

  function handleRetry() {
    setMatches({});
    onRetry();
  }

  const feedbackById = new Map(
    (result?.itemFeedback ?? []).map((f) => [f.itemId, f])
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-sm">
      <p role="status">
        {result ? `${result.correctItems} of ${result.totalItems} pairs matched.`
          : `${payload.leftItems.filter((item) => matches[item.id]).length} of ${payload.leftItems.length} pairs selected.`}
      </p>
      <div className="space-y-2.5">
        {payload.leftItems.map((item) => {
          const fb = feedbackById.get(item.id);
          return (
            <div key={item.id} className="space-y-1.5 rounded-lg border p-3">
              <div className="grid gap-3 sm:grid-cols-2 sm:items-center">
                <div className="flex items-center gap-3">
                  {item.imageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={item.imageUrl}
                      alt={item.label}
                      className="h-10 w-10 rounded border object-cover"
                    />
                  ) : null}
                  <span className="font-medium">{item.label}</span>
                </div>

                <select
                  aria-label={`Select match for ${item.label}`}
                  value={matches[item.id] ?? ""}
                  disabled={Boolean(result) || isSubmitting}
                  onChange={(e) =>
                    setMatches((prev) => ({
                      ...prev,
                      [item.id]: e.target.value,
                    }))
                  }
                  className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <option value="">Choose matching item...</option>
                  {payload.rightOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {fb ? (
                <p
                  className={`rounded px-2.5 py-1 text-xs transition-all ${
                    fb.correct
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ql-mini-pop"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300 ql-mini-shake"
                  }`}
                >
                  <strong>{fb.correct ? "Matched." : "Not matched."}</strong>{" "}
                  {fb.feedback ? (
                    <span className="text-muted-foreground">{fb.feedback}</span>
                  ) : null}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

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
            disabled={!allMatched || isSubmitting}
          >
            {isSubmitting ? "Checking..." : "Submit Matches"}
          </Button>
        )}
      </div>
    </form>
  );
}

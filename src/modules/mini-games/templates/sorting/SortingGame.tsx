"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/shared/ui/button";
import type { MiniGameEvaluationResult } from "../multiple-choice/evaluator";
import type { SortingStudentPayload, SortingSubmission } from "./schema";

interface SortingGameProps {
  payload: SortingStudentPayload;
  isSubmitting: boolean;
  result: MiniGameEvaluationResult | null;
  onSubmit: (submission: SortingSubmission) => void;
  onRetry: () => void;
}

export function SortingGame({
  payload,
  isSubmitting,
  result,
  onSubmit,
  onRetry,
}: SortingGameProps) {
  const [moveAnnouncement, setMoveAnnouncement] = useState("");
  const [orderedItems, setOrderedItems] = useState(payload.items);
  const [assignments, setAssignments] = useState<Record<string, string>>({});

  const feedbackById = new Map(
    (result?.itemFeedback ?? []).map((f) => [f.itemId, f])
  );

  function moveItem(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= orderedItems.length) return;
    const copy = [...orderedItems];
    const temp = copy[index]!;
    copy[index] = copy[targetIdx]!;
    copy[targetIdx] = temp;
    setOrderedItems(copy);
    setMoveAnnouncement(`${temp.label} moved to step ${targetIdx + 1} of ${copy.length}.`);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (payload.mode === "sequence") {
      onSubmit({
        template: "sorting",
        mode: "sequence",
        orderedIds: orderedItems.map((i) => i.id),
      });
      return;
    }

    const allAssigned = payload.items.every((i) => Boolean(assignments[i.id]));
    if (!allAssigned) return;
    onSubmit({
      template: "sorting",
      mode: "category",
      assignments,
    });
  }

  function handleRetry() {
    setMoveAnnouncement("");
    setOrderedItems(payload.items);
    setAssignments({});
    onRetry();
  }

  const canSubmit =
    payload.mode === "sequence" ||
    payload.items.every((i) => Boolean(assignments[i.id]));

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-sm">
      {payload.mode === "sequence" ? (
        <ol className="space-y-2" aria-label="Sequence order list">
          {orderedItems.map((item, idx) => {
            const fb = feedbackById.get(item.id);
            return (
              <li key={item.id} className="space-y-1.5 rounded-lg border p-3 transition-all duration-200 hover:border-primary/40">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">
                    Step {idx + 1}: {item.label}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-11 shrink-0 aria-disabled:opacity-50"
                      aria-disabled={idx === 0}
                      disabled={Boolean(result) || isSubmitting}
                      aria-label={`Move ${item.label} up`}
                      onClick={() => moveItem(idx, -1)}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-11 shrink-0 aria-disabled:opacity-50"
                      aria-disabled={idx === orderedItems.length - 1}
                      disabled={Boolean(result) || isSubmitting}
                      aria-label={`Move ${item.label} down`}
                      onClick={() => moveItem(idx, 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                {fb ? (
                  <p
                    className={`rounded px-2.5 py-1 text-xs transition-all ${
                      fb.correct
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ql-mini-pop"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-300 ql-mini-shake"
                    }`}
                  >
                    <strong>
                      {fb.correct ? "In order." : "Out of order."}
                    </strong>{" "}
                    {fb.feedback ? (
                      <span className="text-muted-foreground">
                        {fb.feedback}
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="space-y-2.5">
          {payload.items.map((item) => {
            const fb = feedbackById.get(item.id);
            return (
              <div key={item.id} className="space-y-1.5 rounded-lg border p-3">
                <div className="grid gap-3 sm:grid-cols-2 sm:items-center">
                  <span className="font-medium">{item.label}</span>
                  <select
                    aria-label={`Select category for ${item.label}`}
                    value={assignments[item.id] ?? ""}
                    disabled={Boolean(result) || isSubmitting}
                    onChange={(e) =>
                      setAssignments((prev) => ({
                        ...prev,
                        [item.id]: e.target.value,
                      }))
                    }
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    <option value="">Choose category...</option>
                    {payload.categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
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
                    <strong>
                      {fb.correct ? "Correct category." : "Wrong category."}
                    </strong>{" "}
                    {fb.feedback ? (
                      <span className="text-muted-foreground">
                        {fb.feedback}
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <p role="status" className="sr-only">{moveAnnouncement}</p>
      <p role="status">{result ? `${result.correctItems} of ${result.totalItems} items in the right place.` : ""}</p>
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
            disabled={!canSubmit || isSubmitting}
          >
            {isSubmitting ? "Checking..." : "Submit Arrangement"}
          </Button>
        )}
      </div>
    </form>
  );
}

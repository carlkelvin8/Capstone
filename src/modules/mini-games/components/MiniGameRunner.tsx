"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ErrorState } from "@/shared/ui/error-state";
import type { QuestCompletionOutcome } from "@/modules/quest-engine/types";
import { submitMiniGameAttemptAction } from "../actions";
import type {
  AnyMiniGameSubmission,
  AnyStudentMiniGamePayload,
} from "../registry";
import { MatchingGame } from "../templates/matching/MatchingGame";
import type { MiniGameEvaluationResult } from "../templates/multiple-choice/evaluator";
import { MultipleChoiceGame } from "../templates/multiple-choice/MultipleChoiceGame";
import { SortingGame } from "../templates/sorting/SortingGame";

interface MiniGameRunnerProps {
  miniGameId: string;
  title: string;
  instructions: string | null;
  passingScore: number;
  payload: AnyStudentMiniGamePayload;
  questId?: string | null;
  worldId?: string | null;
  onPassed?: (params: {
    evaluation: MiniGameEvaluationResult;
    xpAwarded: number;
    questCompletion: QuestCompletionOutcome | null;
  }) => void;
  continueLabel?: string;
  onContinueAfterPass?: () => void;
}

export function MiniGameRunner({
  miniGameId,
  title,
  instructions,
  passingScore,
  payload,
  questId,
  worldId,
  onPassed,
  continueLabel = "Continue",
  onContinueAfterPass,
}: MiniGameRunnerProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<MiniGameEvaluationResult | null>(null);

  function handleSubmit(submission: AnyMiniGameSubmission) {
    setErrorMessage(null);
    startTransition(async () => {
      const res = await submitMiniGameAttemptAction({
        miniGameId,
        submission,
        questId,
        worldId,
      });

      if (!res.ok || !res.data) {
        setErrorMessage(
          res.error?.message ?? "Unable to verify challenge submission."
        );
        return;
      }

      setResult(res.data.evaluation);
      if (res.data.evaluation.passed) {
        onPassed?.({
          evaluation: res.data.evaluation,
          xpAwarded: res.data.xpAwarded,
          questCompletion: res.data.questCompletion,
        });
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{title}</h3>
        <span className="text-xs text-muted-foreground">
          Passing: {passingScore}%
        </span>
      </div>

      {instructions ? (
        <p className="text-sm text-muted-foreground">{instructions}</p>
      ) : null}

      {errorMessage ? (
        <ErrorState title="Submission error" message={errorMessage} />
      ) : null}

      {result ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-secondary/50 px-3 py-2 text-sm"
        >
          <span>
            Score: <strong>{result.scorePercent}%</strong> (
            {result.correctItems}/{result.totalItems})
          </span>
          <Badge variant={result.passed ? "default" : "destructive"}>
            {result.passed ? "Challenge Complete" : "Try Again"}
          </Badge>
        </div>
      ) : null}

      {payload.template === "multiple_choice" ? (
        <MultipleChoiceGame
          payload={payload}
          isSubmitting={isPending}
          result={result}
          onSubmit={handleSubmit}
          onRetry={() => setResult(null)}
        />
      ) : null}

      {payload.template === "matching" ? (
        <MatchingGame
          payload={payload}
          isSubmitting={isPending}
          result={result}
          onSubmit={handleSubmit}
          onRetry={() => setResult(null)}
        />
      ) : null}

      {payload.template === "sorting" ? (
        <SortingGame
          payload={payload}
          isSubmitting={isPending}
          result={result}
          onSubmit={handleSubmit}
          onRetry={() => setResult(null)}
        />
      ) : null}

      {result?.passed && onContinueAfterPass ? (
        <div className="flex justify-end">
          <Button size="sm" onClick={onContinueAfterPass}>
            {continueLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

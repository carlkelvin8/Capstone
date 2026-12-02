import { AppError } from "@/shared/errors/app-error";
import type { MiniGameEvaluationResult } from "../multiple-choice/evaluator";
import {
  matchingSubmissionSchema,
  type MatchingConfig,
  type MatchingStudentPayload,
} from "./schema";

export function buildMatchingStudentPayload(
  config: MatchingConfig
): MatchingStudentPayload {
  const rightOptions = Array.from(
    new Set(config.pairs.map((p) => p.rightLabel))
  ).sort((a, b) => a.localeCompare(b));

  return {
    template: "matching",
    leftItems: config.pairs.map((p) => ({
      id: p.id,
      label: p.leftLabel,
      imageUrl: p.leftImageUrl || null,
    })),
    rightOptions,
  };
}

export function evaluateMatchingSubmission(
  config: MatchingConfig,
  rawSubmission: unknown,
  passingScore = 70
): MiniGameEvaluationResult {
  const parsed = matchingSubmissionSchema.safeParse(rawSubmission);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Invalid matching submission format."
    );
  }

  const allowedRight = new Set(config.pairs.map((p) => p.rightLabel));

  let correctItems = 0;
  const itemFeedback = config.pairs.map((pair) => {
    const selected = parsed.data.matches[pair.id];
    if (!selected) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Match every item before submitting."
      );
    }
    if (!allowedRight.has(selected)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Submitted match is not a valid option."
      );
    }

    const correct = selected === pair.rightLabel;
    if (correct) correctItems += 1;

    return {
      itemId: pair.id,
      correct,
      feedback:
        pair.feedback ||
        (correct ? null : `Matches with: ${pair.rightLabel}`),
    };
  });

  const totalItems = config.pairs.length;
  const scorePercent = Math.round((correctItems / totalItems) * 100);

  return {
    scorePercent,
    passed: scorePercent >= passingScore,
    totalItems,
    correctItems,
    itemFeedback,
  };
}

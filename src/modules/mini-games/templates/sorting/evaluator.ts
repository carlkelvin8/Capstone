import { AppError } from "@/shared/errors/app-error";
import type { MiniGameEvaluationResult } from "../multiple-choice/evaluator";
import {
  sortingSubmissionSchema,
  type SortingConfig,
  type SortingStudentPayload,
} from "./schema";

export function buildSortingStudentPayload(
  config: SortingConfig
): SortingStudentPayload {
  // Alphabetical presentation prevents initial order from leaking sequence answers
  const items = [...config.items]
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((item) => ({
      id: item.id,
      label: item.label,
    }));

  const categories =
    config.mode === "category"
      ? Array.from(new Set(config.items.map((i) => i.target))).sort((a, b) =>
          a.localeCompare(b)
        )
      : [];

  return {
    template: "sorting",
    mode: config.mode,
    items,
    categories,
  };
}

export function evaluateSortingSubmission(
  config: SortingConfig,
  rawSubmission: unknown,
  passingScore = 70
): MiniGameEvaluationResult {
  const parsed = sortingSubmissionSchema.safeParse(rawSubmission);
  if (!parsed.success || parsed.data.mode !== config.mode) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Invalid sorting submission format."
    );
  }

  const totalItems = config.items.length;

  if (parsed.data.mode === "sequence") {
    const seqData = parsed.data;
    const expectedIdsSet = new Set(config.items.map((i) => i.id));
    const uniqueSubmitted = new Set(seqData.orderedIds);
    if (
      seqData.orderedIds.length !== totalItems ||
      uniqueSubmitted.size !== totalItems ||
      seqData.orderedIds.some((id) => !expectedIdsSet.has(id))
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Submitted sequence must include every challenge item exactly once."
      );
    }

    const expectedOrder = [...config.items].sort(
      (a, b) => Number(a.target) - Number(b.target)
    );

    let correctItems = 0;
    const itemFeedback = expectedOrder.map((expectedItem, index) => {
      const submittedIdAtPos = seqData.orderedIds[index];
      const correct = submittedIdAtPos === expectedItem.id;
      if (correct) correctItems += 1;

      return {
        itemId: expectedItem.id,
        correct,
        feedback:
          [correct ? null : `Correct position: Step ${index + 1}.`, expectedItem.feedback]
          .filter(Boolean).join(" ") || null,
      };
    });

    const scorePercent = Math.round((correctItems / totalItems) * 100);
    return {
      scorePercent,
      passed: scorePercent >= passingScore,
      totalItems,
      correctItems,
      itemFeedback,
    };
  }

  // Category mode
  const submissionData = parsed.data;
  const allowedCategories = new Set(config.items.map((i) => i.target));
  let correctItems = 0;

  const itemFeedback = config.items.map((item) => {
    const chosen = submissionData.assignments[item.id];
    if (!chosen) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Assign a category to every item before submitting."
      );
    }
    if (!allowedCategories.has(chosen)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Submitted category is not valid."
      );
    }

    const correct = chosen === item.target;
    if (correct) correctItems += 1;

    return {
      itemId: item.id,
      correct,
      feedback:
        item.feedback || (correct ? null : `Belongs in: ${item.target}`),
    };
  });

  const scorePercent = Math.round((correctItems / totalItems) * 100);
  return {
    scorePercent,
    passed: scorePercent >= passingScore,
    totalItems,
    correctItems,
    itemFeedback,
  };
}

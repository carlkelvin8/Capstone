import { AppError } from "@/shared/errors/app-error";
import {
  multipleChoiceSubmissionSchema,
  type MultipleChoiceConfig,
  type MultipleChoiceStudentPayload,
} from "./schema";

export interface MiniGameEvaluationItemFeedback {
  itemId: string;
  correct: boolean;
  feedback: string | null;
}

export interface MiniGameEvaluationResult {
  scorePercent: number;
  passed: boolean;
  totalItems: number;
  correctItems: number;
  itemFeedback: MiniGameEvaluationItemFeedback[];
}

export function buildMultipleChoiceStudentPayload(
  config: MultipleChoiceConfig
): MultipleChoiceStudentPayload {
  return {
    template: "multiple_choice",
    questions: config.questions.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      options: [...q.options],
    })),
  };
}

export function evaluateMultipleChoiceSubmission(
  config: MultipleChoiceConfig,
  rawSubmission: unknown,
  passingScore = 70
): MiniGameEvaluationResult {
  const parsed = multipleChoiceSubmissionSchema.safeParse(rawSubmission);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Invalid multiple-choice submission format."
    );
  }

  const submittedIds = Object.keys(parsed.data.answers);
  if (submittedIds.length < config.questions.length) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Answer every question before submitting."
    );
  }

  let correctItems = 0;
  const itemFeedback: MiniGameEvaluationItemFeedback[] = config.questions.map(
    (question) => {
      const selected = parsed.data.answers[question.id];
      if (
        selected === undefined ||
        selected < 0 ||
        selected >= question.options.length
      ) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Submitted option index is out of range."
        );
      }

      const correct = selected === question.correctIndex;
      if (correct) correctItems += 1;

      return {
        itemId: question.id,
        correct,
        feedback: correct
          ? question.feedback || null
          : [`Correct answer: ${question.options[question.correctIndex]}.`, question.feedback]
              .filter(Boolean)
              .join(" "),
      };
    }
  );

  const totalItems = config.questions.length;
  const scorePercent = Math.round((correctItems / totalItems) * 100);

  return {
    scorePercent,
    passed: scorePercent >= passingScore,
    totalItems,
    correctItems,
    itemFeedback,
  };
}

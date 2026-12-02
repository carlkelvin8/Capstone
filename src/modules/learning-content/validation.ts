import { AppError } from "@/shared/errors/app-error";

export function validateUnitBeforePublish(unit: {
  title: string;
  subject_id: string | null;
  grade_level_id: string | null;
  objectives: string[];
}): void {
  if (!unit.title || !unit.subject_id || !unit.grade_level_id) {
    throw new AppError(
      "VALIDATION_ERROR",
      "A learning unit must be linked to a grade level and subject before publishing."
    );
  }
  if (!unit.objectives || unit.objectives.length === 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Add at least one learning objective before publishing this unit."
    );
  }
}

export function validateLessonBeforePublish(lesson: {
  module_id: string | null;
  instructions: string | null;
  body_markdown: string;
}): void {
  if (!lesson.module_id) {
    throw new AppError(
      "VALIDATION_ERROR",
      "A lesson must belong to a learning unit before publishing."
    );
  }
  if (!lesson.instructions || lesson.instructions.trim().length < 5) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Provide clear student instructions before publishing this lesson."
    );
  }
  if (!lesson.body_markdown || lesson.body_markdown.trim().length < 10) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Provide lesson content before publishing."
    );
  }
}

export function validateQuestBeforePublish(quest: {
  learning_module_id: string | null;
  game_map_id: string | null;
  npc_dialogue: string | null;
  required_lesson_ids: string[];
  mini_game_id: string | null;
  assessment_id: string | null;
}): void {
  if (!quest.learning_module_id || !quest.game_map_id) {
    throw new AppError(
      "VALIDATION_ERROR",
      "A quest must be linked to a learning unit and a game world before publishing."
    );
  }
  if (!quest.npc_dialogue || quest.npc_dialogue.trim().length < 5) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Add NPC dialogue before publishing this quest."
    );
  }
  const hasActivity =
    (quest.required_lesson_ids?.length ?? 0) > 0 ||
    Boolean(quest.mini_game_id) ||
    Boolean(quest.assessment_id);
  if (!hasActivity) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Link at least one lesson, mini-game, or assessment before publishing this quest."
    );
  }
}

export function validateMiniGameBeforePublish(miniGame: {
  items?: Array<{ prompt: string; answer: string }>;
  questions?: Array<{ prompt: string; options: string[] }>;
  pairs?: Array<{ leftLabel: string; rightLabel: string }>;
}): void {
  const itemCount = miniGame.items?.length ?? 0;
  const pairCount = miniGame.pairs?.length ?? 0;
  const questionCount = miniGame.questions?.length ?? 0;

  if (questionCount >= 1 || pairCount >= 2 || itemCount >= 2) {
    return;
  }

  throw new AppError(
    "VALIDATION_ERROR",
    "Configure at least 2 matching/sorting items (or at least 1 multiple-choice question) before publishing this mini-game."
  );
}

export function validateAssessmentBeforePublish(assessment: {
  questions: Array<{ choices: string[]; correctIndex: number }>;
}): void {
  if (!assessment.questions || assessment.questions.length === 0) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Add at least 1 question before publishing this assessment."
    );
  }
  for (const q of assessment.questions) {
    if (
      q.choices.length < 2 ||
      q.correctIndex < 0 ||
      q.correctIndex >= q.choices.length
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Every assessment question must have at least 2 choices and a valid correct answer."
      );
    }
  }
}

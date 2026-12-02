import { AppError } from "@/shared/errors/app-error";
import type {
  BossBattleState,
  QuestionAnswerOutcome,
  SnapshotAssessmentQuestion,
} from "./types";

/**
 * Pure academic score helper preserved for unit compatibility and aggregate grading.
 */
export function calculateAssessmentScore(
  correctAnswers: number[],
  submittedAnswers: number[],
  passingScore: number
): { scorePercent: number; passed: boolean } {
  if (correctAnswers.length === 0) {
    return { scorePercent: 0, passed: false };
  }
  const correctCount = correctAnswers.reduce((acc, expected, index) => {
    return acc + (submittedAnswers[index] === expected ? 1 : 0);
  }, 0);
  const scorePercent = Math.round((correctCount / correctAnswers.length) * 100);
  return {
    scorePercent,
    passed: scorePercent >= passingScore,
  };
}

/**
 * Computes strictly visual boss-fight HP changes for a single answered question.
 * Visual HP never overrides academic passing thresholds.
 */
export function computeBossBattleStep(params: {
  bossHp: number;
  bossMaxHp: number;
  studentHp: number;
  studentMaxHp: number;
  totalQuestions: number;
  isCorrect: boolean;
}): {
  damageToBoss: number;
  damageToStudent: number;
  nextBossHp: number;
  nextStudentHp: number;
} {
  const safeCount = Math.max(1, params.totalQuestions);
  if (params.isCorrect) {
    const damageToBoss = Math.max(1, Math.ceil(params.bossMaxHp / safeCount));
    return {
      damageToBoss,
      damageToStudent: 0,
      nextBossHp: Math.max(0, params.bossHp - damageToBoss),
      nextStudentHp: params.studentHp,
    };
  }

  const damageToStudent = Math.max(
    1,
    Math.ceil(params.studentMaxHp / Math.max(2, safeCount))
  );
  return {
    damageToBoss: 0,
    damageToStudent,
    nextBossHp: params.bossHp,
    nextStudentHp: Math.max(0, params.studentHp - damageToStudent),
  };
}

/**
 * Evaluates a single question submission on the server without revealing keys prior to submission.
 */
export function evaluateSingleQuestionResponse(params: {
  question: SnapshotAssessmentQuestion;
  selectedIndex: number;
  showExplanations: boolean;
  bossBattle: BossBattleState;
  totalQuestions: number;
}): {
  outcome: QuestionAnswerOutcome;
  nextBossBattle: BossBattleState;
} {
  const { question, selectedIndex, showExplanations, bossBattle, totalQuestions } =
    params;

  if (
    !Number.isInteger(selectedIndex) ||
    selectedIndex < 0 ||
    selectedIndex >= question.options.length
  ) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Selected option index is out of bounds for this question."
    );
  }

  const isCorrect = selectedIndex === question.correctIndex;
  const maxPoints = Math.max(1, question.points);
  const pointsEarned = isCorrect ? maxPoints : 0;

  const battleDelta = computeBossBattleStep({
    bossHp: bossBattle.bossHp,
    bossMaxHp: bossBattle.bossMaxHp,
    studentHp: bossBattle.studentHp,
    studentMaxHp: bossBattle.studentMaxHp,
    totalQuestions,
    isCorrect,
  });

  return {
    outcome: {
      questionId: question.id,
      prompt: question.prompt,
      questionType: question.questionType,
      selectedIndex,
      selectedText: question.options[selectedIndex] ?? "",
      correct: isCorrect,
      pointsEarned,
      maxPoints,
      damageToBoss: battleDelta.damageToBoss,
      damageToStudent: battleDelta.damageToStudent,
      explanation: showExplanations ? question.explanation ?? null : null,
    },
    nextBossBattle: {
      ...bossBattle,
      bossHp: battleDelta.nextBossHp,
      studentHp: battleDelta.nextStudentHp,
    },
  };
}

/**
 * Authoritative academic grading across all frozen snapshot questions.
 * Passing status is strictly determined by academic percentage vs passingScore.
 */
export function computeFinalAssessmentGrade(
  questions: SnapshotAssessmentQuestion[],
  answersMap: Record<string, number>,
  passingScore: number
): {
  pointsEarned: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
} {
  if (questions.length === 0) {
    return {
      pointsEarned: 0,
      totalPoints: 0,
      scorePercent: 0,
      passed: false,
    };
  }

  let pointsEarned = 0;
  let totalPoints = 0;

  for (const question of questions) {
    const pts = Math.max(1, question.points);
    totalPoints += pts;
    const submitted = answersMap[question.id];
    if (typeof submitted === "number" && submitted === question.correctIndex) {
      pointsEarned += pts;
    }
  }

  const scorePercent =
    totalPoints > 0 ? Math.round((pointsEarned / totalPoints) * 100) : 0;

  return {
    pointsEarned,
    totalPoints,
    scorePercent,
    passed: scorePercent >= passingScore,
  };
}

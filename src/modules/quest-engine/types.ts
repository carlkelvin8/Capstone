import type { AnyStudentMiniGamePayload } from "@/modules/mini-games/registry";

export type QuestRuntimeState =
  | "locked"
  | "available"
  | "in_progress"
  | "completed";

export interface QuestLessonStep {
  id: string;
  title: string;
  instructions: string | null;
  bodyMarkdown: string;
  estimatedMinutes: number;
  completed: boolean;
}

export interface QuestMiniGameStep {
  id: string;
  title: string;
  gameType: string;
  instructions: string | null;
  passingScore: number;
  payload: AnyStudentMiniGamePayload;
  completed: boolean;
}

export interface QuestAssessmentStep {
  id: string;
  title: string;
  instructions: string | null;
  passingScore: number;
  maxAttempts: number;
  attemptsUsed: number;
  lastScorePercent: number | null;
  passed: boolean;
  questions: Array<{
    id: string;
    prompt: string;
    choices: string[];
    points: number;
  }>;
}

export interface QuestTrackerStepItem {
  key: string;
  label: string;
  done: boolean;
}

export interface StudentQuestRuntime {
  id: string;
  title: string;
  description: string;
  gameMapId: string | null;
  learningModuleId: string | null;
  npcIdentifier: string;
  npcName: string;
  npcDialogue: string;
  npcCompletionDialogue: string;
  instructions: string | null;
  learningObjectives: string[];
  prerequisiteQuestId: string | null;
  prerequisiteQuestTitle: string | null;
  xpReward: number;
  badgeId: string | null;
  state: QuestRuntimeState;
  mentorInteracted: boolean;
  lessons: QuestLessonStep[];
  miniGame: QuestMiniGameStep | null;
  assessment: QuestAssessmentStep | null;
  trackerSteps: QuestTrackerStepItem[];
  completionConditionsMet: boolean;
}

export interface QuestCompletionOutcome {
  completed: boolean;
  alreadyCompleted: boolean;
  xpAwarded: number;
  totalXp: number;
  level: number;
  awardedBadgeIds: string[];
  unlockedQuestIds: string[];
}

export interface AssessmentAttemptFeedbackItem {
  questionId: string;
  correct: boolean;
  explanation: string | null;
}

export interface QuestAssessmentAttemptResult {
  scorePercent: number;
  passed: boolean;
  passingScore: number;
  attemptsUsed: number;
  maxAttempts: number;
  canRetry: boolean;
  feedback: AssessmentAttemptFeedbackItem[];
  questCompletion: QuestCompletionOutcome | null;
}

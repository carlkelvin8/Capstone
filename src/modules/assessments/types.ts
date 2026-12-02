import type { AssessmentType } from "@/shared/supabase/types";

export type AssessmentQuestionType = "multiple_choice" | "true_false";
export type AssessmentSessionStatus = "in_progress" | "completed" | "abandoned";

export interface SnapshotAssessmentQuestion {
  id: string;
  prompt: string;
  questionType: AssessmentQuestionType;
  options: string[];
  correctIndex: number;
  points: number;
  orderIndex: number;
  explanation: string | null;
}

export interface SanitizedSessionQuestion {
  id: string;
  prompt: string;
  questionType: AssessmentQuestionType;
  options: string[];
  points: number;
  orderIndex: number;
}

export interface QuestionAnswerOutcome {
  questionId: string;
  prompt: string;
  questionType: AssessmentQuestionType;
  selectedIndex: number;
  selectedText: string;
  correct: boolean;
  pointsEarned: number;
  maxPoints: number;
  damageToBoss: number;
  damageToStudent: number;
  explanation: string | null;
}

export interface BossBattleState {
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  studentHp: number;
  studentMaxHp: number;
  characterSlug?: string;
  characterName?: string;
  bossSlug?: string;
  bossEffectType?: string;
}

export interface StudentAssessmentSessionView {
  sessionId: string;
  assessmentId: string;
  assessmentTitle: string;
  assessmentType: AssessmentType;
  instructions: string | null;
  questId: string | null;
  assessmentVersion: number;
  attemptNumber: number;
  maxAttempts: number;
  passingScore: number;
  showExplanations: boolean;
  status: AssessmentSessionStatus;
  currentQuestionIndex: number;
  totalQuestions: number;
  questions: SanitizedSessionQuestion[];
  answeredOutcomes: QuestionAnswerOutcome[];
  bossBattle: BossBattleState;
  resumed: boolean;
}

export interface AnswerSubmissionResponse {
  sessionId: string;
  outcome: QuestionAnswerOutcome;
  bossBattle: BossBattleState;
  currentQuestionIndex: number;
  isSessionComplete: boolean;
  submissionId: string | null;
  finalSummary: AssessmentSubmissionSummary | null;
}

export interface AssessmentSubmissionSummary {
  submissionId: string;
  assessmentId: string;
  assessmentTitle: string;
  assessmentVersion: number;
  attemptNumber: number;
  maxAttempts: number;
  passingScore: number;
  pointsEarned: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  canRetry: boolean;
  xpAwarded: number;
  showExplanations: boolean;
  bossBattle: BossBattleState;
  outcomes: QuestionAnswerOutcome[];
  submittedAt: string;
}

export interface PublishedAssessmentListItem {
  id: string;
  title: string;
  assessmentType: AssessmentType;
  passingScore: number;
  maxAttempts: number;
  xpReward: number;
  bossName: string;
  attemptsUsed: number;
  bestScorePercent: number | null;
  passed: boolean;
  hasInProgressSession: boolean;
}

export interface TeacherStudentAssessmentAttemptRow {
  submissionId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  attemptNumber: number;
  assessmentVersion: number;
  scorePercent: number;
  pointsEarned: number;
  totalPoints: number;
  passed: boolean;
  submittedAt: string;
}

export interface TeacherAssessmentPerformanceSummary {
  assessmentId: string;
  totalAttempts: number;
  uniqueStudents: number;
  passCount: number;
  averageScorePercent: number | null;
  attempts: TeacherStudentAssessmentAttemptRow[];
}

import type { AssessmentType, QuestProgressStatus } from "@/shared/supabase/types";
import type { DailyPerformanceTrendPoint } from "./calculations";

export interface TeacherFilterOptions {
  gradeLevels: Array<{ id: string; name: string }>;
  subjects: Array<{ id: string; name: string }>;
  classrooms: Array<{
    id: string;
    name: string;
    gradeLevelId: string;
    subjectId: string;
  }>;
}

export interface ClassroomCompletionSummaryRow {
  classroomId: string;
  classroomName: string;
  gradeLevelName: string;
  subjectName: string;
  enrolledStudentsCount: number;
  targetQuestsCount: number;
  completedPairsCount: number;
  incompleteActivitiesCount: number;
  completionRatePercent: number;
  averageScorePercent: number | null;
}

export interface TeacherStudentProgressSummaryRow {
  studentId: string;
  studentName: string;
  studentEmail: string;
  classroomIds: string[];
  classroomNames: string[];
  completedQuests: number;
  totalAssignedQuests: number;
  incompleteQuests: number;
  completionPercent: number;
  verifiedXp: number;
  level: number;
  attemptsCount: number;
  averageScorePercent: number | null;
}

export interface TeacherProgressOverviewData {
  filters: TeacherFilterOptions;
  totalClasses: number;
  totalStudents: number;
  overallCompletionRatePercent: number;
  overallAverageScorePercent: number | null;
  classroomSummaries: ClassroomCompletionSummaryRow[];
  studentRows: TeacherStudentProgressSummaryRow[];
  totalStudentsMatched: number;
  page: number;
  pageSize: number;
  trend: DailyPerformanceTrendPoint[];
}

export interface IncompleteActivityItem {
  studentId: string;
  studentName: string;
  questId: string;
  questTitle: string;
  status: QuestProgressStatus;
}

export interface TeacherClassroomAnalyticsData {
  classroom: {
    id: string;
    name: string;
    gradeLevelName: string;
    subjectId: string;
    subjectName: string;
  };
  completionRatePercent: number;
  averageScorePercent: number | null;
  passRatePercent: number | null;
  targetQuests: Array<{ id: string; title: string; xpReward: number }>;
  studentRows: TeacherStudentProgressSummaryRow[];
  totalStudents: number;
  page: number;
  pageSize: number;
  incompleteActivities: IncompleteActivityItem[];
  totalIncompleteActivities: number;
  activityPage: number;
  activityPageSize: number;
  trend: DailyPerformanceTrendPoint[];
}

export interface StudentSubjectAnalyticsSummary {
  subjectId: string;
  subjectName: string;
  completedQuests: number;
  totalQuests: number;
  completionPercent: number;
  inProgressQuests: number;
}

export interface StudentQuestActivityDetail {
  questId: string;
  questTitle: string;
  subjectId: string | null;
  subjectName: string;
  worldTitle: string | null;
  status: QuestProgressStatus;
  xpEarned: number;
  requiredLessonsCount: number;
  completedLessonsCount: number;
  miniGameTitle: string | null;
  miniGameCompleted: boolean;
  assessmentTitle: string | null;
  assessmentPassed: boolean;
  updatedAt: string | null;
}

export interface StudentAssessmentRecordRow {
  submissionId: string;
  assessmentId: string;
  assessmentTitle: string;
  assessmentType: AssessmentType;
  attemptNumber: number;
  assessmentVersion: number;
  scorePercent: number;
  pointsEarned: number;
  totalPoints: number;
  passed: boolean;
  submittedAt: string;
}

export interface TeacherStudentAnalyticsDetail {
  student: {
    id: string;
    fullName: string;
    email: string;
  };
  sharedClassrooms: Array<{ id: string; name: string; subjectName: string }>;
  totalXp: number;
  level: number;
  levelTitle: string;
  completedQuestsCount: number;
  totalAssignedQuestsCount: number;
  overallCompletionPercent: number;
  assessmentStats: {
    attemptsCount: number;
    passCount: number;
    averageScorePercent: number | null;
    bestScorePercent: number | null;
    passRatePercent: number | null;
  };
  subjectSummaries: StudentSubjectAnalyticsSummary[];
  questActivities: StudentQuestActivityDetail[];
  assessmentAttempts: StudentAssessmentRecordRow[];
  questPage: number;
  attemptPage: number;
  detailPageSize: number;
}

export interface TeacherAssessmentAnalysisItem {
  assessmentId: string;
  title: string;
  assessmentType: AssessmentType;
  passingScore: number;
  attemptsCount: number;
  uniqueStudents: number;
  passCount: number;
  averageScorePercent: number | null;
  passRatePercent: number | null;
}

export interface TeacherAssessmentSubmissionRow {
  submissionId: string;
  assessmentId: string;
  assessmentTitle: string;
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

export interface TeacherAssessmentAnalyticsData {
  filters: TeacherFilterOptions & {
    assessments: Array<{ id: string; title: string }>;
  };
  summary: {
    attemptsCount: number;
    passCount: number;
    averageScorePercent: number | null;
    bestScorePercent: number | null;
    passRatePercent: number | null;
  };
  assessmentBreakdowns: TeacherAssessmentAnalysisItem[];
  submissions: TeacherAssessmentSubmissionRow[];
  totalSubmissions: number;
  page: number;
  pageSize: number;
  trend: DailyPerformanceTrendPoint[];
}

export interface StudentOverallProgressAnalytics {
  totalXp: number;
  level: number;
  levelTitle: string;
  xpIntoLevel: number;
  xpForNextLevel: number;
  completedQuestsCount: number;
  totalQuestsCount: number;
  overallCompletionPercent: number;
  achievementsCount: number;
  assessmentStats: {
    attemptsCount: number;
    passCount: number;
    averageScorePercent: number | null;
    bestScorePercent: number | null;
    passRatePercent: number | null;
  };
  subjectSummaries: StudentSubjectAnalyticsSummary[];
}

export interface StudentSubjectProgressDetail {
  subject: {
    id: string;
    code: string;
    name: string;
    description: string | null;
  };
  completedQuests: number;
  totalQuests: number;
  completionPercent: number;
  activities: StudentQuestActivityDetail[];
  assessments: StudentAssessmentRecordRow[];
}

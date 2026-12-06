import { AppError } from "@/shared/errors/app-error";
import { isSqliteMode } from "@/shared/config/env";
import { readSqliteTeacherWorkspace } from "@/shared/sqlite/teacher-workspace";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { buildDailyTrend } from "@/shared/utils/activity-trend";

export interface TeacherRecentActivity {
  id: string;
  studentName: string;
  activityType: "quest" | "assessment";
  summary: string;
  occurredAt: string;
}

export interface TeacherChartPoint {
  label: string;
  value: number;
}

export interface TeacherWorkspaceSummary {
  assignedClassesCount: number;
  enrolledStudentsCount: number;
  publishedContentCount: number;
  averageAssessmentPercent: number | null;
  /** The most recent 200 learning events, newest first. */
  recentActivity: TeacherRecentActivity[];
  completedQuestsCount: number;
  assessmentSubmissionsCount: number;
  passRatePercent: number | null;
  /** Bar chart: average assessment score (%) per class. */
  scoreByClass: TeacherChartPoint[];
  /** Line chart: learning events per day for the last 14 days. */
  activityTrend: TeacherChartPoint[];
  /** Pie chart: quest progress distribution across all enrolled students. */
  questStatusBreakdown: TeacherChartPoint[];
}

const TREND_DAYS = 14;

export function emptyTeacherWorkspaceSummary(): TeacherWorkspaceSummary {
  return {
    assignedClassesCount: 0,
    enrolledStudentsCount: 0,
    publishedContentCount: 0,
    averageAssessmentPercent: null,
    recentActivity: [],
    completedQuestsCount: 0,
    assessmentSubmissionsCount: 0,
    passRatePercent: null,
    scoreByClass: [],
    activityTrend: buildDailyTrend([], new Date(), TREND_DAYS),
    questStatusBreakdown: [],
  };
}

const QUEST_STATUS_LABELS: Record<string, string> = {
  completed: "Completed",
  in_progress: "In progress",
  available: "Not started",
  not_started: "Not started",
  locked: "Locked",
};

export async function fetchTeacherWorkspaceSummary(
  teacherId: string
): Promise<TeacherWorkspaceSummary> {
  let summary: TeacherWorkspaceSummary;
  if (isSqliteMode()) {
    summary = readSqliteTeacherWorkspace(teacherId);
  } else {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("get_teacher_workspace_summary");
    if (error || !data) {
      throw new AppError("DATABASE_ERROR", "Failed to load teacher workspace summary.");
    }
    summary = data as TeacherWorkspaceSummary;
  }
  return {
    ...summary,
    questStatusBreakdown: summary.questStatusBreakdown.map(({ label, value }) => ({
      label: QUEST_STATUS_LABELS[label] ?? label,
      value,
    })),
  };
}

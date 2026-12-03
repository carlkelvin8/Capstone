import { AppError } from "@/shared/errors/app-error";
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
  /** Full activity feed (newest first); the page paginates it 10 per page. */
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
const FEED_LIMIT = 200;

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

/** Counts learning events per calendar day for the trailing window. */
export function buildActivityTrend(
  events: Array<{ occurredAt: string }>,
  now: Date,
  days: number = TREND_DAYS
): TeacherChartPoint[] {
  return buildDailyTrend(events, now, days);
}

const QUEST_STATUS_LABELS: Record<string, string> = {
  completed: "Completed",
  in_progress: "In progress",
  available: "Not started",
  locked: "Locked",
};

export async function fetchTeacherWorkspaceSummary(
  teacherId: string
): Promise<TeacherWorkspaceSummary> {
  const supabase = await createSupabaseServerClient();

  const { data: teacherClasses, error: classErr } = await supabase
    .from("classrooms")
    .select("id, name")
    .eq("teacher_id", teacherId)
    .eq("is_archived", false);

  if (classErr) {
    throw new AppError("DATABASE_ERROR", "Failed to load teacher classrooms.");
  }

  const classes = (teacherClasses ?? []) as Array<{ id: string; name: string }>;
  const classIds = classes.map((c) => c.id);

  const [publishedRes, enrollmentsRes] = await Promise.all([
    supabase
      .from("learning_modules")
      .select("id", { count: "exact", head: true })
      .eq("status", "published"),
    classIds.length > 0
      ? supabase
          .from("classroom_enrollments")
          .select("student_id, classroom_id")
          .in("classroom_id", classIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (publishedRes.error || enrollmentsRes.error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load teacher workspace summary."
    );
  }

  const enrollments = (enrollmentsRes.data ?? []) as Array<{
    student_id: string;
    classroom_id: string;
  }>;
  const studentIds = Array.from(new Set(enrollments.map((e) => e.student_id)));

  const base = emptyTeacherWorkspaceSummary();
  const summary: TeacherWorkspaceSummary = {
    ...base,
    assignedClassesCount: classIds.length,
    enrolledStudentsCount: studentIds.length,
    publishedContentCount: publishedRes.count ?? 0,
  };

  if (studentIds.length === 0) {
    return summary;
  }

  const [subsRes, questRes] = await Promise.all([
    supabase
      .from("assessment_submissions")
      .select(
        "id, student_id, score_percent, passed, submitted_at, student:profiles!assessment_submissions_student_id_fkey(full_name)"
      )
      .in("student_id", studentIds)
      .order("submitted_at", { ascending: false })
      .limit(FEED_LIMIT),
    supabase
      .from("student_quest_progress")
      .select(
        "id, student_id, status, xp_earned, completed_at, started_at, student:profiles!student_quest_progress_student_id_fkey(full_name)"
      )
      .in("student_id", studentIds)
      .order("completed_at", { ascending: false, nullsFirst: false })
      .limit(FEED_LIMIT),
  ]);

  const activity: TeacherRecentActivity[] = [];

  const submissions = subsRes.error ? [] : (subsRes.data ?? []);
  for (const row of submissions) {
    const student = row.student as unknown as { full_name?: string } | null;
    activity.push({
      id: `sub-${row.id}`,
      studentName: student?.full_name ?? "Student",
      activityType: "assessment",
      summary: `Assessment submitted (${row.score_percent}%)`,
      occurredAt: row.submitted_at,
    });
  }

  const questRows = questRes.error ? [] : (questRes.data ?? []);
  const statusCounts = new Map<string, number>();
  for (const row of questRows) {
    statusCounts.set(row.status, (statusCounts.get(row.status) ?? 0) + 1);
    const student = row.student as unknown as { full_name?: string } | null;
    const ts = row.completed_at ?? row.started_at;
    if (ts) {
      activity.push({
        id: `quest-${row.id}`,
        studentName: student?.full_name ?? "Student",
        activityType: "quest",
        summary: `Quest ${String(row.status).replace("_", " ")} (${row.xp_earned} XP)`,
        occurredAt: ts,
      });
    }
  }

  activity.sort(
    (a, b) =>
      new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );

  // Average score per class (bar chart)
  const studentsByClass = new Map<string, Set<string>>();
  for (const e of enrollments) {
    const set = studentsByClass.get(e.classroom_id) ?? new Set<string>();
    set.add(e.student_id);
    studentsByClass.set(e.classroom_id, set);
  }
  const scoreByClass: TeacherChartPoint[] = [];
  for (const cls of classes) {
    const members = studentsByClass.get(cls.id);
    if (!members) continue;
    const scores = submissions
      .filter((s) => members.has(s.student_id))
      .map((s) => s.score_percent ?? 0);
    if (scores.length > 0) {
      scoreByClass.push({
        label: cls.name,
        value: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      });
    }
  }

  const totalScore = submissions.reduce(
    (acc, row) => acc + (row.score_percent ?? 0),
    0
  );
  const passedCount = submissions.filter((s) => Boolean(s.passed)).length;

  return {
    ...summary,
    averageAssessmentPercent:
      submissions.length > 0 ? Math.round(totalScore / submissions.length) : null,
    recentActivity: activity,
    completedQuestsCount: statusCounts.get("completed") ?? 0,
    assessmentSubmissionsCount: submissions.length,
    passRatePercent:
      submissions.length > 0
        ? Math.round((passedCount / submissions.length) * 100)
        : null,
    scoreByClass,
    activityTrend: buildActivityTrend(activity, new Date()),
    questStatusBreakdown: Array.from(statusCounts.entries()).map(
      ([status, value]) => ({
        label: QUEST_STATUS_LABELS[status] ?? status,
        value,
      })
    ),
  };
}

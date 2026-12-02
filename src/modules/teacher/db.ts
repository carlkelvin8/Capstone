import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";

export interface TeacherRecentActivity {
  id: string;
  studentName: string;
  activityType: "quest" | "assessment";
  summary: string;
  occurredAt: string;
}

export interface TeacherWorkspaceSummary {
  assignedClassesCount: number;
  enrolledStudentsCount: number;
  publishedContentCount: number;
  averageAssessmentPercent: number | null;
  recentActivity: TeacherRecentActivity[];
}

export async function fetchTeacherWorkspaceSummary(
  teacherId: string
): Promise<TeacherWorkspaceSummary> {
  const supabase = await createSupabaseServerClient();

  const { data: teacherClasses, error: classErr } = await supabase
    .from("classrooms")
    .select("id")
    .eq("teacher_id", teacherId)
    .eq("is_archived", false);

  if (classErr) {
    throw new AppError("DATABASE_ERROR", "Failed to load teacher classrooms.");
  }

  const classIds = (teacherClasses ?? []).map((c) => c.id);

  const [publishedRes, enrollmentsRes] = await Promise.all([
    supabase
      .from("learning_modules")
      .select("id", { count: "exact", head: true })
      .eq("is_published", true),
    classIds.length > 0
      ? supabase
          .from("classroom_enrollments")
          .select("student_id")
          .in("classroom_id", classIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (publishedRes.error || enrollmentsRes.error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load teacher workspace summary."
    );
  }

  const studentIds = Array.from(
    new Set((enrollmentsRes.data ?? []).map((e) => e.student_id))
  );

  let averageAssessmentPercent: number | null = null;
  const recentActivity: TeacherRecentActivity[] = [];

  if (studentIds.length > 0) {
    const [subsRes, questRes] = await Promise.all([
      supabase
        .from("assessment_submissions")
        .select(
          "id, score_percent, submitted_at, student:profiles!assessment_submissions_student_id_fkey(full_name)"
        )
        .in("student_id", studentIds)
        .order("submitted_at", { ascending: false })
        .limit(5),
      supabase
        .from("student_quest_progress")
        .select(
          "id, status, xp_earned, completed_at, started_at, student:profiles!student_quest_progress_student_id_fkey(full_name)"
        )
        .in("student_id", studentIds)
        .order("completed_at", { ascending: false, nullsFirst: false })
        .limit(5),
    ]);

    if (!subsRes.error && subsRes.data && subsRes.data.length > 0) {
      const total = subsRes.data.reduce(
        (acc, row) => acc + (row.score_percent ?? 0),
        0
      );
      averageAssessmentPercent = Math.round(total / subsRes.data.length);

      for (const row of subsRes.data) {
        const student = row.student as unknown as { full_name?: string } | null;
        recentActivity.push({
          id: `sub-${row.id}`,
          studentName: student?.full_name ?? "Student",
          activityType: "assessment",
          summary: `Assessment submitted (${row.score_percent}%)`,
          occurredAt: row.submitted_at,
        });
      }
    }

    if (!questRes.error && questRes.data) {
      for (const row of questRes.data) {
        const student = row.student as unknown as { full_name?: string } | null;
        const ts = row.completed_at ?? row.started_at;
        if (ts) {
          recentActivity.push({
            id: `quest-${row.id}`,
            studentName: student?.full_name ?? "Student",
            activityType: "quest",
            summary: `Quest ${row.status.replace("_", " ")} (${row.xp_earned} XP)`,
            occurredAt: ts,
          });
        }
      }
    }
  }

  recentActivity.sort(
    (a, b) =>
      new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );

  return {
    assignedClassesCount: classIds.length,
    enrolledStudentsCount: studentIds.length,
    publishedContentCount: publishedRes.count ?? 0,
    averageAssessmentPercent,
    recentActivity: recentActivity.slice(0, 8),
  };
}

import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { ClassroomRow, ProfileRow } from "@/shared/supabase/types";
import type {
  ClassStudentFilterInput,
  TeacherClassFilterInput,
} from "./schemas";

export interface TeacherClassroomRecord extends ClassroomRow {
  allow_teacher_enrollment: boolean;
  grade_level?: { id: string; code: string; name: string } | null;
  subject?: { id: string; code: string; name: string } | null;
  school_year?: { id: string; label: string } | null;
}

export interface ClassroomAssignmentRecord {
  id: string;
  classroom_id: string;
  module_id: string | null;
  quest_id: string | null;
  assessment_id: string | null;
  created_at: string;
  learning_module?: { id: string; title: string } | null;
  quest?: { id: string; title: string } | null;
  assessment?: { id: string; title: string } | null;
}

export interface ClassroomStudentProgressRow {
  studentId: string;
  studentName: string;
  studentEmail: string;
  completedQuests: number;
  totalXpEarned: number;
  averageScorePercent: number | null;
}

export async function listTeacherClassrooms(
  teacherId: string
): Promise<ClassroomRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("classrooms")
    .select(
      "id, name, join_code, teacher_id, grade_level_id, subject_id, school_year_id, is_archived, created_at, updated_at"
    )
    .eq("teacher_id", teacherId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load classrooms.");
  }

  return (data ?? []) as ClassroomRow[];
}

export async function queryTeacherClassroomsPaginated(
  teacherId: string,
  filters: TeacherClassFilterInput
): Promise<{
  classrooms: TeacherClassroomRecord[];
  totalCount: number;
}> {
  const supabase = await createSupabaseServerClient();
  const from = (filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;

  let query = supabase
    .from("classrooms")
    .select(
      "id, name, join_code, teacher_id, grade_level_id, subject_id, school_year_id, is_archived, allow_teacher_enrollment, created_at, updated_at, grade_level:grade_levels(id, code, name), subject:subjects(id, code, name), school_year:school_years(id, label)",
      { count: "exact" }
    )
    .eq("teacher_id", teacherId);

  if (filters.q) {
    const escaped = filters.q.replace(/[%_]/g, "\\$&");
    query = query.or(`name.ilike.%${escaped}%,join_code.ilike.%${escaped}%`);
  }

  if (filters.status !== "all") {
    query = query.eq("is_archived", filters.status === "archived");
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assigned classrooms.");
  }

  return {
    classrooms: (data ?? []) as unknown as TeacherClassroomRecord[],
    totalCount: count ?? 0,
  };
}

export async function fetchTeacherClassroomById(
  classroomId: string
): Promise<TeacherClassroomRecord | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("classrooms")
    .select(
      "id, name, join_code, teacher_id, grade_level_id, subject_id, school_year_id, is_archived, allow_teacher_enrollment, created_at, updated_at, grade_level:grade_levels(id, code, name), subject:subjects(id, code, name), school_year:school_years(id, label)"
    )
    .eq("id", classroomId)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load classroom details.");
  }

  return data as unknown as TeacherClassroomRecord | null;
}

export async function queryClassroomStudentsPaginated(
  classroomId: string,
  filters: ClassStudentFilterInput
): Promise<{ students: ProfileRow[]; totalCount: number }> {
  const supabase = await createSupabaseServerClient();
  const { data: enrollments, error: enrollError } = await supabase
    .from("classroom_enrollments")
    .select("student_id")
    .eq("classroom_id", classroomId);

  if (enrollError) {
    throw new AppError("DATABASE_ERROR", "Failed to load enrolled students.");
  }

  const studentIds = ((enrollments ?? []) as Array<{ student_id: string }>).map(
    (row) => row.student_id
  );
  if (studentIds.length === 0) {
    return { students: [], totalCount: 0 };
  }

  const from = (filters.page - 1) * filters.pageSize;
  const to = from + filters.pageSize - 1;

  let query = supabase
    .from("profiles")
    .select(
      "id, email, full_name, role, avatar_url, is_active, created_at, updated_at",
      { count: "exact" }
    )
    .in("id", studentIds);

  if (filters.q) {
    const escaped = filters.q.replace(/[%_]/g, "\\$&");
    query = query.or(`full_name.ilike.%${escaped}%,email.ilike.%${escaped}%`);
  }

  const { data, count, error } = await query
    .order("full_name", { ascending: true })
    .range(from, to);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load enrolled students.");
  }

  return {
    students: (data ?? []) as ProfileRow[],
    totalCount: count ?? 0,
  };
}

export async function listActiveStudentsForEnrollment(
  classroomId: string
): Promise<ProfileRow[]> {
  const supabase = await createSupabaseServerClient();
  const [studentsRes, enrolledRes] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, email, full_name, role, avatar_url, is_active, created_at, updated_at"
      )
      .eq("role", "student")
      .eq("is_active", true)
      .order("full_name", { ascending: true })
      .limit(500),
    supabase
      .from("classroom_enrollments")
      .select("student_id")
      .eq("classroom_id", classroomId),
  ]);

  if (studentsRes.error || enrolledRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load available students.");
  }

  const enrolledIds = new Set(
    (enrolledRes.data ?? []).map((row) => row.student_id)
  );
  return ((studentsRes.data ?? []) as ProfileRow[]).filter(
    (s) => !enrolledIds.has(s.id)
  );
}

export async function fetchClassroomAssignments(
  classroomId: string
): Promise<ClassroomAssignmentRecord[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("classroom_assignments")
    .select(
      "id, classroom_id, module_id, quest_id, assessment_id, created_at, learning_module:learning_modules(id, title), quest:quests(id, title), assessment:assessments(id, title)"
    )
    .eq("classroom_id", classroomId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load classroom assignments."
    );
  }

  return (data ?? []) as unknown as ClassroomAssignmentRecord[];
}

export async function fetchAssignableContentOptions() {
  const supabase = await createSupabaseServerClient();
  const [modulesRes, questsRes, assessmentsRes] = await Promise.all([
    supabase
      .from("learning_modules")
      .select("id, title")
      .eq("is_published", true)
      .order("title", { ascending: true }),
    supabase
      .from("quests")
      .select("id, title")
      .eq("status", "published")
      .order("title", { ascending: true }),
    supabase
      .from("assessments")
      .select("id, title")
      .eq("status", "published")
      .order("title", { ascending: true }),
  ]);

  if (modulesRes.error || questsRes.error || assessmentsRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assignable content.");
  }

  return {
    modules: modulesRes.data ?? [],
    quests: questsRes.data ?? [],
    assessments: assessmentsRes.data ?? [],
  };
}

export async function fetchClassroomProgressSummary(
  classroomId: string
): Promise<ClassroomStudentProgressRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data: enrollments, error: enrollErr } = await supabase
    .from("classroom_enrollments")
    .select(
      "student:profiles!classroom_enrollments_student_id_fkey(id, full_name, email)"
    )
    .eq("classroom_id", classroomId);

  if (enrollErr) {
    throw new AppError("DATABASE_ERROR", "Failed to load classroom roster.");
  }

  const students = (enrollments ?? [])
    .map(
      (row) =>
        (
          row as unknown as {
            student: { id: string; full_name: string; email: string } | null;
          }
        ).student
    )
    .filter((s): s is { id: string; full_name: string; email: string } =>
      Boolean(s)
    );

  if (students.length === 0) return [];

  const studentIds = students.map((s) => s.id);
  const [classroomRes, assignmentsRes] = await Promise.all([
    supabase
      .from("classrooms")
      .select("subject_id")
      .eq("id", classroomId)
      .maybeSingle(),
    supabase
      .from("classroom_assignments")
      .select("quest_id, assessment_id")
      .eq("classroom_id", classroomId),
  ]);

  const subjectId = (classroomRes.data as { subject_id?: string | null } | null)?.subject_id ?? null;
  const assignedQuestIds = new Set(
    ((assignmentsRes.data ?? []) as Array<{ quest_id: string | null }>)
      .map((a) => a.quest_id)
      .filter((id): id is string => Boolean(id))
  );
  const assignedAssessmentIds = new Set(
    ((assignmentsRes.data ?? []) as Array<{ assessment_id: string | null }>)
      .map((a) => a.assessment_id)
      .filter((id): id is string => Boolean(id))
  );

  if (subjectId) {
    const [subjQuestsRes, subjAssessRes] = await Promise.all([
      supabase.from("quests").select("id").eq("subject_id", subjectId),
      supabase.from("assessments").select("id").eq("subject_id", subjectId),
    ]);
    for (const q of (subjQuestsRes.data ?? []) as Array<{ id: string }>) {
      assignedQuestIds.add(q.id);
    }
    for (const a of (subjAssessRes.data ?? []) as Array<{ id: string }>) {
      assignedAssessmentIds.add(a.id);
    }
  }

  const scopedQuestIds = [...assignedQuestIds];
  const scopedAssessmentIds = [...assignedAssessmentIds];

  const [questRes, subRes] = await Promise.all([
    scopedQuestIds.length > 0
      ? supabase
          .from("student_quest_progress")
          .select("student_id, status, xp_earned")
          .in("student_id", studentIds)
          .in("quest_id", scopedQuestIds)
      : Promise.resolve({ data: [], error: null }),
    scopedAssessmentIds.length > 0
      ? supabase
          .from("assessment_submissions")
          .select("student_id, score_percent")
          .in("student_id", studentIds)
          .in("assessment_id", scopedAssessmentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (questRes.error || subRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load classroom progress.");
  }

  return students.map((student) => {
    const quests = (questRes.data ?? []).filter(
      (q) => q.student_id === student.id
    );
    const completedQuests = quests.filter(
      (q) => q.status === "completed"
    ).length;
    const totalXpEarned = quests.reduce(
      (sum, q) => sum + (q.xp_earned ?? 0),
      0
    );

    const subs = (subRes.data ?? []).filter((s) => s.student_id === student.id);
    const averageScorePercent =
      subs.length > 0
        ? Math.round(
            subs.reduce((sum, s) => sum + (s.score_percent ?? 0), 0) /
              subs.length
          )
        : null;

    return {
      studentId: student.id,
      studentName: student.full_name,
      studentEmail: student.email,
      completedQuests,
      totalXpEarned,
      averageScorePercent,
    };
  });
}

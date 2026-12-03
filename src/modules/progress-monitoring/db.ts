import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type {
  AssessmentType,
  QuestProgressStatus,
  UserRole,
} from "@/shared/supabase/types";

export interface QuestProgressRecord {
  id: string;
  student_id: string;
  quest_id: string;
  status: QuestProgressStatus;
  xp_earned: number;
  completed_at: string | null;
}

export interface ScopedClassroomRaw {
  id: string;
  name: string;
  teacher_id: string;
  grade_level_id: string;
  subject_id: string;
  is_archived: boolean;
  grade_level: { id: string; name: string } | null;
  subject: { id: string; code: string; name: string; description: string | null } | null;
}

export interface PublishedQuestGraphRow {
  id: string;
  title: string;
  xp_reward: number;
  required_lesson_ids: string[];
  mini_game_id: string | null;
  assessment_id: string | null;
  game_map: {
    id: string;
    title: string;
    subject_id: string | null;
  } | null;
  mini_game: { id: string; title: string } | null;
  assessment: { id: string; title: string } | null;
}

export interface ScopedSubmissionRaw {
  id: string;
  assessment_id: string;
  student_id: string;
  attempt_number: number;
  assessment_version: number;
  score_percent: number;
  points_earned: number;
  total_points: number;
  passed: boolean;
  assessment_title_snapshot: string | null;
  submitted_at: string;
  assessment: {
    id: string;
    title: string;
    assessment_type: AssessmentType;
    passing_score: number;
  } | null;
  student: {
    id: string;
    full_name: string;
    email: string;
  } | null;
}

export async function listQuestProgress(
  studentId?: string
): Promise<QuestProgressRecord[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from("student_quest_progress")
    .select("id, student_id, quest_id, status, xp_earned, completed_at")
    .order("completed_at", { ascending: false, nullsFirst: false })
    .limit(100);

  if (studentId) {
    query = query.eq("student_id", studentId);
  }

  const { data, error } = await query;
  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load progress records.");
  }

  return (data ?? []) as QuestProgressRecord[];
}

export async function fetchTeacherAnalyticsSnapshot(
  actorId: string,
  role: UserRole
) {
  const supabase = await createSupabaseServerClient();

  let classQuery = supabase
    .from("classrooms")
    .select(
      "id, name, teacher_id, grade_level_id, subject_id, is_archived, grade_level:grade_levels(id, name), subject:subjects(id, code, name, description)"
    )
    .eq("is_archived", false)
    .order("name", { ascending: true });

  if (role === "teacher") {
    classQuery = classQuery.eq("teacher_id", actorId);
  }

  const { data: classroomsData, error: classErr } = await classQuery;
  if (classErr) {
    throw new AppError("DATABASE_ERROR", "Failed to load classrooms.");
  }

  const classrooms = (classroomsData ?? []) as unknown as ScopedClassroomRaw[];
  const classroomIds = classrooms.map((c) => c.id);

  const [enrollRes, assignRes, questsRes] = await Promise.all([
    classroomIds.length > 0
      ? supabase
          .from("classroom_enrollments")
          .select(
            "classroom_id, student_id, student:profiles!classroom_enrollments_student_id_fkey(id, full_name, email)"
          )
          .in("classroom_id", classroomIds)
      : Promise.resolve({ data: [], error: null }),
    classroomIds.length > 0
      ? supabase
          .from("classroom_assignments")
          .select("classroom_id, quest_id, assessment_id")
          .in("classroom_id", classroomIds)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("quests")
      .select(
        "id, title, xp_reward, required_lesson_ids, mini_game_id, assessment_id, game_map:game_maps(id, title, subject_id), mini_game:mini_games(id, title), assessment:assessments!quests_assessment_id_fkey(id, title)"
      )
      .eq("status", "published")
      .order("created_at", { ascending: true }),
  ]);

  if (enrollRes.error || assignRes.error || questsRes.error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load classroom analytics dataset."
    );
  }

  const enrollments = (enrollRes.data ?? []) as unknown as Array<{
    classroom_id: string;
    student_id: string;
    student: { id: string; full_name: string; email: string } | null;
  }>;

  const studentIds = Array.from(new Set(enrollments.map((e) => e.student_id)));

  const [questProgRes, xpRes, subRes] = await Promise.all([
    studentIds.length > 0
      ? supabase
          .from("student_quest_progress")
          .select("student_id, quest_id, status, xp_earned, completed_at, started_at")
          .in("student_id", studentIds)
      : Promise.resolve({ data: [], error: null }),
    studentIds.length > 0
      ? supabase
          .from("student_xp_ledger")
          .select("student_id, xp_delta")
          .in("student_id", studentIds)
      : Promise.resolve({ data: [], error: null }),
    studentIds.length > 0
      ? supabase
          .from("assessment_submissions")
          .select(
            "id, assessment_id, student_id, attempt_number, assessment_version, score_percent, points_earned, total_points, passed, assessment_title_snapshot, submitted_at, assessment:assessments(id, title, assessment_type, passing_score), student:profiles!assessment_submissions_student_id_fkey(id, full_name, email)"
          )
          .in("student_id", studentIds)
          .order("submitted_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (questProgRes.error || xpRes.error || subRes.error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to aggregate verified student progress."
    );
  }

  return {
    classrooms,
    enrollments,
    assignments: assignRes.data ?? [],
    publishedQuests: (questsRes.data ??
      []) as unknown as PublishedQuestGraphRow[],
    questProgress: questProgRes.data ?? [],
    xpEntries: xpRes.data ?? [],
    submissions: (subRes.data ?? []) as unknown as ScopedSubmissionRaw[],
  };
}

export async function fetchStudentDetailedProgressBundle(studentId: string) {
  const supabase = await createSupabaseServerClient();

  const [
    profileRes,
    enrollRes,
    questsRes,
    progressRes,
    lessonDoneRes,
    mgDoneRes,
    xpRes,
    subsRes,
    badgesRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .eq("id", studentId)
      .maybeSingle(),
    supabase
      .from("classroom_enrollments")
      .select(
        "classroom_id, classroom:classrooms(id, name, teacher_id, subject_id, is_archived, subject:subjects(id, code, name, description))"
      )
      .eq("student_id", studentId),
    supabase
      .from("quests")
      .select(
        "id, title, xp_reward, required_lesson_ids, mini_game_id, assessment_id, game_map:game_maps(id, title, subject_id), mini_game:mini_games(id, title), assessment:assessments!quests_assessment_id_fkey(id, title)"
      )
      .eq("status", "published")
      .order("created_at", { ascending: true }),
    supabase
      .from("student_quest_progress")
      .select("quest_id, status, xp_earned, completed_at, started_at")
      .eq("student_id", studentId),
    supabase
      .from("student_lesson_completions")
      .select("quest_id, lesson_id")
      .eq("student_id", studentId),
    supabase
      .from("student_minigame_attempts")
      .select("mini_game_id, completed")
      .eq("student_id", studentId)
      .eq("completed", true),
    supabase
      .from("student_xp_ledger")
      .select("xp_delta")
      .eq("student_id", studentId),
    supabase
      .from("assessment_submissions")
      .select(
        "id, assessment_id, student_id, attempt_number, assessment_version, score_percent, points_earned, total_points, passed, assessment_title_snapshot, submitted_at, assessment:assessments(id, title, assessment_type, passing_score)"
      )
      .eq("student_id", studentId)
      .order("submitted_at", { ascending: false }),
    supabase
      .from("student_badges")
      .select("id", { count: "exact", head: true })
      .eq("student_id", studentId),
  ]);

  if (
    profileRes.error ||
    enrollRes.error ||
    questsRes.error ||
    progressRes.error ||
    lessonDoneRes.error ||
    mgDoneRes.error ||
    xpRes.error ||
    subsRes.error ||
    badgesRes.error
  ) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load student progress details."
    );
  }

  return {
    studentProfile: profileRes.data,
    enrollments: (enrollRes.data ?? []) as unknown as Array<{
      classroom_id: string;
      classroom: {
        id: string;
        name: string;
        teacher_id: string;
        subject_id: string;
        is_archived: boolean;
        subject: {
          id: string;
          code: string;
          name: string;
          description: string | null;
        } | null;
      } | null;
    }>,
    publishedQuests: (questsRes.data ??
      []) as unknown as PublishedQuestGraphRow[],
    progressRows: progressRes.data ?? [],
    lessonCompletions: lessonDoneRes.data ?? [],
    completedMiniGames: mgDoneRes.data ?? [],
    xpEntries: xpRes.data ?? [],
    submissions: (subsRes.data ?? []) as unknown as ScopedSubmissionRaw[],
    achievementsCount: badgesRes.count ?? 0,
  };
}

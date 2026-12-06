import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { QuestProgressStatus } from "@/shared/supabase/types";
import { decodeKeysetCursor, encodeKeysetCursor } from "@/shared/utils/keyset-cursor";

export interface StudentWorldSummary {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  subjectName: string;
  tiledMapPath: string;
  isActive: boolean;
  unitCount: number;
  totalQuests: number;
  completedQuests: number;
  completionPercent: number;
}

export interface StudentWorldLessonItem {
  id: string;
  title: string;
  estimatedMinutes: number;
  instructions: string | null;
}

export interface StudentWorldUnitItem {
  id: string;
  title: string;
  summary: string;
  lessons: StudentWorldLessonItem[];
}

export interface StudentWorldQuestItem {
  id: string;
  title: string;
  description: string;
  xp_reward: number;
  progressStatus: "locked" | "available" | "in_progress" | "completed";
}

export interface StudentRecentProgressItem {
  id: string;
  questId: string;
  questTitle: string;
  status: QuestProgressStatus;
  xpEarned: number;
  updatedAt: string | null;
}

export interface StudentAssessmentHistoryItem {
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  attemptNumber: number;
  assessmentVersion: number;
  scorePercent: number;
  passed: boolean;
  submittedAt: string;
}

export interface StudentAssessmentHistoryPage {
  rows: StudentAssessmentHistoryItem[];
  totalCount: number;
  nextCursor: string | null;
}

export interface StudentBadgeAchievementItem {
  id: string;
  name: string;
  description: string;
  awardedAt: string;
}

export function calculateWorldCompletionPercent(
  completedQuests: number,
  totalQuests: number
): number {
  if (totalQuests <= 0) return 0;
  return Math.min(100, Math.round((completedQuests / totalQuests) * 100));
}

export async function fetchStudentEnrollmentContext(studentId: string) {
  const supabase = await createSupabaseServerClient();
  const { data: enrollments, error: enrollErr } = await supabase
    .from("classroom_enrollments")
    .select(
      "classroom_id, classroom:classrooms(id, subject_id, grade_level_id, is_archived)"
    )
    .eq("student_id", studentId);

  if (enrollErr) {
    throw new AppError("DATABASE_ERROR", "Failed to load student enrollments.");
  }

  const classroomIds: string[] = [];
  const enrolledSubjectIds = new Set<string>();
  const enrolledSubjectGrades = new Set<string>();

  for (const row of enrollments ?? []) {
    const cls = row.classroom as unknown as {
      id: string;
      subject_id: string | null;
      grade_level_id: string | null;
      is_archived: boolean;
    } | null;
    if (cls && !cls.is_archived) {
      classroomIds.push(cls.id);
      if (cls.subject_id) {
        enrolledSubjectIds.add(cls.subject_id);
        if (cls.grade_level_id) enrolledSubjectGrades.add(`${cls.subject_id}:${cls.grade_level_id}`);
      }
    }
  }

  const assignedModuleIds = new Set<string>();
  const assignedQuestIds = new Set<string>();

  if (classroomIds.length > 0) {
    const { data: assignments, error: assignErr } = await supabase
      .from("classroom_assignments")
      .select("module_id, quest_id")
      .in("classroom_id", classroomIds);

    if (assignErr) {
      throw new AppError(
        "DATABASE_ERROR",
        "Failed to load classroom assignments."
      );
    }

    for (const a of assignments ?? []) {
      if (a.module_id) assignedModuleIds.add(a.module_id);
      if (a.quest_id) assignedQuestIds.add(a.quest_id);
    }
  }

  return {
    classroomIds,
    enrolledSubjectIds,
    enrolledSubjectGrades,
    assignedModuleIds,
    assignedQuestIds,
  };
}

export async function fetchAuthorizedStudentWorlds(
  studentId: string
): Promise<StudentWorldSummary[]> {
  const supabase = await createSupabaseServerClient();

  const [context, worldsRes, unitsRes, questsRes, progressRes] = await Promise.all([
    fetchStudentEnrollmentContext(studentId),
    supabase
      .from("game_maps")
      .select(
        "id, slug, title, description, subject_id, tiled_map_path, is_active, subject:subjects(name)"
      )
      .eq("is_active", true)
      .order("title", { ascending: true }),
    supabase
      .from("learning_modules")
      .select("id, game_map_id, subject_id")
      .eq("status", "published"),
    supabase
      .from("quests")
      .select("id, game_map_id")
      .eq("status", "published"),
    supabase
      .from("student_quest_progress")
      .select("quest_id, status")
      .eq("student_id", studentId),
  ]);

  if (
    worldsRes.error ||
    unitsRes.error ||
    questsRes.error ||
    progressRes.error
  ) {
    throw new AppError("DATABASE_ERROR", "Failed to load learning worlds.");
  }

  const completedQuestIds = new Set(
    (progressRes.data ?? [])
      .filter((p) => p.status === "completed")
      .map((p) => p.quest_id)
  );

  const authorizedWorlds = (worldsRes.data ?? []).filter((w) => {
    if (!w.subject_id) return true;
    return context.enrolledSubjectIds.has(w.subject_id);
  });

  return authorizedWorlds.map((w) => {
    const unitCount = (unitsRes.data ?? []).filter(
      (u) =>
        u.game_map_id === w.id ||
        (!u.game_map_id && Boolean(w.subject_id) && u.subject_id === w.subject_id)
    ).length;
    const worldQuests = (questsRes.data ?? []).filter(
      (q) => q.game_map_id === w.id
    );
    const completedQuests = worldQuests.filter((q) =>
      completedQuestIds.has(q.id)
    ).length;
    const subj = w.subject as unknown as { name?: string } | null;

    return {
      id: w.id,
      slug: w.slug,
      title: w.title,
      description: w.description,
      subjectName: subj?.name ?? "General Exploration",
      tiledMapPath: w.tiled_map_path,
      isActive: w.is_active,
      unitCount,
      totalQuests: worldQuests.length,
      completedQuests,
      completionPercent: calculateWorldCompletionPercent(
        completedQuests,
        worldQuests.length
      ),
    };
  });
}

export async function fetchStudentWorldRaw(worldId: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("game_maps")
    .select(
      "id, slug, title, description, subject_id, tiled_map_path, is_active, spawn_x, spawn_y, subject:subjects(name)"
    )
    .eq("id", worldId)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load learning world.");
  }
  return data;
}

export async function fetchWorldUnitsAndQuests(
  studentId: string,
  worldId: string,
  worldSubjectId: string | null = null
): Promise<{
  units: StudentWorldUnitItem[];
  quests: StudentWorldQuestItem[];
}> {
  const supabase = await createSupabaseServerClient();
  const [unitsRes, questsRes, progressRes] = await Promise.all([
    supabase
      .from("learning_modules")
      .select("id, title, summary, game_map_id, subject_id")
      .eq("status", "published")
      .order("title", { ascending: true }),
    supabase
      .from("quests")
      .select("id, title, description, xp_reward, prerequisite_quest_id")
      .eq("game_map_id", worldId)
      .eq("status", "published")
      .order("created_at", { ascending: true }),
    supabase
      .from("student_quest_progress")
      .select("quest_id, status, mentor_interacted_at")
      .eq("student_id", studentId),
  ]);

  if (unitsRes.error || questsRes.error || progressRes.error) {
    throw new AppError(
      "DATABASE_ERROR",
      "Failed to load world units and quests."
    );
  }

  const matchedUnits = ((unitsRes.data ?? []) as Array<{
    id: string;
    title: string;
    summary: string;
    game_map_id: string | null;
    subject_id: string | null;
  }>).filter(
    (u) =>
      u.game_map_id === worldId ||
      (!u.game_map_id && Boolean(worldSubjectId) && u.subject_id === worldSubjectId)
  );

  const unitIds = matchedUnits.map((u) => u.id);
  const lessonsByModule = new Map<string, StudentWorldLessonItem[]>();

  if (unitIds.length > 0) {
    const { data: lessonRows } = await supabase
      .from("lessons")
      .select("id, module_id, title, estimated_minutes, instructions")
      .in("module_id", unitIds)
      .eq("status", "published")
      .order("order_index", { ascending: true });

    for (const row of (lessonRows ?? []) as Array<{
      id: string;
      module_id: string;
      title: string;
      estimated_minutes: number | null;
      instructions: string | null;
    }>) {
      const list = lessonsByModule.get(row.module_id) ?? [];
      list.push({
        id: row.id,
        title: row.title,
        estimatedMinutes: row.estimated_minutes ?? 10,
        instructions: row.instructions,
      });
      lessonsByModule.set(row.module_id, list);
    }
  }

  const completedIds = new Set<string>();
  const progressMap = new Map<
    string,
    { status: QuestProgressStatus; mentorInteracted: boolean }
  >();
  for (const p of progressRes.data ?? []) {
    const typedStatus = p.status as QuestProgressStatus;
    if (typedStatus === "completed") completedIds.add(p.quest_id);
    progressMap.set(p.quest_id, {
      status: typedStatus,
      mentorInteracted: Boolean(p.mentor_interacted_at),
    });
  }

  return {
    units: matchedUnits.map((u) => ({
      id: u.id,
      title: u.title,
      summary: u.summary,
      lessons: lessonsByModule.get(u.id) ?? [],
    })),
    quests: (questsRes.data ?? []).map((q) => {
      const prog = progressMap.get(q.id);
      let progressStatus: "locked" | "available" | "in_progress" | "completed" =
        "available";
      if (prog?.status === "completed") {
        progressStatus = "completed";
      } else if (
        q.prerequisite_quest_id &&
        !completedIds.has(q.prerequisite_quest_id)
      ) {
        progressStatus = "locked";
      } else if (prog?.status === "in_progress" || prog?.mentorInteracted) {
        progressStatus = "in_progress";
      }

      return {
        id: q.id,
        title: q.title,
        description: q.description,
        xp_reward: q.xp_reward,
        progressStatus,
      };
    }),
  };
}

export async function fetchStudentXpAndRecentProgress(studentId: string) {
  const supabase = await createSupabaseServerClient();
  const [xpRes, progressRes] = await Promise.all([
    supabase
      .from("student_xp_ledger")
      .select("xp_delta")
      .eq("student_id", studentId),
    supabase
      .from("student_quest_progress")
      .select(
        "id, quest_id, status, xp_earned, completed_at, started_at, quest:quests(title, game_map_id)"
      )
      .eq("student_id", studentId)
      .order("completed_at", { ascending: false, nullsFirst: false })
      .limit(6),
  ]);

  if (xpRes.error || progressRes.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load student progress.");
  }

  const totalXp = (xpRes.data ?? []).reduce(
    (sum, row) => sum + (row.xp_delta ?? 0),
    0
  );

  let continueWorldId: string | null = null;
  const recentProgress: StudentRecentProgressItem[] = [];

  for (const row of progressRes.data ?? []) {
    const q = row.quest as unknown as {
      title?: string;
      game_map_id?: string | null;
    } | null;
    if (!continueWorldId && row.status === "in_progress" && q?.game_map_id) {
      continueWorldId = q.game_map_id;
    }
    recentProgress.push({
      id: row.id,
      questId: row.quest_id,
      questTitle: q?.title ?? "Quest",
      status: row.status as QuestProgressStatus,
      xpEarned: row.xp_earned,
      updatedAt: row.completed_at ?? row.started_at,
    });
  }

  return { totalXp, continueWorldId, recentProgress };
}

export async function fetchStudentAssessmentHistory(
  studentId: string,
  rawCursor?: string,
  pageSize = 30,
): Promise<StudentAssessmentHistoryPage> {
  const supabase = await createSupabaseServerClient();
  const limit = Math.min(Math.max(1, Math.floor(pageSize)), 100);
  const cursor = decodeKeysetCursor(rawCursor);
  if (cursor && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(cursor.sortValue)) {
    throw new AppError("VALIDATION_ERROR", "The assessment history cursor is invalid. Restart from the first page.");
  }
  if (cursor && !Number.isFinite(Date.parse(cursor.sortValue))) {
    throw new AppError("VALIDATION_ERROR", "The assessment history cursor is invalid. Restart from the first page.");
  }
  const countQuery = supabase.from("assessment_submissions")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId);
  const pageQuery = supabase
    .from("assessment_submissions")
    .select(
      "id, assessment_id, attempt_number, assessment_version, assessment_title_snapshot, score_percent, passed, submitted_at, assessment:assessments(title)"
    )
    .eq("student_id", studentId);
  const [countResult, pageResult] = await Promise.all([
    countQuery,
    (async () => {
      const query = pageQuery;
      if (cursor) {
        const sameTimestamp = await query.eq("submitted_at", cursor.sortValue)
          .lt("id", cursor.id)
          .order("id", { ascending: false })
          .limit(limit + 1);
        if (sameTimestamp.error) return sameTimestamp;
        const sameRows = sameTimestamp.data ?? [];
        if (sameRows.length > limit) return sameTimestamp;
        const olderQuery = supabase.from("assessment_submissions")
          .select("id, assessment_id, attempt_number, assessment_version, assessment_title_snapshot, score_percent, passed, submitted_at, assessment:assessments(title)")
          .eq("student_id", studentId)
          .lt("submitted_at", cursor.sortValue)
          .order("submitted_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(limit + 1 - sameRows.length);
        const older = await olderQuery;
        return { ...older, data: [...sameRows, ...(older.data ?? [])] };
      }
      return query.order("submitted_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit + 1);
    })(),
  ]);

  if (countResult.error || pageResult.error) {
    throw new AppError("DATABASE_ERROR", "Failed to load assessment history.");
  }

  const fetchedRows = pageResult.data ?? [];
  const hasMore = fetchedRows.length > limit;
  const pageRows = fetchedRows.slice(0, limit);
  const rows = pageRows.map((row) => {
    const a = row.assessment as unknown as { title?: string } | null;
    return {
      id: row.id,
      assessmentId: row.assessment_id,
      assessmentTitle: row.assessment_title_snapshot ?? a?.title ?? "Assessment",
      attemptNumber: row.attempt_number ?? 1,
      assessmentVersion: row.assessment_version ?? 1,
      scorePercent: row.score_percent,
      passed: row.passed,
      submittedAt: row.submitted_at,
    };
  });
  const last = pageRows.at(-1);
  return {
    rows,
    totalCount: countResult.count ?? 0,
    nextCursor: hasMore && last
      ? encodeKeysetCursor({ sortValue: last.submitted_at, id: last.id })
      : null,
  };
}

export async function countStudentAssessmentHistory(studentId: string): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from("assessment_submissions")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId);
  if (error) throw new AppError("DATABASE_ERROR", "Failed to count assessment history.");
  return count ?? 0;
}

export async function fetchStudentAchievementsList(
  studentId: string
): Promise<StudentBadgeAchievementItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("student_badges")
    .select("id, awarded_at, badge:badges(name, description)")
    .eq("student_id", studentId)
    .order("awarded_at", { ascending: false });

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load achievements.");
  }

  return (data ?? []).map((row) => {
    const b = row.badge as unknown as {
      name?: string;
      description?: string;
    } | null;
    return {
      id: row.id,
      name: b?.name ?? "Achievement",
      description: b?.description ?? "",
      awardedAt: row.awarded_at,
    };
  });
}

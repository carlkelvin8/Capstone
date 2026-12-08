import { isSqliteMode, isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type {
  AssessmentType,
  QuestProgressStatus,
  UserRole,
} from "@/shared/supabase/types";
import {
  computeLevelFromXp,
  getConfiguredLevelThresholds,
} from "@/modules/gamification/service";
import {
  assertProgressReadAccess,
  assertStudentAnalyticsAccess,
  assertStudentEnrolledInSubject,
  assertTeacherAnalyticsAccess,
  assertTeacherAuthorizedForStudent,
  assertTeacherClassroomScope,
} from "./auth";
import {
  buildAssessmentPerformanceTrend,
  calculateAssessmentSummaryStats,
  calculateCompletionPercent,
} from "./calculations";
import {
  fetchStudentDetailedProgressBundle,
  fetchTeacherAnalyticsSnapshot,
  listQuestProgress,
  type PublishedQuestGraphRow,
  type QuestProgressRecord,
  type ScopedClassroomRaw,
} from "./db";
import {
  analyticsIdSchema,
  teacherProgressFilterSchema,
  teacherStudentDetailPageSchema,
  type TeacherProgressFilterInput,
} from "./schemas";
import {
  fetchTeacherAssessmentAnalysis,
  fetchTeacherClassProgress,
  fetchTeacherProgressOverview,
  fetchTeacherStudentProgress,
} from "./teacher-db";
import type {
  ClassroomCompletionSummaryRow,
  IncompleteActivityItem,
  StudentAssessmentRecordRow,
  StudentOverallProgressAnalytics,
  StudentQuestActivityDetail,
  StudentSubjectAnalyticsSummary,
  StudentSubjectProgressDetail,
  TeacherAssessmentAnalyticsData,
  TeacherClassroomAnalyticsData,
  TeacherProgressOverviewData,
  TeacherStudentAnalyticsDetail,
  TeacherStudentProgressSummaryRow,
} from "./types";

export {
  buildAssessmentPerformanceTrend,
  calculateAssessmentSummaryStats,
  calculateCompletionPercent,
};

export async function getProgressRecords(
  actorId: string,
  actorRole: UserRole | null,
  targetStudentId?: string
): Promise<QuestProgressRecord[]> {
  assertProgressReadAccess(actorRole, targetStudentId, actorId);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listQuestProgress(
    actorRole === "student" ? actorId : targetStudentId
  );
}

function resolveClassroomTargetQuestIds(
  classroom: ScopedClassroomRaw,
  assignments: Array<{ classroom_id: string; quest_id: string | null }>,
  publishedQuests: PublishedQuestGraphRow[]
): string[] {
  const assignedIds = Array.from(
    new Set(
      assignments
        .filter((a) => a.classroom_id === classroom.id && Boolean(a.quest_id))
        .map((a) => a.quest_id!)
    )
  );
  if (assignedIds.length > 0) {
    return assignedIds;
  }

  return publishedQuests
    .filter((q) => q.game_map?.subject_id === classroom.subject_id)
    .map((q) => q.id);
}

export async function getTeacherProgressOverview(
  actorId: string,
  role: UserRole | null,
  rawFilters: Partial<TeacherProgressFilterInput> = {}
): Promise<TeacherProgressOverviewData> {
  assertTeacherAnalyticsAccess(role);
  const filters = teacherProgressFilterSchema.parse(rawFilters);

  if (!isSupabaseConfigured()) {
    return {
      filters: { gradeLevels: [], subjects: [], classrooms: [] },
      totalClasses: 0,
      totalStudents: 0,
      overallCompletionRatePercent: 0,
      overallAverageScorePercent: null,
      classroomSummaries: [],
      studentRows: [],
      totalStudentsMatched: 0,
      page: filters.page,
      pageSize: filters.pageSize,
      trend: [],
    };
  }

  if (!isSqliteMode()) {
    const [overview, thresholds] = await Promise.all([
      fetchTeacherProgressOverview(filters),
      getConfiguredLevelThresholds(),
    ]);
    return {
      ...overview,
      studentRows: overview.studentRows.map((row) => ({
        ...row,
        level: computeLevelFromXp(row.verifiedXp, thresholds).level,
      })),
    };
  }

  const [snapshot, thresholds] = await Promise.all([
    fetchTeacherAnalyticsSnapshot(actorId, role!),
    getConfiguredLevelThresholds(),
  ]);

  const filterGradeLevels = Array.from(
    new Map(
      snapshot.classrooms
        .filter((c) => c.grade_level)
        .map((c) => [c.grade_level!.id, c.grade_level!])
    ).values()
  ).sort((a, b) => a.name.localeCompare(b.name));

  const filterSubjects = Array.from(
    new Map(
      snapshot.classrooms
        .filter((c) => c.subject)
        .map((c) => [
          c.subject!.id,
          { id: c.subject!.id, name: c.subject!.name },
        ])
    ).values()
  ).sort((a, b) => a.name.localeCompare(b.name));

  const filteredClassrooms = snapshot.classrooms.filter((c) => {
    if (filters.gradeLevelId && c.grade_level_id !== filters.gradeLevelId) {
      return false;
    }
    if (filters.subjectId && c.subject_id !== filters.subjectId) {
      return false;
    }
    if (filters.classroomId && c.id !== filters.classroomId) {
      return false;
    }
    return true;
  });

  const filteredClassroomIds = new Set(filteredClassrooms.map((c) => c.id));
  const completedQuestSetByStudent = new Map<string, Set<string>>();
  for (const prog of snapshot.questProgress) {
    if (prog.status === "completed") {
      const set =
        completedQuestSetByStudent.get(prog.student_id) ?? new Set<string>();
      set.add(prog.quest_id);
      completedQuestSetByStudent.set(prog.student_id, set);
    }
  }

  const xpByStudent = new Map<string, number>();
  for (const row of snapshot.xpEntries) {
    xpByStudent.set(
      row.student_id,
      (xpByStudent.get(row.student_id) ?? 0) + (row.xp_delta ?? 0)
    );
  }

  let totalExpectedPairs = 0;
  let totalCompletedPairs = 0;
  const classroomSummaries: ClassroomCompletionSummaryRow[] = [];

  for (const cls of filteredClassrooms) {
    const classStudentIds = Array.from(
      new Set(
        snapshot.enrollments
          .filter((e) => e.classroom_id === cls.id)
          .map((e) => e.student_id)
      )
    );
    const targetQuestIds = resolveClassroomTargetQuestIds(
      cls,
      snapshot.assignments,
      snapshot.publishedQuests
    );

    let completedPairs = 0;
    for (const sid of classStudentIds) {
      const done = completedQuestSetByStudent.get(sid);
      if (!done) continue;
      for (const qid of targetQuestIds) {
        if (done.has(qid)) completedPairs += 1;
      }
    }

    const expectedPairs = classStudentIds.length * targetQuestIds.length;
    totalExpectedPairs += expectedPairs;
    totalCompletedPairs += completedPairs;

    const classSubs = snapshot.submissions.filter((s) =>
      classStudentIds.includes(s.student_id)
    );
    const avgScore =
      classSubs.length > 0
        ? Math.round(
            classSubs.reduce((sum, s) => sum + s.score_percent, 0) /
              classSubs.length
          )
        : null;

    classroomSummaries.push({
      classroomId: cls.id,
      classroomName: cls.name,
      gradeLevelName: cls.grade_level?.name ?? "—",
      subjectName: cls.subject?.name ?? "—",
      enrolledStudentsCount: classStudentIds.length,
      targetQuestsCount: targetQuestIds.length,
      completedPairsCount: completedPairs,
      incompleteActivitiesCount: Math.max(0, expectedPairs - completedPairs),
      completionRatePercent: calculateCompletionPercent(
        completedPairs,
        expectedPairs
      ),
      averageScorePercent: avgScore,
    });
  }

  // Aggregate unique students across filtered classrooms
  const studentMap = new Map<
    string,
    {
      id: string;
      name: string;
      email: string;
      classroomIds: Set<string>;
      classroomNames: Set<string>;
      targetQuestIds: Set<string>;
    }
  >();

  for (const enroll of snapshot.enrollments) {
    if (!filteredClassroomIds.has(enroll.classroom_id) || !enroll.student) {
      continue;
    }
    const cls = filteredClassrooms.find((c) => c.id === enroll.classroom_id);
    if (!cls) continue;

    const entry = studentMap.get(enroll.student.id) ?? {
      id: enroll.student.id,
      name: enroll.student.full_name,
      email: enroll.student.email,
      classroomIds: new Set<string>(),
      classroomNames: new Set<string>(),
      targetQuestIds: new Set<string>(),
    };

    entry.classroomIds.add(cls.id);
    entry.classroomNames.add(cls.name);
    for (const qid of resolveClassroomTargetQuestIds(
      cls,
      snapshot.assignments,
      snapshot.publishedQuests
    )) {
      entry.targetQuestIds.add(qid);
    }
    studentMap.set(enroll.student.id, entry);
  }

  const queryLower = filters.q.toLowerCase();
  const allStudentRows: TeacherStudentProgressSummaryRow[] = [];

  for (const student of studentMap.values()) {
    if (
      queryLower &&
      !student.name.toLowerCase().includes(queryLower) &&
      !student.email.toLowerCase().includes(queryLower)
    ) {
      continue;
    }

    const doneSet = completedQuestSetByStudent.get(student.id) ?? new Set();
    let completedQuests = 0;
    for (const qid of student.targetQuestIds) {
      if (doneSet.has(qid)) completedQuests += 1;
    }

    const totalAssignedQuests = student.targetQuestIds.size;
    const verifiedXp = xpByStudent.get(student.id) ?? 0;
    const levelInfo = computeLevelFromXp(verifiedXp, thresholds);
    const studentSubs = snapshot.submissions.filter(
      (s) => s.student_id === student.id
    );
    const averageScorePercent =
      studentSubs.length > 0
        ? Math.round(
            studentSubs.reduce((sum, s) => sum + s.score_percent, 0) /
              studentSubs.length
          )
        : null;

    allStudentRows.push({
      studentId: student.id,
      studentName: student.name,
      studentEmail: student.email,
      classroomIds: Array.from(student.classroomIds),
      classroomNames: Array.from(student.classroomNames),
      completedQuests,
      totalAssignedQuests,
      incompleteQuests: Math.max(0, totalAssignedQuests - completedQuests),
      completionPercent: calculateCompletionPercent(
        completedQuests,
        totalAssignedQuests
      ),
      verifiedXp,
      level: levelInfo.level,
      attemptsCount: studentSubs.length,
      averageScorePercent,
    });
  }

  allStudentRows.sort((a, b) => a.studentName.localeCompare(b.studentName));

  const visibleStudentIds = new Set(studentMap.keys());
  const relevantSubs = snapshot.submissions.filter((s) =>
    visibleStudentIds.has(s.student_id)
  );
  const overallStats = calculateAssessmentSummaryStats(
    relevantSubs.map((s) => ({
      scorePercent: s.score_percent,
      passed: s.passed,
    }))
  );
  const trend = buildAssessmentPerformanceTrend(
    relevantSubs.map((s) => ({
      scorePercent: s.score_percent,
      passed: s.passed,
      submittedAt: s.submitted_at,
    }))
  );

  const from = (filters.page - 1) * filters.pageSize;
  const pagedStudents = allStudentRows.slice(from, from + filters.pageSize);

  return {
    filters: {
      gradeLevels: filterGradeLevels,
      subjects: filterSubjects,
      classrooms: snapshot.classrooms.map((c) => ({
        id: c.id,
        name: c.name,
        gradeLevelId: c.grade_level_id,
        subjectId: c.subject_id,
      })),
    },
    totalClasses: filteredClassrooms.length,
    totalStudents: studentMap.size,
    overallCompletionRatePercent: calculateCompletionPercent(
      totalCompletedPairs,
      totalExpectedPairs
    ),
    overallAverageScorePercent: overallStats.averageScorePercent,
    classroomSummaries,
    studentRows: pagedStudents,
    totalStudentsMatched: allStudentRows.length,
    page: filters.page,
    pageSize: filters.pageSize,
    trend,
  };
}

export async function getTeacherClassroomAnalytics(
  actorId: string,
  role: UserRole | null,
  classroomId: string,
  rawFilters: Partial<TeacherProgressFilterInput> = {}
): Promise<TeacherClassroomAnalyticsData> {
  assertTeacherAnalyticsAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const filters = teacherProgressFilterSchema.parse(rawFilters);
  if (!analyticsIdSchema.safeParse(classroomId).success) {
    throw new AppError("NOT_FOUND", "Classroom not found or access denied.");
  }
  if (!isSqliteMode()) {
    const [analytics, thresholds] = await Promise.all([
      fetchTeacherClassProgress(classroomId, filters),
      getConfiguredLevelThresholds(),
    ]);
    if (!analytics) throw new AppError("NOT_FOUND", "Classroom not found or access denied.");
    return {
      ...analytics,
      studentRows: analytics.studentRows.map((row) => ({
        ...row,
        level: computeLevelFromXp(row.verifiedXp, thresholds).level,
      })),
    };
  }

  const [snapshot, thresholds] = await Promise.all([
    fetchTeacherAnalyticsSnapshot(actorId, role!),
    getConfiguredLevelThresholds(),
  ]);

  const classroom = snapshot.classrooms.find((c) => c.id === classroomId);
  if (!classroom) {
    throw new AppError("NOT_FOUND", "Classroom not found or access denied.");
  }

  assertTeacherClassroomScope(actorId, classroom.teacher_id, role);

  const targetQuestIds = resolveClassroomTargetQuestIds(
    classroom,
    snapshot.assignments,
    snapshot.publishedQuests
  );
  const questById = new Map(snapshot.publishedQuests.map((q) => [q.id, q]));
  const targetQuests = targetQuestIds
    .map((id) => questById.get(id))
    .filter((q): q is PublishedQuestGraphRow => Boolean(q));

  const enrolledStudents = snapshot.enrollments
    .filter((e) => e.classroom_id === classroomId && e.student)
    .map((e) => e.student!);

  const xpByStudent = new Map<string, number>();
  for (const row of snapshot.xpEntries) {
    xpByStudent.set(
      row.student_id,
      (xpByStudent.get(row.student_id) ?? 0) + (row.xp_delta ?? 0)
    );
  }

  const progressMap = new Map<string, QuestProgressStatus>();
  for (const prog of snapshot.questProgress) {
    progressMap.set(
      `${prog.student_id}:${prog.quest_id}`,
      prog.status as QuestProgressStatus
    );
  }

  const incompleteActivities: IncompleteActivityItem[] = [];
  const allRows: TeacherStudentProgressSummaryRow[] = [];
  let completedPairs = 0;

  for (const stu of enrolledStudents) {
    let studentCompleted = 0;
    for (const q of targetQuests) {
      const status =
        progressMap.get(`${stu.id}:${q.id}`) ?? ("not_started" as const);
      if (status === "completed") {
        studentCompleted += 1;
        completedPairs += 1;
      } else {
        incompleteActivities.push({
          studentId: stu.id,
          studentName: stu.full_name,
          questId: q.id,
          questTitle: q.title,
          status,
        });
      }
    }

    const verifiedXp = xpByStudent.get(stu.id) ?? 0;
    const levelInfo = computeLevelFromXp(verifiedXp, thresholds);
    const stuSubs = snapshot.submissions.filter((s) => s.student_id === stu.id);
    const stuStats = calculateAssessmentSummaryStats(
      stuSubs.map((s) => ({
        scorePercent: s.score_percent,
        passed: s.passed,
      }))
    );

    allRows.push({
      studentId: stu.id,
      studentName: stu.full_name,
      studentEmail: stu.email,
      classroomIds: [classroom.id],
      classroomNames: [classroom.name],
      completedQuests: studentCompleted,
      totalAssignedQuests: targetQuests.length,
      incompleteQuests: Math.max(0, targetQuests.length - studentCompleted),
      completionPercent: calculateCompletionPercent(
        studentCompleted,
        targetQuests.length
      ),
      verifiedXp,
      level: levelInfo.level,
      attemptsCount: stuStats.attemptsCount,
      averageScorePercent: stuStats.averageScorePercent,
    });
  }

  const queryLower = filters.q.toLowerCase();
  const filteredRows = queryLower
    ? allRows.filter(
        (r) =>
          r.studentName.toLowerCase().includes(queryLower) ||
          r.studentEmail.toLowerCase().includes(queryLower)
      )
    : allRows;

  filteredRows.sort((a, b) => a.studentName.localeCompare(b.studentName));

  const enrolledIds = new Set(enrolledStudents.map((s) => s.id));
  const classSubs = snapshot.submissions.filter((s) =>
    enrolledIds.has(s.student_id)
  );
  const classStats = calculateAssessmentSummaryStats(
    classSubs.map((s) => ({
      scorePercent: s.score_percent,
      passed: s.passed,
    }))
  );

  const from = (filters.page - 1) * filters.pageSize;
  const activityPageSize = 15;
  const activityPage = Math.min(filters.activityPage, Math.max(1, Math.ceil(incompleteActivities.length / activityPageSize)));
  const activityStart = (activityPage - 1) * activityPageSize;

  return {
    classroom: {
      id: classroom.id,
      name: classroom.name,
      gradeLevelName: classroom.grade_level?.name ?? "—",
      subjectId: classroom.subject_id,
      subjectName: classroom.subject?.name ?? "—",
    },
    completionRatePercent: calculateCompletionPercent(
      completedPairs,
      enrolledStudents.length * targetQuests.length
    ),
    averageScorePercent: classStats.averageScorePercent,
    passRatePercent: classStats.passRatePercent,
    targetQuests: targetQuests.map((q) => ({
      id: q.id,
      title: q.title,
      xpReward: q.xp_reward,
    })),
    studentRows: filteredRows.slice(from, from + filters.pageSize),
    totalStudents: filteredRows.length,
    page: filters.page,
    pageSize: filters.pageSize,
    incompleteActivities: incompleteActivities.slice(activityStart, activityStart + activityPageSize),
    totalIncompleteActivities: incompleteActivities.length,
    activityPage,
    activityPageSize,
    trend: buildAssessmentPerformanceTrend(
      classSubs.map((s) => ({
        scorePercent: s.score_percent,
        passed: s.passed,
        submittedAt: s.submitted_at,
      }))
    ),
  };
}

function buildStudentQuestAndSubjectAnalytics(params: {
  enrolledSubjects: Array<{ id: string; name: string }>;
  publishedQuests: PublishedQuestGraphRow[];
  progressRows: Array<{
    quest_id: string;
    status: string;
    xp_earned: number;
    completed_at: string | null;
    started_at: string | null;
  }>;
  lessonCompletions: Array<{ quest_id: string; lesson_id: string }>;
  completedMiniGames: Array<{ mini_game_id: string }>;
  submissions: Array<{
    id: string;
    assessment_id: string;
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
  }>;
}) {
  const enrolledSubjectMap = new Map(
    params.enrolledSubjects.map((s) => [s.id, s.name])
  );
  const progressByQuest = new Map(
    params.progressRows.map((p) => [p.quest_id, p])
  );
  const completedMiniGameIds = new Set(
    params.completedMiniGames.map((m) => m.mini_game_id)
  );
  const passedAssessmentIds = new Set(
    params.submissions.filter((s) => s.passed).map((s) => s.assessment_id)
  );

  const authorizedQuests = params.publishedQuests.filter((q) => {
    const subjId = q.game_map?.subject_id;
    return Boolean(subjId && enrolledSubjectMap.has(subjId));
  });

  const questActivities: StudentQuestActivityDetail[] = authorizedQuests.map(
    (q) => {
      const prog = progressByQuest.get(q.id);
      const status =
        (prog?.status as QuestProgressStatus | undefined) ?? "not_started";
      const subjectId = q.game_map?.subject_id ?? null;
      const doneLessons = params.lessonCompletions.filter(
        (lc) => lc.quest_id === q.id
      ).length;

      return {
        questId: q.id,
        questTitle: q.title,
        subjectId,
        subjectName:
          (subjectId ? enrolledSubjectMap.get(subjectId) : null) ?? "Subject",
        worldTitle: q.game_map?.title ?? null,
        status,
        xpEarned: prog?.xp_earned ?? 0,
        requiredLessonsCount: (q.required_lesson_ids ?? []).length,
        completedLessonsCount: doneLessons,
        miniGameTitle: q.mini_game?.title ?? null,
        miniGameCompleted: Boolean(
          q.mini_game_id && completedMiniGameIds.has(q.mini_game_id)
        ),
        assessmentTitle: q.assessment?.title ?? null,
        assessmentPassed: Boolean(
          q.assessment_id && passedAssessmentIds.has(q.assessment_id)
        ),
        updatedAt: prog?.completed_at ?? prog?.started_at ?? null,
      };
    }
  );

  const subjectSummaries: StudentSubjectAnalyticsSummary[] =
    params.enrolledSubjects.map((subj) => {
      const subjQuests = questActivities.filter(
        (qa) => qa.subjectId === subj.id
      );
      const completedQuests = subjQuests.filter(
        (qa) => qa.status === "completed"
      ).length;
      const inProgressQuests = subjQuests.filter(
        (qa) => qa.status === "in_progress"
      ).length;

      return {
        subjectId: subj.id,
        subjectName: subj.name,
        completedQuests,
        totalQuests: subjQuests.length,
        completionPercent: calculateCompletionPercent(
          completedQuests,
          subjQuests.length
        ),
        inProgressQuests,
      };
    });

  const assessmentAttempts: StudentAssessmentRecordRow[] =
    params.submissions.map((s) => ({
      submissionId: s.id,
      assessmentId: s.assessment_id,
      assessmentTitle:
        s.assessment_title_snapshot ?? s.assessment?.title ?? "Assessment",
      assessmentType: s.assessment?.assessment_type ?? "formative",
      attemptNumber: s.attempt_number ?? 1,
      assessmentVersion: s.assessment_version ?? 1,
      scorePercent: s.score_percent,
      pointsEarned: s.points_earned ?? 0,
      totalPoints: s.total_points ?? 0,
      passed: s.passed,
      submittedAt: s.submitted_at,
    }));

  const completedQuestsCount = questActivities.filter(
    (q) => q.status === "completed"
  ).length;
  const totalQuestsCount = questActivities.length;

  return {
    questActivities,
    subjectSummaries,
    assessmentAttempts,
    completedQuestsCount,
    totalQuestsCount,
    overallCompletionPercent: calculateCompletionPercent(
      completedQuestsCount,
      totalQuestsCount
    ),
    assessmentStats: calculateAssessmentSummaryStats(
      assessmentAttempts.map((a) => ({
        scorePercent: a.scorePercent,
        passed: a.passed,
      }))
    ),
  };
}

export async function getTeacherStudentAnalyticsDetail(
  actorId: string,
  role: UserRole | null,
  studentId: string,
  rawPages: { questPage?: unknown; attemptPage?: unknown } = {},
): Promise<TeacherStudentAnalyticsDetail> {
  assertTeacherAnalyticsAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  if (!analyticsIdSchema.safeParse(studentId).success) {
    throw new AppError("NOT_FOUND", "Student profile not found.");
  }
  const pages = teacherStudentDetailPageSchema.parse(rawPages);
  if (!isSqliteMode()) {
    const [detail, thresholds] = await Promise.all([
      fetchTeacherStudentProgress(studentId, pages.questPage, pages.attemptPage),
      getConfiguredLevelThresholds(),
    ]);
    if (!detail) {
      assertTeacherAuthorizedForStudent(role, 0);
      throw new AppError("NOT_FOUND", "Student profile not found.");
    }
    const level = computeLevelFromXp(detail.totalXp, thresholds);
    return { ...detail, level: level.level, levelTitle: level.levelTitle ?? `Level ${level.level}` };
  }

  const [bundle, thresholds] = await Promise.all([
    fetchStudentDetailedProgressBundle(studentId),
    getConfiguredLevelThresholds(),
  ]);

  if (!bundle.studentProfile) {
    throw new AppError("NOT_FOUND", "Student profile not found.");
  }

  const activeEnrollments = bundle.enrollments.filter(
    (e) => e.classroom && !e.classroom.is_archived
  );
  const sharedClassrooms =
    role === "admin"
      ? activeEnrollments.map((e) => e.classroom!)
      : activeEnrollments
          .map((e) => e.classroom!)
          .filter((c) => c.teacher_id === actorId);

  assertTeacherAuthorizedForStudent(role, sharedClassrooms.length);

  const enrolledSubjects = Array.from(
    new Map(
      sharedClassrooms
        .filter((c) => c.subject)
        .map((c) => [c.subject!.id, { id: c.subject!.id, name: c.subject!.name }])
    ).values()
  );

  const computed = buildStudentQuestAndSubjectAnalytics({
    enrolledSubjects,
    publishedQuests: bundle.publishedQuests,
    progressRows: bundle.progressRows,
    lessonCompletions: bundle.lessonCompletions,
    completedMiniGames: bundle.completedMiniGames,
    submissions: bundle.submissions,
  });

  const totalXp = bundle.xpEntries.reduce(
    (sum, r) => sum + (r.xp_delta ?? 0),
    0
  );
  const levelInfo = computeLevelFromXp(totalXp, thresholds);
  const detailPageSize = 15;
  const questPage = Math.min(pages.questPage, Math.max(1, Math.ceil(computed.questActivities.length / detailPageSize)));
  const attemptPage = Math.min(pages.attemptPage, Math.max(1, Math.ceil(computed.assessmentAttempts.length / detailPageSize)));
  const questStart = (questPage - 1) * detailPageSize;
  const attemptStart = (attemptPage - 1) * detailPageSize;

  return {
    student: {
      id: bundle.studentProfile.id,
      fullName: bundle.studentProfile.full_name,
      email: bundle.studentProfile.email,
    },
    sharedClassrooms: sharedClassrooms.map((c) => ({
      id: c.id,
      name: c.name,
      subjectName: c.subject?.name ?? "—",
    })),
    totalXp,
    level: levelInfo.level,
    levelTitle: levelInfo.levelTitle ?? `Level ${levelInfo.level}`,
    completedQuestsCount: computed.completedQuestsCount,
    totalAssignedQuestsCount: computed.totalQuestsCount,
    overallCompletionPercent: computed.overallCompletionPercent,
    assessmentStats: computed.assessmentStats,
    subjectSummaries: computed.subjectSummaries,
    questActivities: computed.questActivities.slice(questStart, questStart + detailPageSize),
    assessmentAttempts: computed.assessmentAttempts.slice(attemptStart, attemptStart + detailPageSize),
    questPage,
    attemptPage,
    detailPageSize,
  };
}

export async function getTeacherAssessmentAnalytics(
  actorId: string,
  role: UserRole | null,
  rawFilters: Partial<TeacherProgressFilterInput> = {}
): Promise<TeacherAssessmentAnalyticsData> {
  assertTeacherAnalyticsAccess(role);
  const filters = teacherProgressFilterSchema.parse(rawFilters);

  if (!isSupabaseConfigured()) {
    return {
      filters: { gradeLevels: [], subjects: [], classrooms: [], assessments: [] },
      summary: calculateAssessmentSummaryStats([]),
      assessmentBreakdowns: [],
      submissions: [],
      totalSubmissions: 0,
      page: filters.page,
      pageSize: filters.pageSize,
      trend: [],
    };
  }

  if (!isSqliteMode()) return fetchTeacherAssessmentAnalysis(filters);

  const snapshot = await fetchTeacherAnalyticsSnapshot(actorId, role!);

  const filteredClassrooms = snapshot.classrooms.filter((c) => {
    if (filters.gradeLevelId && c.grade_level_id !== filters.gradeLevelId) {
      return false;
    }
    if (filters.subjectId && c.subject_id !== filters.subjectId) {
      return false;
    }
    if (filters.classroomId && c.id !== filters.classroomId) {
      return false;
    }
    return true;
  });
  const allowedClassroomIds = new Set(filteredClassrooms.map((c) => c.id));
  const allowedStudentIds = new Set(
    snapshot.enrollments
      .filter((e) => allowedClassroomIds.has(e.classroom_id))
      .map((e) => e.student_id)
  );

  const baseSubs = snapshot.submissions.filter((s) =>
    allowedStudentIds.has(s.student_id)
  );

  const filterAssessments = Array.from(
    new Map(
      baseSubs.map((s) => [
        s.assessment_id,
        {
          id: s.assessment_id,
          title:
            s.assessment_title_snapshot ?? s.assessment?.title ?? "Assessment",
        },
      ])
    ).values()
  ).sort((a, b) => a.title.localeCompare(b.title));

  const queryLower = filters.q.toLowerCase();
  const filteredSubs = baseSubs.filter((s) => {
    if (filters.assessmentId && s.assessment_id !== filters.assessmentId) {
      return false;
    }
    if (
      queryLower &&
      !(s.student?.full_name ?? "").toLowerCase().includes(queryLower) &&
      !(s.student?.email ?? "").toLowerCase().includes(queryLower) &&
      !(s.assessment_title_snapshot ?? s.assessment?.title ?? "")
        .toLowerCase()
        .includes(queryLower)
    ) {
      return false;
    }
    return true;
  });

  // Breakdown grouped per assessment
  const byAssessment = new Map<string, typeof filteredSubs>();
  for (const s of filteredSubs) {
    const arr = byAssessment.get(s.assessment_id) ?? [];
    arr.push(s);
    byAssessment.set(s.assessment_id, arr);
  }

  const assessmentBreakdowns = Array.from(byAssessment.entries()).map(
    ([assessmentId, rows]) => {
      const sample = rows[0]!;
      const stats = calculateAssessmentSummaryStats(
        rows.map((r) => ({ scorePercent: r.score_percent, passed: r.passed }))
      );
      return {
        assessmentId,
        title:
          sample.assessment_title_snapshot ??
          sample.assessment?.title ??
          "Assessment",
        assessmentType: sample.assessment?.assessment_type ?? "formative",
        passingScore: sample.assessment?.passing_score ?? 70,
        attemptsCount: stats.attemptsCount,
        uniqueStudents: new Set(rows.map((r) => r.student_id)).size,
        passCount: stats.passCount,
        averageScorePercent: stats.averageScorePercent,
        passRatePercent: stats.passRatePercent,
      };
    }
  );

  const summary = calculateAssessmentSummaryStats(
    filteredSubs.map((s) => ({
      scorePercent: s.score_percent,
      passed: s.passed,
    }))
  );
  const trend = buildAssessmentPerformanceTrend(
    filteredSubs.map((s) => ({
      scorePercent: s.score_percent,
      passed: s.passed,
      submittedAt: s.submitted_at,
    }))
  );

  const from = (filters.page - 1) * filters.pageSize;
  const pagedSubs = filteredSubs.slice(from, from + filters.pageSize).map((s) => ({
    submissionId: s.id,
    assessmentId: s.assessment_id,
    assessmentTitle:
      s.assessment_title_snapshot ?? s.assessment?.title ?? "Assessment",
    studentId: s.student_id,
    studentName: s.student?.full_name ?? "Student",
    studentEmail: s.student?.email ?? "",
    attemptNumber: s.attempt_number ?? 1,
    assessmentVersion: s.assessment_version ?? 1,
    scorePercent: s.score_percent,
    pointsEarned: s.points_earned ?? 0,
    totalPoints: s.total_points ?? 0,
    passed: s.passed,
    submittedAt: s.submitted_at,
  }));

  return {
    filters: {
      gradeLevels: Array.from(
        new Map(
          snapshot.classrooms
            .filter((c) => c.grade_level)
            .map((c) => [c.grade_level!.id, c.grade_level!])
        ).values()
      ),
      subjects: Array.from(
        new Map(
          snapshot.classrooms
            .filter((c) => c.subject)
            .map((c) => [
              c.subject!.id,
              { id: c.subject!.id, name: c.subject!.name },
            ])
        ).values()
      ),
      classrooms: snapshot.classrooms.map((c) => ({
        id: c.id,
        name: c.name,
        gradeLevelId: c.grade_level_id,
        subjectId: c.subject_id,
      })),
      assessments: filterAssessments,
    },
    summary,
    assessmentBreakdowns,
    submissions: pagedSubs,
    totalSubmissions: filteredSubs.length,
    page: filters.page,
    pageSize: filters.pageSize,
    trend,
  };
}

export async function getStudentOverallProgressAnalytics(
  studentId: string,
  role: UserRole | null
): Promise<StudentOverallProgressAnalytics> {
  assertStudentAnalyticsAccess(role);
  if (!isSupabaseConfigured()) {
    const lvl = computeLevelFromXp(0);
    return {
      totalXp: 0,
      level: lvl.level,
      levelTitle: "Curious Novice",
      xpIntoLevel: lvl.xpIntoLevel,
      xpForNextLevel: lvl.xpForNextLevel,
      completedQuestsCount: 0,
      totalQuestsCount: 0,
      overallCompletionPercent: 0,
      achievementsCount: 0,
      assessmentStats: calculateAssessmentSummaryStats([]),
      subjectSummaries: [],
    };
  }

  const [bundle, thresholds] = await Promise.all([
    fetchStudentDetailedProgressBundle(studentId),
    getConfiguredLevelThresholds(),
  ]);

  const activeSubjects = Array.from(
    new Map(
      bundle.enrollments
        .filter((e) => e.classroom && !e.classroom.is_archived && e.classroom.subject)
        .map((e) => [
          e.classroom!.subject!.id,
          { id: e.classroom!.subject!.id, name: e.classroom!.subject!.name },
        ])
    ).values()
  );

  const computed = buildStudentQuestAndSubjectAnalytics({
    enrolledSubjects: activeSubjects,
    publishedQuests: bundle.publishedQuests,
    progressRows: bundle.progressRows,
    lessonCompletions: bundle.lessonCompletions,
    completedMiniGames: bundle.completedMiniGames,
    submissions: bundle.submissions,
  });

  const totalXp = bundle.xpEntries.reduce(
    (sum, r) => sum + (r.xp_delta ?? 0),
    0
  );
  const levelInfo = computeLevelFromXp(totalXp, thresholds);

  return {
    totalXp,
    level: levelInfo.level,
    levelTitle: levelInfo.levelTitle ?? `Level ${levelInfo.level}`,
    xpIntoLevel: levelInfo.xpIntoLevel,
    xpForNextLevel: levelInfo.xpForNextLevel,
    completedQuestsCount: computed.completedQuestsCount,
    totalQuestsCount: computed.totalQuestsCount,
    overallCompletionPercent: computed.overallCompletionPercent,
    achievementsCount: bundle.achievementsCount,
    assessmentStats: computed.assessmentStats,
    subjectSummaries: computed.subjectSummaries,
  };
}

export async function getStudentSubjectProgressDetail(
  studentId: string,
  role: UserRole | null,
  subjectId: string
): Promise<StudentSubjectProgressDetail> {
  assertStudentAnalyticsAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const bundle = await fetchStudentDetailedProgressBundle(studentId);
  const activeSubjects = bundle.enrollments
    .filter((e) => e.classroom && !e.classroom.is_archived && e.classroom.subject)
    .map((e) => e.classroom!.subject!);

  const enrolledIds = new Set(activeSubjects.map((s) => s.id));
  assertStudentEnrolledInSubject(enrolledIds, subjectId);

  const targetSubject = activeSubjects.find((s) => s.id === subjectId);
  if (!targetSubject) {
    throw new AppError("NOT_FOUND", "Subject not found.");
  }

  const computed = buildStudentQuestAndSubjectAnalytics({
    enrolledSubjects: [{ id: targetSubject.id, name: targetSubject.name }],
    publishedQuests: bundle.publishedQuests,
    progressRows: bundle.progressRows,
    lessonCompletions: bundle.lessonCompletions,
    completedMiniGames: bundle.completedMiniGames,
    submissions: bundle.submissions,
  });

  const subjectAssessmentIds = new Set(
    bundle.publishedQuests
      .filter((q) => q.game_map?.subject_id === subjectId && q.assessment_id)
      .map((q) => q.assessment_id!)
  );

  const subjectAssessments = computed.assessmentAttempts.filter((a) =>
    subjectAssessmentIds.has(a.assessmentId)
  );

  const subjSummary = computed.subjectSummaries[0];

  return {
    subject: targetSubject,
    completedQuests: subjSummary?.completedQuests ?? 0,
    totalQuests: subjSummary?.totalQuests ?? 0,
    completionPercent: subjSummary?.completionPercent ?? 0,
    activities: computed.questActivities,
    assessments: subjectAssessments,
  };
}

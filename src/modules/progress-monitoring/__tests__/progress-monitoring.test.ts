import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertProgressReadAccess,
  assertStudentEnrolledInSubject,
  assertTeacherAuthorizedForStudent,
  assertTeacherClassroomScope,
} from "../auth";
import {
  buildAssessmentPerformanceTrend,
  calculateAssessmentSummaryStats,
  calculateCompletionPercent,
} from "../calculations";
import { progressFilterSchema, teacherProgressFilterSchema } from "../schemas";
import {
  getStudentOverallProgressAnalytics,
  getStudentSubjectProgressDetail,
  getTeacherAssessmentAnalytics,
  getTeacherClassroomAnalytics,
  getTeacherProgressOverview,
  getTeacherStudentAnalyticsDetail,
} from "../service";

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
  isSqliteMode: () => true,
}));

vi.mock("@/modules/gamification/service", async () => {
  const actual = await vi.importActual<
    typeof import("@/modules/gamification/service")
  >("@/modules/gamification/service");
  return {
    ...actual,
    getConfiguredLevelThresholds: vi.fn(async () => [
      { level: 1, title: "Curious Novice", minXp: 0 },
      { level: 2, title: "Apprentice Explorer", minXp: 250 },
    ]),
  };
});

const TEACHER_A = "00000000-0000-4000-8000-000000000001";
const TEACHER_B = "00000000-0000-4000-8000-000000000002";
const STUDENT_1 = "00000000-0000-4000-8000-000000000011";
const STUDENT_2 = "00000000-0000-4000-8000-000000000012";
const CLASS_A = "00000000-0000-4000-8000-000000000101";
const GRADE_5 = "00000000-0000-4000-8000-000000000201";
const SUBJ_MATH = "00000000-0000-4000-8000-000000000301";
const SUBJ_SCI = "00000000-0000-4000-8000-000000000302";
const QUEST_1 = "00000000-0000-4000-8000-000000000401";
const QUEST_2 = "00000000-0000-4000-8000-000000000402";
const ASSESS_1 = "00000000-0000-4000-8000-000000000501";

let emptyMode = false;

vi.mock("../db", () => ({
  listQuestProgress: vi.fn(async () => []),
  fetchTeacherAnalyticsSnapshot: vi.fn(async (actorId: string, role: string) => {
    if (emptyMode) {
      return {
        classrooms: [],
        enrollments: [],
        assignments: [],
        publishedQuests: [],
        questProgress: [],
        xpEntries: [],
        submissions: [],
      };
    }

    const allClassrooms = [
      {
        id: CLASS_A,
        name: "Grade 5 Math",
        teacher_id: TEACHER_A,
        grade_level_id: GRADE_5,
        subject_id: SUBJ_MATH,
        is_archived: false,
        grade_level: { id: GRADE_5, name: "Grade 5" },
        subject: {
          id: SUBJ_MATH,
          code: "MATH5",
          name: "Mathematics",
          description: "Fractions & Decimals",
        },
      },
    ];

    const classrooms =
      role === "teacher"
        ? allClassrooms.filter((c) => c.teacher_id === actorId)
        : allClassrooms;

    if (classrooms.length === 0) {
      return {
        classrooms: [],
        enrollments: [],
        assignments: [],
        publishedQuests: [],
        questProgress: [],
        xpEntries: [],
        submissions: [],
      };
    }

    return {
      classrooms,
      enrollments: [
        {
          classroom_id: CLASS_A,
          student_id: STUDENT_1,
          student: {
            id: STUDENT_1,
            full_name: "Maya Santos",
            email: "maya@school.edu",
          },
        },
        {
          classroom_id: CLASS_A,
          student_id: STUDENT_2,
          student: {
            id: STUDENT_2,
            full_name: "Leo Cruz",
            email: "leo@school.edu",
          },
        },
      ],
      assignments: [],
      publishedQuests: [
        {
          id: QUEST_1,
          title: "Fraction Bridge",
          xp_reward: 150,
          required_lesson_ids: ["l1"],
          mini_game_id: "mg1",
          assessment_id: ASSESS_1,
          game_map: {
            id: "w1",
            title: "Math Meadow",
            subject_id: SUBJ_MATH,
          },
          mini_game: { id: "mg1", title: "Fraction Match" },
          assessment: { id: ASSESS_1, title: "Updated Quiz Title v2" },
        },
        {
          id: QUEST_2,
          title: "Decimal Peak",
          xp_reward: 150,
          required_lesson_ids: [],
          mini_game_id: null,
          assessment_id: null,
          game_map: {
            id: "w1",
            title: "Math Meadow",
            subject_id: SUBJ_MATH,
          },
          mini_game: null,
          assessment: null,
        },
      ],
      questProgress: [
        {
          student_id: STUDENT_1,
          quest_id: QUEST_1,
          status: "completed",
          xp_earned: 150,
          completed_at: "2026-12-01T10:00:00Z",
          started_at: "2026-12-01T09:50:00Z",
        },
        {
          student_id: STUDENT_1,
          quest_id: QUEST_2,
          status: "in_progress",
          xp_earned: 0,
          completed_at: null,
          started_at: "2026-12-01T11:00:00Z",
        },
      ],
      xpEntries: [
        { student_id: STUDENT_1, xp_delta: 150 },
        { student_id: STUDENT_1, xp_delta: 120 },
      ],
      submissions: [
        {
          id: "sub-2",
          assessment_id: ASSESS_1,
          student_id: STUDENT_1,
          attempt_number: 2,
          assessment_version: 1,
          score_percent: 90,
          points_earned: 9,
          total_points: 10,
          passed: true,
          assessment_title_snapshot: "Fraction Checkpoint v1",
          submitted_at: "2026-12-01T10:05:00Z",
          assessment: {
            id: ASSESS_1,
            title: "Updated Quiz Title v2",
            assessment_type: "summative",
            passing_score: 70,
          },
          student: {
            id: STUDENT_1,
            full_name: "Maya Santos",
            email: "maya@school.edu",
          },
        },
        {
          id: "sub-1",
          assessment_id: ASSESS_1,
          student_id: STUDENT_1,
          attempt_number: 1,
          assessment_version: 1,
          score_percent: 50,
          points_earned: 5,
          total_points: 10,
          passed: false,
          assessment_title_snapshot: "Fraction Checkpoint v1",
          submitted_at: "2026-11-30T15:00:00Z",
          assessment: {
            id: ASSESS_1,
            title: "Updated Quiz Title v2",
            assessment_type: "summative",
            passing_score: 70,
          },
          student: {
            id: STUDENT_1,
            full_name: "Maya Santos",
            email: "maya@school.edu",
          },
        },
      ],
    };
  }),
  fetchStudentDetailedProgressBundle: vi.fn(async (studentId: string) => {
    if (emptyMode) {
      return {
        studentProfile: {
          id: studentId,
          full_name: "Empty Student",
          email: "empty@school.edu",
          role: "student",
        },
        enrollments: [],
        publishedQuests: [],
        progressRows: [],
        lessonCompletions: [],
        completedMiniGames: [],
        xpEntries: [],
        submissions: [],
        achievementsCount: 0,
      };
    }

    return {
      studentProfile: {
        id: studentId,
        full_name: "Maya Santos",
        email: "maya@school.edu",
        role: "student",
      },
      enrollments: [
        {
          classroom_id: CLASS_A,
          classroom: {
            id: CLASS_A,
            name: "Grade 5 Math",
            teacher_id: TEACHER_A,
            subject_id: SUBJ_MATH,
            is_archived: false,
            subject: {
              id: SUBJ_MATH,
              code: "MATH5",
              name: "Mathematics",
              description: "Fractions & Decimals",
            },
          },
        },
      ],
      publishedQuests: [
        {
          id: QUEST_1,
          title: "Fraction Bridge",
          xp_reward: 150,
          required_lesson_ids: ["l1"],
          mini_game_id: "mg1",
          assessment_id: ASSESS_1,
          game_map: {
            id: "w1",
            title: "Math Meadow",
            subject_id: SUBJ_MATH,
          },
          mini_game: { id: "mg1", title: "Fraction Match" },
          assessment: { id: ASSESS_1, title: "Updated Quiz Title v2" },
        },
        {
          id: QUEST_2,
          title: "Decimal Peak",
          xp_reward: 150,
          required_lesson_ids: [],
          mini_game_id: null,
          assessment_id: null,
          game_map: {
            id: "w1",
            title: "Math Meadow",
            subject_id: SUBJ_MATH,
          },
          mini_game: null,
          assessment: null,
        },
      ],
      progressRows: [
        {
          quest_id: QUEST_1,
          status: "completed",
          xp_earned: 150,
          completed_at: "2026-12-01T10:00:00Z",
          started_at: "2026-12-01T09:50:00Z",
        },
        {
          quest_id: QUEST_2,
          status: "in_progress",
          xp_earned: 0,
          completed_at: null,
          started_at: "2026-12-01T11:00:00Z",
        },
      ],
      lessonCompletions: [{ quest_id: QUEST_1, lesson_id: "l1" }],
      completedMiniGames: [{ mini_game_id: "mg1" }],
      xpEntries: [{ xp_delta: 150 }, { xp_delta: 120 }],
      submissions: [
        {
          id: "sub-2",
          assessment_id: ASSESS_1,
          student_id: studentId,
          attempt_number: 2,
          assessment_version: 1,
          score_percent: 90,
          points_earned: 9,
          total_points: 10,
          passed: true,
          assessment_title_snapshot: "Fraction Checkpoint v1",
          submitted_at: "2026-12-01T10:05:00Z",
          assessment: {
            id: ASSESS_1,
            title: "Updated Quiz Title v2",
            assessment_type: "summative",
            passing_score: 70,
          },
        },
        {
          id: "sub-1",
          assessment_id: ASSESS_1,
          student_id: studentId,
          attempt_number: 1,
          assessment_version: 1,
          score_percent: 50,
          points_earned: 5,
          total_points: 10,
          passed: false,
          assessment_title_snapshot: "Fraction Checkpoint v1",
          submitted_at: "2026-11-30T15:00:00Z",
          assessment: {
            id: ASSESS_1,
            title: "Updated Quiz Title v2",
            assessment_type: "summative",
            passing_score: 70,
          },
        },
      ],
      achievementsCount: 2,
    };
  }),
}));

describe("progress-monitoring & educational analytics module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    emptyMode = false;
  });

  it("enforces strict student data isolation and teacher classroom authorization", async () => {
    expect(() =>
      assertProgressReadAccess("student", STUDENT_2, STUDENT_1)
    ).toThrow("own progress");
    expect(() =>
      assertProgressReadAccess("student", STUDENT_1, STUDENT_1)
    ).not.toThrow();
    expect(() =>
      assertTeacherClassroomScope(TEACHER_B, TEACHER_A, "teacher")
    ).toThrow("do not teach");
    expect(() =>
      assertTeacherAuthorizedForStudent("teacher", 0)
    ).toThrow("assigned classrooms");
    expect(() =>
      assertStudentEnrolledInSubject(new Set([SUBJ_MATH]), SUBJ_SCI)
    ).toThrow("not enrolled");

    // Student cannot call teacher analytics endpoints
    await expect(
      getTeacherProgressOverview(STUDENT_1, "student")
    ).rejects.toThrow("authorized teachers");

    // Unrelated teacher cannot view TEACHER_A's classroom or student details
    await expect(
      getTeacherClassroomAnalytics(TEACHER_B, "teacher", CLASS_A)
    ).rejects.toThrow("not found or access denied");

    await expect(
      getTeacherStudentAnalyticsDetail(TEACHER_B, "teacher", STUDENT_1)
    ).rejects.toThrow("assigned classrooms");

    // Student cannot inspect un-enrolled subject analytics
    await expect(
      getStudentSubjectProgressDetail(STUDENT_1, "student", SUBJ_SCI)
    ).rejects.toThrow("not enrolled");
  });

  it("validates progress filters and computes accurate documented formulas without fake data", () => {
    expect(progressFilterSchema.safeParse({}).success).toBe(true);
    expect(
      teacherProgressFilterSchema.safeParse({
        gradeLevelId: "not-a-uuid",
        page: 2,
      }).data?.gradeLevelId
    ).toBeUndefined();

    expect(calculateCompletionPercent(0, 0)).toBe(0);
    expect(calculateCompletionPercent(1, 3)).toBe(33);
    expect(calculateCompletionPercent(5, 4)).toBe(100);

    expect(calculateAssessmentSummaryStats([])).toEqual({
      attemptsCount: 0,
      passCount: 0,
      averageScorePercent: null,
      bestScorePercent: null,
      passRatePercent: null,
    });

    expect(
      calculateAssessmentSummaryStats([
        { scorePercent: 50, passed: false },
        { scorePercent: 90, passed: true },
      ])
    ).toEqual({
      attemptsCount: 2,
      passCount: 1,
      averageScorePercent: 70,
      bestScorePercent: 90,
      passRatePercent: 50,
    });

    expect(
      buildAssessmentPerformanceTrend([
        {
          scorePercent: 50,
          passed: false,
          submittedAt: "2026-11-30T15:00:00Z",
        },
        {
          scorePercent: 90,
          passed: true,
          submittedAt: "2026-12-01T10:05:00Z",
        },
      ])
    ).toEqual([
      {
        date: "2026-11-30",
        submissionCount: 1,
        averageScorePercent: 50,
        passCount: 0,
      },
      {
        date: "2026-12-01",
        submissionCount: 1,
        averageScorePercent: 90,
        passCount: 1,
      },
    ]);
  });

  it("handles empty datasets cleanly with zero invented metrics", async () => {
    emptyMode = true;

    const studentOverview = await getStudentOverallProgressAnalytics(
      STUDENT_1,
      "student"
    );
    expect(studentOverview.overallCompletionPercent).toBe(0);
    expect(studentOverview.totalXp).toBe(0);
    expect(studentOverview.level).toBe(1);
    expect(studentOverview.assessmentStats.averageScorePercent).toBeNull();
    expect(studentOverview.subjectSummaries).toEqual([]);

    const teacherOverview = await getTeacherProgressOverview(
      TEACHER_A,
      "teacher"
    );
    expect(teacherOverview.totalClasses).toBe(0);
    expect(teacherOverview.totalStudents).toBe(0);
    expect(teacherOverview.overallCompletionRatePercent).toBe(0);
    expect(teacherOverview.overallAverageScorePercent).toBeNull();
    expect(teacherOverview.trend).toEqual([]);
  });

  it("reflects in-game completed quests, historical assessment snapshots, XP, and incomplete activities consistently across student and teacher dashboards", async () => {
    // 1. Student Progress & Subject Detail
    const studentAnalytics = await getStudentOverallProgressAnalytics(
      STUDENT_1,
      "student"
    );
    expect(studentAnalytics.completedQuestsCount).toBe(1);
    expect(studentAnalytics.totalQuestsCount).toBe(2);
    expect(studentAnalytics.overallCompletionPercent).toBe(50);
    expect(studentAnalytics.totalXp).toBe(270);
    expect(studentAnalytics.level).toBe(2);
    expect(studentAnalytics.assessmentStats.averageScorePercent).toBe(70);
    expect(studentAnalytics.achievementsCount).toBe(2);

    const subjectDetail = await getStudentSubjectProgressDetail(
      STUDENT_1,
      "student",
      SUBJ_MATH
    );
    expect(subjectDetail.completionPercent).toBe(50);
    expect(subjectDetail.activities[0]?.miniGameCompleted).toBe(true);
    expect(subjectDetail.activities[0]?.assessmentPassed).toBe(true);
    // Preserves historical assessment title snapshot even though live assessment changed to v2
    expect(subjectDetail.assessments[0]?.assessmentTitle).toBe(
      "Fraction Checkpoint v1"
    );

    // 2. Teacher Overview, Classroom Analytics, Student Detail & Assessment Analysis
    const teacherOverview = await getTeacherProgressOverview(
      TEACHER_A,
      "teacher"
    );
    expect(teacherOverview.totalClasses).toBe(1);
    expect(teacherOverview.totalStudents).toBe(2);
    // 2 students x 2 quests = 4 expected completions; Student 1 completed 1 -> 25%
    expect(teacherOverview.overallCompletionRatePercent).toBe(25);
    expect(teacherOverview.overallAverageScorePercent).toBe(70);
    expect(teacherOverview.classroomSummaries[0]?.incompleteActivitiesCount).toBe(
      3
    );

    const classAnalytics = await getTeacherClassroomAnalytics(
      TEACHER_A,
      "teacher",
      CLASS_A
    );
    expect(classAnalytics.completionRatePercent).toBe(25);
    expect(classAnalytics.incompleteActivities).toHaveLength(3);

    const studentDetail = await getTeacherStudentAnalyticsDetail(
      TEACHER_A,
      "teacher",
      STUDENT_1
    );
    expect(studentDetail.totalXp).toBe(270);
    expect(studentDetail.overallCompletionPercent).toBe(50);
    expect(studentDetail.assessmentAttempts[0]?.assessmentTitle).toBe(
      "Fraction Checkpoint v1"
    );

    const assessAnalytics = await getTeacherAssessmentAnalytics(
      TEACHER_A,
      "teacher"
    );
    expect(assessAnalytics.summary.attemptsCount).toBe(2);
    expect(assessAnalytics.summary.averageScorePercent).toBe(70);
    expect(assessAnalytics.summary.passRatePercent).toBe(50);
    expect(assessAnalytics.assessmentBreakdowns[0]?.title).toBe(
      "Fraction Checkpoint v1"
    );
  });
});

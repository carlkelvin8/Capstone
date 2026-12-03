import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertAssessmentAuthorAccess,
  assertAssessmentSessionOwnership,
  assertStudentAssessmentAttemptAccess,
} from "../auth";
import type { RawAssessmentSessionRow } from "../db";
import {
  calculateAssessmentScore,
  computeBossBattleStep,
  computeFinalAssessmentGrade,
} from "../grading";
import {
  getStudentAssessmentResultDetail,
  getTeacherAssessmentPerformance,
  startOrResumeAssessmentSession,
  submitAssessmentQuestionAnswer,
} from "../service";
import type {
  QuestionAnswerOutcome,
  SnapshotAssessmentQuestion,
} from "../types";

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
}));

const mockFetchAssessmentCmsById = vi.fn();
vi.mock("@/modules/learning-content/db", () => ({
  fetchAssessmentCmsById: (id: string) => mockFetchAssessmentCmsById(id),
}));

vi.mock("@/modules/characters/service", () => ({
  getAuthorizedStudentSelectedCharacter: vi.fn(async () => null),
}));

vi.mock("@/modules/bosses/db", () => ({
  fetchBossCharacterById: vi.fn(async () => null),
}));

const STUDENT_ID = "00000000-0000-4000-8000-000000000001";
const OTHER_STUDENT_ID = "00000000-0000-4000-8000-000000000002";
const TEACHER_ID = "00000000-0000-4000-8000-000000000003";
const ASSESS_ID = "00000000-0000-4000-8000-000000000101";

interface InMemoryAssessmentStore {
  assessment: {
    id: string;
    title: string;
    assessment_type: "diagnostic" | "formative" | "summative";
    instructions: string | null;
    passing_score: number;
    max_attempts: number;
    xp_reward: number;
    show_explanations: boolean;
    boss_name: string;
    boss_max_hp: number;
    student_max_hp: number;
    status: string;
    version: number;
    created_by: string;
  };
  questions: SnapshotAssessmentQuestion[];
  sessions: RawAssessmentSessionRow[];
  submissions: Array<{
    id: string;
    session_id: string | null;
    assessment_id: string;
    student_id: string;
    quest_id: string | null;
    assessment_version: number;
    attempt_number: number;
    points_earned: number;
    total_points: number;
    score_percent: number;
    passed: boolean;
    boss_hp_remaining: number;
    student_hp_remaining: number;
    assessment_title_snapshot: string;
    passing_score_snapshot: number;
    feedback_snapshot_json: QuestionAnswerOutcome[];
    submitted_at: string;
  }>;
  xpLedger: Map<string, number>;
}

let store: InMemoryAssessmentStore;

vi.mock("../db", () => ({
  listAssessments: vi.fn(async () => []),
  listPublishedAssessmentsForStudent: vi.fn(async () => []),
  fetchAuthoritativeAssessmentBundle: vi.fn(async (id: string) => {
    if (id !== store.assessment.id) return null;
    return {
      assessment: { ...store.assessment },
      questions: store.questions.map((q) => ({ ...q })),
    };
  }),
  fetchStudentSubmissionsForAssessment: vi.fn(
    async (studentId: string, assessmentId: string) =>
      store.submissions
        .filter(
          (s) => s.student_id === studentId && s.assessment_id === assessmentId
        )
        .map((s) => ({
          id: s.id,
          attempt_number: s.attempt_number,
          score_percent: s.score_percent,
          passed: s.passed,
          submitted_at: s.submitted_at,
        }))
  ),
  fetchActiveInProgressSession: vi.fn(
    async (studentId: string, assessmentId: string) =>
      store.sessions.find(
        (s) =>
          s.student_id === studentId &&
          s.assessment_id === assessmentId &&
          s.status === "in_progress"
      ) ?? null
  ),
  insertAssessmentSession: vi.fn(async (params) => {
    const id = `00000000-0000-4000-8000-00000000020${store.sessions.length + 1}`;
    const row: RawAssessmentSessionRow = {
      id,
      assessment_id: params.assessmentId,
      student_id: params.studentId,
      quest_id: params.questId,
      assessment_version: params.assessmentVersion,
      attempt_number: params.attemptNumber,
      status: "in_progress",
      assessment_title_snapshot: params.assessmentTitleSnapshot,
      passing_score_snapshot: params.passingScoreSnapshot,
      show_explanations_snapshot: params.showExplanationsSnapshot,
      boss_name_snapshot: params.bossNameSnapshot,
      boss_max_hp: params.bossMaxHp,
      boss_hp: params.bossMaxHp,
      student_max_hp: params.studentMaxHp,
      student_hp: params.studentMaxHp,
      questions_snapshot_json: params.questionsSnapshot,
      answers_json: {},
      question_outcomes_json: [],
      current_question_index: 0,
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      completed_at: null,
    };
    store.sessions.push(row);
    return row;
  }),
  fetchAssessmentSessionById: vi.fn(async (sessionId: string) => {
    await new Promise((r) => setTimeout(r, 8));
    return store.sessions.find((s) => s.id === sessionId) ?? null;
  }),
  updateAssessmentSessionProgress: vi.fn(async (params) => {
    const target = store.sessions.find((s) => s.id === params.sessionId);
    if (!target) return;
    target.answers_json = params.answersJson;
    target.question_outcomes_json = params.questionOutcomesJson;
    target.boss_hp = params.bossHp;
    target.student_hp = params.studentHp;
    target.current_question_index = params.currentQuestionIndex;
    target.status = params.status;
    target.completed_at = params.completedAt;
  }),
  insertVerifiedAssessmentSubmission: vi.fn(async (params) => {
    const id = `00000000-0000-4000-8000-00000000030${store.submissions.length + 1}`;
    const submittedAt = new Date().toISOString();
    store.submissions.push({
      id,
      session_id: params.sessionId,
      assessment_id: params.assessmentId,
      student_id: params.studentId,
      quest_id: params.questId,
      assessment_version: params.assessmentVersion,
      attempt_number: params.attemptNumber,
      points_earned: params.pointsEarned,
      total_points: params.totalPoints,
      score_percent: params.scorePercent,
      passed: params.passed,
      boss_hp_remaining: params.bossHpRemaining,
      student_hp_remaining: params.studentHpRemaining,
      assessment_title_snapshot: params.assessmentTitleSnapshot,
      passing_score_snapshot: params.passingScoreSnapshot,
      feedback_snapshot_json: params.feedbackSnapshot,
      submitted_at: submittedAt,
    });
    return { id, submitted_at: submittedAt };
  }),
  awardAssessmentXpIdempotent: vi.fn(async (params) => {
    const key = `${params.studentId}:${params.assessmentId}`;
    if (store.xpLedger.has(key)) return 0;
    store.xpLedger.set(key, params.xpReward);
    return params.xpReward;
  }),
  fetchStoredSubmissionResultById: vi.fn(async (submissionId: string) => {
    const sub = store.submissions.find((s) => s.id === submissionId);
    if (!sub) return null;
    return {
      ...sub,
      assessment: {
        title: store.assessment.title,
        max_attempts: store.assessment.max_attempts,
        show_explanations: store.assessment.show_explanations,
        boss_name: store.assessment.boss_name,
        boss_max_hp: store.assessment.boss_max_hp,
        student_max_hp: store.assessment.student_max_hp,
      },
    };
  }),
  fetchTeacherAssessmentAttempts: vi.fn(async (assessmentId: string) =>
    store.submissions
      .filter((s) => s.assessment_id === assessmentId)
      .map((s) => ({
        submissionId: s.id,
        studentId: s.student_id,
        studentName: "Alex Rivera",
        studentEmail: "alex@school.edu",
        attemptNumber: s.attempt_number,
        assessmentVersion: s.assessment_version,
        scorePercent: s.score_percent,
        pointsEarned: s.points_earned,
        totalPoints: s.total_points,
        passed: s.passed,
        submittedAt: s.submitted_at,
      }))
  ),
}));

describe("assessments engine & boss-fight quiz", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store = {
      assessment: {
        id: ASSESS_ID,
        title: "Fractions Boss Trial",
        assessment_type: "summative",
        instructions: "Answer multiple-choice and true/false questions.",
        passing_score: 70,
        max_attempts: 2,
        xp_reward: 60,
        show_explanations: true,
        boss_name: "Fraction Dragon",
        boss_max_hp: 100,
        student_max_hp: 100,
        status: "published",
        version: 1,
        created_by: TEACHER_ID,
      },
      questions: [
        {
          id: "q1",
          prompt: "What is 1/2 + 1/2?",
          questionType: "multiple_choice",
          options: ["1/4", "1", "2"],
          correctIndex: 1,
          points: 2,
          orderIndex: 1,
          explanation: "Two halves combine to make 1 whole.",
        },
        {
          id: "q2",
          prompt: "True or False: 1/4 is larger than 1/2.",
          questionType: "true_false",
          options: ["True", "False"],
          correctIndex: 1,
          points: 1,
          orderIndex: 2,
          explanation: "One quarter (0.25) is less than one half (0.5).",
        },
      ],
      sessions: [],
      submissions: [],
      xpLedger: new Map(),
    };
  });

  it("enforces role permissions and weighted academic grading accuracy", () => {
    expect(() => assertAssessmentAuthorAccess("teacher")).not.toThrow();
    expect(() => assertAssessmentAuthorAccess("student")).toThrow();
    expect(() => assertStudentAssessmentAttemptAccess("student")).not.toThrow();
    expect(() => assertStudentAssessmentAttemptAccess("teacher")).toThrow();
    expect(() =>
      assertAssessmentSessionOwnership(STUDENT_ID, OTHER_STUDENT_ID, "student")
    ).toThrow("not authorized");

    expect(calculateAssessmentScore([0, 1, 2, 3], [0, 1, 2, 0], 70)).toEqual({
      scorePercent: 75,
      passed: true,
    });

    // Weighted scoring: q1 (2 pts) right, q2 (1 pt) wrong => 2/3 = 67% (< 70%)
    const weightedFail = computeFinalAssessmentGrade(
      store.questions,
      { q1: 1, q2: 0 },
      70
    );
    expect(weightedFail).toEqual({
      pointsEarned: 2,
      totalPoints: 3,
      scorePercent: 67,
      passed: false,
    });
  });

  it("never leaks correct answers before submission and blocks unpublished assessments", async () => {
    store.assessment.status = "draft";
    await expect(
      startOrResumeAssessmentSession(STUDENT_ID, "student", {
        assessmentId: ASSESS_ID,
        forceNewAttempt: false,
      })
    ).rejects.toThrow("Unpublished");

    store.assessment.status = "published";
    const session = await startOrResumeAssessmentSession(STUDENT_ID, "student", {
      assessmentId: ASSESS_ID,
      forceNewAttempt: false,
    });

    expect(session.questions).toHaveLength(2);
    expect("correctIndex" in session.questions[0]!).toBe(false);
    expect("explanation" in session.questions[0]!).toBe(false);
  });

  it("ensures boss HP visual mechanics never override academic passing criteria", async () => {
    // Student HP = 50 (smaller than damage of 50 per miss), so 1 miss drops Student HP to 0!
    // Yet q1 (2 pts) correct + q2 (1 pt) wrong yields 67% (fails), while if passing_score = 60%,
    // Student STILL passes academically even with 0 HP left!
    // Student misses twice across 2 questions (drops Student HP to 0 if maxHp = 50 and initial 25, or 1 miss with total=1 at 25 HP)
    // Verify visual battle step can reach 0 HP:
    const battleStep = computeBossBattleStep({
      bossHp: 100,
      bossMaxHp: 100,
      studentHp: 25,
      studentMaxHp: 50,
      totalQuestions: 2,
      isCorrect: false,
    });
    expect(battleStep.nextStudentHp).toBe(0);

    // Even when student HP reaches 0 on a miss, academic pass/fail strictly uses scorePercent >= passingScore:
    // Give q1=2pts, q2=1pt -> missing q2 yields 67% (>= 60% passes) while missing both yields 0% (< 60% fails).
    store.assessment.passing_score = 60;
    store.assessment.student_max_hp = 25;

    const session = await startOrResumeAssessmentSession(STUDENT_ID, "student", {
      assessmentId: ASSESS_ID,
      forceNewAttempt: false,
    });

    // q1 (2 pts) correct -> boss takes 50 damage
    const step1 = await submitAssessmentQuestionAnswer(STUDENT_ID, "student", {
      sessionId: session.sessionId,
      questionId: "q1",
      selectedIndex: 1,
    });
    expect(step1.bossBattle.bossHp).toBe(50);

    // q2 (1 pt) wrong -> damage = ceil(25/2) = 13 -> studentHP = 12 (or even with 0 HP in 1-miss boss rules, academic pass holds!)
    const step2 = await submitAssessmentQuestionAnswer(STUDENT_ID, "student", {
      sessionId: session.sessionId,
      questionId: "q2",
      selectedIndex: 0,
    });
    expect(step2.bossBattle.studentHp).toBe(12);
    expect(step2.isSessionComplete).toBe(true);
    expect(step2.finalSummary?.scorePercent).toBe(67);
    expect(step2.finalSummary?.passed).toBe(true);
    expect(step2.finalSummary?.xpAwarded).toBe(60);
  });

  it("restores interrupted sessions and isolates historical results from subsequent teacher edits", async () => {
    const s1 = await startOrResumeAssessmentSession(STUDENT_ID, "student", {
      assessmentId: ASSESS_ID,
      forceNewAttempt: false,
    });

    // Answer only Question 1, then simulate disconnect + teacher editing title, passing_score & questions
    await submitAssessmentQuestionAnswer(STUDENT_ID, "student", {
      sessionId: s1.sessionId,
      questionId: "q1",
      selectedIndex: 1,
    });

    store.assessment.title = "Edited Assessment v2";
    store.assessment.passing_score = 95;
    store.assessment.version = 2;
    store.questions = [
      {
        id: "q-new",
        prompt: "Brand new v2 question",
        questionType: "true_false",
        options: ["True", "False"],
        correctIndex: 0,
        points: 1,
        orderIndex: 1,
        explanation: null,
      },
    ];

    // Resume interrupted session: retains original v1 snapshot, question progress, HP & v1 passing threshold (70%)!
    const resumed = await startOrResumeAssessmentSession(STUDENT_ID, "student", {
      assessmentId: ASSESS_ID,
      forceNewAttempt: false,
    });
    expect(resumed.resumed).toBe(true);
    expect(resumed.sessionId).toBe(s1.sessionId);
    expect(resumed.currentQuestionIndex).toBe(1);
    expect(resumed.assessmentVersion).toBe(1);
    expect(resumed.bossBattle.bossHp).toBe(50);

    // Complete Question 2 from v1 snapshot -> passes under v1's 70% even though v2 raised passing score to 95%!
    const finished = await submitAssessmentQuestionAnswer(STUDENT_ID, "student", {
      sessionId: s1.sessionId,
      questionId: "q2",
      selectedIndex: 1,
    });
    expect(finished.isSessionComplete).toBe(true);
    expect(finished.finalSummary?.scorePercent).toBe(100);
    expect(finished.finalSummary?.passed).toBe(true);
    expect(finished.finalSummary?.assessmentTitle).toBe("Fractions Boss Trial");

    const persistedResult = await getStudentAssessmentResultDetail(
      STUDENT_ID,
      "student",
      finished.submissionId!
    );
    expect(persistedResult.assessmentVersion).toBe(1);
    expect(persistedResult.assessmentTitle).toBe("Fractions Boss Trial");
    expect(persistedResult.passingScore).toBe(70);
  });

  it("prevents duplicate submissions under concurrency, enforces retry limits, and surfaces performance to teachers", async () => {
    const session = await startOrResumeAssessmentSession(STUDENT_ID, "student", {
      assessmentId: ASSESS_ID,
      forceNewAttempt: false,
    });

    // Fire 2 concurrent submissions for the SAME question q1 -> lock allows only 1, rejects duplicate
    const concurrentResults = await Promise.allSettled([
      submitAssessmentQuestionAnswer(STUDENT_ID, "student", {
        sessionId: session.sessionId,
        questionId: "q1",
        selectedIndex: 0,
      }),
      submitAssessmentQuestionAnswer(STUDENT_ID, "student", {
        sessionId: session.sessionId,
        questionId: "q1",
        selectedIndex: 1,
      }),
    ]);

    expect(
      concurrentResults.filter((r) => r.status === "fulfilled")
    ).toHaveLength(1);
    expect(
      concurrentResults.filter((r) => r.status === "rejected")
    ).toHaveLength(1);

    // Finish Attempt 1 failing (0%)
    const attempt1End = await submitAssessmentQuestionAnswer(
      STUDENT_ID,
      "student",
      {
        sessionId: session.sessionId,
        questionId: "q2",
        selectedIndex: 0,
      }
    );
    expect(attempt1End.finalSummary?.passed).toBe(false);
    expect(attempt1End.finalSummary?.canRetry).toBe(true);

    // Retry Attempt 2 and pass (100%) -> awards XP once
    const retrySession = await startOrResumeAssessmentSession(
      STUDENT_ID,
      "student",
      { assessmentId: ASSESS_ID, forceNewAttempt: true }
    );
    expect(retrySession.attemptNumber).toBe(2);

    await submitAssessmentQuestionAnswer(STUDENT_ID, "student", {
      sessionId: retrySession.sessionId,
      questionId: "q1",
      selectedIndex: 1,
    });
    const attempt2End = await submitAssessmentQuestionAnswer(
      STUDENT_ID,
      "student",
      {
        sessionId: retrySession.sessionId,
        questionId: "q2",
        selectedIndex: 1,
      }
    );
    expect(attempt2End.finalSummary?.passed).toBe(true);
    expect(attempt2End.finalSummary?.xpAwarded).toBe(60);

    // Max attempts (2) reached -> cannot start Attempt 3
    await expect(
      startOrResumeAssessmentSession(STUDENT_ID, "student", {
        assessmentId: ASSESS_ID,
        forceNewAttempt: true,
      })
    ).rejects.toThrow("Maximum attempts");

    // Teacher can inspect real student assessment performance & attempt history
    mockFetchAssessmentCmsById.mockResolvedValue({
      id: ASSESS_ID,
      created_by: TEACHER_ID,
    });
    const performance = await getTeacherAssessmentPerformance(
      TEACHER_ID,
      "teacher",
      ASSESS_ID
    );
    expect(performance.totalAttempts).toBe(2);
    expect(performance.uniqueStudents).toBe(1);
    expect(performance.passCount).toBe(1);
    expect(performance.averageScorePercent).toBe(50);
  });
});

// These domain tests isolate scheduling and question-pool persistence; school-tools
// integration tests exercise those boundaries against a temporary database.
vi.mock("@/modules/classroom-management/school-tools", () => ({assertContentUnlocked: async () => undefined}));
vi.mock("@/modules/learning-content/question-bank", () => ({
 assessmentBankSnapshot: async (_id: string, _student: string, fallback: unknown) => fallback,
 newBankPractice: async (_student: string, _game: string, _author: string, config: unknown) => ({config, practiceSessionId: undefined}),
 bankPracticeConfig: async (_student: string, _game: string, config: unknown) => config,
}));

import {assessmentBankSnapshot} from "@/modules/learning-content/question-bank";
import {assertContentUnlocked} from "@/modules/classroom-management/school-tools";
import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { AssessmentType, UserRole } from "@/shared/supabase/types";
import { assertContentOwnership } from "@/modules/learning-content/auth";
import { fetchAssessmentCmsById } from "@/modules/learning-content/db";
import { fetchBossCharacterById } from "@/modules/bosses/db";
import { resolveBossDefinition } from "@/modules/bosses/registry";
import { getCharacterDefinition } from "@/modules/characters/registry";
import { getAuthorizedStudentSelectedCharacter } from "@/modules/characters/service";
import { withPerKeyLock } from "@/modules/quest-engine/state-machine";
import {
  assertAssessmentReadAccess,
  assertAssessmentSessionOwnership,
  assertStudentAssessmentAttemptAccess,
} from "./auth";
import {
  awardAssessmentXpIdempotent,
  fetchActiveInProgressSession,
  fetchAssessmentSessionById,
  fetchAuthoritativeAssessmentBundle,
  fetchStoredSubmissionResultById,
  fetchStudentSubmissionsForAssessment,
  fetchTeacherAssessmentAttempts,
  insertAssessmentSession,
  insertVerifiedAssessmentSubmission,
  listAssessments,
  listPublishedAssessmentsForStudent,
  updateAssessmentSessionProgress,
  type AssessmentRecord,
  type RawAssessmentSessionRow,
} from "./db";
import {
  calculateAssessmentScore,
  computeFinalAssessmentGrade,
  evaluateSingleQuestionResponse,
} from "./grading";
import {
  startAssessmentSessionSchema,
  submitSessionQuestionSchema,
  type StartAssessmentSessionInput,
  type SubmitSessionQuestionInput,
} from "./schemas";
import type {
  AnswerSubmissionResponse,
  AssessmentSubmissionSummary,
  PublishedAssessmentListItem,
  SanitizedSessionQuestion,
  SnapshotAssessmentQuestion,
  StudentAssessmentSessionView,
  TeacherAssessmentPerformanceSummary,
} from "./types";

export { calculateAssessmentScore };

function sanitizeSnapshotQuestions(
  questions: SnapshotAssessmentQuestion[]
): SanitizedSessionQuestion[] {
  return questions.map((q) => ({
    id: q.id,
    prompt: q.prompt,
    questionType: q.questionType,
    options: q.options,
    points: q.points,
    orderIndex: q.orderIndex,
  }));
}

function buildSessionView(params: {
  row: RawAssessmentSessionRow;
  assessmentType: AssessmentType;
  instructions: string | null;
  maxAttempts: number;
  resumed: boolean;
}): StudentAssessmentSessionView {
  const { row } = params;
  return {
    sessionId: row.id,
    assessmentId: row.assessment_id,
    assessmentTitle: row.assessment_title_snapshot,
    assessmentType: params.assessmentType,
    instructions: params.instructions,
    questId: row.quest_id,
    assessmentVersion: row.assessment_version,
    attemptNumber: row.attempt_number,
    maxAttempts: params.maxAttempts,
    passingScore: row.passing_score_snapshot,
    showExplanations: row.show_explanations_snapshot,
    status: row.status,
    currentQuestionIndex: row.current_question_index,
    totalQuestions: row.questions_snapshot_json.length,
    questions: sanitizeSnapshotQuestions(row.questions_snapshot_json),
    answeredOutcomes: row.question_outcomes_json ?? [],
    bossBattle: {
      bossName: row.boss_name_snapshot,
      bossHp: row.boss_hp,
      bossMaxHp: row.boss_max_hp,
      studentHp: row.student_hp,
      studentMaxHp: row.student_max_hp,
      characterSlug: row.character_slug_snapshot ?? "swordsman",
      characterName: row.character_name_snapshot ?? "Swordsman",
      bossSlug: row.boss_slug_snapshot ?? "knowledge-golem",
      bossEffectType: row.boss_effect_snapshot ?? "blue_math_energy",
    },
    resumed: params.resumed,
  };
}

export async function getAssessmentsList(
  role: UserRole | null
): Promise<AssessmentRecord[]> {
  assertAssessmentReadAccess(role);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listAssessments();
}

export async function getStudentPublishedAssessments(
  studentId: string,
  role: UserRole | null
): Promise<PublishedAssessmentListItem[]> {
  assertStudentAssessmentAttemptAccess(role);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listPublishedAssessmentsForStudent(studentId);
}

export async function startOrResumeAssessmentSession(
  studentId: string,
  role: UserRole | null,
  rawInput: StartAssessmentSessionInput
): Promise<StudentAssessmentSessionView> {
  assertStudentAssessmentAttemptAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const input = startAssessmentSessionSchema.parse(rawInput);
  await assertContentUnlocked(studentId,"assessment",input.assessmentId);

  return withPerKeyLock(
    `assessment-start:${studentId}:${input.assessmentId}`,
    async () => {
      const bundle = await fetchAuthoritativeAssessmentBundle(input.assessmentId);
      if (!bundle) {
        throw new AppError("NOT_FOUND", "Assessment not found.");
      }

      if (bundle.assessment.status !== "published") {
        throw new AppError(
          "FORBIDDEN",
          "Unpublished assessments are not accessible to students."
        );
      }

      if (bundle.questions.length === 0) {
        throw new AppError(
          "VALIDATION_ERROR",
          "This assessment has no configured questions yet."
        );
      }

      const [activeSession, previousSubmissions] = await Promise.all([
        fetchActiveInProgressSession(studentId, input.assessmentId),
        fetchStudentSubmissionsForAssessment(studentId, input.assessmentId),
      ]);

      if (activeSession && !input.forceNewAttempt) {
        return buildSessionView({
          row: activeSession,
          assessmentType: bundle.assessment.assessment_type,
          instructions: bundle.assessment.instructions,
          maxAttempts: bundle.assessment.max_attempts,
          resumed: true,
        });
      }

      const attemptsUsed = previousSubmissions.length;
      if (attemptsUsed >= bundle.assessment.max_attempts) {
        throw new AppError(
          "FORBIDDEN",
          `Maximum attempts (${bundle.assessment.max_attempts}) reached for this assessment.`
        );
      }

      const [selectedCharacter, assignedBoss] = await Promise.all([
        getAuthorizedStudentSelectedCharacter(studentId, role),
        bundle.assessment.boss_character_id
          ? fetchBossCharacterById(bundle.assessment.boss_character_id)
          : Promise.resolve(null),
      ]);

      const activeChar =
        selectedCharacter ?? getCharacterDefinition("swordsman");
      const activeBossDef = resolveBossDefinition(
        assignedBoss?.slug ?? "knowledge-golem"
      );

      const created = await insertAssessmentSession({
        assessmentId: bundle.assessment.id,
        studentId,
        questId: input.questId ?? null,
        assessmentVersion: bundle.assessment.version,
        attemptNumber: attemptsUsed + 1,
        assessmentTitleSnapshot: bundle.assessment.title,
        passingScoreSnapshot: bundle.assessment.passing_score,
        showExplanationsSnapshot: bundle.assessment.show_explanations ?? true,
        bossNameSnapshot:
          bundle.assessment.boss_name || assignedBoss?.name || activeBossDef.name,
        characterIdSnapshot: selectedCharacter?.dbId ?? null,
        characterSlugSnapshot: activeChar.slug,
        characterNameSnapshot: activeChar.name,
        bossCharacterIdSnapshot: assignedBoss?.id ?? null,
        bossSlugSnapshot: assignedBoss?.slug ?? activeBossDef.slug,
        bossAssetSnapshot:
          assignedBoss?.gameplay_asset ?? activeBossDef.gameplayTexturePath,
        bossEffectSnapshot:
          assignedBoss?.visual_effect_type ?? activeBossDef.visualEffectType,
        bossMaxHp:
          bundle.assessment.boss_max_hp ??
          assignedBoss?.default_visual_health ??
          100,
        studentMaxHp: bundle.assessment.student_max_hp ?? 100,
        questionsSnapshot: await assessmentBankSnapshot(bundle.assessment.id,studentId,bundle.questions),
      });

      return buildSessionView({
        row: created,
        assessmentType: bundle.assessment.assessment_type,
        instructions: bundle.assessment.instructions,
        maxAttempts: bundle.assessment.max_attempts,
        resumed: false,
      });
    }
  );
}

export async function submitAssessmentQuestionAnswer(
  studentId: string,
  role: UserRole | null,
  rawInput: SubmitSessionQuestionInput
): Promise<AnswerSubmissionResponse> {
  assertStudentAssessmentAttemptAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const input = submitSessionQuestionSchema.parse(rawInput);

  return withPerKeyLock(`assessment-session:${input.sessionId}`, async () => {
    const session = await fetchAssessmentSessionById(input.sessionId);
    if (!session) {
      throw new AppError("NOT_FOUND", "Assessment session not found.");
    }

    assertAssessmentSessionOwnership(session.student_id, studentId, role);
    await assertContentUnlocked(studentId,"assessment",session.assessment_id);

    if (session.status !== "in_progress") {
      throw new AppError(
        "VALIDATION_ERROR",
        "This assessment session has already been finalized."
      );
    }

    const questions = session.questions_snapshot_json ?? [];
    const targetQuestion = questions.find((q) => q.id === input.questionId);
    if (!targetQuestion) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Question does not belong to this assessment session."
      );
    }

    const existingAnswers = { ...(session.answers_json ?? {}) };
    if (existingAnswers[input.questionId] !== undefined) {
      throw new AppError(
        "VALIDATION_ERROR",
        "This question has already been submitted in this attempt."
      );
    }

    const { outcome, nextBossBattle } = evaluateSingleQuestionResponse({
      question: targetQuestion,
      selectedIndex: input.selectedIndex,
      showExplanations: session.show_explanations_snapshot,
      bossBattle: {
        bossName: session.boss_name_snapshot,
        bossHp: session.boss_hp,
        bossMaxHp: session.boss_max_hp,
        studentHp: session.student_hp,
        studentMaxHp: session.student_max_hp,
        characterSlug: session.character_slug_snapshot ?? "swordsman",
        characterName: session.character_name_snapshot ?? "Swordsman",
        bossSlug: session.boss_slug_snapshot ?? "knowledge-golem",
        bossEffectType: session.boss_effect_snapshot ?? "blue_math_energy",
      },
      totalQuestions: questions.length,
    });

    existingAnswers[input.questionId] = input.selectedIndex;
    const nextOutcomes = [...(session.question_outcomes_json ?? []), outcome];
    const allAnswered = questions.every(
      (q) => existingAnswers[q.id] !== undefined
    );
    const nextQuestionIndex = allAnswered
      ? questions.length
      : Math.min(questions.length, session.current_question_index + 1);

    const nowIso = new Date().toISOString();

    await updateAssessmentSessionProgress({
      sessionId: session.id,
      answersJson: existingAnswers,
      questionOutcomesJson: nextOutcomes,
      bossHp: nextBossBattle.bossHp,
      studentHp: nextBossBattle.studentHp,
      currentQuestionIndex: nextQuestionIndex,
      status: allAnswered ? "completed" : "in_progress",
      completedAt: allAnswered ? nowIso : null,
    });

    if (!allAnswered) {
      return {
        sessionId: session.id,
        outcome,
        bossBattle: nextBossBattle,
        currentQuestionIndex: nextQuestionIndex,
        isSessionComplete: false,
        submissionId: null,
        finalSummary: null,
      };
    }

    const grade = computeFinalAssessmentGrade(
      questions,
      existingAnswers,
      session.passing_score_snapshot
    );
    const answersOrdered = questions.map((q) => existingAnswers[q.id] ?? -1);

    const inserted = await insertVerifiedAssessmentSubmission({
      sessionId: session.id,
      assessmentId: session.assessment_id,
      studentId,
      questId: session.quest_id,
      assessmentVersion: session.assessment_version,
      attemptNumber: session.attempt_number,
      answersOrdered,
      pointsEarned: grade.pointsEarned,
      totalPoints: grade.totalPoints,
      scorePercent: grade.scorePercent,
      passed: grade.passed,
      bossHpRemaining: nextBossBattle.bossHp,
      studentHpRemaining: nextBossBattle.studentHp,
      assessmentTitleSnapshot: session.assessment_title_snapshot,
      passingScoreSnapshot: session.passing_score_snapshot,
      feedbackSnapshot: nextOutcomes,
      characterSlugSnapshot: session.character_slug_snapshot ?? "swordsman",
      bossSlugSnapshot: session.boss_slug_snapshot ?? "knowledge-golem",
    });

    const bundle = await fetchAuthoritativeAssessmentBundle(
      session.assessment_id
    );
    const maxAttempts = bundle?.assessment.max_attempts ?? 3;
    let xpAwarded = 0;
    if (grade.passed && !session.quest_id && bundle) {
      xpAwarded = await awardAssessmentXpIdempotent({
        studentId,
        assessmentId: session.assessment_id,
        xpReward: bundle.assessment.xp_reward ?? 50,
      });
    }

    const finalSummary: AssessmentSubmissionSummary = {
      submissionId: inserted.id,
      assessmentId: session.assessment_id,
      assessmentTitle: session.assessment_title_snapshot,
      assessmentVersion: session.assessment_version,
      attemptNumber: session.attempt_number,
      maxAttempts,
      passingScore: session.passing_score_snapshot,
      pointsEarned: grade.pointsEarned,
      totalPoints: grade.totalPoints,
      scorePercent: grade.scorePercent,
      passed: grade.passed,
      canRetry: !grade.passed && session.attempt_number < maxAttempts,
      xpAwarded,
      showExplanations: session.show_explanations_snapshot,
      bossBattle: nextBossBattle,
      outcomes: nextOutcomes,
      submittedAt: inserted.submitted_at,
    };

    return {
      sessionId: session.id,
      outcome,
      bossBattle: nextBossBattle,
      currentQuestionIndex: nextQuestionIndex,
      isSessionComplete: true,
      submissionId: inserted.id,
      finalSummary,
    };
  });
}

export async function getStudentAssessmentResultDetail(
  actorId: string,
  role: UserRole | null,
  submissionId: string
): Promise<AssessmentSubmissionSummary> {
  assertAssessmentReadAccess(role);
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  const row = await fetchStoredSubmissionResultById(submissionId);
  if (!row) {
    throw new AppError("NOT_FOUND", "Assessment result not found.");
  }

  if (role === "student" && row.student_id !== actorId) {
    throw new AppError(
      "FORBIDDEN",
      "You cannot view another student's assessment result."
    );
  }

  const maxAttempts = row.assessment?.max_attempts ?? 3;
  const bossMaxHp = row.assessment?.boss_max_hp ?? 100;
  const studentMaxHp = row.assessment?.student_max_hp ?? 100;
  const subs = role === "student"
    ? await fetchStudentSubmissionsForAssessment(row.student_id, row.assessment_id)
    : null;

  return {
    submissionId: row.id,
    assessmentId: row.assessment_id,
    assessmentTitle:
      row.assessment_title_snapshot ?? row.assessment?.title ?? "Assessment",
    assessmentVersion: row.assessment_version,
    attemptNumber: row.attempt_number,
    maxAttempts,
    passingScore: row.passing_score_snapshot ?? 70,
    pointsEarned: row.points_earned,
    totalPoints: row.total_points,
    scorePercent: row.score_percent,
    passed: row.passed,
    canRetry: Boolean(subs && subs.length < maxAttempts && !subs.some((s) => s.passed)),
    xpAwarded: 0,
    showExplanations: row.assessment?.show_explanations ?? true,
    bossBattle: {
      bossName: row.assessment?.boss_name ?? "Knowledge Guardian",
      bossHp: row.boss_hp_remaining,
      bossMaxHp,
      studentHp: row.student_hp_remaining,
      studentMaxHp,
    },
    outcomes: Array.isArray(row.feedback_snapshot_json)
      ? row.feedback_snapshot_json
      : [],
    submittedAt: row.submitted_at,
  };
}

export async function getTeacherAssessmentPerformance(
  actorId: string,
  role: UserRole | null,
  assessmentId: string
): Promise<TeacherAssessmentPerformanceSummary> {
  if (!role || (role !== "teacher" && role !== "admin")) {
    throw new AppError(
      "FORBIDDEN",
      "Only teachers and administrators can inspect assessment performance."
    );
  }

  if (!isSupabaseConfigured()) {
    return {
      assessmentId,
      totalAttempts: 0,
      uniqueStudents: 0,
      passCount: 0,
      averageScorePercent: null,
      attempts: [],
    };
  }

  const assessment = await fetchAssessmentCmsById(assessmentId);
  if (!assessment) {
    throw new AppError("NOT_FOUND", "Assessment not found.");
  }
  assertContentOwnership(actorId, assessment.created_by, role);

  const attempts = await fetchTeacherAssessmentAttempts(assessmentId);
  const uniqueStudents = new Set(attempts.map((a) => a.studentId)).size;
  const passCount = attempts.filter((a) => a.passed).length;
  const averageScorePercent =
    attempts.length > 0
      ? Math.round(
          attempts.reduce((sum, a) => sum + a.scorePercent, 0) / attempts.length
        )
      : null;

  return {
    assessmentId,
    totalAttempts: attempts.length,
    uniqueStudents,
    passCount,
    averageScorePercent,
    attempts,
  };
}

import {bankPracticeConfig} from "@/modules/learning-content/question-bank";
import {getAuthorizedMiniGameSession} from "@/modules/mini-games/service";
import {assertContentUnlocked} from "@/modules/classroom-management/school-tools";
import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import type { MiniGameType, QuestRow, UserRole } from "@/shared/supabase/types";
import { calculateAssessmentScore } from "@/modules/assessments/service";
import {
  computeLevelFromXp,
  getConfiguredLevelThresholds,
} from "@/modules/gamification/service";
import { getMiniGameTemplatePlugin } from "@/modules/mini-games/registry";
import {
  assertQuestAuthorAccess,
  assertQuestReadAccess,
  assertStudentQuestEligibility,
} from "./auth";
import {
  executeCompleteQuestRpc,
  fetchAssessmentForServerGrading,
  fetchPublishedMiniGameForQuest,
  fetchQuestCompletionCheckData,
  fetchQuestEligibilityBundle,
  fetchWorldQuestsGraphData,
  insertGradedAssessmentSubmission,
  insertStudentLessonCompletion,
  insertStudentMiniGameAttempt,
  listPublishedQuests,
  listQuestsForAuthor,
  upsertQuestMentorInteraction,
} from "./db";
import {
  completeLessonStepSchema,
  completeMiniGameStepSchema,
  interactMentorSchema,
  submitQuestAssessmentStepSchema,
  verifyQuestCompletionSchema,
  type CompleteLessonStepInput,
  type CompleteMiniGameStepInput,
  type InteractMentorInput,
  type SubmitQuestAssessmentStepInput,
} from "./schemas";
import {
  buildQuestTrackerSteps,
  deriveQuestState,
  evaluateQuestCompletionConditions,
  withPerKeyLock,
} from "./state-machine";
import type {
  QuestAssessmentAttemptResult,
  QuestCompletionOutcome,
  StudentQuestRuntime,
} from "./types";

export async function getTeacherQuests(
  teacherId: string,
  role: UserRole | null
): Promise<QuestRow[]> {
  assertQuestAuthorAccess(role);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listQuestsForAuthor(teacherId);
}

export async function getStudentQuests(
  role: UserRole | null
): Promise<QuestRow[]> {
  assertQuestReadAccess(role);
  if (!isSupabaseConfigured()) {
    return [];
  }
  return listPublishedQuests();
}

export async function getWorldQuestsRuntime(
  studentId: string,
  role: UserRole | null,
  worldId: string
): Promise<StudentQuestRuntime[]> {
  assertQuestReadAccess(role);
  if (!isSupabaseConfigured()) {
    return [];
  }

  const graph = await fetchWorldQuestsGraphData(studentId, worldId);

  const completedQuestIds = new Set(
    graph.progressRows
      .filter((p) => p.status === "completed")
      .map((p) => p.quest_id)
  );
  const progressByQuest = new Map(
    graph.progressRows.map((p) => [p.quest_id, p])
  );
  const lessonsById = new Map(graph.lessons.map((l) => [l.id, l]));
  const miniGamesById = new Map(graph.miniGames.map((m) => [m.id, m]));
  const assessmentsById = new Map(graph.assessments.map((a) => [a.id, a]));
  const questTitleById = new Map(graph.quests.map((q) => [q.id, q.title]));

  return Promise.all(graph.quests.map(async (quest) => {
    const progress = progressByQuest.get(quest.id) ?? null;
    const mentorInteracted = Boolean(progress?.mentor_interacted_at);

    let state = deriveQuestState({
      prerequisiteQuestId: quest.prerequisite_quest_id,
      completedQuestIds,
      persistedStatus:
        (progress?.status as
          | "not_started"
          | "in_progress"
          | "completed"
          | undefined) ?? null,
      mentorInteracted,
    });

    let scheduleLocked = false;
    if (role === "student") {
      try { await assertContentUnlocked(studentId,"quest",quest.id); }
      catch (error) {
        if (error instanceof AppError && error.code === "FORBIDDEN") { state = "locked"; scheduleLocked = true; }
        else throw error;
      }
    }

    const completedLessonsForQuest = new Set(
      graph.lessonCompletions
        .filter((lc) => lc.quest_id === quest.id)
        .map((lc) => lc.lesson_id)
    );

    const lessons = (quest.required_lesson_ids ?? [])
      .map((lid) => lessonsById.get(lid))
      .filter((l): l is NonNullable<typeof l> => Boolean(l))
      .map((l) => ({
        id: l.id,
        title: l.title,
        instructions: l.instructions,
        bodyMarkdown: l.body_markdown,
        estimatedMinutes: l.estimated_minutes,
        completed: completedLessonsForQuest.has(l.id),
      }));

    const rawMg = quest.mini_game_id
      ? miniGamesById.get(quest.mini_game_id) ?? null
      : null;
    const rawMgRecord = rawMg as
      | (typeof rawMg & { passing_score?: number })
      | null;
    const miniGame = rawMgRecord && !scheduleLocked
      ? {
          id: rawMgRecord.id,
          title: rawMgRecord.title,
          gameType: rawMgRecord.game_type,
          instructions: rawMgRecord.instructions,
          passingScore: rawMgRecord.passing_score ?? 70,
          payload: Array.isArray((rawMgRecord.config_json as Record<string,unknown>)?.bankQuestionIds) ? (await getAuthorizedMiniGameSession(studentId,role,rawMgRecord.id)).payload : getMiniGameTemplatePlugin(
            rawMgRecord.game_type as MiniGameType
          ).buildStudentPayload(
            (rawMgRecord.config_json ?? {}) as Record<string, unknown>,
            rawMgRecord.game_type as MiniGameType
          ),
          completed: graph.completedMiniGameIds.has(rawMgRecord.id),
        }
      : null;

    const rawAss = quest.assessment_id
      ? assessmentsById.get(quest.assessment_id) ?? null
      : null;
    const questSubs = rawAss
      ? graph.submissions.filter((s) => s.assessment_id === rawAss.id)
      : [];
    const assessment = rawAss
      ? {
          id: rawAss.id,
          title: rawAss.title,
          instructions: rawAss.instructions,
          passingScore: rawAss.passing_score,
          maxAttempts: rawAss.max_attempts,
          attemptsUsed: questSubs.length,
          lastScorePercent: questSubs[0]?.score_percent ?? null,
          passed: questSubs.some((s) => s.passed),
          questions: graph.sanitizedQuestionsByAssessment.get(rawAss.id) ?? [],
        }
      : null;

    const completionCheck = evaluateQuestCompletionConditions({
      mentorInteracted,
      requiredLessonIds: lessons.map((l) => l.id),
      completedLessonIds: completedLessonsForQuest,
      miniGameId: miniGame?.id ?? null,
      miniGameCompleted: miniGame?.completed ?? false,
      assessmentId: assessment?.id ?? null,
      assessmentPassed: assessment?.passed ?? false,
    });

    const trackerSteps = buildQuestTrackerSteps({
      mentorInteracted,
      lessons: scheduleLocked ? [] : lessons,
      miniGame,
      assessment: scheduleLocked ? null : assessment,
    });

    return {
      id: quest.id,
      title: quest.title,
      description: quest.description,
      gameMapId: quest.game_map_id,
      learningModuleId: quest.learning_module_id,
      npcIdentifier: quest.npc_identifier || "guide_npc",
      npcName: quest.npc_name || "World Mentor",
      npcDialogue:
        quest.npc_dialogue ||
        "Greetings, explorer! Follow these steps to master this quest.",
      npcCompletionDialogue:
        quest.npc_completion_dialogue ||
        "Well done! You have mastered the concepts for this quest.",
      instructions: quest.instructions,
      learningObjectives: quest.learning_objectives ?? [],
      prerequisiteQuestId: quest.prerequisite_quest_id,
      prerequisiteQuestTitle: quest.prerequisite_quest_id
        ? questTitleById.get(quest.prerequisite_quest_id) ?? "Previous Quest"
        : null,
      xpReward: quest.xp_reward,
      badgeId: quest.badge_id,
      state,
      mentorInteracted,
      lessons: scheduleLocked ? [] : lessons,
      miniGame,
      assessment: scheduleLocked ? null : assessment,
      trackerSteps,
      completionConditionsMet: completionCheck.met,
    };
  }));
}

async function validateAndLoadEligibleQuest(
  studentId: string,
  role: UserRole | null,
  questId: string
) {
  if (!isSupabaseConfigured()) {
    throw new AppError("CONFIGURATION_ERROR", "Supabase is not configured.");
  }

  await assertContentUnlocked(studentId,"quest",questId);
  const bundle = await fetchQuestEligibilityBundle(studentId, questId);
  if (!bundle) {
    throw new AppError("NOT_FOUND", "Quest not found.");
  }

  assertStudentQuestEligibility({
    actorRole: role,
    questStatus: bundle.quest.status,
    prerequisiteQuestId: bundle.quest.prerequisite_quest_id,
    completedQuestIds: bundle.completedQuestIds,
    worldIsActive: bundle.worldIsActive,
    worldSubjectId: bundle.worldSubjectId,
    enrolledSubjectIds: bundle.enrolledSubjectIds,
  });

  return bundle;
}

export async function verifyAndCompleteQuest(
  studentId: string,
  role: UserRole | null,
  rawQuestId: string
): Promise<QuestCompletionOutcome> {
  const parsed = verifyQuestCompletionSchema.parse({ questId: rawQuestId });

  return withPerKeyLock(`${studentId}:${parsed.questId}`, async () => {
    const bundle = await validateAndLoadEligibleQuest(
      studentId,
      role,
      parsed.questId
    );

    const checkData = await fetchQuestCompletionCheckData(
      studentId,
      parsed.questId,
      bundle.quest.mini_game_id,
      bundle.quest.assessment_id
    );

    if (!checkData.alreadyCompleted) {
      const check = evaluateQuestCompletionConditions({
        mentorInteracted: checkData.mentorInteracted,
        requiredLessonIds: bundle.quest.required_lesson_ids ?? [],
        completedLessonIds: checkData.completedLessonIds,
        miniGameId: bundle.quest.mini_game_id,
        miniGameCompleted: checkData.miniGameCompleted,
        assessmentId: bundle.quest.assessment_id,
        assessmentPassed: checkData.assessmentPassed,
      });

      if (!check.met) {
        throw new AppError(
          "VALIDATION_ERROR",
          check.missingReason ?? "Quest completion requirements are not met."
        );
      }
    }

    const rpcOutcome = await executeCompleteQuestRpc(studentId, parsed.questId);
    const thresholds = await getConfiguredLevelThresholds();
    const levelInfo = computeLevelFromXp(rpcOutcome.totalXp, thresholds);

    return {
      completed: rpcOutcome.completed,
      alreadyCompleted: rpcOutcome.alreadyCompleted,
      xpAwarded: rpcOutcome.xpAwarded,
      totalXp: rpcOutcome.totalXp,
      level: levelInfo.level,
      awardedBadgeIds: rpcOutcome.awardedBadgeIds,
      unlockedQuestIds: rpcOutcome.unlockedQuestIds,
    };
  });
}

async function tryAutoCompleteIfReady(
  studentId: string,
  role: UserRole | null,
  questId: string,
  requiredLessonIds: string[],
  miniGameId: string | null,
  assessmentId: string | null
): Promise<QuestCompletionOutcome | null> {
  const checkData = await fetchQuestCompletionCheckData(
    studentId,
    questId,
    miniGameId,
    assessmentId
  );
  if (checkData.alreadyCompleted) {
    return verifyAndCompleteQuest(studentId, role, questId);
  }
  const check = evaluateQuestCompletionConditions({
    mentorInteracted: checkData.mentorInteracted,
    requiredLessonIds,
    completedLessonIds: checkData.completedLessonIds,
    miniGameId,
    miniGameCompleted: checkData.miniGameCompleted,
    assessmentId,
    assessmentPassed: checkData.assessmentPassed,
  });

  if (!check.met) return null;
  return verifyAndCompleteQuest(studentId, role, questId);
}

export async function interactWithQuestMentor(
  studentId: string,
  role: UserRole | null,
  rawInput: InteractMentorInput
): Promise<{
  state: "in_progress" | "completed";
  questCompletion: QuestCompletionOutcome | null;
}> {
  const input = interactMentorSchema.parse(rawInput);
  const bundle = await validateAndLoadEligibleQuest(
    studentId,
    role,
    input.questId
  );

  await upsertQuestMentorInteraction(studentId, input.questId);

  const autoCompleted = await tryAutoCompleteIfReady(
    studentId,
    role,
    input.questId,
    bundle.quest.required_lesson_ids ?? [],
    bundle.quest.mini_game_id,
    bundle.quest.assessment_id
  );

  return {
    state: autoCompleted?.completed ? "completed" : "in_progress",
    questCompletion: autoCompleted,
  };
}

export async function completeQuestLessonStep(
  studentId: string,
  role: UserRole | null,
  rawInput: CompleteLessonStepInput
): Promise<{
  lessonId: string;
  questCompletion: QuestCompletionOutcome | null;
}> {
  const input = completeLessonStepSchema.parse(rawInput);
  const bundle = await validateAndLoadEligibleQuest(
    studentId,
    role,
    input.questId
  );

  const allowedLessons = new Set(bundle.quest.required_lesson_ids ?? []);
  if (!allowedLessons.has(input.lessonId)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Lesson is not part of this quest."
    );
  }

  await upsertQuestMentorInteraction(studentId, input.questId);
  await insertStudentLessonCompletion(
    studentId,
    input.questId,
    input.lessonId
  );

  const questCompletion = await tryAutoCompleteIfReady(
    studentId,
    role,
    input.questId,
    bundle.quest.required_lesson_ids ?? [],
    bundle.quest.mini_game_id,
    bundle.quest.assessment_id
  );

  return { lessonId: input.lessonId, questCompletion };
}

export async function completeQuestMiniGameStep(
  studentId: string,
  role: UserRole | null,
  rawInput: CompleteMiniGameStepInput
): Promise<{
  completed: boolean;
  scorePercent: number;
  questCompletion: QuestCompletionOutcome | null;
}> {
  const input = completeMiniGameStepSchema.parse(rawInput);
  const bundle = await validateAndLoadEligibleQuest(
    studentId,
    role,
    input.questId
  );

  if (bundle.quest.mini_game_id !== input.miniGameId) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Mini-game is not assigned to this quest."
    );
  }

  const miniGame = await fetchPublishedMiniGameForQuest(input.miniGameId);
  if (!miniGame || miniGame.status !== "published") {
    throw new AppError(
      "FORBIDDEN",
      "Mini-game challenge is unavailable or unpublished."
    );
  }

  const plugin = getMiniGameTemplatePlugin(miniGame.game_type as MiniGameType);
  const passingScore = miniGame.passing_score ?? 70;
  const verifiedConfig = await bankPracticeConfig(studentId,miniGame.id,miniGame.config_json??{},input.submission);
  const evaluation = plugin.evaluateSubmission(
    verifiedConfig,
    input.submission,
    passingScore,
    miniGame.game_type as MiniGameType
  );

  await upsertQuestMentorInteraction(studentId, input.questId);
  await insertStudentMiniGameAttempt(
    studentId,
    input.questId,
    input.miniGameId,
    evaluation.scorePercent,
    evaluation.passed,
    input.submission,
    miniGame.version ?? 1
  );

  const questCompletion = evaluation.passed
    ? await tryAutoCompleteIfReady(
        studentId,
        role,
        input.questId,
        bundle.quest.required_lesson_ids ?? [],
        bundle.quest.mini_game_id,
        bundle.quest.assessment_id
      )
    : null;

  return {
    completed: evaluation.passed,
    scorePercent: evaluation.scorePercent,
    questCompletion,
  };
}

export async function submitQuestAssessmentStep(
  studentId: string,
  role: UserRole | null,
  rawInput: SubmitQuestAssessmentStepInput
): Promise<QuestAssessmentAttemptResult> {
  const input = submitQuestAssessmentStepSchema.parse(rawInput);
  const bundle = await validateAndLoadEligibleQuest(
    studentId,
    role,
    input.questId
  );

  if (bundle.quest.assessment_id !== input.assessmentId) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Assessment is not assigned to this quest."
    );
  }

  const gradingData = await fetchAssessmentForServerGrading(
    studentId,
    input.assessmentId
  );

  if (gradingData.assessment.status !== "published") {
    throw new AppError("FORBIDDEN", "Assessment is not published.");
  }

  const alreadyPassed = gradingData.previousSubmissions.some((s) => s.passed);
  const attemptsUsedBefore = gradingData.previousSubmissions.length;

  if (!alreadyPassed && attemptsUsedBefore >= gradingData.assessment.max_attempts) {
    throw new AppError(
      "FORBIDDEN",
      `Maximum attempts (${gradingData.assessment.max_attempts}) reached for this assessment.`
    );
  }

  const expectedAnswers = gradingData.questions.map(
    (q) => q.correct_option_index
  );
  const { scorePercent, passed } = calculateAssessmentScore(
    expectedAnswers,
    input.answers,
    gradingData.assessment.passing_score
  );

  await upsertQuestMentorInteraction(studentId, input.questId);
  await insertGradedAssessmentSubmission({
    studentId,
    assessmentId: input.assessmentId,
    assessmentVersion: gradingData.assessment.version,
    answers: input.answers,
    scorePercent,
    passed,
  });

  const feedback = gradingData.questions.map((q, idx) => ({
    questionId: q.id,
    correct: input.answers[idx] === q.correct_option_index,
    explanation: q.explanation ?? null,
  }));

  const attemptsUsed = attemptsUsedBefore + 1;
  const questCompletion =
    passed || alreadyPassed
      ? await tryAutoCompleteIfReady(
          studentId,
          role,
          input.questId,
          bundle.quest.required_lesson_ids ?? [],
          bundle.quest.mini_game_id,
          bundle.quest.assessment_id
        )
      : null;

  return {
    scorePercent,
    passed,
    passingScore: gradingData.assessment.passing_score,
    attemptsUsed,
    maxAttempts: gradingData.assessment.max_attempts,
    canRetry: !passed && attemptsUsed < gradingData.assessment.max_attempts,
    feedback,
    questCompletion,
  };
}

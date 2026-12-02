import { describe, expect, it } from "vitest";
import {
  createAdminClassroomSchema,
  createGradeLevelSchema,
  createSubjectSchema,
  createWorldSchema,
} from "@/modules/academic-management/schemas";
import {
  assertAuthorizedProvisioning,
  assertAuthenticated,
} from "@/modules/authentication/auth";
import {
  computeFinalAssessmentGrade,
  evaluateSingleQuestionResponse,
} from "@/modules/assessments/grading";
import type { SnapshotAssessmentQuestion } from "@/modules/assessments/types";
import { computePlayerMovement } from "@/modules/game-engine/entities/PlayerController";
import starterMeadow from "../../public/maps/starter-meadow.json";
import { tiledMapSchema, type TiledMapDefinition } from "@/modules/game-engine/schemas";
import { TilemapSystem } from "@/modules/game-engine/systems/TilemapSystem";
import {
  computeLevelFromXp,
  DEFAULT_GAMIFICATION_LIMITS,
  evaluateEligibleBadgeIds,
  validateRewardWithinAdminLimit,
} from "@/modules/gamification/rules";
import {
  validateAssessmentBeforePublish,
  validateLessonBeforePublish,
  validateMiniGameBeforePublish,
  validateQuestBeforePublish,
  validateUnitBeforePublish,
} from "@/modules/learning-content/validation";
import { getMiniGameTemplatePlugin } from "@/modules/mini-games/registry";
import {
  buildAssessmentPerformanceTrend,
  calculateAssessmentSummaryStats,
  calculateCompletionPercent,
} from "@/modules/progress-monitoring/calculations";
import {
  deriveQuestState,
  evaluateQuestCompletionConditions,
  resolveNextMentorStage,
} from "@/modules/quest-engine/state-machine";
import { assertStudentWorldAuthorized } from "@/modules/student/auth";
import {
  getRoleHomeRoute,
  isRouteAllowedForRole,
} from "@/modules/system-security/auth";

describe("end-to-end educational platform workflow", () => {
  it("executes the full verified workflow from Admin setup -> Teacher CMS -> Student gameplay -> Rewards -> Teacher analytics", () => {
    const GRADE_ID = "00000000-0000-4000-8000-000000000010";
    const SUBJ_ID = "00000000-0000-4000-8000-000000000020";
    const TEACHER_ID = "00000000-0000-4000-8000-000000000030";
    const YEAR_ID = "00000000-0000-4000-8000-000000000040";
    const WORLD_ID = "00000000-0000-4000-8000-000000000050";
    const UNIT_ID = "00000000-0000-4000-8000-000000000060";
    const LESSON_ID = "00000000-0000-4000-8000-000000000070";
    const MINIGAME_ID = "00000000-0000-4000-8000-000000000080";
    const ASSESS_ID = "00000000-0000-4000-8000-000000000090";
    const QUEST_ID = "00000000-0000-4000-8000-000000000100";

    // 1. Admin configures grade level, subject, classroom, world, and enforces role provisioning
    expect(() => assertAuthorizedProvisioning("admin", "teacher")).not.toThrow();
    expect(() => assertAuthorizedProvisioning("student", "admin")).toThrow();
    expect(getRoleHomeRoute("admin")).toBe("/admin/overview");
    expect(getRoleHomeRoute("teacher")).toBe("/teacher/overview");
    expect(getRoleHomeRoute("student")).toBe("/student/home");
    expect(isRouteAllowedForRole("/admin/users", "student")).toBe(false);

    expect(
      createGradeLevelSchema.safeParse({
        code: "G5",
        name: "Grade 5",
        sortOrder: 5,
      }).success
    ).toBe(true);
    expect(
      createSubjectSchema.safeParse({
        code: "MATH5",
        name: "Mathematics",
        gradeLevelIds: [GRADE_ID],
      }).success
    ).toBe(true);
    expect(
      createAdminClassroomSchema.safeParse({
        name: "Grade 5 — Section A",
        joinCode: "MTH5A1",
        teacherId: TEACHER_ID,
        gradeLevelId: GRADE_ID,
        subjectId: SUBJ_ID,
        schoolYearId: YEAR_ID,
      }).success
    ).toBe(true);
    expect(
      createWorldSchema.safeParse({
        slug: "fraction-meadow",
        title: "Fraction Meadow",
        subjectId: SUBJ_ID,
        tiledMapPath: "/maps/starter-meadow.json",
      }).success
    ).toBe(true);

    // 2. Teacher authors & publishes unit, lesson, mini-game, assessment, and quest within admin XP caps
    validateUnitBeforePublish({
      title: "Equivalent Fractions",
      subject_id: SUBJ_ID,
      grade_level_id: GRADE_ID,
      objectives: ["Identify equivalent fractions"],
    });
    validateLessonBeforePublish({
      module_id: UNIT_ID,
      instructions: "Read the guide carefully.",
      body_markdown: "Multiplying numerator and denominator by the same nonzero integer yields an equivalent fraction.",
    });
    validateMiniGameBeforePublish({
      items: [
        { prompt: "1/2", answer: "2/4" },
        { prompt: "1/3", answer: "2/6" },
      ],
    });
    validateAssessmentBeforePublish({
      questions: [{ choices: ["True", "False"], correctIndex: 0 }],
    });
    validateQuestBeforePublish({
      learning_module_id: UNIT_ID,
      game_map_id: WORLD_ID,
      npc_dialogue: "Welcome! Learn about fractions first.",
      required_lesson_ids: [LESSON_ID],
      mini_game_id: MINIGAME_ID,
      assessment_id: ASSESS_ID,
    });
    validateRewardWithinAdminLimit({
      sourceType: "quest",
      xpAmount: 150,
      limits: DEFAULT_GAMIFICATION_LIMITS,
    });

    // 3. Student enters authorized 2D world -> Phaser tilemap & physics
    assertAuthenticated({
      userId: "student-1",
      email: "student1@school.edu",
      profile: {
        id: "student-1",
        email: "student1@school.edu",
        full_name: "Student One",
        role: "student",
        avatar_url: null,
        is_active: true,
        created_at: "",
        updated_at: "",
      },
    });
    assertStudentWorldAuthorized({
      worldIsActive: true,
      worldSubjectId: SUBJ_ID,
      enrolledSubjectIds: new Set([SUBJ_ID]),
      assignedWorldIds: new Set(),
      worldId: WORLD_ID,
    });

    const mapParsed = tiledMapSchema.parse(starterMeadow) as TiledMapDefinition;
    const entities = new TilemapSystem(mapParsed).extractEntities();
    expect(entities.npcs.length).toBeGreaterThanOrEqual(1);
    expect(
      computePlayerMovement({ left: false, right: true, jump: false }, true)
        .animation
    ).toBe("player-walk");

    // 4. Student interacts with NPC -> completes lesson -> completes server-verified mini-game
    expect(
      deriveQuestState({
        prerequisiteQuestId: null,
        completedQuestIds: new Set(),
        persistedStatus: null,
        mentorInteracted: false,
      })
    ).toBe("available");

    const mgPlugin = getMiniGameTemplatePlugin("matching");
    const mgConfig = {
      items: [
        { prompt: "1/2", answer: "2/4" },
        { prompt: "1/3", answer: "2/6" },
      ],
    };
    const mgPayload = mgPlugin.buildStudentPayload(mgConfig);
    expect(mgPayload.template).toBe("matching");

    const mgResult = mgPlugin.evaluateSubmission(
      mgConfig,
      {
        template: "matching",
        matches: { "pair-1": "2/4", "pair-2": "2/6" },
      },
      70
    );
    expect(mgResult.passed).toBe(true);

    // 5. Student takes Boss-Fight Assessment (MC + True/False)
    const questions: SnapshotAssessmentQuestion[] = [
      {
        id: "q1",
        prompt: "Which fraction equals 1/2?",
        questionType: "multiple_choice",
        options: ["1/3", "2/4", "3/4"],
        correctIndex: 1,
        points: 1,
        orderIndex: 1,
        explanation: "2/4 simplifies to 1/2.",
      },
      {
        id: "q2",
        prompt: "True or False: 2/6 equals 1/3.",
        questionType: "true_false",
        options: ["True", "False"],
        correctIndex: 0,
        points: 1,
        orderIndex: 2,
        explanation: "Dividing top and bottom by 2 gives 1/3.",
      },
    ];

    const step1 = evaluateSingleQuestionResponse({
      question: questions[0]!,
      selectedIndex: 1,
      showExplanations: true,
      bossBattle: {
        bossName: "Fraction Guardian",
        bossHp: 100,
        bossMaxHp: 100,
        studentHp: 100,
        studentMaxHp: 100,
      },
      totalQuestions: 2,
    });
    expect(step1.outcome.correct).toBe(true);
    expect(step1.nextBossBattle.bossHp).toBe(50);

    const finalGrade = computeFinalAssessmentGrade(
      questions,
      { q1: 1, q2: 0 },
      70
    );
    expect(finalGrade).toEqual({
      pointsEarned: 2,
      totalPoints: 2,
      scorePercent: 100,
      passed: true,
    });

    // 6. Backend verifies Quest Completion & Gamification XP/Level/Achievements
    const questCheck = evaluateQuestCompletionConditions({
      mentorInteracted: true,
      requiredLessonIds: [LESSON_ID],
      completedLessonIds: new Set([LESSON_ID]),
      miniGameId: MINIGAME_ID,
      miniGameCompleted: mgResult.passed,
      assessmentId: ASSESS_ID,
      assessmentPassed: finalGrade.passed,
    });
    expect(questCheck.met).toBe(true);

    const levelInfo = computeLevelFromXp(300);
    expect(levelInfo.level).toBe(2);

    const newBadges = evaluateEligibleBadgeIds({
      totalXp: 300,
      questsCompletedCount: 1,
      assessmentsPassedCount: 1,
      challengesCompletedCount: 1,
      badges: [
        {
          id: "badge-1",
          code: "FIRST_QUEST",
          name: "Quest Pioneer",
          description: "Complete 1 quest",
          xpThreshold: 0,
          triggerType: "quests_completed",
          triggerThreshold: 1,
          isActive: true,
        },
        {
          id: "badge-2",
          code: "RISING_SCHOLAR",
          name: "Rising Scholar",
          description: "Reach 250 XP",
          xpThreshold: 250,
          triggerType: "xp_threshold",
          triggerThreshold: 250,
          isActive: true,
        },
      ],
      alreadyEarnedBadgeIds: new Set(),
    });
    expect(newBadges).toEqual(["badge-1", "badge-2"]);

    // 7. Teacher reviews verified progress analytics
    expect(calculateCompletionPercent(1, 1)).toBe(100);
    expect(
      calculateAssessmentSummaryStats([
        { scorePercent: finalGrade.scorePercent, passed: finalGrade.passed },
      ])
    ).toMatchObject({
      attemptsCount: 1,
      averageScorePercent: 100,
      passRatePercent: 100,
    });
    expect(
      buildAssessmentPerformanceTrend([
        {
          scorePercent: 100,
          passed: true,
          submittedAt: "2026-12-02T12:00:00Z",
        },
      ])
    ).toHaveLength(1);

    // Mentor stage resolves directly to completed once all requirements pass
    expect(
      resolveNextMentorStage({
        id: QUEST_ID,
        title: "Equivalent Fractions Quest",
        description: "",
        gameMapId: WORLD_ID,
        learningModuleId: UNIT_ID,
        npcIdentifier: "guide_npc",
        npcName: "Mentor",
        npcDialogue: "",
        npcCompletionDialogue: "",
        instructions: null,
        learningObjectives: [],
        prerequisiteQuestId: null,
        prerequisiteQuestTitle: null,
        xpReward: 150,
        badgeId: null,
        state: "completed",
        mentorInteracted: true,
        lessons: [],
        miniGame: null,
        assessment: null,
        trackerSteps: [],
        completionConditionsMet: true,
      })
    ).toBe("completed");
  });
});

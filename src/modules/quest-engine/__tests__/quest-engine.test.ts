import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertQuestAuthorAccess,
  assertQuestReadAccess,
  assertStudentQuestEligibility,
} from "../auth";
import { selectActiveTrackedQuest } from "../components/QuestTrackerCompact";
import { createQuestSchema } from "../schemas";
import {
  completeQuestLessonStep,
  completeQuestMiniGameStep,
  getWorldQuestsRuntime,
  interactWithQuestMentor,
  submitQuestAssessmentStep,
  verifyAndCompleteQuest,
} from "../service";
import {
  deriveQuestState,
  evaluateQuestCompletionConditions,
  resolveNextMentorStage,
} from "../state-machine";

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
}));

const STUDENT_ID = "00000000-0000-4000-8000-000000000001";
const WORLD_ID = "00000000-0000-4000-8000-000000000010";
const SUBJ_MATH = "00000000-0000-4000-8000-000000000020";
const QUEST_1 = "00000000-0000-4000-8000-000000000101";
const QUEST_2 = "00000000-0000-4000-8000-000000000102";
const LESSON_1 = "00000000-0000-4000-8000-000000000201";
const MINIGAME_1 = "00000000-0000-4000-8000-000000000301";
const ASSESS_1 = "00000000-0000-4000-8000-000000000401";
const BADGE_1 = "00000000-0000-4000-8000-000000000501";

// Stateful in-memory DB mock to simulate full lifecycle, interrupted sessions, retries & concurrency
interface InMemoryQuestStore {
  quests: Array<{
    id: string;
    title: string;
    description: string;
    game_map_id: string;
    learning_module_id: string | null;
    npc_identifier: string;
    npc_name: string;
    npc_dialogue: string;
    npc_completion_dialogue: string;
    instructions: string;
    learning_objectives: string[];
    prerequisite_quest_id: string | null;
    required_lesson_ids: string[];
    mini_game_id: string | null;
    assessment_id: string | null;
    badge_id: string | null;
    xp_reward: number;
    status: string;
    version: number;
    created_at: string;
  }>;
  progress: Map<
    string,
    {
      quest_id: string;
      status: "not_started" | "in_progress" | "completed";
      mentor_interacted_at: string | null;
      xp_earned: number;
    }
  >;
  completedLessons: Set<string>;
  completedMiniGames: Set<string>;
  submissions: Array<{
    assessment_id: string;
    score_percent: number;
    passed: boolean;
    submitted_at: string;
  }>;
  xpLedger: Map<string, number>;
  awardedBadges: Set<string>;
  enrolledSubjectIds: Set<string>;
  worldActive: boolean;
  assessmentMaxAttempts: number;
}

let store: InMemoryQuestStore;

vi.mock("../db", () => ({
  listQuestsForAuthor: vi.fn(async () => []),
  listPublishedQuests: vi.fn(async () => []),
  fetchQuestEligibilityBundle: vi.fn(async (_studentId: string, questId: string) => {
    const quest = store.quests.find((q) => q.id === questId) ?? null;
    if (!quest) return null;
    const completedQuestIds = new Set(
      Array.from(store.progress.values())
        .filter((p) => p.status === "completed")
        .map((p) => p.quest_id)
    );
    return {
      quest,
      worldIsActive: store.worldActive,
      worldSubjectId: SUBJ_MATH,
      enrolledSubjectIds: store.enrolledSubjectIds,
      completedQuestIds,
      currentProgress: store.progress.get(questId) ?? null,
    };
  }),
  fetchWorldQuestsGraphData: vi.fn(async () => ({
    quests: store.quests.filter((q) => q.status === "published"),
    progressRows: Array.from(store.progress.values()),
    lessonCompletions: Array.from(store.completedLessons).map((key) => {
      const [quest_id, lesson_id] = key.split(":");
      return { quest_id: quest_id!, lesson_id: lesson_id! };
    }),
    completedMiniGameIds: new Set(store.completedMiniGames),
    submissions: [...store.submissions].reverse(),
    lessons: [
      {
        id: LESSON_1,
        title: "Intro to Fractions",
        instructions: "Read carefully",
        body_markdown: "Half is 1/2.",
        estimated_minutes: 5,
      },
    ],
    miniGames: [
      {
        id: MINIGAME_1,
        title: "Fraction Match",
        game_type: "matching",
        instructions: "Match pairs",
        config_json: {
          items: [
            { prompt: "1/2", answer: "0.5" },
            { prompt: "1/4", answer: "0.25" },
          ],
        },
      },
    ],
    assessments: [
      {
        id: ASSESS_1,
        title: "Fractions Mastery Check",
        instructions: "Answer both questions",
        passing_score: 70,
        max_attempts: store.assessmentMaxAttempts,
      },
    ],
    sanitizedQuestionsByAssessment: new Map([
      [
        ASSESS_1,
        [
          {
            id: "q1",
            prompt: "What is 1/2?",
            choices: ["0.25", "0.5"],
            points: 1,
          },
          {
            id: "q2",
            prompt: "What is 1/4?",
            choices: ["0.25", "0.75"],
            points: 1,
          },
        ],
      ],
    ]),
  })),
  upsertQuestMentorInteraction: vi.fn(async (_studentId: string, questId: string) => {
    const existing = store.progress.get(questId);
    if (existing?.status === "completed") return;
    store.progress.set(questId, {
      quest_id: questId,
      status: "in_progress",
      mentor_interacted_at:
        existing?.mentor_interacted_at ?? new Date().toISOString(),
      xp_earned: existing?.xp_earned ?? 0,
    });
  }),
  insertStudentLessonCompletion: vi.fn(
    async (_studentId: string, questId: string, lessonId: string) => {
      store.completedLessons.add(`${questId}:${lessonId}`);
    }
  ),
  fetchPublishedMiniGameForQuest: vi.fn(async (miniGameId: string) => {
    if (miniGameId !== MINIGAME_1) return null;
    return {
      id: MINIGAME_1,
      game_type: "matching",
      passing_score: 70,
      version: 1,
      status: "published",
      config_json: {
        items: [
          { prompt: "1/2", answer: "0.5" },
          { prompt: "1/4", answer: "0.25" },
        ],
      },
    };
  }),
  insertStudentMiniGameAttempt: vi.fn(
    async (
      _studentId: string,
      _questId: string,
      miniGameId: string,
      _score: number,
      completed: boolean
    ) => {
      if (completed) {
        store.completedMiniGames.add(miniGameId);
      }
    }
  ),
  fetchQuestCompletionCheckData: vi.fn(
    async (
      _studentId: string,
      questId: string,
      miniGameId: string | null,
      assessmentId: string | null
    ) => {
      const prog = store.progress.get(questId);
      const completedLessonIds = new Set<string>();
      for (const entry of store.completedLessons) {
        const [qid, lid] = entry.split(":");
        if (qid === questId && lid) completedLessonIds.add(lid);
      }
      return {
        alreadyCompleted: prog?.status === "completed",
        mentorInteracted: Boolean(prog?.mentor_interacted_at),
        completedLessonIds,
        miniGameCompleted: miniGameId
          ? store.completedMiniGames.has(miniGameId)
          : false,
        assessmentPassed: assessmentId
          ? store.submissions.some(
              (s) => s.assessment_id === assessmentId && s.passed
            )
          : false,
      };
    }
  ),
  fetchAssessmentForServerGrading: vi.fn(
    async (_studentId: string, assessmentId: string) => ({
      assessment: {
        id: assessmentId,
        passing_score: 70,
        max_attempts: store.assessmentMaxAttempts,
        status: "published",
        version: 1,
      },
      questions: [
        {
          id: "q1",
          correct_option_index: 1,
          points: 1,
          explanation: "1 divided by 2 is 0.5.",
          order_index: 1,
        },
        {
          id: "q2",
          correct_option_index: 0,
          points: 1,
          explanation: "1 divided by 4 is 0.25.",
          order_index: 2,
        },
      ],
      previousSubmissions: store.submissions.filter(
        (s) => s.assessment_id === assessmentId
      ),
    })
  ),
  insertGradedAssessmentSubmission: vi.fn(
    async (params: {
      assessmentId: string;
      scorePercent: number;
      passed: boolean;
    }) => {
      store.submissions.push({
        assessment_id: params.assessmentId,
        score_percent: params.scorePercent,
        passed: params.passed,
        submitted_at: new Date().toISOString(),
      });
    }
  ),
  executeCompleteQuestRpc: vi.fn(async (_studentId: string, questId: string) => {
    // Simulate small async DB latency to test concurrent calls properly
    await new Promise((r) => setTimeout(r, 15));

    const quest = store.quests.find((q) => q.id === questId)!;
    const prog = store.progress.get(questId);

    if (prog?.status === "completed") {
      const totalXp = Array.from(store.xpLedger.values()).reduce(
        (a, b) => a + b,
        0
      );
      return {
        completed: true,
        alreadyCompleted: true,
        xpAwarded: 0,
        totalXp,
        awardedBadgeIds: [],
        unlockedQuestIds: store.quests
          .filter(
            (q) =>
              q.prerequisite_quest_id === questId && q.status === "published"
          )
          .map((q) => q.id),
      };
    }

    store.progress.set(questId, {
      quest_id: questId,
      status: "completed",
      mentor_interacted_at: prog?.mentor_interacted_at ?? new Date().toISOString(),
      xp_earned: quest.xp_reward,
    });

    const ledgerKey = `quest:${questId}`;
    let xpAwarded = 0;
    if (!store.xpLedger.has(ledgerKey)) {
      store.xpLedger.set(ledgerKey, quest.xp_reward);
      xpAwarded = quest.xp_reward;
    }

    const newlyAwardedBadges: string[] = [];
    if (quest.badge_id && !store.awardedBadges.has(quest.badge_id)) {
      store.awardedBadges.add(quest.badge_id);
      newlyAwardedBadges.push(quest.badge_id);
    }

    const totalXp = Array.from(store.xpLedger.values()).reduce(
      (a, b) => a + b,
      0
    );
    const unlockedQuestIds = store.quests
      .filter(
        (q) => q.prerequisite_quest_id === questId && q.status === "published"
      )
      .map((q) => q.id);

    return {
      completed: true,
      alreadyCompleted: false,
      xpAwarded,
      totalXp,
      awardedBadgeIds: newlyAwardedBadges,
      unlockedQuestIds,
    };
  }),
}));

describe("quest-engine domain module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store = {
      quests: [
        {
          id: QUEST_1,
          title: "Quest 1: Fraction Foundations",
          description: "Master basic fractions.",
          game_map_id: WORLD_ID,
          learning_module_id: null,
          npc_identifier: "guide_npc",
          npc_name: "Mentor Aria",
          npc_dialogue: "Welcome! Start with the fraction lesson.",
          npc_completion_dialogue: "Great work! Quest 2 is now unlocked.",
          instructions: "Complete lesson, challenge, and quiz.",
          learning_objectives: ["Understand halves and quarters"],
          prerequisite_quest_id: null,
          required_lesson_ids: [LESSON_1],
          mini_game_id: MINIGAME_1,
          assessment_id: ASSESS_1,
          badge_id: BADGE_1,
          xp_reward: 150,
          status: "published",
          version: 1,
          created_at: "2026-12-02T00:00:00Z",
        },
        {
          id: QUEST_2,
          title: "Quest 2: Advanced Decimals",
          description: "Apply decimals.",
          game_map_id: WORLD_ID,
          learning_module_id: null,
          npc_identifier: "scholar_npc",
          npc_name: "Scholar Leo",
          npc_dialogue: "Ready for decimals?",
          npc_completion_dialogue: "Decimals mastered!",
          instructions: "Talk to Scholar Leo.",
          learning_objectives: ["Convert fractions to decimals"],
          prerequisite_quest_id: QUEST_1,
          required_lesson_ids: [],
          mini_game_id: null,
          assessment_id: null,
          badge_id: null,
          xp_reward: 100,
          status: "published",
          version: 1,
          created_at: "2026-12-02T00:01:00Z",
        },
      ],
      progress: new Map(),
      completedLessons: new Set(),
      completedMiniGames: new Set(),
      submissions: [],
      xpLedger: new Map(),
      awardedBadges: new Set(),
      enrolledSubjectIds: new Set([SUBJ_MATH]),
      worldActive: true,
      assessmentMaxAttempts: 3,
    };
  });

  it("derives Locked, Available, In Progress, and Completed states accurately", () => {
    expect(
      deriveQuestState({
        prerequisiteQuestId: QUEST_1,
        completedQuestIds: new Set(),
        persistedStatus: null,
        mentorInteracted: false,
      })
    ).toBe("locked");

    expect(
      deriveQuestState({
        prerequisiteQuestId: QUEST_1,
        completedQuestIds: new Set([QUEST_1]),
        persistedStatus: null,
        mentorInteracted: false,
      })
    ).toBe("available");

    expect(
      deriveQuestState({
        prerequisiteQuestId: null,
        completedQuestIds: new Set(),
        persistedStatus: "in_progress",
        mentorInteracted: true,
      })
    ).toBe("in_progress");

    expect(
      deriveQuestState({
        prerequisiteQuestId: null,
        completedQuestIds: new Set([QUEST_1]),
        persistedStatus: "completed",
        mentorInteracted: true,
      })
    ).toBe("completed");
  });

  it("enforces role permissions, quest publication status, world enrollment, and prerequisites", () => {
    expect(() => assertQuestReadAccess("student")).not.toThrow();
    expect(() => assertQuestAuthorAccess("teacher")).not.toThrow();
    expect(() => assertQuestAuthorAccess("student")).toThrow();

    expect(
      createQuestSchema.safeParse({
        title: "Fraction Valley Expedition",
        description: "Solve three fraction checkpoints across the meadow.",
        xpReward: 150,
        status: "published",
      }).success
    ).toBe(true);

    // Unpublished blocked
    expect(() =>
      assertStudentQuestEligibility({
        actorRole: "student",
        questStatus: "draft",
        prerequisiteQuestId: null,
        completedQuestIds: new Set(),
        worldIsActive: true,
        worldSubjectId: SUBJ_MATH,
        enrolledSubjectIds: new Set([SUBJ_MATH]),
      })
    ).toThrow("Unpublished");

    // Unauthorized subject blocked
    expect(() =>
      assertStudentQuestEligibility({
        actorRole: "student",
        questStatus: "published",
        prerequisiteQuestId: null,
        completedQuestIds: new Set(),
        worldIsActive: true,
        worldSubjectId: SUBJ_MATH,
        enrolledSubjectIds: new Set(),
      })
    ).toThrow("not enrolled");

    // Unmet prerequisite blocked
    expect(() =>
      assertStudentQuestEligibility({
        actorRole: "student",
        questStatus: "published",
        prerequisiteQuestId: QUEST_1,
        completedQuestIds: new Set(),
        worldIsActive: true,
        worldSubjectId: SUBJ_MATH,
        enrolledSubjectIds: new Set([SUBJ_MATH]),
      })
    ).toThrow("prerequisite");
  });

  it("blocks prerequisite-locked quests and arbitrary quest completion when steps are missing", async () => {
    // Cannot start Quest 2 before Quest 1 is completed
    await expect(
      interactWithQuestMentor(STUDENT_ID, "student", { questId: QUEST_2 })
    ).rejects.toThrow("prerequisite");

    // Cannot arbitrarily complete Quest 1 before interacting with mentor
    await expect(
      verifyAndCompleteQuest(STUDENT_ID, "student", QUEST_1)
    ).rejects.toThrow("virtual mentor");

    // Start Quest 1, still cannot complete before lesson/challenge/assessment
    await interactWithQuestMentor(STUDENT_ID, "student", { questId: QUEST_1 });
    await expect(
      verifyAndCompleteQuest(STUDENT_ID, "student", QUEST_1)
    ).rejects.toThrow("required lessons");
  });

  it("executes the full quest lifecycle, persists across interrupted sessions, and unlocks the next quest", async () => {
    // Initial world load: Quest 1 is Available, Quest 2 is Locked
    const initialQuests = await getWorldQuestsRuntime(
      STUDENT_ID,
      "student",
      WORLD_ID
    );
    expect(initialQuests[0]?.state).toBe("available");
    expect(initialQuests[1]?.state).toBe("locked");
    expect(selectActiveTrackedQuest(initialQuests)?.id).toBe(QUEST_1);

    // 1. Interact with Virtual Mentor
    const mentorRes = await interactWithQuestMentor(STUDENT_ID, "student", {
      questId: QUEST_1,
    });
    expect(mentorRes.state).toBe("in_progress");
    expect(mentorRes.questCompletion).toBeNull();

    // 2. Complete required lesson
    const lessonRes = await completeQuestLessonStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      lessonId: LESSON_1,
    });
    expect(lessonRes.questCompletion).toBeNull();

    // Simulate interrupted session reload: Quest 1 is In Progress, lesson 1 is preserved, next stage is Challenge
    const reloadedMidSession = await getWorldQuestsRuntime(
      STUDENT_ID,
      "student",
      WORLD_ID
    );
    expect(reloadedMidSession[0]?.state).toBe("in_progress");
    expect(reloadedMidSession[0]?.lessons[0]?.completed).toBe(true);
    expect(resolveNextMentorStage(reloadedMidSession[0]!)).toBe("challenge");

    // 3. Complete educational mini-game challenge
    const mgRes = await completeQuestMiniGameStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      miniGameId: MINIGAME_1,
      submission: {
        template: "matching",
        matches: { "pair-1": "0.5", "pair-2": "0.25" },
      },
    });
    expect(mgRes.completed).toBe(true);
    expect(mgRes.questCompletion).toBeNull();

    // 4. Complete required assessment -> triggers automatic verification, XP + badge grant, and unlocks Quest 2
    const assessRes = await submitQuestAssessmentStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      assessmentId: ASSESS_1,
      answers: [1, 0],
    });
    expect(assessRes.passed).toBe(true);
    expect(assessRes.scorePercent).toBe(100);
    expect(assessRes.questCompletion).toEqual({
      completed: true,
      alreadyCompleted: false,
      xpAwarded: 150,
      totalXp: 150,
      level: 1,
      awardedBadgeIds: [BADGE_1],
      unlockedQuestIds: [QUEST_2],
    });

    // Reload world quests: Quest 1 is Completed, Quest 2 is now Available and tracked!
    const afterCompletion = await getWorldQuestsRuntime(
      STUDENT_ID,
      "student",
      WORLD_ID
    );
    expect(afterCompletion[0]?.state).toBe("completed");
    expect(afterCompletion[1]?.state).toBe("available");
    expect(selectActiveTrackedQuest(afterCompletion)?.id).toBe(QUEST_2);
  });

  it("handles failed assessments, preserves prior steps, allows retries, and enforces max attempts", async () => {
    store.assessmentMaxAttempts = 2;

    await interactWithQuestMentor(STUDENT_ID, "student", { questId: QUEST_1 });
    await completeQuestLessonStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      lessonId: LESSON_1,
    });
    await completeQuestMiniGameStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      miniGameId: MINIGAME_1,
      submission: {
        template: "matching",
        matches: { "pair-1": "0.5", "pair-2": "0.25" },
      },
    });

    // Attempt 1: Fail (0%)
    const failAttempt = await submitQuestAssessmentStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      assessmentId: ASSESS_1,
      answers: [0, 1],
    });
    expect(failAttempt.passed).toBe(false);
    expect(failAttempt.scorePercent).toBe(0);
    expect(failAttempt.canRetry).toBe(true);
    expect(failAttempt.questCompletion).toBeNull();
    expect(failAttempt.feedback[0]?.explanation).toContain("0.5");

    // Attempt 2: Retry & Pass (100%) -> Quest completes!
    const retryPass = await submitQuestAssessmentStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      assessmentId: ASSESS_1,
      answers: [1, 0],
    });
    expect(retryPass.passed).toBe(true);
    expect(retryPass.attemptsUsed).toBe(2);
    expect(retryPass.questCompletion?.completed).toBe(true);
    expect(retryPass.questCompletion?.xpAwarded).toBe(150);
  });

  it("prevents duplicate rewards under sequential duplicate requests and concurrent completion attempts", async () => {
    await interactWithQuestMentor(STUDENT_ID, "student", { questId: QUEST_1 });
    await completeQuestLessonStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      lessonId: LESSON_1,
    });
    await completeQuestMiniGameStep(STUDENT_ID, "student", {
      questId: QUEST_1,
      miniGameId: MINIGAME_1,
      submission: {
        template: "matching",
        matches: { "pair-1": "0.5", "pair-2": "0.25" },
      },
    });
    // Record passing submission directly in store so we can fire 4 concurrent completion calls
    store.submissions.push({
      assessment_id: ASSESS_1,
      score_percent: 100,
      passed: true,
      submitted_at: new Date().toISOString(),
    });

    const concurrentResults = await Promise.all([
      verifyAndCompleteQuest(STUDENT_ID, "student", QUEST_1),
      verifyAndCompleteQuest(STUDENT_ID, "student", QUEST_1),
      verifyAndCompleteQuest(STUDENT_ID, "student", QUEST_1),
      verifyAndCompleteQuest(STUDENT_ID, "student", QUEST_1),
    ]);

    const xpAwardedList = concurrentResults.map((r) => r.xpAwarded);
    const totalAwardedAcrossAllCalls = xpAwardedList.reduce((a, b) => a + b, 0);

    // Exactly ONE call awards 150 XP; the other 3 idempotently award 0 XP
    expect(totalAwardedAcrossAllCalls).toBe(150);
    expect(concurrentResults.filter((r) => !r.alreadyCompleted)).toHaveLength(1);
    expect(concurrentResults.filter((r) => r.alreadyCompleted)).toHaveLength(3);
    expect(concurrentResults[3]?.totalXp).toBe(150);

    // Evaluation helper check
    expect(
      evaluateQuestCompletionConditions({
        mentorInteracted: true,
        requiredLessonIds: [LESSON_1],
        completedLessonIds: new Set([LESSON_1]),
        miniGameId: MINIGAME_1,
        miniGameCompleted: true,
        assessmentId: ASSESS_1,
        assessmentPassed: true,
      }).met
    ).toBe(true);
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

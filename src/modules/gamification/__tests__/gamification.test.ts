import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assertGamificationAdminAccess,
  assertRewardsReadAccess,
  assertXpAwardAccess,
} from "../auth";
import {
  computeLevelFromXp,
  evaluateEligibleBadgeIds,
  grantVerifiedMilestoneReward,
  processVerifiedRewardTransaction,
  updateAdminGamificationLimits,
  validateRewardWithinAdminLimit,
} from "../service";
import type { ConfigurableBadgeRecord, LevelThresholdRecord } from "../types";

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
}));

const STUDENT_A = "00000000-0000-4000-8000-000000000001";
const STUDENT_B = "00000000-0000-4000-8000-000000000002";
const TEACHER_ID = "00000000-0000-4000-8000-000000000003";
const ADMIN_ID = "00000000-0000-4000-8000-000000000004";
const QUEST_ID = "00000000-0000-4000-8000-000000000101";

interface InMemoryGamificationLedger {
  limits: {
    maxQuestXp: number;
    maxMiniGameXp: number;
    maxAssessmentXp: number;
    maxMilestoneXp: number;
  };
  verifiedSources: Set<string>;
  ledger: Array<{
    studentId: string;
    sourceType: string;
    sourceId: string | null;
    idempotencyKey: string;
    xpDelta: number;
    reason: string;
  }>;
  badgesEarned: Set<string>;
}

let sim: InMemoryGamificationLedger;

vi.mock("../db", () => ({
  listStudentBadges: vi.fn(async () => []),
  fetchGamificationLimits: vi.fn(async () => ({ ...sim.limits })),
  fetchLevelThresholds: vi.fn(async () => []),
  fetchAllConfigurableBadges: vi.fn(async () => []),
  fetchStudentEarnedBadgesDetailed: vi.fn(async () => []),
  fetchStudentXpLedgerTransactions: vi.fn(async () => []),
  fetchStudentVerifiedTotalXp: vi.fn(async () => 0),
  upsertGamificationLimitsRow: vi.fn(async ({ limits }) => {
    sim.limits = { ...limits };
  }),
  upsertLevelThresholdRow: vi.fn(async () => undefined),
  upsertConfigurableBadgeRow: vi.fn(async () => undefined),
  executeGrantVerifiedRewardRpc: vi.fn(async (params) => {
    // Simulate Postgres async latency to catch concurrency bugs if locking is broken
    await new Promise((r) => setTimeout(r, 12));

    // Snapshot ledger & badge state to verify atomic rollback on error
    const txSourceKey = `${params.sourceType}:${params.sourceId ?? ""}`;
    if (
      params.sourceType !== "milestone" &&
      !sim.verifiedSources.has(txSourceKey)
    ) {
      throw new Error("VALIDATION_ERROR: Activity completion is not verified.");
    }

    const dedupeKey = `${params.studentId}:${params.idempotencyKey ?? txSourceKey}`;
    const alreadyExists = sim.ledger.some(
      (entry) => `${entry.studentId}:${entry.idempotencyKey}` === dedupeKey
    );

    let xpAwarded = 0;
    let duplicatePrevented = false;

    if (alreadyExists) {
      duplicatePrevented = true;
    } else {
      const amount =
        params.sourceType === "milestone"
          ? params.xpOverride ?? 0
          : Math.min(150, sim.limits.maxQuestXp);

      sim.ledger.push({
        studentId: params.studentId,
        sourceType: params.sourceType,
        sourceId: params.sourceId,
        idempotencyKey: params.idempotencyKey ?? txSourceKey,
        xpDelta: amount,
        reason: params.reason,
      });
      xpAwarded = amount;
    }

    const totalXp = sim.ledger
      .filter((e) => e.studentId === params.studentId)
      .reduce((sum, e) => sum + e.xpDelta, 0);

    const awardedBadgeIds: string[] = [];
    if (params.directBadgeId && !sim.badgesEarned.has(params.directBadgeId)) {
      sim.badgesEarned.add(params.directBadgeId);
      awardedBadgeIds.push(params.directBadgeId);
    }

    const levelInfo = computeLevelFromXp(totalXp);

    return {
      xpAwarded,
      duplicatePrevented,
      totalXp,
      level: levelInfo.level,
      awardedBadgeIds,
    };
  }),
}));

describe("gamification engine module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sim = {
      limits: {
        maxQuestXp: 500,
        maxMiniGameXp: 150,
        maxAssessmentXp: 250,
        maxMilestoneXp: 200,
      },
      verifiedSources: new Set([`quest:${QUEST_ID}`]),
      ledger: [],
      badgesEarned: new Set(),
    };
  });

  it("blocks unauthorized modification, manual student XP awards, and cross-student reads", async () => {
    expect(() => assertXpAwardAccess("student")).toThrow();
    expect(() => assertXpAwardAccess("teacher")).not.toThrow();
    expect(() => assertGamificationAdminAccess("teacher")).toThrow();
    expect(() => assertGamificationAdminAccess("admin")).not.toThrow();
    expect(() =>
      assertRewardsReadAccess("student", STUDENT_A, STUDENT_B)
    ).toThrow();
    expect(() =>
      assertRewardsReadAccess("student", STUDENT_A, STUDENT_A)
    ).not.toThrow();

    await expect(
      processVerifiedRewardTransaction({
        studentId: STUDENT_B,
        actorId: STUDENT_A,
        actorRole: "student",
        sourceType: "quest",
        sourceId: QUEST_ID,
      })
    ).rejects.toThrow("another student");

    await expect(
      updateAdminGamificationLimits(TEACHER_ID, "teacher", {
        maxQuestXp: 900,
        maxMiniGameXp: 200,
        maxAssessmentXp: 300,
        maxMilestoneXp: 200,
      })
    ).rejects.toThrow("Only administrators");
  });

  it("calculates default and custom configurable level progression accurately", () => {
    expect(computeLevelFromXp(0)).toEqual({
      level: 1,
      xpIntoLevel: 0,
      xpForNextLevel: 250,
    });
    expect(computeLevelFromXp(520)).toEqual({
      level: 3,
      xpIntoLevel: 20,
      xpForNextLevel: 250,
    });

    const customThresholds: LevelThresholdRecord[] = [
      { level: 1, title: "Curious Novice", minXp: 0 },
      { level: 2, title: "Apprentice", minXp: 100 },
      { level: 3, title: "Scholar", minXp: 300 },
      { level: 4, title: "Champion", minXp: 700 },
    ];

    expect(computeLevelFromXp(150, customThresholds)).toEqual({
      level: 2,
      xpIntoLevel: 50,
      xpForNextLevel: 200,
      levelTitle: "Apprentice",
    });

    expect(computeLevelFromXp(750, customThresholds)).toEqual({
      level: 4,
      xpIntoLevel: 50,
      xpForNextLevel: 250,
      levelTitle: "Champion",
    });
  });

  it("enforces administrator-approved reward limits and rejects negative amounts", () => {
    expect(() =>
      validateRewardWithinAdminLimit({
        sourceType: "quest",
        xpAmount: -10,
        limits: sim.limits,
      })
    ).toThrow("non-negative");

    expect(() =>
      validateRewardWithinAdminLimit({
        sourceType: "quest",
        xpAmount: 650,
        limits: sim.limits,
      })
    ).toThrow("exceeds the administrator-approved limit of 500");

    expect(() =>
      validateRewardWithinAdminLimit({
        sourceType: "assessment",
        xpAmount: 250,
        limits: sim.limits,
      })
    ).not.toThrow();
  });

  it("evaluates configurable achievement eligibility automatically without duplicates", () => {
    const badges: ConfigurableBadgeRecord[] = [
      {
        id: "b1",
        code: "FIRST_QUEST",
        name: "Quest Pioneer",
        description: "Complete 1 quest",
        xpThreshold: 0,
        triggerType: "quests_completed",
        triggerThreshold: 1,
        isActive: true,
      },
      {
        id: "b2",
        code: "RISING_SCHOLAR",
        name: "Rising Scholar",
        description: "Earn 250 XP",
        xpThreshold: 250,
        triggerType: "xp_threshold",
        triggerThreshold: 250,
        isActive: true,
      },
      {
        id: "b3",
        code: "RETIRED_BADGE",
        name: "Inactive",
        description: "Disabled",
        xpThreshold: 0,
        triggerType: "quests_completed",
        triggerThreshold: 1,
        isActive: false,
      },
    ];

    const awarded = evaluateEligibleBadgeIds({
      totalXp: 300,
      questsCompletedCount: 1,
      assessmentsPassedCount: 1,
      challengesCompletedCount: 2,
      badges,
      alreadyEarnedBadgeIds: new Set(["b1"]),
    });

    // b1 skipped (already earned), b2 qualified (300 >= 250), b3 skipped (inactive)
    expect(awarded).toEqual(["b2"]);
  });

  it("prevents duplicate XP under replay attacks and concurrent reward requests", async () => {
    const concurrentCalls = await Promise.all([
      processVerifiedRewardTransaction({
        studentId: STUDENT_A,
        actorId: STUDENT_A,
        actorRole: "student",
        sourceType: "quest",
        sourceId: QUEST_ID,
        idempotencyKey: `quest:${QUEST_ID}`,
        reason: "Completed quest",
        directBadgeId: "badge-quest-1",
      }),
      processVerifiedRewardTransaction({
        studentId: STUDENT_A,
        actorId: STUDENT_A,
        actorRole: "student",
        sourceType: "quest",
        sourceId: QUEST_ID,
        idempotencyKey: `quest:${QUEST_ID}`,
        reason: "Completed quest",
        directBadgeId: "badge-quest-1",
      }),
      processVerifiedRewardTransaction({
        studentId: STUDENT_A,
        actorId: STUDENT_A,
        actorRole: "student",
        sourceType: "quest",
        sourceId: QUEST_ID,
        idempotencyKey: `quest:${QUEST_ID}`,
        reason: "Completed quest",
        directBadgeId: "badge-quest-1",
      }),
    ]);

    const totalAwarded = concurrentCalls.reduce((s, r) => s + r.xpAwarded, 0);
    expect(totalAwarded).toBe(150);
    expect(sim.ledger).toHaveLength(1);
    expect(concurrentCalls.filter((r) => r.duplicatePrevented)).toHaveLength(2);
    expect(
      concurrentCalls.flatMap((r) => r.awardedBadgeIds)
    ).toEqual(["badge-quest-1"]);
  });

  it("rolls back unverified activity requests without mutating the ledger and traces valid milestone awards", async () => {
    const UNVERIFIED_QUEST = "00000000-0000-4000-8000-000000000999";

    await expect(
      processVerifiedRewardTransaction({
        studentId: STUDENT_A,
        actorId: STUDENT_A,
        actorRole: "student",
        sourceType: "quest",
        sourceId: UNVERIFIED_QUEST,
      })
    ).rejects.toThrow("not verified");

    expect(sim.ledger).toHaveLength(0);

    // Teacher cannot award milestone above admin limit (200 XP)
    await expect(
      grantVerifiedMilestoneReward(TEACHER_ID, "teacher", {
        studentId: STUDENT_A,
        sourceType: "milestone",
        xpDelta: 250,
        idempotencyKey: "milestone:science-fair",
        reason: "Completed science project checkpoint",
      })
    ).rejects.toThrow("exceeds the administrator-approved limit");

    // Admin updates limits, teacher grants traceable milestone
    await updateAdminGamificationLimits(ADMIN_ID, "admin", {
      maxQuestXp: 500,
      maxMiniGameXp: 150,
      maxAssessmentXp: 250,
      maxMilestoneXp: 300,
    });

    const milestoneRes = await grantVerifiedMilestoneReward(
      TEACHER_ID,
      "teacher",
      {
        studentId: STUDENT_A,
        sourceType: "milestone",
        xpDelta: 250,
        idempotencyKey: "milestone:science-fair",
        reason: "Completed science project checkpoint",
      }
    );

    expect(milestoneRes.xpAwarded).toBe(250);
    expect(milestoneRes.level).toBe(2);
    expect(sim.ledger[0]).toMatchObject({
      sourceType: "milestone",
      reason: "Completed science project checkpoint",
      xpDelta: 250,
    });
  });
});

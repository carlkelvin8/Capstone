import { beforeEach, describe, expect, it, vi } from "vitest";
import { assertMiniGameAuthorAccess, assertMiniGamePlayAccess } from "../auth";
import {
  getMiniGameTemplatePlugin,
  registerMiniGameTemplate,
  resolveCanonicalTemplateSlug,
} from "../registry";
import { createMiniGameSchema } from "../schemas";
import {
  getAuthorizedMiniGameSession,
  submitAndVerifyMiniGameAttempt,
} from "../service";

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
}));

const STUDENT_ID = "00000000-0000-4000-8000-000000000001";
const TEACHER_A = "00000000-0000-4000-8000-000000000002";
const TEACHER_B = "00000000-0000-4000-8000-000000000003";
const MG_MC = "00000000-0000-4000-8000-000000000101";
const MG_DRAFT = "00000000-0000-4000-8000-000000000102";

const mockFetchMiniGameById = vi.fn();
const mockInsertAttempt = vi.fn(async () => undefined);
const mockAwardXpIdempotent = vi.fn();

vi.mock("../db", () => ({
  listMiniGames: vi.fn(async () => []),
  fetchAuthoritativeMiniGameById: (id: string) => mockFetchMiniGameById(id),
  insertVerifiedMiniGameAttempt: () => mockInsertAttempt(),
  awardStandaloneMiniGameXpIdempotent: (params: {
    studentId: string;
    miniGameId: string;
    xpReward: number;
  }) => mockAwardXpIdempotent(params),
}));

describe("mini-games engine module", () => {
  const awardedKeys = new Set<string>();

  beforeEach(() => {
    vi.clearAllMocks();
    awardedKeys.clear();
    mockAwardXpIdempotent.mockImplementation(
      async ({
        studentId,
        miniGameId,
        xpReward,
      }: {
        studentId: string;
        miniGameId: string;
        xpReward: number;
      }) => {
        await new Promise((r) => setTimeout(r, 10));
        const key = `${studentId}:${miniGameId}`;
        if (awardedKeys.has(key)) return 0;
        awardedKeys.add(key);
        return xpReward;
      }
    );
  });

  it("enforces play vs author permissions and schema validation", () => {
    expect(() => assertMiniGamePlayAccess("student")).not.toThrow();
    expect(() => assertMiniGameAuthorAccess("teacher")).not.toThrow();
    expect(() => assertMiniGameAuthorAccess("student")).toThrow();

    expect(
      createMiniGameSchema.safeParse({
        title: "Periodic Table Match",
        gameType: "matching",
      }).success
    ).toBe(true);
  });

  it("maps legacy and canonical mini-game types via extensible plugin registry", () => {
    expect(resolveCanonicalTemplateSlug("multiple_choice")).toBe("multiple_choice");
    expect(resolveCanonicalTemplateSlug("quiz_battle")).toBe("multiple_choice");
    expect(resolveCanonicalTemplateSlug("matching")).toBe("matching");
    expect(resolveCanonicalTemplateSlug("sorting")).toBe("sorting");
    expect(resolveCanonicalTemplateSlug("sequencing")).toBe("sorting");

    const customPlugin = getMiniGameTemplatePlugin("multiple_choice");
    expect(customPlugin.slug).toBe("multiple_choice");
    expect(typeof registerMiniGameTemplate).toBe("function");
  });

  it("blocks unpublished mini-games for students, enforces teacher draft isolation, and strips answer keys", async () => {
    mockFetchMiniGameById.mockResolvedValue({
      id: MG_DRAFT,
      title: "Draft Challenge",
      game_type: "multiple_choice",
      lesson_id: null,
      instructions: "Pick the answer.",
      passing_score: 70,
      xp_reward: 25,
      created_by: TEACHER_A,
      status: "draft",
      version: 1,
      config_json: {
        questions: [
          {
            id: "q1",
            prompt: "2 + 2 = ?",
            options: ["3", "4"],
            correctIndex: 1,
            feedback: "Two plus two is four.",
          },
        ],
      },
      created_at: "2026-12-02T00:00:00Z",
    });

    await expect(
      getAuthorizedMiniGameSession(STUDENT_ID, "student", MG_DRAFT)
    ).rejects.toThrow("Unpublished");

    await expect(
      getAuthorizedMiniGameSession(TEACHER_B, "teacher", MG_DRAFT)
    ).rejects.toThrow("another teacher");

    mockFetchMiniGameById.mockResolvedValue({
      id: MG_MC,
      title: "Addition Check",
      game_type: "multiple_choice",
      lesson_id: null,
      instructions: "Select the sum.",
      passing_score: 70,
      xp_reward: 30,
      created_by: TEACHER_A,
      status: "published",
      version: 2,
      config_json: {
        questions: [
          {
            id: "q1",
            prompt: "2 + 2 = ?",
            options: ["3", "4"],
            correctIndex: 1,
            feedback: "Secret explanation",
          },
        ],
      },
      created_at: "2026-12-02T00:00:00Z",
    });

    const session = await getAuthorizedMiniGameSession(
      STUDENT_ID,
      "student",
      MG_MC
    );
    expect(session.payload.template).toBe("multiple_choice");
    if (session.payload.template === "multiple_choice") {
      expect("correctIndex" in session.payload.questions[0]!).toBe(false);
      expect("feedback" in session.payload.questions[0]!).toBe(false);
    }
  });

  it("grades submissions server-side, supports retries, and awards standalone XP idempotently under concurrency", async () => {
    mockFetchMiniGameById.mockResolvedValue({
      id: MG_MC,
      title: "Fraction Quiz",
      game_type: "multiple_choice",
      lesson_id: null,
      instructions: "Answer carefully.",
      passing_score: 70,
      xp_reward: 40,
      created_by: TEACHER_A,
      status: "published",
      version: 1,
      config_json: {
        questions: [
          {
            id: "q1",
            prompt: "1/2 equals?",
            options: ["0.25", "0.5"],
            correctIndex: 1,
            feedback: "Half is 0.5.",
          },
        ],
      },
      created_at: "2026-12-02T00:00:00Z",
    });

    // Retry 1: Incorrect answer fails with 0%, awards 0 XP
    const failed = await submitAndVerifyMiniGameAttempt(STUDENT_ID, "student", {
      miniGameId: MG_MC,
      submission: { template: "multiple_choice", answers: { q1: 0 } },
    });
    expect(failed.evaluation.passed).toBe(false);
    expect(failed.evaluation.scorePercent).toBe(0);
    expect(failed.xpAwarded).toBe(0);

    // Retry 2+: Fire 3 concurrent passing submissions -> only 1 awards XP
    const concurrent = await Promise.all([
      submitAndVerifyMiniGameAttempt(STUDENT_ID, "student", {
        miniGameId: MG_MC,
        submission: { template: "multiple_choice", answers: { q1: 1 } },
      }),
      submitAndVerifyMiniGameAttempt(STUDENT_ID, "student", {
        miniGameId: MG_MC,
        submission: { template: "multiple_choice", answers: { q1: 1 } },
      }),
      submitAndVerifyMiniGameAttempt(STUDENT_ID, "student", {
        miniGameId: MG_MC,
        submission: { template: "multiple_choice", answers: { q1: 1 } },
      }),
    ]);

    const totalXpAwarded = concurrent.reduce((sum, r) => sum + r.xpAwarded, 0);
    expect(concurrent.every((r) => r.evaluation.passed)).toBe(true);
    expect(totalXpAwarded).toBe(40);
    expect(mockInsertAttempt).toHaveBeenCalledTimes(4);
  });
});

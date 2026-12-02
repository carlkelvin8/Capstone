import { beforeEach, describe, expect, it, vi } from "vitest";
import { assertStudentAccess, assertStudentWorldAuthorized } from "../auth";
import { calculateWorldCompletionPercent } from "../db";
import {
  getAuthorizedStudentWorldDetail,
  getStudentHomeDashboard,
} from "../service";

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
}));

vi.mock("@/modules/characters/service", () => ({
  getAuthorizedStudentSelectedCharacter: vi.fn(async () => null),
}));

const mockFetchStudentWorldRaw = vi.fn();
const mockFetchStudentEnrollmentContext = vi.fn();
const mockFetchWorldUnitsAndQuests = vi.fn();
const mockFetchStudentXpAndRecentProgress = vi.fn();
const mockFetchAuthorizedStudentWorlds = vi.fn();

vi.mock("../db", async () => {
  const actual = await vi.importActual<typeof import("../db")>("../db");
  return {
    ...actual,
    fetchStudentWorldRaw: (...args: unknown[]) =>
      mockFetchStudentWorldRaw(...args),
    fetchStudentEnrollmentContext: (...args: unknown[]) =>
      mockFetchStudentEnrollmentContext(...args),
    fetchWorldUnitsAndQuests: (...args: unknown[]) =>
      mockFetchWorldUnitsAndQuests(...args),
    fetchStudentXpAndRecentProgress: (...args: unknown[]) =>
      mockFetchStudentXpAndRecentProgress(...args),
    fetchAuthorizedStudentWorlds: (...args: unknown[]) =>
      mockFetchAuthorizedStudentWorlds(...args),
  };
});

const STUDENT_ID = "00000000-0000-4000-8000-000000000001";
const WORLD_ID = "00000000-0000-4000-8000-000000000010";
const SUBJ_MATH = "00000000-0000-4000-8000-000000000020";
const SUBJ_SCI = "00000000-0000-4000-8000-000000000021";

describe("student portal module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("restricts student portal strictly to student role", () => {
    expect(() => assertStudentAccess("student")).not.toThrow();
    expect(() => assertStudentAccess("teacher")).toThrow();
    expect(() => assertStudentAccess("admin")).toThrow();
    expect(() => assertStudentAccess(null)).toThrow();
  });

  it("enforces world availability and enrolled subject authorization", () => {
    expect(() =>
      assertStudentWorldAuthorized({
        worldIsActive: false,
        worldSubjectId: null,
        enrolledSubjectIds: new Set(),
        assignedWorldIds: new Set(),
        worldId: WORLD_ID,
      })
    ).toThrow("not currently active");

    expect(() =>
      assertStudentWorldAuthorized({
        worldIsActive: true,
        worldSubjectId: SUBJ_SCI,
        enrolledSubjectIds: new Set([SUBJ_MATH]),
        assignedWorldIds: new Set(),
        worldId: WORLD_ID,
      })
    ).toThrow("not enrolled");

    expect(() =>
      assertStudentWorldAuthorized({
        worldIsActive: true,
        worldSubjectId: SUBJ_MATH,
        enrolledSubjectIds: new Set([SUBJ_MATH]),
        assignedWorldIds: new Set(),
        worldId: WORLD_ID,
      })
    ).not.toThrow();
  });

  it("blocks unauthorized world detail access in service layer", async () => {
    mockFetchStudentWorldRaw.mockResolvedValue({
      id: WORLD_ID,
      title: "Science Valley",
      description: "Science world",
      subject_id: SUBJ_SCI,
      tiled_map_path: "/maps/starter-meadow.json",
      is_active: true,
      subject: { name: "Science" },
    });
    mockFetchStudentEnrollmentContext.mockResolvedValue({
      classroomIds: ["c1"],
      enrolledSubjectIds: new Set([SUBJ_MATH]),
      assignedModuleIds: new Set(),
      assignedQuestIds: new Set(),
    });

    await expect(
      getAuthorizedStudentWorldDetail(STUDENT_ID, "student", WORLD_ID)
    ).rejects.toThrow("not enrolled");
    expect(mockFetchWorldUnitsAndQuests).not.toHaveBeenCalled();
  });

  it("calculates world completion percentages and student home level/XP accurately", async () => {
    expect(calculateWorldCompletionPercent(0, 0)).toBe(0);
    expect(calculateWorldCompletionPercent(2, 4)).toBe(50);
    expect(calculateWorldCompletionPercent(5, 4)).toBe(100);

    mockFetchStudentXpAndRecentProgress.mockResolvedValue({
      totalXp: 520,
      continueWorldId: WORLD_ID,
      recentProgress: [],
    });
    mockFetchAuthorizedStudentWorlds.mockResolvedValue([
      {
        id: WORLD_ID,
        slug: "math-meadow",
        title: "Math Meadow",
        description: "Fractions",
        subjectName: "Mathematics",
        tiledMapPath: "/maps/starter-meadow.json",
        isActive: true,
        unitCount: 2,
        totalQuests: 4,
        completedQuests: 2,
        completionPercent: 50,
      },
    ]);

    const dashboard = await getStudentHomeDashboard(STUDENT_ID, "student");
    expect(dashboard.totalXp).toBe(520);
    expect(dashboard.level).toBe(3);
    expect(dashboard.xpIntoLevel).toBe(20);
    expect(dashboard.continueHref).toBe(`/student/play/${WORLD_ID}`);
  });
});

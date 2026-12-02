import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAdminClassroomAction,
  createGradeLevelAction,
  createSubjectAction,
  createWorldAction,
  deleteGradeLevelAction,
  deleteSubjectAction,
} from "../actions";
import {
  assertAcademicReadAccess,
  assertAcademicWriteAccess,
  assertAuthorizedTeacherRole,
} from "../auth";
import {
  createGradeLevelSchema,
  createSubjectSchema,
  createWorldSchema,
} from "../schemas";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/shared/config/env", () => ({
  isSupabaseConfigured: () => true,
}));

const mockGetCurrentSession = vi.fn();
vi.mock("@/modules/authentication/auth", () => ({
  getCurrentSession: () => mockGetCurrentSession(),
}));

const mockRecordSecurityEvent = vi.fn(async (_payload: unknown) => undefined);
vi.mock("@/modules/system-security/service", () => ({
  recordSecurityEvent: (payload: unknown) => mockRecordSecurityEvent(payload),
}));

const mockCountAcademicDependencies = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock("../db", async () => {
  const actual = await vi.importActual<typeof import("../db")>("../db");
  return {
    ...actual,
    countAcademicDependencies: (...args: unknown[]) =>
      mockCountAcademicDependencies(...args),
    getAdminDbClient: async () => ({
      from: mockAdminFrom,
    }),
  };
});

const ADMIN_ID = "00000000-0000-4000-8000-000000000001";
const GRADE_ID = "00000000-0000-4000-8000-000000000010";
const SUBJECT_ID = "00000000-0000-4000-8000-000000000020";
const TEACHER_ID = "00000000-0000-4000-8000-000000000030";
const YEAR_ID = "00000000-0000-4000-8000-000000000040";

describe("academic-management module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentSession.mockResolvedValue({
      userId: ADMIN_ID,
      email: "admin@school.edu",
      profile: {
        id: ADMIN_ID,
        role: "admin",
        is_active: true,
      },
    });
  });

  it("enforces read, admin-write, and teacher-assignment permissions", () => {
    expect(() => assertAcademicReadAccess("student")).not.toThrow();
    expect(() => assertAcademicWriteAccess("admin")).not.toThrow();
    expect(() => assertAcademicWriteAccess("teacher")).toThrow();
    expect(() => assertAcademicWriteAccess("student")).toThrow();
    expect(() => assertAuthorizedTeacherRole("teacher")).not.toThrow();
    expect(() => assertAuthorizedTeacherRole("student")).toThrow();
  });

  it("allows configuring arbitrary subjects and grade levels without hardcoded lists", () => {
    expect(
      createGradeLevelSchema.safeParse({
        code: "K1",
        name: "Kindergarten",
        sortOrder: 1,
      }).success
    ).toBe(true);

    expect(
      createSubjectSchema.safeParse({
        code: "ROBOTICS-8",
        name: "Intro to Robotics",
        gradeLevelIds: [GRADE_ID],
      }).success
    ).toBe(true);

    expect(
      createWorldSchema.safeParse({
        slug: "robotics-lab",
        title: "Robotics Lab",
        subjectId: SUBJECT_ID,
        tiledMapPath: "/maps/starter-meadow.json",
      }).success
    ).toBe(true);
  });

  it("creates grade levels, subjects with grade associations, and game worlds", async () => {
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "grade_levels") {
        return {
          insert: () => ({
            select: () => ({
              single: async () => ({ data: { id: GRADE_ID }, error: null }),
            }),
          }),
        };
      }
      if (table === "subjects") {
        return {
          insert: () => ({
            select: () => ({
              single: async () => ({ data: { id: SUBJECT_ID }, error: null }),
            }),
          }),
        };
      }
      if (table === "subject_grade_levels") {
        return {
          insert: async () => ({ error: null }),
        };
      }
      if (table === "game_maps") {
        return {
          insert: () => ({
            select: () => ({
              single: async () => ({
                data: { id: "00000000-0000-4000-8000-000000000050" },
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });

    const gradeFd = new FormData();
    gradeFd.set("code", "G10");
    gradeFd.set("name", "Grade 10");
    gradeFd.set("sortOrder", "10");
    const gradeRes = await createGradeLevelAction(gradeFd);
    expect(gradeRes.ok).toBe(true);

    const subjFd = new FormData();
    subjFd.set("code", "BIO");
    subjFd.set("name", "Biology");
    subjFd.append("gradeLevelIds", GRADE_ID);
    const subjRes = await createSubjectAction(subjFd);
    expect(subjRes.ok).toBe(true);

    const worldFd = new FormData();
    worldFd.set("slug", "bio-forest");
    worldFd.set("title", "Biology Forest");
    worldFd.set("subjectId", SUBJECT_ID);
    worldFd.set("tiledMapPath", "/maps/starter-meadow.json");
    worldFd.set("assetsJson", '{"tileset":"forest"}');
    const worldRes = await createWorldAction(worldFd);
    expect(worldRes.ok).toBe(true);
  });

  it("validates teacher role when creating a classroom", async () => {
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { role: "student", is_active: true },
              }),
            }),
          }),
        };
      }
      return {};
    });

    const fd = new FormData();
    fd.set("name", "Section B");
    fd.set("joinCode", "BIO10B");
    fd.set("teacherId", TEACHER_ID);
    fd.set("gradeLevelId", GRADE_ID);
    fd.set("subjectId", SUBJECT_ID);
    fd.set("schoolYearId", YEAR_ID);

    const res = await createAdminClassroomAction(fd);
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe("VALIDATION_ERROR");
  });

  it("blocks destructive deletion when dependent academic records exist", async () => {
    mockCountAcademicDependencies.mockResolvedValue(2);

    const gradeDel = await deleteGradeLevelAction(GRADE_ID);
    expect(gradeDel.ok).toBe(false);
    expect(gradeDel.error?.code).toBe("CONFLICT");

    const subjDel = await deleteSubjectAction(SUBJECT_ID);
    expect(subjDel.ok).toBe(false);
    expect(subjDel.error?.code).toBe("CONFLICT");
  });
});

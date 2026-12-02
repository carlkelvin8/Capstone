import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  assignContentToClassroomAction,
  teacherEnrollStudentAction,
} from "../actions";
import {
  assertClassroomJoinAccess,
  assertClassroomManageAccess,
  assertTeacherEnrollmentAuthorized,
  assertTeacherOwnsClassroom,
} from "../auth";
import {
  classStudentFilterSchema,
  teacherClassFilterSchema,
} from "../schemas";
import {
  getAuthorizedClassroomProgress,
  getAuthorizedTeacherClassroom,
} from "../service";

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

const mockSupabaseFrom = vi.fn();
vi.mock("@/shared/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: mockSupabaseFrom,
  }),
}));

const mockFetchTeacherClassroomById = vi.fn();
const mockFetchClassroomProgressSummary = vi.fn();

vi.mock("../db", async () => {
  const actual = await vi.importActual<typeof import("../db")>("../db");
  return {
    ...actual,
    fetchTeacherClassroomById: (...args: unknown[]) =>
      mockFetchTeacherClassroomById(...args),
    fetchClassroomProgressSummary: (...args: unknown[]) =>
      mockFetchClassroomProgressSummary(...args),
  };
});

const TEACHER_A = "00000000-0000-4000-8000-000000000001";
const TEACHER_B = "00000000-0000-4000-8000-000000000002";
const STUDENT_1 = "00000000-0000-4000-8000-000000000003";
const CLASS_A = "00000000-0000-4000-8000-000000000010";
const MODULE_1 = "00000000-0000-4000-8000-000000000020";

describe("classroom-management module", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentSession.mockResolvedValue({
      userId: TEACHER_A,
      email: "teachera@school.edu",
      profile: {
        id: TEACHER_A,
        role: "teacher",
        is_active: true,
      },
    });
  });

  it("enforces role permissions, teacher ownership, and explicit enrollment authorization", () => {
    expect(() => assertClassroomManageAccess("teacher")).not.toThrow();
    expect(() => assertClassroomManageAccess("student")).toThrow();
    expect(() => assertClassroomJoinAccess("student")).not.toThrow();
    expect(() => assertClassroomJoinAccess("teacher")).toThrow();

    expect(() =>
      assertTeacherOwnsClassroom(TEACHER_A, TEACHER_A, "teacher")
    ).not.toThrow();
    expect(() =>
      assertTeacherOwnsClassroom(TEACHER_A, TEACHER_B, "teacher")
    ).toThrow("not authorized");
    expect(() =>
      assertTeacherOwnsClassroom(TEACHER_A, TEACHER_B, "admin")
    ).not.toThrow();

    expect(() =>
      assertTeacherEnrollmentAuthorized(false, "teacher")
    ).toThrow("not enabled");
    expect(() =>
      assertTeacherEnrollmentAuthorized(true, "teacher")
    ).not.toThrow();
  });

  it("isolates cross-class access for classroom details and progress", async () => {
    mockFetchTeacherClassroomById.mockResolvedValue({
      id: CLASS_A,
      name: "Grade 5 Math",
      teacher_id: TEACHER_B,
      allow_teacher_enrollment: false,
    });

    await expect(
      getAuthorizedTeacherClassroom(TEACHER_A, "teacher", CLASS_A)
    ).rejects.toThrow("not authorized");

    await expect(
      getAuthorizedClassroomProgress(TEACHER_A, "teacher", CLASS_A)
    ).rejects.toThrow("not authorized");
    expect(mockFetchClassroomProgressSummary).not.toHaveBeenCalled();
  });

  it("blocks teacher enrollment unless explicitly authorized on the classroom", async () => {
    mockFetchTeacherClassroomById.mockResolvedValue({
      id: CLASS_A,
      name: "Grade 5 Math",
      teacher_id: TEACHER_A,
      allow_teacher_enrollment: false,
    });

    const fd = new FormData();
    fd.set("classroomId", CLASS_A);
    fd.set("studentId", STUDENT_1);

    const blocked = await teacherEnrollStudentAction(fd);
    expect(blocked.ok).toBe(false);
    expect(blocked.error?.code).toBe("FORBIDDEN");

    mockFetchTeacherClassroomById.mockResolvedValue({
      id: CLASS_A,
      name: "Grade 5 Math",
      teacher_id: TEACHER_A,
      allow_teacher_enrollment: true,
    });
    mockSupabaseFrom.mockReturnValue({
      insert: async () => ({ error: null }),
    });

    const allowed = await teacherEnrollStudentAction(fd);
    expect(allowed.ok).toBe(true);
    expect(mockRecordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "TEACHER_STUDENT_ENROLLED",
        resourceId: CLASS_A,
      })
    );
  });

  it("validates published status before assigning learning content to an authorized classroom", async () => {
    mockFetchTeacherClassroomById.mockResolvedValue({
      id: CLASS_A,
      name: "Grade 5 Math",
      teacher_id: TEACHER_A,
      allow_teacher_enrollment: true,
    });

    mockSupabaseFrom.mockImplementation((table: string) => {
      if (table === "learning_modules") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: MODULE_1, is_published: false },
              }),
            }),
          }),
        };
      }
      return {};
    });

    const fd = new FormData();
    fd.set("classroomId", CLASS_A);
    fd.set("targetType", "module");
    fd.set("targetId", MODULE_1);

    const draftRes = await assignContentToClassroomAction(fd);
    expect(draftRes.ok).toBe(false);
    expect(draftRes.error?.code).toBe("VALIDATION_ERROR");

    mockSupabaseFrom.mockImplementation((table: string) => {
      if (table === "learning_modules") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: MODULE_1, is_published: true },
              }),
            }),
          }),
        };
      }
      if (table === "classroom_assignments") {
        return {
          insert: async () => ({ error: null }),
        };
      }
      return {};
    });

    const publishedRes = await assignContentToClassroomAction(fd);
    expect(publishedRes.ok).toBe(true);
    expect(mockRecordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "TEACHER_CONTENT_ASSIGNED",
        resourceId: CLASS_A,
      })
    );
  });

  it("parses teacher class and student search/pagination filters", () => {
    expect(teacherClassFilterSchema.parse({ q: "math", page: "2" })).toEqual({
      q: "math",
      status: "active",
      page: 2,
      pageSize: 10,
    });
    expect(classStudentFilterSchema.parse({ q: "alex" })).toEqual({
      q: "alex",
      page: 1,
      pageSize: 15,
    });
  });
});

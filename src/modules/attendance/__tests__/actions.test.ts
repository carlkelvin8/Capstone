import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSchoolDate } from "../schemas";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const getCurrentSession = vi.fn();
vi.mock("@/modules/authentication/auth", () => ({
  getCurrentSession: () => getCurrentSession(),
}));

const recordSecurityEvent = vi.fn(async (..._args: unknown[]) => undefined);
vi.mock("@/modules/system-security/service", () => ({
  recordSecurityEvent: (...args: unknown[]) => recordSecurityEvent(...args),
}));

const fetchTeacherClassroomById = vi.fn(async (..._args: unknown[]): Promise<{
  id: string; name: string; teacher_id: string;
} | null> => null);
vi.mock("@/modules/classroom-management/db", () => ({
  fetchTeacherClassroomById: (...args: unknown[]) => fetchTeacherClassroomById(...args),
}));

const listClassStudents = vi.fn(async (..._args: unknown[]): Promise<Array<{
  id: string; full_name: string;
}>> => []);
const upsertClassAttendance = vi.fn(async (..._args: unknown[]) => undefined);
vi.mock("../db", () => ({
  listClassStudents: (...args: unknown[]) => listClassStudents(...args),
  upsertClassAttendance: (...args: unknown[]) => upsertClassAttendance(...args),
}));

const { saveAttendanceAction } = await import("../actions");

const TEACHER_A = "00000000-0000-4000-8000-000000000001";
const TEACHER_B = "00000000-0000-4000-8000-000000000002";
const CLASS_ID = "00000000-0000-4000-8000-000000000010";
const STUDENT_ID = "00000000-0000-4000-8000-000000000020";
const OUTSIDE_STUDENT_ID = "00000000-0000-4000-8000-000000000021";

function makeForm(studentId = STUDENT_ID): FormData {
  const form = new FormData();
  form.set("classroomId", CLASS_ID);
  form.set("attendanceDate", getSchoolDate());
  form.set("entries", JSON.stringify([{ studentId, status: "present", note: "" }]));
  return form;
}

describe("saveAttendanceAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentSession.mockResolvedValue({
      userId: TEACHER_A,
      profile: { id: TEACHER_A, role: "teacher", is_active: true },
    });
    fetchTeacherClassroomById.mockResolvedValue({
      id: CLASS_ID,
      name: "Grade 5 Math",
      teacher_id: TEACHER_A,
    });
    listClassStudents.mockResolvedValue([{ id: STUDENT_ID, full_name: "Alex" }]);
  });

  it("saves valid attendance and records an audit event", async () => {
    const result = await saveAttendanceAction(null, makeForm());

    expect(result).toMatchObject({ ok: true, data: { savedCount: 1, auditWarning: false } });
    expect(upsertClassAttendance).toHaveBeenCalledWith([expect.objectContaining({
      classroom_id: CLASS_ID,
      student_id: STUDENT_ID,
      marked_by: TEACHER_A,
      status: "present",
    })]);
    expect(recordSecurityEvent).toHaveBeenCalledTimes(1);
  });

  it("rejects unsigned, student, and non-owner callers before writing", async () => {
    getCurrentSession.mockResolvedValueOnce(null);
    expect((await saveAttendanceAction(null, makeForm())).error?.code).toBe("UNAUTHORIZED");

    getCurrentSession.mockResolvedValueOnce({ userId: STUDENT_ID, profile: { role: "student" } });
    expect((await saveAttendanceAction(null, makeForm())).error?.code).toBe("FORBIDDEN");

    fetchTeacherClassroomById.mockResolvedValueOnce({ id: CLASS_ID, name: "Other class", teacher_id: TEACHER_B });
    expect((await saveAttendanceAction(null, makeForm())).error?.code).toBe("FORBIDDEN");

    expect(upsertClassAttendance).not.toHaveBeenCalled();
  });

  it("rejects a student who is not enrolled in the requested class", async () => {
    const result = await saveAttendanceAction(null, makeForm(OUTSIDE_STUDENT_ID));
    expect(result.error?.code).toBe("FORBIDDEN");
    expect(upsertClassAttendance).not.toHaveBeenCalled();
  });

  it("reports that audit logging failed without falsely claiming the save failed", async () => {
    recordSecurityEvent.mockRejectedValueOnce(new Error("audit store unavailable"));
    const result = await saveAttendanceAction(null, makeForm());
    expect(result).toMatchObject({ ok: true, data: { savedCount: 1, auditWarning: true } });
    expect(upsertClassAttendance).toHaveBeenCalledTimes(1);
  });
});

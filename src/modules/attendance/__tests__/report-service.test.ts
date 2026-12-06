import { beforeEach, describe, expect, it, vi } from "vitest";

const listTeacherAttendanceClassrooms = vi.fn();
const listAttendanceReportRows = vi.fn();
vi.mock("../db", () => ({
  listClassAttendance: vi.fn(),
  listClassStudents: vi.fn(),
  listAttendanceCorrectionHistory: vi.fn(),
  listAttendanceReportRows: (...args: unknown[]) => listAttendanceReportRows(...args),
  listTeacherAttendanceClassrooms: (...args: unknown[]) => listTeacherAttendanceClassrooms(...args),
  listStudentAttendance: vi.fn(),
}));
vi.mock("@/modules/authentication/rate-limit", () => ({
  assertDistributedRateLimit: vi.fn(async () => undefined),
}));

const { getTeacherAttendanceReport } = await import("../service");

const TEACHER_ID = "00000000-0000-4000-8000-000000000001";
const OWN_CLASS_ID = "00000000-0000-4000-8000-000000000010";
const OTHER_CLASS_ID = "00000000-0000-4000-8000-000000000011";
const FILTERS = { fromDate: "2026-12-01", toDate: "2026-12-06" };

describe("teacher attendance reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listTeacherAttendanceClassrooms.mockResolvedValue([{ id: OWN_CLASS_ID, name: "Grade 5 Math" }]);
    listAttendanceReportRows.mockResolvedValue({
      rows: [],
      summary: { recordCount: 0, presentCount: 0, lateCount: 0, absentCount: 0, excusedCount: 0 },
      nextCursor: null,
    });
  });

  it("requires an authenticated teacher and refuses another class", async () => {
    await expect(getTeacherAttendanceReport(TEACHER_ID, "student", FILTERS))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(getTeacherAttendanceReport(TEACHER_ID, "teacher", {
      ...FILTERS, classroomId: OTHER_CLASS_ID,
    })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(listAttendanceReportRows).not.toHaveBeenCalled();
  });

  it("limits all-class reports to the caller's own class IDs and selected dates", async () => {
    const result = await getTeacherAttendanceReport(TEACHER_ID, "teacher", FILTERS);

    expect(listAttendanceReportRows).toHaveBeenCalledWith([OWN_CLASS_ID], "2026-12-01", "2026-12-06", undefined, 50);
    expect(result.classrooms).toEqual([{ id: OWN_CLASS_ID, name: "Grade 5 Math" }]);
    expect(result.filters.fromDate).toBe("2026-12-01");
    expect(result.summary.recordCount).toBe(0);
  });

  it("returns an empty, correctly scoped result when the teacher has no classes", async () => {
    listTeacherAttendanceClassrooms.mockResolvedValueOnce([]);

    const result = await getTeacherAttendanceReport(TEACHER_ID, "teacher", FILTERS);

    expect(listAttendanceReportRows).not.toHaveBeenCalled();
    expect(result.rows).toEqual([]);
    expect(result.summary.recordCount).toBe(0);
  });
});

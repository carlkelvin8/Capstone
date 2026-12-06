import { describe, expect, it } from "vitest";
import { assertTeacherOwnsClassroom } from "@/modules/classroom-management/auth";
import { assertStudentAccess } from "@/modules/student/auth";
import { assertAttendanceStudentsEnrolled } from "../service";
import {
  attendanceDateSchema,
  attendanceReportFilterSchema,
  getDefaultAttendanceReportRange,
  getSchoolDate,
  saveAttendanceSchema,
} from "../schemas";

const CLASS_ID = "55555555-5555-4555-8555-555555555501";
const STUDENT_A = "11111111-1111-4111-8111-111111111103";
const STUDENT_B = "11111111-1111-4111-8111-111111111104";

describe("attendance rules", () => {
  it("rejects invalid dates and dates after the school-local current day", () => {
    expect(getSchoolDate(new Date("2026-12-06T16:30:00.000Z"))).toBe("2026-12-07");
    expect(attendanceDateSchema.safeParse("2026-12-06").success).toBe(true);
    expect(saveAttendanceSchema.safeParse({
      classroomId: CLASS_ID,
      attendanceDate: "2026-02-31",
      entries: [{ studentId: STUDENT_A, status: "present" }],
    }).success).toBe(false);

    const tomorrow = new Date(`${getSchoolDate()}T12:00:00+08:00`);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const futureDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(tomorrow);
    expect(saveAttendanceSchema.safeParse({
      classroomId: CLASS_ID,
      attendanceDate: futureDate,
      entries: [{ studentId: STUDENT_A, status: "present" }],
    }).success).toBe(false);
  });

  it("rejects duplicate, oversized-note, and invalid status entries", () => {
    const entry = { studentId: STUDENT_A, status: "present", note: "" };
    expect(saveAttendanceSchema.safeParse({ classroomId: CLASS_ID, attendanceDate: getSchoolDate(), entries: [entry, entry] }).success).toBe(false);
    expect(saveAttendanceSchema.safeParse({ classroomId: CLASS_ID, attendanceDate: getSchoolDate(), entries: [{ ...entry, note: "x".repeat(301) }] }).success).toBe(false);
    expect(saveAttendanceSchema.safeParse({ classroomId: CLASS_ID, attendanceDate: getSchoolDate(), entries: [{ ...entry, status: "unknown" }] }).success).toBe(false);
  });

  it("validates report date ranges and defaults to this Manila month", () => {
    expect(getDefaultAttendanceReportRange(new Date("2026-12-06T16:30:00.000Z"))).toEqual({
      fromDate: "2026-12-01",
      toDate: "2026-12-07",
    });
    const schoolToday = getSchoolDate();
    expect(attendanceReportFilterSchema.safeParse({
      classroomId: "",
      fromDate: `${schoolToday.slice(0, 7)}-01`,
      toDate: schoolToday,
    }).success).toBe(true);
    expect(attendanceReportFilterSchema.safeParse({
      fromDate: "2026-12-08",
      toDate: "2026-12-07",
    }).success).toBe(false);
    expect(attendanceReportFilterSchema.safeParse({
      fromDate: "2025-12-01",
      toDate: "2026-12-07",
    }).success).toBe(false);
  });

  it("limits attendance entries to enrolled students", () => {
    expect(() => assertAttendanceStudentsEnrolled([STUDENT_A], new Set([STUDENT_A]))).not.toThrow();
    expect(() => assertAttendanceStudentsEnrolled([STUDENT_B], new Set([STUDENT_A]))).toThrow("students enrolled");
  });

  it("enforces teacher ownership and student-only personal access", () => {
    expect(() => assertTeacherOwnsClassroom("teacher-a", "teacher-a", "teacher")).not.toThrow();
    expect(() => assertTeacherOwnsClassroom("teacher-a", "teacher-b", "teacher")).toThrow("not authorized");
    expect(() => assertStudentAccess("student")).not.toThrow();
    expect(() => assertStudentAccess("teacher")).toThrow("Student access is required");
  });
});

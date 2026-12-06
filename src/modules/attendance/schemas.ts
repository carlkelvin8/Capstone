import { z } from "zod";

export const attendanceStatusSchema = z.enum([
  "present",
  "late",
  "absent",
  "excused",
]);

export const attendanceDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid attendance date.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Choose a valid attendance date.")
  .refine((value) => value <= getSchoolDate(), "Attendance cannot be recorded for a future date.");

export const attendanceEntrySchema = z.object({
  studentId: z.string().uuid(),
  status: attendanceStatusSchema,
  note: z.string().trim().max(300, "Notes must be 300 characters or fewer.").default(""),
  correctionReason: z.string().trim().max(300, "Correction reasons must be 300 characters or fewer.").default(""),
});

export const saveAttendanceSchema = z.object({
  classroomId: z.string().uuid(),
  attendanceDate: attendanceDateSchema,
  entries: z.array(attendanceEntrySchema).min(1).max(500),
}).superRefine(({ entries }, ctx) => {
  const seen = new Set<string>();
  entries.forEach((entry, index) => {
    if (seen.has(entry.studentId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["entries", index, "studentId"],
        message: "A student can only have one attendance record per class and day.",
      });
    }
    seen.add(entry.studentId);
  });
});

export const attendanceReportFilterSchema = z.object({
  classroomId: z.preprocess((value) => value === "" ? undefined : value, z.string().uuid().optional()),
  fromDate: attendanceDateSchema,
  toDate: attendanceDateSchema,
}).superRefine(({ fromDate, toDate }, ctx) => {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (from > to) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fromDate"], message: "Start date must be on or before the end date." });
  } else if (to - from > 366 * 24 * 60 * 60 * 1000) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fromDate"], message: "Choose a date range of one year or less." });
  }
});

export const attendanceReportCursorSchema = z.string().min(1).max(256).optional();

export function getDefaultAttendanceReportRange(now = new Date()): {
  fromDate: string;
  toDate: string;
} {
  const toDate = getSchoolDate(now);
  return { fromDate: `${toDate.slice(0, 7)}-01`, toDate };
}

export function getSchoolDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;
export type AttendanceEntryInput = z.infer<typeof attendanceEntrySchema>;
export type SaveAttendanceInput = z.infer<typeof saveAttendanceSchema>;
export type AttendanceReportFilters = z.infer<typeof attendanceReportFilterSchema>;

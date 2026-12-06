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

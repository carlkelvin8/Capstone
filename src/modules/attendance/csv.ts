import type { AttendanceReportRow } from "./db";

const HEADERS = [
  "Attendance date",
  "Class",
  "Subject",
  "Student",
  "Status",
  "Teacher note",
  "Marked by",
  "Last updated (UTC)",
  "Correction count",
  "Last corrected at (UTC)",
  "Last corrected by",
  "Previous status",
  "Corrected status",
  "Correction reason",
] as const;

function safeCell(value: string | number | null | undefined): string {
  const text = String(value ?? "");
  const protectedText = /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${protectedText.replaceAll('"', '""')}"`;
}

/** Builds an RFC 4180 CSV that is safe to open in common spreadsheet apps. */
export function buildAttendanceCsv(rows: AttendanceReportRow[]): string {
  const lines = [HEADERS.map(safeCell).join(",")];
  for (const row of rows) {
    lines.push([
      row.attendance_date,
      row.classroom_name,
      row.subject_name,
      row.student_name,
      row.status,
      row.note,
      row.marked_by_name,
      row.updated_at,
      row.correction_count,
      row.last_correction?.changed_at,
      row.last_correction?.changed_by_name,
      row.last_correction?.from_status,
      row.last_correction?.to_status,
      row.last_correction?.correction_reason,
    ].map(safeCell).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

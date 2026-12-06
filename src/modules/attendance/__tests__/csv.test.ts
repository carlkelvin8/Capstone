import { describe, expect, it } from "vitest";
import { buildAttendanceCsv } from "../csv";
import type { AttendanceReportRow } from "../db";

const row: AttendanceReportRow = {
  id: "record-1",
  classroom_id: "class-1",
  student_id: "student-1",
  attendance_date: "2026-12-06",
  status: "present",
  note: "Checked, ready",
  marked_by: "teacher-1",
  correction_reason: null,
  created_at: "2026-12-06T01:00:00.000Z",
  updated_at: "2026-12-06T01:05:00.000Z",
  classroom_name: "Grade 5, A",
  subject_name: "Math",
  student_name: "Alex Student",
  marked_by_name: "Teacher One",
  correction_count: 0,
  last_correction: null,
};

describe("attendance CSV export", () => {
  it("writes UTF-8 BOM, RFC 4180 escaping, and stable CRLF rows", () => {
    const csv = buildAttendanceCsv([row]);
    expect(csv.startsWith("\uFEFF" )).toBe(true);
    expect(csv).toContain('"Grade 5, A"');
    expect(csv).toContain('"Checked, ready"');
    expect(csv).toContain("\r\n");
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("neutralizes spreadsheet formulas in student-provided fields", () => {
    const csv = buildAttendanceCsv([{ ...row, note: "\t=HYPERLINK(\"https://example.test\",\"open\")" }]);
    expect(csv).toContain("\"'\t=HYPERLINK(\"\"https://example.test\"\",\"\"open\"\")\"");
  });
});

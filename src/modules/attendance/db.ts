import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { AttendanceStatus } from "./schemas";

export interface AttendanceStudent {
  id: string;
  full_name: string;
  email: string;
}

export interface AttendanceRecord {
  id: string;
  classroom_id: string;
  student_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  note: string;
  marked_by: string;
  correction_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceCorrection {
  id: string;
  attendance_record_id: string;
  classroom_id: string;
  student_id: string;
  attendance_date: string;
  from_status: AttendanceStatus;
  to_status: AttendanceStatus;
  from_note: string;
  to_note: string;
  correction_reason: string;
  changed_by: string;
  changed_by_name: string;
  changed_at: string;
}

function chunkValues<T>(values: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
}

type AttendanceDatabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

async function listAttendanceReportProfileNames(
  db: AttendanceDatabase,
  profileIds: string[]
): Promise<Map<string, string>> {
  const batches = chunkValues(profileIds, 100);
  const profiles: Array<{ id: string; full_name: string }> = [];
  for (let index = 0; index < batches.length; index += 5) {
    const pages = await Promise.all(batches.slice(index, index + 5).map(async (batch) => {
      const { data, error } = await db.from("profiles").select("id, full_name").in("id", batch);
      if (error) throw new AppError("DATABASE_ERROR", "Could not load report student and teacher names.");
      return (data ?? []) as Array<{ id: string; full_name: string }>;
    }));
    profiles.push(...pages.flat());
  }
  return new Map(profiles.map((profile) => [profile.id, profile.full_name]));
}

async function listAttendanceReportClassrooms(
  db: AttendanceDatabase,
  classroomIds: string[]
): Promise<Map<string, { name: string; subject: string }>> {
  const batches = chunkValues(classroomIds, 100);
  const rows: Array<{ id: string; name: string; subject: { name: string } | null }> = [];
  for (let index = 0; index < batches.length; index += 5) {
    const pages = await Promise.all(batches.slice(index, index + 5).map(async (batch) => {
      const { data, error } = await db
        .from("classrooms")
        .select("id, name, subject:subjects(name)")
        .in("id", batch);
      if (error) throw new AppError("DATABASE_ERROR", "Could not load report class names.");
      return (data ?? []) as unknown as Array<{ id: string; name: string; subject: { name: string } | null }>;
    }));
    rows.push(...pages.flat());
  }
  return new Map(rows.map((row) => [row.id, { name: row.name, subject: row.subject?.name ?? "Class" }]));
}

export interface AttendanceReportRow extends AttendanceRecord {
  classroom_name: string;
  subject_name: string;
  student_name: string;
  marked_by_name: string;
  correction_count: number;
  last_correction: AttendanceCorrection | null;
}

export interface StudentAttendanceRecord extends Omit<AttendanceRecord, "correction_reason"> {
  classroom_name: string;
  subject_name: string;
}

export interface AttendanceReportClassroom {
  id: string;
  name: string;
}

export async function listTeacherAttendanceClassrooms(
  teacherId: string
): Promise<AttendanceReportClassroom[]> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("classrooms")
    .select("id, name")
    .eq("teacher_id", teacherId)
    .order("name", { ascending: true });

  if (error) throw new AppError("DATABASE_ERROR", "Could not load your attendance classes.");
  return (data ?? []) as AttendanceReportClassroom[];
}

export async function listClassStudents(classroomId: string): Promise<AttendanceStudent[]> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("classroom_enrollments")
    .select("student:profiles!classroom_enrollments_student_id_fkey(id, full_name, email)")
    .eq("classroom_id", classroomId);

  if (error) throw new AppError("DATABASE_ERROR", "Could not load this class roster.");

  return (data ?? [])
    .map((row) => (row as unknown as { student: AttendanceStudent | null }).student)
    .filter((student): student is AttendanceStudent => Boolean(student))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
}

export async function listClassAttendance(
  classroomId: string,
  date: string
): Promise<AttendanceRecord[]> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("attendance_records")
    .select("id, classroom_id, student_id, attendance_date, status, note, marked_by, correction_reason, created_at, updated_at")
    .eq("classroom_id", classroomId)
    .eq("attendance_date", date)
    .order("updated_at", { ascending: false });

  if (error) throw new AppError("DATABASE_ERROR", "Could not load attendance for this date.");
  return (data ?? []) as AttendanceRecord[];
}

export async function upsertClassAttendance(
  rows: Array<{
    classroom_id: string;
    student_id: string;
    attendance_date: string;
    status: AttendanceStatus;
    note: string;
    marked_by: string;
    correction_reason: string | null;
  }>
): Promise<void> {
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("attendance_records")
    .upsert(rows, { onConflict: "classroom_id,student_id,attendance_date" });
  if (error) {
    if (error.code === "23505") {
      throw new AppError("CONFLICT", "Attendance was changed at the same time. Refresh and try again.");
    }
    if (error.code === "P0001" || error.message?.toLowerCase().includes("correction reason")) {
      throw new AppError("CONFLICT", "This attendance record changed while you were editing. Refresh and review the latest mark before correcting it.");
    }
    throw new AppError("DATABASE_ERROR", "Could not save attendance. Please try again.");
  }
}

export async function listAttendanceCorrectionHistory(
  attendanceRecordIds: string[]
): Promise<AttendanceCorrection[]> {
  if (attendanceRecordIds.length === 0) return [];
  const db = await createSupabaseServerClient();
  const result: AttendanceCorrection[] = [];
  const pageSize = 500;
  for (const batch of chunkValues([...new Set(attendanceRecordIds)], 200)) {
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await db
        .from("attendance_record_history")
        .select("id, attendance_record_id, classroom_id, student_id, attendance_date, from_status, to_status, from_note, to_note, correction_reason, changed_by, changed_by_name, changed_at")
        .in("attendance_record_id", batch)
        .order("changed_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) throw new AppError("DATABASE_ERROR", "Could not load attendance correction history.");
      const page = (data ?? []) as AttendanceCorrection[];
      result.push(...page);
      if (page.length < pageSize) break;
    }
  }

  return result.sort((left, right) => right.changed_at.localeCompare(left.changed_at));
}

async function listAttendanceReportCorrectionHistory(
  classroomIds: string[],
  fromDate: string,
  toDate: string
): Promise<AttendanceCorrection[]> {
  const db = await createSupabaseServerClient();
  const result: AttendanceCorrection[] = [];
  const pageSize = 500;
  const maxCorrections = 50_000;
  for (const batch of chunkValues(classroomIds, 100)) {
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await db
        .from("attendance_record_history")
        .select("id, attendance_record_id, classroom_id, student_id, attendance_date, from_status, to_status, from_note, to_note, correction_reason, changed_by, changed_by_name, changed_at")
        .in("classroom_id", batch)
        .gte("attendance_date", fromDate)
        .lte("attendance_date", toDate)
        .order("changed_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) throw new AppError("DATABASE_ERROR", "Could not load attendance correction history for this report.");
      const page = (data ?? []) as AttendanceCorrection[];
      result.push(...page);
      if (result.length > maxCorrections) {
        throw new AppError("VALIDATION_ERROR", "This report contains more than 50,000 corrections. Choose one class or a shorter date range.");
      }
      if (page.length < pageSize) break;
    }
  }

  return result;
}

export async function listAttendanceReportRows(
  classroomIds: string[],
  fromDate: string,
  toDate: string
): Promise<AttendanceReportRow[]> {
  if (classroomIds.length === 0) return [];
  const maxReportRows = 20_000;
  const db = await createSupabaseServerClient();
  const records: AttendanceRecord[] = [];
  const pageSize = 500;
  for (const batch of chunkValues(classroomIds, 100)) {
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await db
        .from("attendance_records")
        .select("id, classroom_id, student_id, attendance_date, status, note, marked_by, correction_reason, created_at, updated_at")
        .in("classroom_id", batch)
        .gte("attendance_date", fromDate)
        .lte("attendance_date", toDate)
        .order("attendance_date", { ascending: false })
        .order("classroom_id", { ascending: true })
        .order("student_id", { ascending: true })
        .range(from, from + pageSize - 1);
      if (error) throw new AppError("DATABASE_ERROR", "Could not load attendance report.");
      const page = (data ?? []) as AttendanceRecord[];
      records.push(...page);
      if (records.length > maxReportRows) {
        throw new AppError("VALIDATION_ERROR", "This report contains more than 20,000 records. Choose one class or a shorter date range.");
      }
      if (page.length < pageSize) break;
    }
  }
  if (records.length === 0) return [];

  records.sort((left, right) => right.attendance_date.localeCompare(left.attendance_date)
    || left.classroom_id.localeCompare(right.classroom_id)
    || left.student_id.localeCompare(right.student_id));
  const profileIds = [...new Set(records.flatMap((record) => [record.student_id, record.marked_by]))];
  const [profileNames, classrooms, history] = await Promise.all([
    listAttendanceReportProfileNames(db, profileIds),
    listAttendanceReportClassrooms(db, classroomIds),
    listAttendanceReportCorrectionHistory(classroomIds, fromDate, toDate),
  ]);
  const historyByRecord = new Map<string, AttendanceCorrection[]>();
  for (const correction of history) {
    const entries = historyByRecord.get(correction.attendance_record_id) ?? [];
    entries.push(correction);
    historyByRecord.set(correction.attendance_record_id, entries);
  }

  return records.map((record) => {
    const corrections = historyByRecord.get(record.id) ?? [];
    const classroom = classrooms.get(record.classroom_id);
    return {
      ...record,
      classroom_name: classroom?.name ?? "Class",
      subject_name: classroom?.subject ?? "Class",
      student_name: profileNames.get(record.student_id) ?? "Student",
      marked_by_name: profileNames.get(record.marked_by) ?? "Teacher",
      correction_count: corrections.length,
      last_correction: corrections[0] ?? null,
    };
  });
}

export async function listStudentAttendance(studentId: string): Promise<StudentAttendanceRecord[]> {
  const db = await createSupabaseServerClient();
  const records: Array<Omit<AttendanceRecord, "correction_reason">> = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db
      .from("attendance_records")
      .select("id, classroom_id, student_id, attendance_date, status, note, marked_by, created_at, updated_at")
      .eq("student_id", studentId)
      .order("attendance_date", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw new AppError("DATABASE_ERROR", "Could not load your attendance history.");
    const page = (data ?? []) as Array<Omit<AttendanceRecord, "correction_reason">>;
    records.push(...page);
    if (page.length < pageSize) break;
  }
  const classroomIds = [...new Set(records.map((record) => record.classroom_id))];
  if (classroomIds.length === 0) return [];

  const { data: classrooms, error: classroomsError } = await db
    .from("classrooms")
    .select("id, name, subject:subjects(name)")
    .in("id", classroomIds);
  if (classroomsError) throw new AppError("DATABASE_ERROR", "Could not load your class details.");

  const byId = new Map(
    (classrooms ?? []).map((row) => {
      const item = row as unknown as { id: string; name: string; subject: { name: string } | null };
      return [item.id, { name: item.name, subject: item.subject?.name ?? "Class" }];
    })
  );

  return records.map((record) => ({
    ...record,
    classroom_name: byId.get(record.classroom_id)?.name ?? "Class",
    subject_name: byId.get(record.classroom_id)?.subject ?? "Class",
  }));
}

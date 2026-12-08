import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { decodeKeysetCursor, encodeKeysetCursor } from "@/shared/utils/keyset-cursor";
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

export interface AttendanceSummary {
  recordCount: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
}

export interface AttendancePage<T> {
  rows: T[];
  summary: AttendanceSummary;
  nextCursor: string | null;
}

export interface AttendanceReportClassroom {
  id: string;
  name: string;
}

export async function listTeacherAttendanceClassrooms(
  teacherId: string,
  actorRole?: "teacher" | "admin"
): Promise<AttendanceReportClassroom[]> {
  const db = await createSupabaseServerClient();
  const classrooms: AttendanceReportClassroom[] = [];
  const batchSize = 250;
  let afterId: string | undefined;
  while (true) {
    let query = db.from("classrooms").select("id, name");
    if (actorRole !== "admin") {
      query = query.eq("teacher_id", teacherId);
    } else {
      query = query.eq("is_archived", false);
    }
    if (afterId) query = query.gt("id", afterId);
    const { data, error } = await query.order("id").limit(batchSize);
    if (error) throw new AppError("DATABASE_ERROR", "Could not load your attendance classes.");
    const batch = (data ?? []) as AttendanceReportClassroom[];
    classrooms.push(...batch);
    if (batch.length < batchSize) break;
    afterId = batch.at(-1)?.id;
  }
  return classrooms.sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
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

export async function listAttendanceReportRows(
  classroomIds: string[],
  fromDate: string,
  toDate: string,
  rawCursor: string | undefined,
  pageSize: number,
): Promise<AttendancePage<AttendanceReportRow>> {
  const [page, summary] = await Promise.all([
    listAttendanceReportPage(classroomIds, fromDate, toDate, rawCursor, pageSize),
    getAttendanceReportSummary(classroomIds, fromDate, toDate),
  ]);
  return { ...page, summary };
}

export async function listAttendanceReportPage(
  classroomIds: string[],
  fromDate: string,
  toDate: string,
  rawCursor: string | undefined,
  pageSize: number
): Promise<Pick<AttendancePage<AttendanceReportRow>, "rows" | "nextCursor">> {
  const limit = Math.min(Math.max(1, Math.floor(pageSize)), 100);
  if (classroomIds.length === 0) return { rows: [], nextCursor: null };

  const cursor = decodeKeysetCursor(rawCursor);
  if (cursor && !isAttendanceDate(cursor.sortValue)) {
    throw new AppError("VALIDATION_ERROR", "The attendance page cursor is invalid. Restart from the first page.");
  }
  const db = await createSupabaseServerClient();
  const recordBatches = chunkValues(classroomIds, 100);
  const batchRows: AttendanceRecord[][] = [];
  for (let index = 0; index < recordBatches.length; index += 5) {
    const rows = await Promise.all(recordBatches.slice(index, index + 5).map((batch) =>
      fetchAttendanceReportRecords(db, batch, fromDate, toDate, cursor, limit + 1)
    ));
    batchRows.push(...rows);
  }
  const records = batchRows.flat().sort(compareAttendanceRecords).slice(0, limit + 1);
  const hasMore = records.length > limit;
  const visibleRecords = records.slice(0, limit);
  if (visibleRecords.length === 0) return { rows: [], nextCursor: null };

  const profileIds = [...new Set(visibleRecords.flatMap((record) => [record.student_id, record.marked_by]))];
  const pageClassroomIds = [...new Set(visibleRecords.map((record) => record.classroom_id))];
  const [profileNames, classrooms, historyResult] = await Promise.all([
    listAttendanceReportProfileNames(db, profileIds),
    listAttendanceReportClassrooms(db, pageClassroomIds),
    db.rpc("get_attendance_correction_summary", { p_record_ids: visibleRecords.map((record) => record.id) }),
  ]);
  if (historyResult.error) throw new AppError("DATABASE_ERROR", "Could not load attendance correction summaries.");
  const historyByRecord = new Map<string, { count: number; correction: AttendanceCorrection }>();
  for (const row of (historyResult.data ?? []) as Array<Record<string, unknown>>) {
    const attendanceRecordId = String(row.attendance_record_id);
    historyByRecord.set(attendanceRecordId, {
      count: Number(row.correction_count ?? 0),
      correction: {
        id: String(row.id),
        attendance_record_id: attendanceRecordId,
        classroom_id: String(row.classroom_id),
        student_id: String(row.student_id),
        attendance_date: String(row.attendance_date),
        from_status: row.from_status as AttendanceStatus,
        to_status: row.to_status as AttendanceStatus,
        from_note: String(row.from_note ?? ""),
        to_note: String(row.to_note ?? ""),
        correction_reason: String(row.correction_reason ?? ""),
        changed_by: String(row.changed_by),
        changed_by_name: String(row.changed_by_name ?? "Teacher"),
        changed_at: String(row.changed_at),
      },
    });
  }

  const rows = visibleRecords.map((record) => {
    const correction = historyByRecord.get(record.id);
    const classroom = classrooms.get(record.classroom_id);
    return {
      ...record,
      classroom_name: classroom?.name ?? "Class",
      subject_name: classroom?.subject ?? "Class",
      student_name: profileNames.get(record.student_id) ?? "Student",
      marked_by_name: profileNames.get(record.marked_by) ?? "Teacher",
      correction_count: correction?.count ?? 0,
      last_correction: correction?.correction ?? null,
    };
  });
  const lastRecord = visibleRecords.at(-1);
  return {
    rows,
    nextCursor: hasMore && lastRecord
      ? encodeKeysetCursor({ sortValue: lastRecord.attendance_date, id: lastRecord.id })
      : null,
  };
}

function isAttendanceDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function compareAttendanceRecords(left: AttendanceRecord, right: AttendanceRecord): number {
  return right.attendance_date.localeCompare(left.attendance_date) || right.id.localeCompare(left.id);
}

async function fetchAttendanceReportRecords(
  db: AttendanceDatabase,
  classroomIds: string[],
  fromDate: string,
  toDate: string,
  cursor: { sortValue: string; id: string } | null,
  limit: number
): Promise<AttendanceRecord[]> {
  const columns = "id, classroom_id, student_id, attendance_date, status, note, marked_by, correction_reason, created_at, updated_at";
  if (!cursor) {
    const { data, error } = await db.from("attendance_records")
      .select(columns).in("classroom_id", classroomIds)
      .gte("attendance_date", fromDate).lte("attendance_date", toDate)
      .order("attendance_date", { ascending: false }).order("id", { ascending: false }).limit(limit);
    if (error) throw new AppError("DATABASE_ERROR", "Could not load attendance report records.");
    return (data ?? []) as AttendanceRecord[];
  }

  const sameDay = await db.from("attendance_records")
    .select(columns).in("classroom_id", classroomIds)
    .eq("attendance_date", cursor.sortValue).gte("attendance_date", fromDate).lte("attendance_date", toDate)
    .lt("id", cursor.id).order("id", { ascending: false }).limit(limit);
  if (sameDay.error) throw new AppError("DATABASE_ERROR", "Could not load attendance report records.");
  const sameDayRows = (sameDay.data ?? []) as AttendanceRecord[];
  if (sameDayRows.length >= limit || cursor.sortValue <= fromDate) return sameDayRows;

  const older = await db.from("attendance_records")
    .select(columns).in("classroom_id", classroomIds)
    .gte("attendance_date", fromDate).lt("attendance_date", cursor.sortValue).lte("attendance_date", toDate)
    .order("attendance_date", { ascending: false }).order("id", { ascending: false })
    .limit(limit - sameDayRows.length);
  if (older.error) throw new AppError("DATABASE_ERROR", "Could not load attendance report records.");
  return [...sameDayRows, ...((older.data ?? []) as AttendanceRecord[])];
}

async function getAttendanceReportSummary(
  classroomIds: string[],
  fromDate: string,
  toDate: string
): Promise<AttendanceSummary> {
  if (classroomIds.length === 0) {
    return { recordCount: 0, presentCount: 0, lateCount: 0, absentCount: 0, excusedCount: 0 };
  }
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("get_attendance_report_summary", {
    p_classroom_ids: classroomIds,
    p_from_date: fromDate,
    p_to_date: toDate,
  });
  if (error) throw new AppError("DATABASE_ERROR", "Could not load attendance report summary.");
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  return {
    recordCount: Number(row?.record_count ?? 0),
    presentCount: Number(row?.present_count ?? 0),
    lateCount: Number(row?.late_count ?? 0),
    absentCount: Number(row?.absent_count ?? 0),
    excusedCount: Number(row?.excused_count ?? 0),
  };
}

export async function listStudentAttendance(
  studentId: string,
  rawCursor: string | undefined,
  pageSize = 50
): Promise<AttendancePage<StudentAttendanceRecord>> {
  const db = await createSupabaseServerClient();
  const limit = Math.min(Math.max(1, Math.floor(pageSize)), 100);
  const summaryData = await db.rpc("get_student_attendance_summary", { p_student_id: studentId });
  if (summaryData.error) throw new AppError("DATABASE_ERROR", "Could not load your attendance summary.");
  const summaryRow = (Array.isArray(summaryData.data) ? summaryData.data[0] : summaryData.data) as Record<string, unknown> | null;
  const summary: AttendanceSummary = {
    recordCount: Number(summaryRow?.record_count ?? 0),
    presentCount: Number(summaryRow?.present_count ?? 0),
    lateCount: Number(summaryRow?.late_count ?? 0),
    absentCount: Number(summaryRow?.absent_count ?? 0),
    excusedCount: Number(summaryRow?.excused_count ?? 0),
  };

  const cursor = decodeKeysetCursor(rawCursor);
  if (cursor && !isAttendanceDate(cursor.sortValue)) {
    throw new AppError("VALIDATION_ERROR", "The attendance page cursor is invalid. Restart from the first page.");
  }
  const columns = "id, classroom_id, student_id, attendance_date, status, note, marked_by, created_at, updated_at";
  let records: Array<Omit<AttendanceRecord, "correction_reason">>;
  if (!cursor) {
    const { data, error } = await db.from("attendance_records").select(columns)
      .eq("student_id", studentId)
      .order("attendance_date", { ascending: false }).order("id", { ascending: false })
      .limit(limit + 1);
    if (error) throw new AppError("DATABASE_ERROR", "Could not load your attendance history.");
    records = (data ?? []) as Array<Omit<AttendanceRecord, "correction_reason">>;
  } else {
    const sameDay = await db.from("attendance_records").select(columns)
      .eq("student_id", studentId).eq("attendance_date", cursor.sortValue).lt("id", cursor.id)
      .order("id", { ascending: false }).limit(limit + 1);
    if (sameDay.error) throw new AppError("DATABASE_ERROR", "Could not load your attendance history.");
    records = (sameDay.data ?? []) as Array<Omit<AttendanceRecord, "correction_reason">>;
    if (records.length <= limit) {
      const remaining = limit + 1 - records.length;
      const older = await db.from("attendance_records").select(columns)
        .eq("student_id", studentId).lt("attendance_date", cursor.sortValue)
        .order("attendance_date", { ascending: false }).order("id", { ascending: false })
        .limit(remaining);
      if (older.error) throw new AppError("DATABASE_ERROR", "Could not load your attendance history.");
      records = [...records, ...((older.data ?? []) as Array<Omit<AttendanceRecord, "correction_reason">>)];
    }
  }
  const hasMore = records.length > limit;
  const visibleRecords = records.slice(0, limit);
  const classroomIds = [...new Set(visibleRecords.map((record) => record.classroom_id))];
  if (classroomIds.length === 0) return { rows: [], summary, nextCursor: null };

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

  const rows = visibleRecords.map((record) => ({
    ...record,
    classroom_name: byId.get(record.classroom_id)?.name ?? "Class",
    subject_name: byId.get(record.classroom_id)?.subject ?? "Class",
  }));
  const lastRecord = visibleRecords.at(-1);
  return {
    rows,
    summary,
    nextCursor: hasMore && lastRecord
      ? encodeKeysetCursor({ sortValue: lastRecord.attendance_date, id: lastRecord.id })
      : null,
  };
}

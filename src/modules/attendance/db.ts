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
  created_at: string;
  updated_at: string;
}

export interface StudentAttendanceRecord extends AttendanceRecord {
  classroom_name: string;
  subject_name: string;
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
    .select("id, classroom_id, student_id, attendance_date, status, note, marked_by, created_at, updated_at")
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
    throw new AppError("DATABASE_ERROR", "Could not save attendance. Please try again.");
  }
}

export async function listStudentAttendance(studentId: string): Promise<StudentAttendanceRecord[]> {
  const db = await createSupabaseServerClient();
  const records: AttendanceRecord[] = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await db
      .from("attendance_records")
      .select("id, classroom_id, student_id, attendance_date, status, note, marked_by, created_at, updated_at")
      .eq("student_id", studentId)
      .order("attendance_date", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw new AppError("DATABASE_ERROR", "Could not load your attendance history.");
    const page = (data ?? []) as AttendanceRecord[];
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

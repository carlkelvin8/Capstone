import { getCurrentSession } from "@/modules/authentication/auth";
import { assertDistributedRateLimit } from "@/modules/authentication/rate-limit";
import { attendanceReportFilterSchema } from "@/modules/attendance/schemas";
import { buildAttendanceCsv } from "@/modules/attendance/csv";
import { listTeacherAttendanceClassrooms, listAttendanceReportPage } from "@/modules/attendance/db";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { isSqliteMode } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import { decodeKeysetCursor, encodeKeysetCursor } from "@/shared/utils/keyset-cursor";
import type { AttendanceExportHistoryPage, AttendanceExportJob } from "@/modules/attendance/export-history";

const HISTORY_PAGE_SIZE = 10;
const HISTORY_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

interface ExportHistoryRow {
  id: string;
  classroom_name: string;
  from_date: string;
  to_date: string;
  status: AttendanceExportJob["status"];
  row_count: number;
  created_at: string;
  expires_at: string | null;
  error_message: string | null;
}

function toExportJob(row: ExportHistoryRow): AttendanceExportJob {
  return {
    id: row.id,
    classroomName: row.classroom_name,
    fromDate: row.from_date,
    toDate: row.to_date,
    status: row.status,
    rowCount: Number(row.row_count),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    errorMessage: row.error_message,
  };
}

function jsonError(error: string, status: number, headers: HeadersInit = {}): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "private, no-store", ...headers } });
}

export async function GET(request: Request): Promise<Response> {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to view your exports.", 401);
  if (session.profile.role !== "teacher") return jsonError("Only teachers can view attendance exports.", 403);

  const cursors = new URL(request.url).searchParams.getAll("cursor");
  if (cursors.length > 1 || cursors[0] === "") return jsonError("Invalid export history page.", 400);

  let cursor: ReturnType<typeof decodeKeysetCursor>;
  try {
    cursor = decodeKeysetCursor(cursors[0]);
  } catch {
    return jsonError("Invalid export history page.", 400);
  }
  if (cursor && (!HISTORY_TIMESTAMP.test(cursor.sortValue) || !Number.isFinite(Date.parse(cursor.sortValue)))) {
    return jsonError("Invalid export history page.", 400);
  }

  const history: AttendanceExportHistoryPage = { active: [], recent: [], nextCursor: null };
  if (!isSqliteMode()) {
    const db = await createSupabaseServerClient();
    const { data, error } = await db.rpc("list_attendance_export_jobs", {
      p_before_at: cursor?.sortValue ?? null,
      p_before_id: cursor?.id ?? null,
    });
    if (error) return jsonError("Could not load export history. Try again.", 500);
    const recent: ExportHistoryRow[] = [];
    for (const row of (data ?? []) as ExportHistoryRow[]) {
      if (row.status === "queued" || row.status === "processing") history.active.push(toExportJob(row));
      else recent.push(row);
    }
    history.recent = recent.slice(0, HISTORY_PAGE_SIZE).map(toExportJob);
    const last = history.recent.at(-1);
    if (last && recent.length > HISTORY_PAGE_SIZE) {
      history.nextCursor = encodeKeysetCursor({ id: last.id, sortValue: last.createdAt });
    }
  }
  return Response.json(history, { headers: { "Cache-Control": "private, no-store" } });
}

function csvResponse(csv: string, fromDate: string, toDate: string): Response {
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="attendance_${fromDate}_${toDate}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function exportLocalCsv(
  teacherId: string,
  filters: { classroomId?: string; fromDate: string; toDate: string },
): Promise<string> {
  const classrooms = await listTeacherAttendanceClassrooms(teacherId);
  const allowedIds = new Set(classrooms.map((classroom) => classroom.id));
  if (filters.classroomId && !allowedIds.has(filters.classroomId)) {
    throw new AppError("FORBIDDEN", "You can only export attendance from your own classes.");
  }
  const classroomIds = filters.classroomId ? [filters.classroomId] : classrooms.map((classroom) => classroom.id);
  let cursor: string | undefined;
  let recordCount = 0;
  const csvParts: string[] = [];
  do {
    const page = await listAttendanceReportPage(classroomIds, filters.fromDate, filters.toDate, cursor, 100);
    recordCount += page.rows.length;
    if (recordCount > 50_000) {
      throw new AppError("VALIDATION_ERROR", "Local CSV exports are limited to 50,000 records.");
    }
    const csv = buildAttendanceCsv(page.rows);
    csvParts.push(csvParts.length === 0 ? csv : csv.slice(csv.indexOf("\r\n") + 2));
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  if (csvParts.length === 0) csvParts.push(buildAttendanceCsv([]));
  return csvParts.join("");
}

export async function POST(request: Request): Promise<Response> {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to export attendance.", 401);
  if (session.profile.role !== "teacher") return jsonError("Only teachers can export attendance reports.", 403);

  try {
    await assertDistributedRateLimit("teacher-attendance-export", session.userId, {
      maxAttempts: 10,
      windowMs: 15 * 60_000,
    });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonError("Send a valid attendance export request.", 400);
    }
    const parsed = attendanceReportFilterSchema.safeParse(body);
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Check the report filters.", 400);

    if (isSqliteMode()) {
      const csv = await exportLocalCsv(session.userId, parsed.data);
      return csvResponse(csv, parsed.data.fromDate, parsed.data.toDate);
    }

    const db = await createSupabaseServerClient();
    const { data, error } = await db.rpc("enqueue_attendance_export", {
      p_classroom_id: parsed.data.classroomId ?? null,
      p_from_date: parsed.data.fromDate,
      p_to_date: parsed.data.toDate,
    });
    if (error || typeof data !== "string") {
      if (error?.code === "42501") return jsonError("You can only export attendance from your own classes.", 403);
      if (error?.code === "53300") return jsonError("You already have three attendance exports in progress.", 429);
      return jsonError("Could not queue the attendance export.", 500);
    }
    return Response.json({ jobId: data, status: "queued" }, {
      status: 202,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof AppError) {
      const headers: HeadersInit = error.code === "RATE_LIMITED"
        ? { "Retry-After": String(error.details?.retryAfterSeconds ?? 60) }
        : {};
      return jsonError(error.message, error.statusCode, headers);
    }
    return jsonError("Could not create the attendance export.", 500);
  }
}

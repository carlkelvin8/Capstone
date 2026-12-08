import { timingSafeEqual } from "node:crypto";
import { isSqliteMode } from "@/shared/config/env";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { buildAttendanceCsv } from "@/modules/attendance/csv";
import type { AttendanceReportRow } from "@/modules/attendance/db";
import type { AttendanceStatus } from "@/modules/attendance/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ExportJob {
  id: string;
  teacher_id: string;
  from_date: string;
  to_date: string;
  chunk_count: number;
}

interface ExportChunkRow {
  id: string;
  classroom_id: string;
  student_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  note: string;
  marked_by: string;
  created_at: string;
  updated_at: string;
  classroom_name: string;
  subject_name: string;
  student_name: string;
  marked_by_name: string;
  correction_count: number;
  last_changed_at: string | null;
  last_changed_by_name: string | null;
  last_from_status: AttendanceStatus | null;
  last_to_status: AttendanceStatus | null;
  last_correction_reason: string | null;
}

async function removeExpiredExports(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<void> {
  const expiredCutoff = new Date().toISOString();
  const failedCutoff = new Date(Date.now() - 24 * 60 * 60 * 1_000).toISOString();
  const [completed, failed] = await Promise.all([
    admin.from("attendance_export_jobs")
      .select("id, chunk_count, status")
      .eq("status", "completed")
      .lt("expires_at", expiredCutoff)
      .limit(10),
    admin.from("attendance_export_jobs")
      .select("id, chunk_count, status")
      .eq("status", "failed")
      .lt("updated_at", failedCutoff)
      .limit(10),
  ]);
  for (const job of [...(completed.data ?? []), ...(failed.data ?? [])]) {
    // A failed checkpoint may have already uploaded the next chunk.
    const objectCount = Number(job.chunk_count) + (job.status === "failed" ? 1 : 0);
    const paths = Array.from({ length: objectCount }, (_, index) =>
      `${job.id}/chunk-${String(index).padStart(5, "0")}.csv`
    );
    if (paths.length > 0) {
      const { error } = await admin.storage.from("attendance-exports").remove(paths);
      if (error) continue;
    }
    await admin.from("attendance_export_jobs").delete().eq("id", job.id);
  }
}

function isValidBearerToken(headerValue: string | null, expectedSecret: string): boolean {
  if (!headerValue) return false;
  const expected = `Bearer ${expectedSecret}`;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: Request): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || !isValidBearerToken(request.headers.get("authorization"), cronSecret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isSqliteMode()) {
    return Response.json(
      { claimed: false, message: "Background attendance exports are disabled in local SQLite mode." },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const admin = createSupabaseAdminClient();
  await removeExpiredExports(admin);
  const { data: jobs, error: claimError } = await admin.rpc("claim_attendance_export_job");
  if (claimError) return Response.json({ error: "Could not claim an attendance export." }, { status: 500 });
  const job = (Array.isArray(jobs) ? jobs[0] : null) as ExportJob | undefined;
  if (!job) return Response.json({ claimed: false }, { headers: { "Cache-Control": "no-store" } });

  try {
    const { data, error } = await admin.rpc("get_attendance_export_chunk", {
      p_job_id: job.id,
      p_limit: 501,
    });
    if (error) throw new Error("Could not load export records.");
    const fetched = (data ?? []) as ExportChunkRow[];
    const chunkRows = fetched.slice(0, 500);
    const hasMore = fetched.length > 500;
    const rows: AttendanceReportRow[] = chunkRows.map((row) => ({
      id: row.id,
      classroom_id: row.classroom_id,
      student_id: row.student_id,
      attendance_date: row.attendance_date,
      status: row.status,
      note: row.note,
      marked_by: row.marked_by,
      correction_reason: null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      classroom_name: row.classroom_name,
      subject_name: row.subject_name,
      student_name: row.student_name,
      marked_by_name: row.marked_by_name,
      correction_count: Number(row.correction_count ?? 0),
      last_correction: row.last_changed_at ? {
        id: "",
        attendance_record_id: row.id,
        classroom_id: row.classroom_id,
        student_id: row.student_id,
        attendance_date: row.attendance_date,
        from_status: row.last_from_status ?? row.status,
        to_status: row.last_to_status ?? row.status,
        from_note: "",
        to_note: "",
        correction_reason: row.last_correction_reason ?? "",
        changed_by: "",
        changed_by_name: row.last_changed_by_name ?? "Teacher",
        changed_at: row.last_changed_at,
      } : null,
    }));

    const shouldWriteHeaderOnlyChunk = rows.length === 0 && job.chunk_count === 0;
    const chunkWritten = rows.length > 0 || shouldWriteHeaderOnlyChunk;
    if (chunkWritten) {
      const csv = buildAttendanceCsv(rows);
      const path = `${job.id}/chunk-${String(job.chunk_count).padStart(5, "0")}.csv`;
      const { error: uploadError } = await admin.storage.from("attendance-exports").upload(path, csv, {
        contentType: "text/csv",
        upsert: true,
      });
      if (uploadError) throw new Error("Could not store the export chunk.");
    }

    const lastRow = chunkRows.at(-1);
    const isComplete = !hasMore;
    const { error: advanceError } = await admin.rpc("advance_attendance_export_job", {
      p_job_id: job.id,
      p_cursor_date: lastRow?.attendance_date ?? null,
      p_cursor_id: lastRow?.id ?? null,
      p_row_count: rows.length,
      p_chunk_written: chunkWritten,
      p_complete: isComplete,
    });
    if (advanceError) throw new Error("Could not update the export checkpoint.");
    return Response.json({ claimed: true, status: isComplete ? "completed" : "queued", processed: rows.length }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    await admin.rpc("fail_attendance_export_job", {
      p_job_id: job.id,
      p_error_message: "The attendance export could not be processed. Request a new export to try again.",
    });
    return Response.json({ error: "Attendance export processing failed." }, { status: 500 });
  }
}

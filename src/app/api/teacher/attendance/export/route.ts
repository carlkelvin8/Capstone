import { getCurrentSession } from "@/modules/authentication/auth";
import { buildAttendanceCsv } from "@/modules/attendance/csv";
import { getTeacherAttendanceReport } from "@/modules/attendance/service";
import { assertDistributedRateLimit } from "@/modules/authentication/rate-limit";
import { AppError } from "@/shared/errors/app-error";

function jsonError(error: string, status: number, headers: HeadersInit = {}): Response {
  return Response.json({ error }, {
    status,
    headers: { "Cache-Control": "private, no-store", ...headers },
  });
}

export async function GET(request: Request): Promise<Response> {
  const session = await getCurrentSession();
  if (!session) return jsonError("Sign in to export attendance.", 401);
  if (session.profile.role !== "teacher") {
    return jsonError("Only teachers can export attendance reports.", 403);
  }

  const params = new URL(request.url).searchParams;
  const filterKeys = ["classroomId", "fromDate", "toDate"];
  if (filterKeys.some((key) => params.getAll(key).length > 1)) {
    return jsonError("Each attendance filter can only be provided once.", 400);
  }

  try {
    await assertDistributedRateLimit("teacher-attendance-export", session.userId, {
      maxAttempts: 10,
      windowMs: 15 * 60_000,
    });
    const report = await getTeacherAttendanceReport(session.userId, session.profile.role, {
      classroomId: params.get("classroomId") ?? "",
      fromDate: params.get("fromDate"),
      toDate: params.get("toDate"),
    });
    const filename = `attendance_${report.filters.fromDate}_${report.filters.toDate}.csv`;
    return new Response(buildAttendanceCsv(report.rows), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      const retryAfter = error.code === "RATE_LIMITED"
        ? String(error.details?.retryAfterSeconds ?? 60)
        : undefined;
      return jsonError(error.message, error.statusCode, retryAfter ? { "Retry-After": retryAfter } : {});
    }
    return jsonError("Could not create the attendance export.", 500);
  }
}

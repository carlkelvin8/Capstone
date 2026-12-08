import { getCurrentSession } from "@/modules/authentication/auth";
import { isSqliteMode } from "@/shared/config/env";
import { createSupabaseServerClient } from "@/shared/supabase/server";

interface RouteProps {
  params: Promise<{ jobId: string }>;
}

export async function GET(_request: Request, { params }: RouteProps): Promise<Response> {
  const session = await getCurrentSession();
  if (!session) return Response.json({ error: "Sign in to view this export." }, { status: 401 });
  if (session.profile.role !== "teacher") return Response.json({ error: "Only teachers can view attendance exports." }, { status: 403 });
  const { jobId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
    return Response.json({ error: "Export not found." }, { status: 404 });
  }

  if (isSqliteMode()) {
    return Response.json({ error: "Export not found." }, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }

  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("attendance_export_jobs")
    .select("status, row_count, error_message, expires_at")
    .eq("id", jobId)
    .eq("teacher_id", session.userId)
    .maybeSingle();
  const headers = { "Cache-Control": "private, no-store" };
  if (error) return Response.json({ error: "Could not check export status." }, { status: 500, headers });
  if (!data) return Response.json({ error: "Export not found." }, { status: 404, headers });
  if (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) {
    return Response.json({ error: "This export has expired. Request a new export to continue." }, { status: 410, headers });
  }
  return Response.json({
    status: data.status,
    rowCount: Number(data.row_count ?? 0),
    errorMessage: data.status === "failed" ? data.error_message : null,
  }, { headers });
}

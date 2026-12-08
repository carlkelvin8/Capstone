import { getCurrentSession } from "@/modules/authentication/auth";
import { isSqliteMode } from "@/shared/config/env";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";

interface RouteProps {
  params: Promise<{ jobId: string }>;
}

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: RouteProps): Promise<Response> {
  const session = await getCurrentSession();
  if (!session) return Response.json({ error: "Sign in to download this export." }, { status: 401 });
  if (session.profile.role !== "teacher") return Response.json({ error: "Only teachers can download attendance exports." }, { status: 403 });
  const { jobId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
    return Response.json({ error: "Export not found." }, { status: 404 });
  }

  if (isSqliteMode()) {
    return Response.json({ error: "Export not found." }, { status: 404 });
  }

  const userDb = await createSupabaseServerClient();
  const { data: job, error: jobError } = await userDb.from("attendance_export_jobs")
    .select("status, from_date, to_date, chunk_count, expires_at")
    .eq("id", jobId)
    .eq("teacher_id", session.userId)
    .maybeSingle();
  if (jobError || !job) return Response.json({ error: "Export not found." }, { status: 404 });
  if (job.status !== "completed" || !job.expires_at || new Date(job.expires_at).getTime() <= Date.now()) {
    return Response.json({ error: "This export is not ready or has expired." }, { status: 410 });
  }

  const storage = createSupabaseAdminClient().storage.from("attendance-exports");
  let chunkIndex = 0;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (chunkIndex >= job.chunk_count) {
        controller.close();
        return;
      }
      const objectPath = `${jobId}/chunk-${String(chunkIndex).padStart(5, "0")}.csv`;
      const { data, error } = await storage.download(objectPath);
      if (error || !data) {
        controller.error(new Error("An attendance export file is missing."));
        return;
      }
      if (chunkIndex === 0) {
        controller.enqueue(new Uint8Array(await data.arrayBuffer()));
      } else {
        const content = await data.text();
        const headerEnd = content.indexOf("\r\n");
        if (headerEnd >= 0) controller.enqueue(encoder.encode(content.slice(headerEnd + 2)));
      }
      chunkIndex += 1;
      if (chunkIndex >= job.chunk_count) controller.close();
    },
  });

  const filename = `attendance_${job.from_date}_${job.to_date}.csv`;
  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import { getCurrentSession } from "@/modules/authentication/auth";
import { storeLessonMedia } from "@/modules/learning-content/media-storage";
import { MAX_MEDIA_BYTES } from "@/modules/learning-content/media-validation";
import { AppError } from "@/shared/errors/app-error";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) return Response.json({error: "Sign in to upload files."}, {status: 401});
    if (!["admin", "teacher"].includes(session.profile.role)) return Response.json({error: "Only staff can upload files."}, {status: 403});
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin) return Response.json({error: "Invalid upload origin."}, {status: 403});
    if (Number(request.headers.get("content-length")) > MAX_MEDIA_BYTES + 1024 * 1024) return Response.json({error: "Upload exceeds 100 MB."}, {status: 413});
    // Bound chunked requests too, before allocating multipart fields and files.
    const reader = request.body?.getReader();
    if (!reader) return Response.json({error: "Choose a file."}, {status: 400});
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_MEDIA_BYTES + 1024 * 1024) {
        await reader.cancel();
        return Response.json({error: "Upload exceeds 100 MB."}, {status: 413});
      }
      chunks.push(new Uint8Array(chunk.value));
    }
    const form = await new Response(new Blob(chunks), {headers: {"Content-Type": request.headers.get("content-type") ?? ""}}).formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size > MAX_MEDIA_BYTES) return Response.json({error: "Choose a file up to 100 MB."}, {status: 400});
    return Response.json(await storeLessonMedia(session.userId, session.profile.role, file));
  } catch (error) {
    return Response.json({error: error instanceof AppError ? error.message : "Upload failed. Please try again."}, {status: error instanceof AppError ? error.statusCode : 500});
  }
}

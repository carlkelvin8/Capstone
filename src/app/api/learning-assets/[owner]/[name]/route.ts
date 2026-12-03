import { getCurrentSession } from "@/modules/authentication/auth";
import { readLessonMedia } from "@/modules/learning-content/media-storage";
import { AppError } from "@/shared/errors/app-error";

export const runtime = "nodejs";
export async function GET(request: Request, {params}: {params: Promise<{owner: string; name: string}>}) {
  try {
    const session = await getCurrentSession();
    if (!session) return new Response("Sign in to access lesson files.", {status: 401});
    const {owner, name} = await params;
    const {bytes, mime} = await readLessonMedia(session.userId, session.profile.role, owner, name);
    const headers = new Headers({"Content-Type": mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes", "Content-Disposition": `${mime.startsWith("application/vnd.") || mime === "text/plain" ? "attachment" : "inline"}; filename="${name.slice(37)}"`});
    const range = request.headers.get("range");
    let start = 0, end = bytes.length - 1;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return new Response(null, {status: 416, headers: {"Content-Range": `bytes */${bytes.length}`}});
      if (!match[1]) start = Math.max(0, bytes.length - Number(match[2]));
      else { start = Number(match[1]); if (match[2]) end = Math.min(end, Number(match[2])); }
      if (start > end || start >= bytes.length) return new Response(null, {status: 416, headers: {"Content-Range": `bytes */${bytes.length}`}});
      headers.set("Content-Range", `bytes ${start}-${end}/${bytes.length}`);
    }
    headers.set("Content-Length", String(end - start + 1));
    return new Response(new Blob([bytes.slice(start, end + 1)]), {status: range ? 206 : 200, headers});
  } catch (error) {
    return new Response(error instanceof AppError ? error.message : "File unavailable.", {status: error instanceof AppError ? error.statusCode : 500});
  }
}

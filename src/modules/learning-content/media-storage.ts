import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isSqliteMode } from "@/shared/config/env";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { AppError } from "@/shared/errors/app-error";
import { assertContentAuthorAccess } from "./auth";
import { getStudentModuleCatalog } from "./student-modules";
import { MEDIA_TYPES, validateLessonMedia } from "./media-validation";
import type { UserRole } from "@/shared/supabase/types";

const BUCKET = "lesson-media";
const ROOT = path.join(process.cwd(), ".data", "learning-assets");

export async function storeLessonMedia(actorId: string, role: UserRole, file: File) {
  assertContentAuthorAccess(role);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { mime } = validateLessonMedia(file, bytes);
  const name = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-140);
  const key = `${actorId}/${randomUUID()}-${name}`;
  if (isSqliteMode()) {
    await mkdir(path.join(ROOT, actorId), { recursive: true });
    await writeFile(path.join(ROOT, key), bytes, { flag: "wx" });
  } else {
    const { error } = await createSupabaseAdminClient().storage.from(BUCKET).upload(key, bytes, { contentType: mime, upsert: false });
    if (error) throw new AppError("DATABASE_ERROR", "Unable to upload lesson media. Check that the private lesson-media bucket is configured.");
  }
  return { url: `/api/learning-assets/${key}`, name: file.name };
}

export async function readLessonMedia(actorId: string, role: UserRole, owner: string, name: string) {
  if (!/^[0-9a-f-]{36}$/.test(owner) || !/^[0-9a-f-]{36}-[a-zA-Z0-9._-]+$/.test(name)) throw new AppError("NOT_FOUND", "File unavailable.");
  const url = `/api/learning-assets/${owner}/${name}`;
  if (role !== "admin" && actorId !== owner) {
    if (role !== "student") throw new AppError("FORBIDDEN", "File unavailable.");
    const { modules } = await getStudentModuleCatalog(actorId);
    if (!modules.length) throw new AppError("FORBIDDEN", "File unavailable.");
    const db = await createSupabaseServerClient();
    const { data, error } = await db.from("lessons").select("resource_urls").eq("status", "published").in("module_id", modules.map(m => m.id));
    if (error || !data?.some(row => (row.resource_urls as string[] | null)?.includes(url))) throw new AppError("FORBIDDEN", "File unavailable.");
  }
  const mime = MEDIA_TYPES[name.split(".").pop()?.toLowerCase() ?? ""];
  if (!mime) throw new AppError("NOT_FOUND", "File unavailable.");
  if (isSqliteMode()) {
    try { return { bytes: new Uint8Array(await readFile(path.join(ROOT, owner, name))), mime }; }
    catch { throw new AppError("NOT_FOUND", "File unavailable."); }
  }
  const { data, error } = await createSupabaseAdminClient().storage.from(BUCKET).download(`${owner}/${name}`);
  if (error || !data) throw new AppError("NOT_FOUND", "File unavailable.");
  return { bytes: new Uint8Array(await data.arrayBuffer()), mime };
}

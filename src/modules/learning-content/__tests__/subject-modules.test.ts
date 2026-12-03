// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSqliteCompatClient } from "@/shared/sqlite/client";
import { canReadModule, getStudentModuleCatalog, getStudentModuleDetail, getStudentLessonDetail } from "../student-modules";
import { storeLessonMedia, readLessonMedia } from "../media-storage";
import { validateLessonMedia, isLessonResourceUrl } from "../media-validation";
import { getTeacherLearningModules } from "../service";
import { saveLessonCmsAction } from "../actions";

vi.mock("next/cache", () => ({revalidatePath: vi.fn()}));
let actorId = "";
vi.mock("@/modules/authentication/auth", () => ({ getCurrentSession: async () => ({userId: actorId, profile: {role: "teacher"}}) }));
vi.mock("@/shared/supabase/server", () => ({createSupabaseServerClient: async () => createSqliteCompatClient()}));

const previousDb = process.env.SQLITE_DB_PATH;
const previousProvider = process.env.DATABASE_PROVIDER;
const folder = mkdtempSync(path.join(os.tmpdir(), "questlearn-modules-"));
const moduleId = randomUUID(), draftId = randomUUID(), otherId = randomUUID();
let studentId = "", teacherId = "", adminId = "", storedUrl = "";
let subjectId = "", gradeId = "";
const client = () => createSqliteCompatClient();

describe("subject module integration with isolated SQLite fixtures", () => {
  beforeAll(async () => {
    process.env.DATABASE_PROVIDER = "sqlite";
    process.env.SQLITE_DB_PATH = path.join(folder, "fixture.db");
    const profiles = await client().from("profiles").select("id, role");
    const rows = profiles.data as Array<{id: string; role: string}>;
    studentId = rows.find(r => r.role === "student")!.id;
    teacherId = rows.find(r => r.role === "teacher")!.id;
    adminId = rows.find(r => r.role === "admin")!.id;
    actorId = teacherId;
    const classrooms = await client().from("classrooms").select("subject_id, grade_level_id");
    const classroom = (classrooms.data as Array<{subject_id: string; grade_level_id: string}>)[0]!;
    subjectId = classroom.subject_id; gradeId = classroom.grade_level_id;
    for (const [id, status, author] of [[moduleId, "published", teacherId], [draftId, "draft", teacherId], [otherId, "published", adminId]]) {
      const result = await client().from("learning_modules").insert({id, title: "Integration module", summary: "Subject module fixture", subject_id: subjectId, grade_level_id: gradeId, author_id: author, status, is_published: status === "published", objectives: ["Read the lesson"], version: 1});
      expect(result.error).toBeNull();
    }
  });
  afterAll(() => {
    if (previousDb === undefined) delete process.env.SQLITE_DB_PATH; else process.env.SQLITE_DB_PATH = previousDb;
    if (previousProvider === undefined) delete process.env.DATABASE_PROVIDER; else process.env.DATABASE_PROVIDER = previousProvider;
    // Only this test's temporary database and uniquely named uploaded file are removed.
    if (storedUrl) rmSync(path.join(process.cwd(), ".data", "learning-assets", storedUrl.replace("/api/learning-assets/", "")), {force: true});
    try { rmSync(folder, {recursive: true, force: true}); } catch { /* Windows may hold the test database handle. */ }
  });

  it("shows enrolled subjects and published modules, blocks draft access, and gives admins all authors", async () => {
    const catalog = await getStudentModuleCatalog(studentId);
    expect(catalog.modules.some(m => m.id === moduleId)).toBe(true);
    expect(catalog.modules.some(m => m.id === draftId)).toBe(false);
    await expect(getStudentModuleDetail(studentId, draftId)).rejects.toThrow("unavailable");
    const teacherModules = await getTeacherLearningModules(teacherId, "teacher");
    expect(teacherModules.some(m => m.id === otherId)).toBe(false);
    expect((await getTeacherLearningModules(adminId, "admin")).some(m => m.id === moduleId)).toBe(true);
  });

  it("stores real file bytes, denies unattached files to students, then permits a published enrolled lesson", async () => {
    const file = new File(["%PDF-1.7\nLesson fixture\n%%EOF"], "lesson.pdf", {type: "application/pdf"});
    storedUrl = (await storeLessonMedia(teacherId, "teacher", file)).url;
    const [, , , owner, name] = storedUrl.split("/");
    await expect(readLessonMedia(studentId, "student", owner!, name!)).rejects.toThrow("unavailable");
    const saved = await saveLessonCmsAction(form({moduleId, title: "Published media lesson", instructions: "Read the attached lesson.", bodyMarkdown: "Study the PDF and answer the activity questions.", status: "published", attachmentUrls: storedUrl}));
    expect(saved.ok, JSON.stringify(saved.error)).toBe(true);
    const result = await readLessonMedia(studentId, "student", owner!, name!);
    expect(new TextDecoder().decode(result.bytes)).toContain("%PDF-1.7");
    expect(result.mime).toBe("application/pdf");
    const detail = await getStudentLessonDetail(studentId, saved.data!.id);
    expect(detail.lesson.resource_urls).toContain(storedUrl);
    await client().from("lessons").update({status: "draft"}).eq("id", saved.data!.id);
    await expect(readLessonMedia(studentId, "student", owner!, name!)).rejects.toThrow("unavailable");
  });

  it("rejects a teacher creating a lesson inside another author's module", async () => {
    const result = await saveLessonCmsAction(form({moduleId: otherId, title: "Wrong parent module", bodyMarkdown: "This is a sufficiently long lesson body.", status: "draft"}));
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe("FORBIDDEN");
  });

  it("blocks unrelated subjects even when the module and lesson are published", async () => {
    const unrelatedSubject = randomUUID(), unrelatedModule = randomUUID();
    expect((await client().from("subjects").insert({id: unrelatedSubject, name: "Unenrolled test subject", code: "UNENROLLED"})).error).toBeNull();
    expect((await client().from("learning_modules").insert({id: unrelatedModule, title: "Private subject fixture", summary: "Unenrolled subject module", subject_id: unrelatedSubject, grade_level_id: gradeId, author_id: teacherId, status: "published", is_published: true, objectives: [], version: 1})).error).toBeNull();
    await expect(getStudentModuleDetail(studentId, unrelatedModule)).rejects.toThrow("unavailable");
  });
});

function form(values: Record<string, string>) { const data = new FormData(); for (const [key, value] of Object.entries(values)) data.set(key, value); return data; }

describe("lesson media validation", () => {
  it("checks the subject and grade together while allowing explicit classroom assignments", () => {
    const learningModule = {id: moduleId, status: "published" as const, subject_id: "science", grade_level_id: "grade-8"};
    const context = {enrolledSubjectGrades: new Set(["science:grade-7"]), assignedModuleIds: new Set<string>()};
    expect(canReadModule(learningModule, context)).toBe(false);
    context.assignedModuleIds.add(moduleId);
    expect(canReadModule(learningModule, context)).toBe(true);
    expect(canReadModule({...learningModule, status: "draft"}, context)).toBe(false);
  });
  it("rejects spoofed content, mismatched extensions, and oversized documents", () => {
    const bytes = new TextEncoder().encode("<script>bad()</script>");
    expect(() => validateLessonMedia({name: "image.png", type: "image/png", size: bytes.length}, bytes)).toThrow("contents");
    expect(() => validateLessonMedia({name: "file.docx", type: "image/png", size: bytes.length}, bytes)).toThrow("Unsupported");
    expect(() => validateLessonMedia({name: "file.docx", type: "", size: bytes.length}, bytes)).toThrow("contents");
    expect(() => validateLessonMedia({name: "large.pdf", type: "application/pdf", size: 26 * 1024 * 1024}, bytes)).toThrow("25 MB");
  });
  it("accepts video and audio signatures and rejects unsafe resource paths", () => {
    const bytes = new Uint8Array([0,0,0,16,102,116,121,112,109,112,52,50]);
    expect(validateLessonMedia({name: "video.mp4", type: "video/mp4", size: bytes.length}, bytes).mime).toBe("video/mp4");
    const audio = new TextEncoder().encode("ID3audio");
    expect(validateLessonMedia({name: "audio.mp3", type: "audio/mpeg", size: audio.length}, audio).mime).toBe("audio/mpeg");
    expect(isLessonResourceUrl("javascript:alert(1)")).toBe(false);
    expect(isLessonResourceUrl("//evil.example/file")).toBe(false);
    expect(isLessonResourceUrl("/api/learning-assets/../../secret")).toBe(false);
  });
});

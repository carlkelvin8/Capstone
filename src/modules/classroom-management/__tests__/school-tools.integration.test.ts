// @vitest-environment node
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createSqliteCompatClient } from "@/shared/sqlite/client";
import { parseCsv } from "@/shared/utils/csv";
import { importUsers } from "@/modules/administrator/import-users";
import { saveClassUpdate } from "../school-actions";
import { assertContentUnlocked, getSchoolFeed, goalProgress, updateSchema, type ClassUpdate } from "../school-tools";
import { importBankQuestions, generateBankQuiz } from "@/modules/learning-content/question-bank-actions";
import { assessmentBankSnapshot, newBankPractice, bankPracticeConfig } from "@/modules/learning-content/question-bank";
import { loadCurriculumAnalytics, summarizeMastery } from "@/modules/administrator/curriculum-analytics";
let actor = "", role = "admin";
vi.mock("@/modules/authentication/auth", () => ({ getCurrentSession: async () => ({ userId: actor, profile: { role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/shared/supabase/server", () => ({ createSupabaseServerClient: async () => createSqliteCompatClient() }));
vi.mock("@/modules/system-security/service", () => ({ recordSecurityEvent: async () => undefined }));
const folder = mkdtempSync(path.join(os.tmpdir(), "questlearn-school-tools-"));
const oldDb = process.env.SQLITE_DB_PATH, oldProvider = process.env.DATABASE_PROVIDER;
const db = () => createSqliteCompatClient();
let admin = "", teacher = "", student = "", classId = "", code = "", subject = "", quest = "";
function form(values: Record<string, string>) { const f = new FormData(); Object.entries(values).forEach(([k, v]) => f.set(k, v)); return f; }
function manila(offset: number) { return new Date(Date.now() + offset + 8 * 3600000).toISOString().slice(0, 16); }
beforeAll(async () => {
    process.env.DATABASE_PROVIDER = "sqlite";
    process.env.SQLITE_DB_PATH = path.join(folder, "fixture.db");
    const profiles = await db().from("profiles").select("id,role");
    const users = profiles.data as Array<{
        id: string;
        role: string;
    }>;
    admin = users.find(u => u.role === "admin")!.id;
    teacher = users.find(u => u.role === "teacher")!.id;
    student = users.find(u => u.role === "student")!.id;
    actor = admin;
    const classes = await db().from("classrooms").select("id,join_code,subject_id").eq("teacher_id", teacher);
    const cls = (classes.data as Array<{
        id: string;
        join_code: string;
        subject_id: string;
    }>)[0]!;
    classId = cls.id;
    code = cls.join_code;
    subject = cls.subject_id;
    const quests = await db().from("quests").select("id").eq("created_by", teacher);
    quest = (quests.data as Array<{
        id: string;
    }>)[0]!.id;
});
afterAll(() => { if (oldDb === undefined)
    delete process.env.SQLITE_DB_PATH;
else
    process.env.SQLITE_DB_PATH = oldDb; if (oldProvider === undefined)
    delete process.env.DATABASE_PROVIDER;
else
    process.env.DATABASE_PROVIDER = oldProvider; try {
    rmSync(folder, { recursive: true, force: true });
}
catch { /* isolated Windows DB handle */ } });
describe("CSV import automation", () => {
    it("parses quoted commas, escaped quotes, multiline fields and BOM; rejects malformed CSV", () => { expect(parseCsv('\uFEFFname,email\n"Cruz, Ana",ana@example.edu\n')[0]?.name).toBe("Cruz, Ana"); expect(parseCsv('name,email\n"Ana ""A""",a@b.c')[0]?.name).toBe('Ana "A"'); expect(() => parseCsv('name,email\n"unclosed')).toThrow(); expect(() => parseCsv('name,name\na,b')).toThrow(); });
    it("validates every row before creating accounts and rejects bad classes", async () => { actor = admin; role = "admin"; const email = `invalid-${randomUUID()}@example.edu`; const res = await importUsers(`full_name,email,role,class_codes\nCSV Student,${email},student,NOT_A_CLASS`, true); expect(res.ok).toBe(true); expect(res.data?.[0]?.status).toContain("Class code"); const found = await db().from("profiles").select("id").eq("email", email); expect(found.data).toEqual([]); });
    it("creates student and teacher accounts, enrolls by class code, and safely retries existing users", async () => { actor = admin; role = "admin"; const email = `csv-${randomUUID()}@example.edu`; const csv = `full_name,email,role,class_codes\nCSV Student,${email},student,${code}`; expect((await importUsers(csv, true)).data?.[0]?.status).toContain("Completed"); expect((await importUsers(csv, true)).data?.[0]?.status).toContain("Completed"); const user = await db().from("profiles").select("id").eq("email", email).single(); const enrolled = await db().from("classroom_enrollments").select("id").eq("student_id", (user.data as {
        id: string;
    }).id).eq("classroom_id", classId); expect(enrolled.data).toHaveLength(1); const teacherEmail = `teacher-${randomUUID()}@example.edu`; expect((await importUsers(`full_name,email,role,class_codes\nCSV Teacher,${teacherEmail},teacher,`, true)).data?.[0]?.status).toContain("Completed"); });
    it("rejects non-admin imports", async () => { actor = teacher; role = "teacher"; const res = await importUsers("full_name,email,role,class_codes", true); expect(res.ok).toBe(false); expect(res.error?.message).toContain("Administrator"); });
});
describe("announcements, unlocks, co-op goals and school events", () => {
    it("enforces teacher ownership and school broadcast permissions", async () => { actor = student; role = "student"; const studentRes = await saveClassUpdate(form({ classroomId: classId, kind: "announcement", title: "Bad post", body: "No" })); expect(studentRes.ok).toBe(false); expect(studentRes.error?.message).toContain("Staff"); actor = teacher; role = "teacher"; const teacherRes = await saveClassUpdate(form({ kind: "announcement", title: "School post", body: "No" })); expect(teacherRes.ok).toBe(false); expect(teacherRes.error?.message).toContain("admins"); });
    it("posts an enrolled class notice and blocks a future quest through the server guard", async () => { actor = teacher; role = "teacher"; await saveClassUpdate(form({ classroomId: classId, kind: "announcement", title: "Read Fraction Bridge", body: "Finish the assigned activity." })); await saveClassUpdate(form({ classroomId: classId, kind: "quest", targetId: quest, title: "Future quest", startsAt: manila(86400000), endsAt: manila(2 * 86400000) })); expect((await getSchoolFeed(student, "student")).some(e => e.title === "Read Fraction Bridge")).toBe(true); await expect(assertContentUnlocked(student, "quest", quest)).rejects.toThrow("not unlocked"); const updated = await db().from("class_updates").update({ starts_at: new Date(Date.now() - 1000).toISOString() }).eq("target_id", quest); expect(updated.error).toBeNull(); await expect(assertContentUnlocked(student, "quest", quest)).resolves.toBeUndefined(); });
    it("applies an active 2x event once and tracks the resulting verified XP in the class goal", async () => { actor = teacher; role = "teacher"; await saveClassUpdate(form({ classroomId: classId, kind: "goal", title: "Weekly teamwork", startsAt: manila(-3600000), endsAt: manila(6 * 86400000), amount: "3000" })); const goals = await db().from("class_updates").select("*").eq("kind", "goal"); const goal = (goals.data as ClassUpdate[])[0]!; const before = await goalProgress(goal); actor = admin; role = "admin"; await saveClassUpdate(form({ kind: "event", title: "Double XP Weekend", startsAt: manila(-3600000), endsAt: manila(86400000), amount: "2" })); const args = { p_student_id: student, p_source_type: "mini_game", p_source_id: randomUUID(), p_xp_override: 10, p_idempotency_key: `event-${randomUUID()}` }; const reward = await db().rpc("grant_verified_gamification_reward", args); expect((reward.data as {
        xpAwarded: number;
    }).xpAwarded).toBe(20); const duplicate = await db().rpc("grant_verified_gamification_reward", args); expect((duplicate.data as {
        xpAwarded: number;
    }).xpAwarded).toBe(0); expect(await goalProgress(goal)).toBe(before + 20); expect((await getSchoolFeed(teacher, "teacher")).some(e => e.kind === "event")).toBe(true); });
    it("rejects reversed dates and an invalid multiplier", () => { expect(updateSchema.safeParse({ classroomId: null, kind: "event", title: "Bad event", body: "", targetId: null, startsAt: "2026-12-04T00:00:00.000Z", endsAt: "2026-12-03T00:00:00.000Z", amount: 5 }).success).toBe(false); });
});
describe("question bank automation", () => {
    it("imports questions and creates a draft assessment with private randomized snapshots", async () => { actor = teacher; role = "teacher"; const csv = 'subject_id,topic,difficulty,prompt,option_a,option_b,option_c,option_d,correct_answer,explanation\n' + Array.from({ length: 8 }, (_, i) => `${subject},Fractions,medium,Question ${i}?,One,Two,Three,Four,2,Explanation`).join('\n'); expect(await importBankQuestions(csv)).toContain("8 questions"); const href = await generateBankQuiz(form({ subjectId: subject, topic: "Fractions", difficulty: "medium", count: "3", kind: "assessment", title: "Generated Fraction Quiz" })); const id = href.split('/').pop()!; const saved = await db().from("assessments").select("status").eq("id", id).single(); expect((saved.data as {
        status: string;
    }).status).toBe("draft"); const snapshot = await assessmentBankSnapshot(id, student, []); expect(snapshot).toHaveLength(3); expect(new Set(snapshot.map(q => q.id)).size).toBe(3); expect(snapshot.every(q => q.correctIndex === 1)).toBe(true); });
    it("uses a server-owned snapshot for mini-game scoring and rejects cross-student access", async () => { actor = teacher; role = "teacher"; const href = await generateBankQuiz(form({ subjectId: subject, topic: "Fractions", difficulty: "medium", count: "3", kind: "mini_game", title: "Generated Fraction Practice" })); const id = href.split('/').pop()!; const row = await db().from("mini_games").select("config_json").eq("id", id).single(); const config = (row.data as {
        config_json: Record<string, unknown>;
    }).config_json; const practice = await newBankPractice(student, id, teacher, config); expect(practice.practiceSessionId).toBeTruthy(); const verified = await bankPracticeConfig(student, id, config, { _practiceSessionId: practice.practiceSessionId }); expect((verified.questions as unknown[]).length).toBe(3); await expect(bankPracticeConfig(teacher, id, config, { _practiceSessionId: practice.practiceSessionId })).rejects.toThrow("expired"); });
    it("rejects an invalid correct-answer index before saving any imported questions", async () => { actor = teacher; role = "teacher"; await expect(importBankQuestions(`subject_id,topic,difficulty,prompt,option_a,option_b,correct_answer\n${subject},Bad Topic,easy,Invalid question?,A,B,9`)).rejects.toThrow("Row 2"); });
});
describe("curriculum analytics", () => { it("separates completed-attempt failure, unique learner mastery and stale-session drop-off", () => { const now = Date.now(); const result = summarizeMastery(['a'], [{ assessment_id: 'a', student_id: 's1', passed: false, score_percent: 20 }, { assessment_id: 'a', student_id: 's1', passed: true, score_percent: 100 }], [{ assessment_id: 'a', student_id: 's2', status: 'in_progress', started_at: new Date(now - 8 * 86400000).toISOString() }], now); expect(result).toMatchObject({ attempts: 2, failed: 1, failureRate: 50, learners: 2, mastered: 1, masteryRate: 50, dropoff: 1 }); }); });

it("loads school-wide analytics from the isolated database without exposing student identities", async () => {
 const analytics = await loadCurriculumAnalytics();
 expect(analytics.subjects.length).toBeGreaterThan(0);
 expect(analytics.units.length).toBeGreaterThan(0);
 expect(analytics.bosses.length).toBeGreaterThan(0);
 expect(JSON.stringify(analytics)).not.toContain(student);
});

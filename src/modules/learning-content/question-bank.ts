import { z } from "zod";
import { randomInt } from "node:crypto";
import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import type { SnapshotAssessmentQuestion } from "@/modules/assessments/types";
export const bankQuestionSchema = z.object({ subjectId: z.string().uuid(), topic: z.string().trim().min(2).max(100), difficulty: z.enum(["easy", "medium", "hard"]), prompt: z.string().trim().min(3).max(1000), options: z.array(z.string().trim().min(1).max(500)).min(2).max(6), correctIndex: z.coerce.number().int().min(0), explanation: z.string().trim().max(500).default("") }).refine(q => q.correctIndex < q.options.length, "Correct answer must refer to an existing option.");
export interface BankQuestion {
    id: string;
    author_id: string;
    subject_id: string;
    topic: string;
    difficulty: string;
    prompt: string;
    options_json: string[];
    correct_index: number;
    explanation: string;
}
export function randomSample<T>(pool: T[], count: number): T[] {
    if (!Number.isInteger(count) || count < 1 || count > pool.length) {
        throw new AppError("VALIDATION_ERROR", "Not enough matching questions for the requested quiz size.");
    }
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    return shuffled.slice(0, count);
}
export async function bankPool(ids: string[], authorId: string) { const db = createSupabaseAdminClient(); const result = await db.from("question_bank").select("*").in("id", ids).eq("author_id", authorId); if (result.error)
    throw new Error("Unable to load question pool."); return (result.data ?? []) as BankQuestion[]; }
export async function assessmentBankSnapshot(assessmentId: string, studentId: string, fallback: SnapshotAssessmentQuestion[]) {
    const db = createSupabaseAdminClient();
    const blueprint = await db.from("quiz_blueprints").select("author_id, question_ids, question_count").eq("assessment_id", assessmentId).maybeSingle();
    if (blueprint.error)
        throw new Error("Unable to load assessment blueprint.");
    if (!blueprint.data)
        return fallback;
    const pool = await bankPool(blueprint.data.question_ids as string[], blueprint.data.author_id);
    const requestedCount = Number(blueprint.data.question_count);
    const count = Math.min(pool.length, Math.max(1, Number.isFinite(requestedCount) ? Math.floor(requestedCount) : pool.length));
    if (pool.length === 0) {
        return fallback;
    }
    const previous = await db.from("assessment_sessions").select("questions_snapshot_json").eq("assessment_id", assessmentId).eq("student_id", studentId).order("started_at", { ascending: false }).limit(1);
    if (previous.error)
        throw new Error("Unable to load prior quiz selection.");
    const used = new Set(((previous.data?.[0]?.questions_snapshot_json ?? []) as SnapshotAssessmentQuestion[]).map(q => q.id));
    const fresh = pool.filter(q => !used.has(q.id));
    const selected = fresh.length >= count ? randomSample(fresh, count) : randomSample([...fresh, ...randomSample(pool.filter(q => used.has(q.id)), count - fresh.length)], count);
    return selected.map((q, i) => ({ id: q.id, prompt: q.prompt, questionType: "multiple_choice" as const, options: q.options_json, correctIndex: q.correct_index, points: 1, orderIndex: i + 1, explanation: q.explanation }));
}
export async function newBankPractice(studentId: string, miniGameId: string, authorId: string, config: Record<string, unknown>) {
    if (!Array.isArray(config.bankQuestionIds))
        return { config, practiceSessionId: undefined };
    const db = createSupabaseAdminClient();
    const pool = await bankPool(config.bankQuestionIds as string[], authorId);
    const requestedCount = Number(config.bankQuestionCount);
    const safeCount = Math.min(
        pool.length,
        Math.max(1, Number.isFinite(requestedCount) ? Math.floor(requestedCount) : pool.length)
    );
    const selected = randomSample(pool, safeCount);
    const snapshot = { questions: selected.map(q => ({ id: q.id, prompt: q.prompt, options: q.options_json, correctIndex: q.correct_index, feedback: q.explanation })) };
    const result = await db.from("practice_sessions").insert({ student_id: studentId, mini_game_id: miniGameId, config_json: snapshot }).select("id").single();
    if (result.error || !result.data)
        throw new Error("Unable to start practice session.");
    return { config: snapshot, practiceSessionId: result.data.id as string };
}
export async function bankPracticeConfig(studentId: string, miniGameId: string, config: Record<string, unknown>, submission: Record<string, unknown>) {
    if (!Array.isArray(config.bankQuestionIds))
        return config;
    if (typeof submission._practiceSessionId !== "string")
        throw new AppError("VALIDATION_ERROR", "Reload the activity to start a fresh practice session.");
    const db = createSupabaseAdminClient();
    const result = await db.from("practice_sessions").select("config_json,created_at").eq("id", submission._practiceSessionId).eq("student_id", studentId).eq("mini_game_id", miniGameId).maybeSingle();
    if (result.error || !result.data || Date.now() - Date.parse(result.data.created_at) > 86400000)
        throw new AppError("VALIDATION_ERROR", "Practice session expired. Reload the activity.");
    await db.from("practice_sessions").delete().eq("id", submission._practiceSessionId).eq("student_id", studentId);
    return result.data.config_json as Record<string, unknown>;
}

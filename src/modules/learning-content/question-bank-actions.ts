"use server";
import { getCurrentSession } from "@/modules/authentication/auth";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { parseCsv } from "@/shared/utils/csv";
import { bankQuestionSchema, randomSample, type BankQuestion } from "./question-bank";
import { saveAssessmentCmsAction, saveMiniGameCmsAction } from "./actions";
import { revalidatePath } from "next/cache";
async function staff() { const s = await getCurrentSession(); if (!s || !["teacher", "admin"].includes(s.profile.role))
    throw new Error("Teacher access required."); return s; }
export async function importBankQuestions(text: string) {
    const session = await staff();
    const rows = parseCsv(text);
    if (!rows.length)
        throw new Error("CSV has no question rows.");
    const questions = rows.map((r, i) => { const parsed = bankQuestionSchema.safeParse({ subjectId: r.subject_id, topic: r.topic, difficulty: r.difficulty, prompt: r.prompt, options: [r.option_a, r.option_b, r.option_c, r.option_d, r.option_e, r.option_f].filter(Boolean), correctIndex: Number(r.correct_answer) - 1, explanation: r.explanation ?? "" }); if (!parsed.success)
        throw new Error(`Row ${i + 2}: ${parsed.error.issues[0]?.message}`); return parsed.data; });
    const db = await createSupabaseServerClient();
    const subjects = await db.from("subjects").select("id").in("id", [...new Set(questions.map(q => q.subjectId))]);
    if (subjects.error || questions.some(q => !subjects.data?.some(s => s.id === q.subjectId)))
        throw new Error("Unknown subject ID in CSV.");
    const result = await db.from("question_bank").insert(questions.map(q => ({ author_id: session.userId, subject_id: q.subjectId, topic: q.topic, difficulty: q.difficulty, prompt: q.prompt, options_json: q.options, correct_index: q.correctIndex, explanation: q.explanation })));
    if (result.error)
        throw new Error("Question import failed. No quiz was generated.");
    revalidatePath("/teacher/content/question-bank");
    return `Imported ${questions.length} questions.`;
}
export async function saveBankQuestion(form: FormData) { const session = await staff(); const q = bankQuestionSchema.parse({ subjectId: form.get("subjectId"), topic: form.get("topic"), difficulty: form.get("difficulty"), prompt: form.get("prompt"), options: form.getAll("option").map(String).map(s => s.trim()).filter(Boolean), correctIndex: Number(form.get("correctAnswer")) - 1, explanation: form.get("explanation") ?? "" }); const db = await createSupabaseServerClient(); const result = await db.from("question_bank").insert({ author_id: session.userId, subject_id: q.subjectId, topic: q.topic, difficulty: q.difficulty, prompt: q.prompt, options_json: q.options, correct_index: q.correctIndex, explanation: q.explanation }); if (result.error)
    throw new Error("Unable to save question."); revalidatePath("/teacher/content/question-bank"); }
export async function generateBankQuiz(form: FormData) {
    const session = await staff();
    const subject = String(form.get("subjectId"));
    const difficulty = String(form.get("difficulty"));
    const topic = String(form.get("topic") ?? "").trim();
    const count = Number(form.get("count"));
    const kind = String(form.get("kind"));
    const title = String(form.get("title") ?? "").trim();
    if (!["assessment", "mini_game"].includes(kind) || title.length < 3 || title.length > 120 || !Number.isInteger(count) || count < 1 || count > 50)
        throw new Error("Set a title, output type, and question count between 1 and 50.");
    const db = await createSupabaseServerClient();
    let query = db.from("question_bank").select("*").eq("author_id", session.userId).eq("subject_id", subject).eq("difficulty", difficulty);
    if (topic)
        query = query.eq("topic", topic);
    const pool = await query;
    if (pool.error)
        throw new Error("Unable to load question bank.");
    const selected = randomSample((pool.data ?? []) as BankQuestion[], count);
    const data = new FormData();
    data.set("title", title);
    data.set("status", "draft");
    data.set("instructions", "Answer the selected practice questions.");
    data.set("xpReward", "0");
    let id = "";
    if (kind === "assessment") {
        data.set("assessmentType", "formative");
        for (const q of selected) {
            data.append("qPrompt", q.prompt);
            data.append("qType", "multiple_choice");
            for (let i = 0; i < 4; i++)
                data.append(`qChoice${i}`, q.options_json[i] ?? "");
            data.append("qCorrect", String(q.correct_index));
            data.append("qExplanation", q.explanation);
        }
        if (selected.some(q => q.options_json.length > 4))
            throw new Error("Assessment builder supports up to 4 options; use a mini-game for questions with 5–6 options.");
        const result = await saveAssessmentCmsAction(data);
        if (!result.ok || !result.data)
            throw new Error(result.error?.message ?? "Unable to create assessment.");
        id = result.data.id;
        const blueprint = await db.from("quiz_blueprints").insert({ assessment_id: id, author_id: session.userId, question_ids: (pool.data ?? []).map(q => q.id), question_count: count });
        if (blueprint.error) {
            await db.from("assessments").delete().eq("id", id).eq("created_by", session.userId).eq("status", "draft");
            throw new Error("Unable to save quiz blueprint. Please retry.");
        }
    }
    else {
        data.set("gameType", "multiple_choice");
        for (const q of selected) {
            data.append("mcPrompt", q.prompt);
            for (let i = 0; i < 4; i++)
                data.append(`mcOpt${i}`, q.options_json[i] ?? "");
            data.append("mcCorrect", String(q.correct_index));
            data.append("mcFeedback", q.explanation);
        }
        const result = await saveMiniGameCmsAction(data);
        if (!result.ok || !result.data)
            throw new Error(result.error?.message ?? "Unable to create mini-game.");
        id = result.data.id;
        const config = { questions: selected.map(q => ({ id: q.id, prompt: q.prompt, options: q.options_json, correctIndex: q.correct_index, feedback: q.explanation })), bankQuestionIds: (pool.data ?? []).map(q => q.id), bankQuestionCount: count };
        const saved = await db.from("mini_games").update({ config_json: config }).eq("id", id).eq("created_by", session.userId);
        if (saved.error) {
            await db.from("mini_games").delete().eq("id", id).eq("created_by", session.userId).eq("status", "draft");
            throw new Error("Unable to save practice pool. Please retry.");
        }
    }
    revalidatePath("/teacher/content");
    return `/teacher/content/${kind === "assessment" ? "assessments" : "mini-games"}/${id}`;
}

import { createSupabaseAdminClient } from "@/shared/supabase/admin";
export interface AttemptRow {
    assessment_id: string;
    student_id: string;
    passed: boolean;
    score_percent: number;
}
export interface SessionRow {
    assessment_id: string;
    student_id: string;
    status: string;
    started_at: string;
}
export function summarizeMastery(ids: string[], submissions: AttemptRow[], sessions: SessionRow[], now = Date.now()) {
    const wanted = new Set(ids);
    const attempts = submissions.filter(r => wanted.has(r.assessment_id));
    const starts = sessions.filter(r => wanted.has(r.assessment_id));
    const learners = new Set([...attempts, ...starts].map(r => r.student_id));
    const failed = attempts.filter(r => !r.passed).length;
    const mastered = [...learners].filter(id => ids.length > 0 && ids.every(assessment => attempts.some(r => r.student_id === id && r.assessment_id === assessment && r.passed))).length;
    const dropoff = starts.filter(r => r.status === "abandoned" || (r.status === "in_progress" && now - Date.parse(r.started_at) >= 7 * 86400000)).length;
    return { attempts: attempts.length, failed, failureRate: attempts.length ? Math.round(failed / attempts.length * 100) : null, learners: learners.size, mastered, masteryRate: learners.size ? Math.round(mastered / learners.size * 100) : null, dropoff };
}
export async function loadCurriculumAnalytics() {
    const db = createSupabaseAdminClient();
    async function all(table: string, columns: string) { const rows: Record<string, unknown>[] = []; for (let offset = 0;; offset += 1000) {
        const result = await db.from(table).select(columns).order("id").range(offset, offset + 999);
        if (result.error)
            throw new Error(`Unable to load analytics source: ${table}`);
        const batch = (result.data ?? []) as unknown as Record<string, unknown>[];
        rows.push(...batch);
        if (batch.length < 1000)
            return rows;
    } }
    const [subjects, units, quests, assessments, sessions, submissions, bosses, maps] = await Promise.all([
        all("subjects", "id,name"), all("learning_modules", "id,title,subject_id"), all("quests", "id,learning_module_id,game_map_id,assessment_id"), all("assessments", "id,title,boss_name,boss_character_id"), all("assessment_sessions", "assessment_id,student_id,status,started_at"), all("assessment_submissions", "assessment_id,student_id,passed,score_percent"), all("boss_characters", "id,subject_id"), all("game_maps", "id,subject_id")
    ]);
    const attemptRows = submissions as unknown as AttemptRow[];
    const sessionRows = sessions as unknown as SessionRow[];
    const metric = (ids: string[]) => summarizeMastery([...new Set(ids)], attemptRows, sessionRows);
    const unitRows = units.map(unit => ({ id: String(unit.id), title: String(unit.title), ...metric(quests.filter(q => q.learning_module_id === unit.id && q.assessment_id).map(q => String(q.assessment_id))) }));
    const subjectRows = subjects.map(subject => { const unitIds = new Set(units.filter(u => u.subject_id === subject.id).map(u => u.id)); const mapIds = new Set(maps.filter(m => m.subject_id === subject.id).map(m => m.id)); const bossIds = new Set(bosses.filter(b => b.subject_id === subject.id).map(b => b.id)); const ids = [...quests.filter(q => (unitIds.has(q.learning_module_id) || mapIds.has(q.game_map_id)) && q.assessment_id).map(q => String(q.assessment_id)), ...assessments.filter(a => bossIds.has(a.boss_character_id)).map(a => String(a.id))]; return { id: String(subject.id), title: String(subject.name), ...metric(ids) }; });
    const bossRows = assessments.map(a => ({ id: String(a.id), title: `${a.title} — ${a.boss_name ?? "Boss assessment"}`, ...metric([String(a.id)]) }));
    return { subjects: subjectRows, units: unitRows, bosses: bossRows };
}

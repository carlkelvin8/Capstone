import { requireRole } from "@/modules/authentication/auth";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { QuestionBankTools } from "@/modules/learning-content/components/QuestionBankTools";
import { PageHeader } from "@/shared/ui/page-header";
export default async function QuestionBankPage({ searchParams }: {
    searchParams: Promise<{
        subject?: string;
        topic?: string;
        difficulty?: string;
    }>;
}) {
    const session = await requireRole(["teacher", "admin"]);
    const filters = await searchParams;
    const db = await createSupabaseServerClient();
    let query = db.from("question_bank").select("id,subject_id,topic,difficulty,prompt").eq("author_id", session.userId).order("created_at", { ascending: false });
    if (filters.subject)
        query = query.eq("subject_id", filters.subject);
    if (filters.topic)
        query = query.eq("topic", filters.topic);
    if (filters.difficulty)
        query = query.eq("difficulty", filters.difficulty);
    const [questions, subjects] = await Promise.all([query, db.from("subjects").select("id,name").order("name")]);
    if (questions.error || subjects.error)
        throw new Error("Question bank unavailable. Apply school-tools migrations.");
    return <div className="space-y-6"><PageHeader title="Reusable Question Bank" description="Save questions by subject, topic and difficulty; generate randomized assessments or practice quizzes."/><QuestionBankTools subjects={subjects.data ?? []}/><section className="space-y-3"><h2 className="text-lg font-semibold">My saved questions</h2><form className="flex flex-wrap gap-3"><select aria-label="Filter subject" className="rounded border bg-background p-2" name="subject" defaultValue={filters.subject ?? ""}><option value="">All subjects</option>{subjects.data?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><input aria-label="Filter topic" className="rounded border bg-background p-2" name="topic" placeholder="Exact topic" defaultValue={filters.topic}/><select aria-label="Filter difficulty" className="rounded border bg-background p-2" name="difficulty" defaultValue={filters.difficulty ?? ""}><option value="">All difficulties</option><option>easy</option><option>medium</option><option>hard</option></select><button className="rounded border px-4">Filter</button></form>{questions.data?.length ? questions.data.map(q => <article className="rounded border p-4" key={q.id}><p className="text-xs text-muted-foreground">{subjects.data?.find(s => s.id === q.subject_id)?.name} · {q.topic} · {q.difficulty}</p><p className="mt-2 font-medium">{q.prompt}</p></article>) : <p>No matching saved questions.</p>}</section></div>;
}

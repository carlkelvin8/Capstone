"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/ui/button";
import { saveBankQuestion, importBankQuestions, generateBankQuiz } from "../question-bank-actions";
export function QuestionBankTools({ subjects }: {
    subjects: Array<{
        id: string;
        name: string;
    }>;
}) {
    const [pending, start] = useTransition();
    const [message, setMessage] = useState("");
    const [csv, setCsv] = useState("");
    const router = useRouter();
    const field = "block w-full rounded border bg-background p-2";
    function run(work: () => Promise<void>) { start(async () => { try {
        setMessage("");
        await work();
        router.refresh();
    }
    catch (error) {
        setMessage(error instanceof Error ? error.message : "Action failed.");
    } }); }
    const subjectSelect = <label className="block">Subject<select className={field} name="subjectId" required>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>;
    const difficulty = <label className="block">Difficulty<select className={field} name="difficulty"><option>easy</option><option>medium</option><option>hard</option></select></label>;
    return <div className="space-y-6">{message ? <p role="status" className="rounded border p-3">{message}</p> : null}<div className="grid gap-6 lg:grid-cols-2"><form className="space-y-3 rounded border p-5" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const data = new FormData(f); run(async () => { await saveBankQuestion(data); setMessage("Question saved."); f.reset(); }); }}><h2 className="text-lg font-semibold">Save reusable question</h2>{subjectSelect}<label className="block">Topic<input className={field} name="topic" required minLength={2} maxLength={100}/></label>{difficulty}<label className="block">Question<textarea className={field} name="prompt" required minLength={3} maxLength={1000}/></label>{[1, 2, 3, 4].map(i => <label key={i} className="block">Option {i}<input className={field} name="option" required={i < 3} maxLength={500}/></label>)}<label className="block">Correct option (1–4)<input className={field} name="correctAnswer" type="number" min={1} max={4} defaultValue={1} required/></label><label className="block">Explanation<textarea className={field} name="explanation" maxLength={500}/></label><Button disabled={pending}>Save question</Button></form>
 <form className="space-y-3 rounded border p-5" onSubmit={e => { e.preventDefault(); const data = new FormData(e.currentTarget); run(async () => { router.push(await generateBankQuiz(data)); }); }}><h2 className="text-lg font-semibold">Auto-Quiz Builder</h2><p className="text-sm text-muted-foreground">Creates a draft for review. Assessments select a fresh pool sample on each new attempt. Practice mini-games receive a private randomized question snapshot on each retry. Rewards default to 0 until configured.</p><label className="block">Quiz title<input className={field} name="title" required minLength={3} maxLength={120}/></label>{subjectSelect}{difficulty}<label className="block">Exact topic (blank = all topics)<input className={field} name="topic"/></label><label className="block">Question count<input className={field} type="number" name="count" min={1} max={50} defaultValue={5} required/></label><label className="block">Output<select className={field} name="kind"><option value="assessment">Assessment</option><option value="mini_game">Mini-game practice</option></select></label><Button disabled={pending}>Generate random quiz</Button></form></div>
 <section className="space-y-3 rounded border p-5"><h2 className="text-lg font-semibold">Bulk CSV Question Import</h2><p className="text-sm">Headers: subject_id,topic,difficulty,prompt,option_a,option_b,option_c,option_d,correct_answer,explanation. correct_answer is 1–4. Up to 200 questions / 500 KB. All rows are validated before saving.</p><a className="text-sm underline" download="question-bank-template.csv" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(`subject_id,topic,difficulty,prompt,option_a,option_b,option_c,option_d,correct_answer,explanation\n${subjects[0]?.id ?? "SUBJECT_UUID"},Fractions,medium,What is one half as a decimal?,0.25,0.5,0.75,1,2,Divide one by two.\n`)}>Download question CSV template</a><input aria-label="Question CSV file" type="file" accept=".csv,text/csv" disabled={pending} onChange={async (e) => { const f = e.target.files?.[0]; if (!f)
        return; if (f.size > 500000) {
        setMessage("CSV exceeds 500 KB.");
        return;
    } setCsv(await f.text()); }}/><textarea aria-label="Question CSV content" className={field} rows={5} value={csv} onChange={e => setCsv(e.target.value)}/><Button disabled={pending || !csv} onClick={() => run(async () => setMessage(await importBankQuestions(csv)))}>Import questions</Button></section></div>;
}

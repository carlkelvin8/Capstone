"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/ui/button";
import { saveClassUpdate, removeClassUpdate } from "../school-actions";
import type { ClassUpdate } from "../school-tools";
export function SchoolUpdateForm({ classroomId, entries, quests = [], assessments = [] }: {
    classroomId?: string;
    entries: ClassUpdate[];
    quests?: Array<{
        id: string;
        title: string;
    }>;
    assessments?: Array<{
        id: string;
        title: string;
    }>;
}) {
    const [kind, setKind] = useState("announcement");
    const [error, setError] = useState("");
    const [pending, start] = useTransition();
    const router = useRouter();
    const field = "block w-full rounded border bg-background p-2";
    return <div className="space-y-6"><form className="max-w-2xl space-y-4" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const data = new FormData(f); start(async () => {
        setError("");
        const result = await saveClassUpdate(data);
        if (!result.ok) {
            setError(result.error?.message ?? "Save failed.");
            return;
        }
        f.reset();
        setKind("announcement");
        router.refresh();
    }); }}>
 {classroomId ? <input type="hidden" name="classroomId" value={classroomId}/> : null}
 <label className="block">Update type<select className={field} name="kind" value={kind} onChange={e => setKind(e.target.value)}><option value="announcement">Announcement</option>{classroomId ? <><option value="quest">Quest deadline / unlock</option><option value="assessment">Assessment deadline / unlock</option><option value="goal">Weekly class XP goal</option></> : <option value="event">School XP multiplier event</option>}</select></label>
 <label className="block">Title<input className={field} name="title" required minLength={3} maxLength={120}/></label><label className="block">Message / instructions<textarea className={field} name="body" rows={3} maxLength={3000}/></label>
 {["quest", "assessment"].includes(kind) ? <label className="block">Published content<select className={field} name="targetId" required><option value="">Choose content</option>{(kind === "quest" ? quests : assessments).map(q => <option key={q.id} value={q.id}>{q.title}</option>)}</select></label> : null}
 <p className="text-xs text-muted-foreground">All dates use Manila time (UTC+8). Due dates show priority; late submissions remain allowed. A goal covers at most seven days. Overlapping XP events use the highest multiplier.</p>
 <div className="grid gap-3 sm:grid-cols-2"><label>Unlock / start<input className={field} type="datetime-local" name="startsAt" required={["goal", "event"].includes(kind)}/></label><label>Due / end<input className={field} type="datetime-local" name="endsAt" required={["goal", "event"].includes(kind)}/></label></div>
 {["goal", "event"].includes(kind) ? <label className="block">{kind === "goal" ? "Target class XP" : "XP multiplier (1 disables the bonus)"}<input className={field} type="number" name="amount" min={1} max={kind === "event" ? 3 : 1000000} defaultValue={kind === "goal" ? 3000 : 2} required/></label> : null}
 {error ? <p role="alert">{error}</p> : null}<Button disabled={pending}>{pending ? "Saving…" : "Post update"}</Button></form>
 <section className="space-y-3"><h2 className="text-lg font-semibold">Posted updates and schedules</h2>{entries.length ? entries.map(entry => <div key={entry.id} className="space-y-2 rounded border p-4"><h3 className="font-semibold">{entry.title}</h3><p className="whitespace-pre-wrap text-sm">{entry.body}</p><p className="text-xs text-muted-foreground">{entry.kind} · {entry.starts_at ? new Date(entry.starts_at).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) : "Now"} → {entry.ends_at ? new Date(entry.ends_at).toLocaleString("en-PH", { timeZone: "Asia/Manila" }) : "No end date"}{entry.kind === "event" ? ` · ${entry.amount}x XP` : entry.kind === "goal" ? ` · ${entry.amount} XP goal` : ""}</p><Button variant="outline" size="sm" disabled={pending} onClick={() => start(async () => {
        setError("");
        const result = await removeClassUpdate(entry.id);
        if (!result.ok) {
            setError(result.error?.message ?? "Remove failed.");
            return;
        }
        router.refresh();
    })}>Remove / disable</Button></div>) : <p className="text-sm text-muted-foreground">No updates yet.</p>}</section></div>;
}

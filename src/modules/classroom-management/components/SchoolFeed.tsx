import Link from "next/link";
import { getSchoolFeed, goalProgress } from "../school-tools";
import type { UserRole } from "@/shared/supabase/types";
export async function SchoolFeed({ actorId, role }: {
    actorId: string;
    role: UserRole;
}) {
    const entries = await getSchoolFeed(actorId, role);
    if (!entries.length)
        return null;
    const totals = await Promise.all(entries.map(e => e.kind === "goal" ? goalProgress(e) : Promise.resolve(0)));
    return <section className="space-y-3 rounded-lg border bg-card p-5" aria-label="Due Soon and Class Missions"><h2 className="text-xl font-semibold">Due Soon / Class Missions</h2>{entries.map((e, i) => {
            const locked = !!e.starts_at && Date.parse(e.starts_at) > Date.now();
            const overdue = !!e.ends_at && Date.parse(e.ends_at) < Date.now();
            const href = e.kind === "quest" ? "/student/quests" : `/student/assessments/${e.target_id}`;
            return <article key={e.id} className="space-y-2 border-t pt-3"><h3 className="font-semibold">{e.title}</h3><p className="whitespace-pre-wrap text-sm">{e.body}</p>{e.ends_at ? <p className="text-xs">{overdue ? "Past due" : "Due / ends"}: {new Date(e.ends_at).toLocaleString("en-PH", { timeZone: "Asia/Manila" })} (Manila)</p> : null}{locked ? <p className="text-xs">Unlocks {new Date(e.starts_at!).toLocaleString("en-PH", { timeZone: "Asia/Manila" })} (Manila)</p> : null}{e.kind === "goal" ? <div><p className="text-sm">Class progress: {totals[i]} / {e.amount} XP {totals[i]! >= e.amount ? "— Goal achieved!" : ""}</p><progress className="w-full" value={Math.min(e.amount, totals[i] ?? 0)} max={e.amount} aria-label={e.title}/></div> : null}{e.kind === "event" ? <strong>{e.amount}x learning XP event active</strong> : null}{role === "student" && !locked && ["quest", "assessment"].includes(e.kind) ? <Link className="inline-block text-sm underline" href={href}>Open class mission →</Link> : null}</article>;
        })}</section>;
}

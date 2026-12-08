import { z } from "zod";
import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { fetchStudentEnrollmentContext } from "@/modules/student/db";
import type { UserRole } from "@/shared/supabase/types";
export interface ClassUpdate {
    id: string;
    classroom_id: string | null;
    author_id: string;
    kind: "announcement" | "quest" | "assessment" | "goal" | "event";
    title: string;
    body: string;
    target_id: string | null;
    starts_at: string | null;
    ends_at: string | null;
    amount: number;
    created_at: string;
}
export const updateSchema = z.object({ classroomId: z.string().uuid().nullable(), kind: z.enum(["announcement", "quest", "assessment", "goal", "event"]), title: z.string().trim().min(3).max(120), body: z.string().trim().max(3000), targetId: z.string().uuid().nullable(), startsAt: z.string().datetime().nullable(), endsAt: z.string().datetime().nullable(), amount: z.coerce.number().int().min(1).max(1000000) }).superRefine((v, c) => {
    if (v.startsAt && v.endsAt && v.endsAt <= v.startsAt)
        c.addIssue({ code: "custom", message: "End/due date must be after the unlock/start date." });
    if (["goal", "event"].includes(v.kind) && (!v.startsAt || !v.endsAt))
        c.addIssue({ code: "custom", message: "Set both start and end dates." });
    if (v.kind === "goal" && v.startsAt && v.endsAt && Date.parse(v.endsAt) - Date.parse(v.startsAt) > 7 * 86400000)
        c.addIssue({ code: "custom", message: "A weekly goal may span at most seven days." });
    if (v.kind === "event" && (v.classroomId || v.amount > 3))
        c.addIssue({ code: "custom", message: "School events allow a 1–3x multiplier." });
    if (["quest", "assessment", "goal"].includes(v.kind) && !v.classroomId)
        c.addIssue({ code: "custom", message: "Select a class." });
    if (["quest", "assessment"].includes(v.kind) && !v.targetId)
        c.addIssue({ code: "custom", message: "Select published content." });
});
export function schoolDate(value: string) {
    if (!value) return null;
    const hasOffset = /[zZ]|[+-]\d{2}:\d{2}$/.test(value);
    const date = new Date(hasOffset ? value : value + "+08:00");
    if (!Number.isFinite(date.getTime()))
        throw new Error("Invalid Manila date/time.");
    return date.toISOString();
}
export async function requireClassOwner(actorId: string, role: UserRole, classroomId: string) {
    if (!["teacher", "admin"].includes(role))
        throw new AppError("FORBIDDEN", "Teacher access required.");
    const db = await createSupabaseServerClient();
    const result = await db.from("classrooms").select("id, teacher_id, is_archived").eq("id", classroomId).maybeSingle();
    if (result.error || !result.data || result.data.is_archived || (role !== "admin" && result.data.teacher_id !== actorId))
        throw new AppError("FORBIDDEN", "You cannot manage this class.");
    return result.data;
}
export async function listClassUpdates(actorId: string, role: UserRole, classroomId: string) { await requireClassOwner(actorId, role, classroomId); const db = await createSupabaseServerClient(); const result = await db.from("class_updates").select("*").eq("classroom_id", classroomId).order("created_at", { ascending: false }); if (result.error)
    throw new Error("Could not load class updates. Apply school-tools migrations."); return (result.data ?? []) as ClassUpdate[]; }
export async function assertContentUnlocked(studentId: string, kind: "quest" | "assessment", targetId: string) {
    const context = await fetchStudentEnrollmentContext(studentId);
    if (!context.classroomIds.length)
        return;
    const db = await createSupabaseServerClient();
    const result = await db.from("class_updates").select("starts_at").eq("kind", kind).eq("target_id", targetId).in("classroom_id", context.classroomIds);
    if (result.error)
        throw new AppError("DATABASE_ERROR", "Unable to check content schedule.");
    if (result.data?.length && result.data.every(row => row.starts_at && Date.parse(row.starts_at) > Date.now()))
        throw new AppError("FORBIDDEN", "This class mission has not unlocked yet.");
}
export async function batchGoalProgress(entries: ClassUpdate[]): Promise<number[]> {
    const validGoals = entries.filter(
        (e) => e.kind === "goal" && Boolean(e.classroom_id) && Boolean(e.starts_at) && Boolean(e.ends_at)
    );
    if (validGoals.length === 0) return entries.map(() => 0);

    const db = createSupabaseAdminClient();
    const classroomIds = [...new Set(validGoals.map((e) => e.classroom_id!))];
    const minStart = validGoals.reduce((min, e) => (e.starts_at! < min ? e.starts_at! : min), validGoals[0]!.starts_at!);
    const maxEnd = validGoals.reduce((max, e) => (e.ends_at! > max ? e.ends_at! : max), validGoals[0]!.ends_at!);

    const enrolled = await db
        .from("classroom_enrollments")
        .select("classroom_id, student_id, enrolled_at")
        .in("classroom_id", classroomIds);
    if (enrolled.error)
        throw new Error("Unable to read goal roster.");
    const enrollmentRows = (enrolled.data ?? []) as Array<{
        classroom_id: string;
        student_id: string;
        enrolled_at: string;
    }>;
    if (!enrollmentRows.length) return entries.map(() => 0);

    const studentIds = [...new Set(enrollmentRows.map((r) => r.student_id))];
    const earned = await db
        .from("student_xp_ledger")
        .select("student_id, xp_delta, created_at")
        .in("student_id", studentIds)
        .gte("created_at", minStart)
        .lt("created_at", maxEnd);
    if (earned.error)
        throw new Error("Unable to read class XP.");

    const enrolledByClass = new Map<string, Map<string, number>>();
    for (const r of enrollmentRows) {
        let map = enrolledByClass.get(r.classroom_id);
        if (!map) {
            map = new Map<string, number>();
            enrolledByClass.set(r.classroom_id, map);
        }
        map.set(r.student_id, Date.parse(r.enrolled_at));
    }

    const ledgerRows = (earned.data ?? []) as Array<{
        student_id: string;
        xp_delta: number;
        created_at: string;
    }>;

    return entries.map((entry) => {
        if (entry.kind !== "goal" || !entry.classroom_id || !entry.starts_at || !entry.ends_at)
            return 0;
        const joined = enrolledByClass.get(entry.classroom_id);
        if (!joined || joined.size === 0) return 0;
        const startMs = Date.parse(entry.starts_at);
        const endMs = Date.parse(entry.ends_at);
        return ledgerRows.reduce((sum, row) => {
            const joinedAt = joined.get(row.student_id);
            if (joinedAt === undefined) return sum;
            const createdMs = Date.parse(row.created_at);
            if (createdMs < startMs || createdMs >= endMs || createdMs < joinedAt) return sum;
            return sum + Math.max(0, row.xp_delta);
        }, 0);
    });
}
export async function goalProgress(entry: ClassUpdate) {
    const [total] = await batchGoalProgress([entry]);
    return total ?? 0;
}
export async function getSchoolFeed(actorId: string, role: UserRole) {
    const db = await createSupabaseServerClient();
    let classIds: string[] = [];
    if (role === "student")
        classIds = (await fetchStudentEnrollmentContext(actorId)).classroomIds;
    if (role === "teacher") {
        const classes = await db.from("classrooms").select("id").eq("teacher_id", actorId).eq("is_archived", false);
        if (classes.error)
            throw new Error("Unable to load teacher classes.");
        classIds = (classes.data ?? []).map(c => c.id);
    }
    const school = await db.from("class_updates").select("*").is("classroom_id", null).order("created_at", { ascending: false }).limit(200);
    if (school.error)
        throw new Error("Unable to load announcements. Apply school-tools migrations.");
    let entries = (school.data ?? []) as ClassUpdate[];
    if (classIds.length) {
        const classes = await db.from("class_updates").select("*").in("classroom_id", classIds).order("created_at", { ascending: false }).limit(200);
        if (classes.error)
            throw new Error("Unable to load class missions.");
        entries = entries.concat((classes.data ?? []) as ClassUpdate[]);
    }
    const now = Date.now();
    return entries.filter(e => ["quest", "assessment"].includes(e.kind) || ((!e.starts_at || Date.parse(e.starts_at) <= now) && (!e.ends_at || Date.parse(e.ends_at) > now))).sort((a, b) => (a.ends_at ?? "9999").localeCompare(b.ends_at ?? "9999"));
}

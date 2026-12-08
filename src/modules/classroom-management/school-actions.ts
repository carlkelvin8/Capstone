"use server";
import { getCurrentSession } from "@/modules/authentication/auth";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { revalidatePath } from "next/cache";
import { updateSchema, schoolDate, requireClassOwner } from "./school-tools";
import { recordSecurityEvent } from "@/modules/system-security/service";
export async function saveClassUpdate(form: FormData) {
    const session = await getCurrentSession();
    if (!session || !["teacher", "admin"].includes(session.profile.role))
        throw new Error("Staff access required.");
    const parsed = updateSchema.parse({ classroomId: form.get("classroomId") || null, kind: form.get("kind"), title: form.get("title"), body: form.get("body") ?? "", targetId: form.get("targetId") || null, startsAt: schoolDate(String(form.get("startsAt") ?? "")), endsAt: schoolDate(String(form.get("endsAt") ?? "")), amount: form.get("amount") || 1 });
    if (parsed.classroomId)
        await requireClassOwner(session.userId, session.profile.role, parsed.classroomId);
    else if (session.profile.role !== "admin")
        throw new Error("Only admins can broadcast school notices.");
    if (parsed.kind === "event" && session.profile.role !== "admin")
        throw new Error("Only admins can set XP events.");
    const db = await createSupabaseServerClient();
    if (parsed.kind === "quest" || parsed.kind === "assessment") {
        const target = await db.from(parsed.kind === "quest" ? "quests" : "assessments").select("id, status, created_by").eq("id", parsed.targetId).maybeSingle();
        if (target.error || !target.data || target.data.status !== "published" || (session.profile.role !== "admin" && target.data.created_by !== session.userId))
            throw new Error("Choose your own published content.");
        const duplicate = await db.from("class_updates").select("id").eq("classroom_id", parsed.classroomId).eq("kind", parsed.kind).eq("target_id", parsed.targetId).maybeSingle();
        if (duplicate.error || duplicate.data)
            throw new Error("This mission is already scheduled. Remove the previous schedule before changing it.");
    }
    const result = await db.from("class_updates").insert({ classroom_id: parsed.classroomId, author_id: session.userId, kind: parsed.kind, title: parsed.title, body: parsed.body, target_id: ["quest", "assessment"].includes(parsed.kind) ? parsed.targetId : null, starts_at: parsed.startsAt, ends_at: parsed.endsAt, amount: parsed.amount });
    if (result.error)
        throw new Error("Unable to save update.");
    await recordSecurityEvent({ actorId: session.userId, action: "CLASS_UPDATE_CREATED", resourceType: "class_update", metadata: { kind: parsed.kind, classroomId: parsed.classroomId } });
    revalidatePath("/student", "layout");
    revalidatePath("/teacher", "layout");
    revalidatePath("/admin/system/announcements");
}
export async function removeClassUpdate(id: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
        throw new Error("Invalid update ID.");
    const session = await getCurrentSession();
    if (!session)
        throw new Error("Sign in first.");
    const db = await createSupabaseServerClient();
    const found = await db.from("class_updates").select("classroom_id").eq("id", id).maybeSingle();
    if (found.error || !found.data)
        throw new Error("Update unavailable.");
    if (found.data.classroom_id)
        await requireClassOwner(session.userId, session.profile.role, found.data.classroom_id);
    else if (session.profile.role !== "admin")
        throw new Error("Administrator access required.");
    const result = await db.from("class_updates").delete().eq("id", id);
    if (result.error)
        throw new Error("Unable to remove update.");
    revalidatePath("/student", "layout");
    revalidatePath("/teacher", "layout");
    revalidatePath("/admin/system/announcements");
}

"use server";
import { getCurrentSession } from "@/modules/authentication/auth";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { parseCsv } from "@/shared/utils/csv";
import { createAdminUserSchema } from "./schemas";
import { createAdminUserAction } from "./actions";
import { revalidatePath } from "next/cache";
export async function importUsers(csv: string, execute: boolean) {
    const session = await getCurrentSession();
    if (session?.profile.role !== "admin")
        throw new Error("Administrator access required.");
    const rows = parseCsv(csv);
    if (!rows.length)
        throw new Error("CSV has no user rows.");
    const db = createSupabaseAdminClient();
    const seen = new Set<string>();
    const plans = [];
    for (const [index, row] of rows.entries()) {
        let error = "";
        let userId = "";
        const parsed = createAdminUserSchema.safeParse({ fullName: row.full_name, email: row.email, role: row.role });
        const codes = [...new Set((row.class_codes ?? "").split(";").map(s => s.trim()).filter(Boolean))];
        const classes: string[] = [];
        if (!parsed.success || !["student", "teacher"].includes(row.role ?? ""))
            error = parsed.success ? "Only student/teacher imports are allowed." : parsed.error.issues[0]?.message ?? "Invalid row.";
        if (!error && parsed.success) {
            if (seen.has(parsed.data.email))
                error = "Duplicate email in CSV.";
            seen.add(parsed.data.email);
            const existing = await db.from("profiles").select("id, role, is_active").eq("email", parsed.data.email).maybeSingle();
            if (existing.error)
                error = "Could not check existing account.";
            if (existing.data) {
                userId = existing.data.id;
                if (existing.data.role !== parsed.data.role || !existing.data.is_active)
                    error = "Existing account has a different role or is inactive.";
            }
            if (codes.length && parsed.data.role !== "student")
                error = "Class enrollment is for students; leave teacher class_codes blank.";
            for (const code of codes) {
                const found = await db.from("classrooms").select("id").eq("join_code", code).eq("is_archived", false).maybeSingle();
                if (found.error || !found.data)
                    error = `Class code not found or archived: ${code}`;
                else
                    classes.push(found.data.id);
            }
        }
        plans.push({ row: index + 2, email: row.email ?? "", error, userId, classes, parsed });
    }
    // Validate the whole batch before creating any accounts or sending invitations.
    if (!execute || plans.some(p => p.error))
        return plans.map(p => ({ row: p.row, email: p.email, status: p.error || (execute ? "Not imported: fix batch validation errors first." : p.userId ? "Ready: existing account" : "Ready: new invitation") }));
    const results = [];
    for (const plan of plans) {
        try {
            let id = plan.userId;
            if (!id && plan.parsed.success) {
                const form = new FormData();
                form.set("fullName", plan.parsed.data.fullName);
                form.set("email", plan.parsed.data.email);
                form.set("role", plan.parsed.data.role);
                const result = await createAdminUserAction(form);
                if (!result.ok || !result.data)
                    throw new Error(result.error?.message ?? "Account creation failed.");
                id = result.data.userId;
            }
            for (const classroom of plan.classes) {
                const existing = await db.from("classroom_enrollments").select("id").eq("student_id", id).eq("classroom_id", classroom).maybeSingle();
                if (existing.error)
                    throw new Error("Enrollment lookup failed; retry this row.");
                if (!existing.data) {
                    const result = await db.from("classroom_enrollments").insert({ student_id: id, classroom_id: classroom });
                    if (result.error)
                        throw new Error("Account exists; enrollment failed. Retry this row.");
                }
            }
            results.push({ row: plan.row, email: plan.email, status: `Completed: ${plan.classes.length} class enrollments` });
        }
        catch (error) {
            results.push({ row: plan.row, email: plan.email, status: error instanceof Error ? error.message : "Import failed; retry row." });
        }
    }
    revalidatePath("/admin/users");
    revalidatePath("/teacher/classes");
    return results;
}

"use server";
import { getCurrentSession } from "@/modules/authentication/auth";
import { AppError, errResult, okResult, type ActionResult } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { parseCsv } from "@/shared/utils/csv";
import { createAdminUserSchema } from "./schemas";
import { createAdminUserAction } from "./actions";
import { revalidatePath } from "next/cache";

const MAX_IMPORT_BYTES = 500 * 1024;
const MAX_IMPORT_ROWS = 200;

export interface ImportUserRowResult {
    row: number;
    email: string;
    status: string;
}

export async function importUsers(
    csv: string,
    execute: boolean
): Promise<ActionResult<ImportUserRowResult[]>> {
  try {
    const session = await getCurrentSession();
    if (session?.profile.role !== "admin")
        throw new AppError("FORBIDDEN", "Administrator access required.");
    if (Buffer.byteLength(csv, "utf8") > MAX_IMPORT_BYTES)
        throw new AppError("VALIDATION_ERROR", "CSV exceeds the maximum 500 KB size limit.");
    const rows = parseCsv(csv);
    if (!rows.length)
        throw new AppError("VALIDATION_ERROR", "CSV has no user rows.");
    if (rows.length > MAX_IMPORT_ROWS)
        throw new AppError("VALIDATION_ERROR", `CSV exceeds the maximum ${MAX_IMPORT_ROWS} row limit.`);

    const db = createSupabaseAdminClient();

    // Batch-fetch existing profiles and active classrooms upfront to avoid N+1 queries.
    const candidateEmails = [
        ...new Set(
            rows
                .map((r) => (r.email ?? "").trim().toLowerCase())
                .filter(Boolean)
        ),
    ];
    const candidateCodes = [
        ...new Set(
            rows.flatMap((r) =>
                (r.class_codes ?? "")
                    .split(";")
                    .map((s) => s.trim())
                    .filter(Boolean)
            )
        ),
    ];

    const [profilesRes, classroomsRes] = await Promise.all([
        candidateEmails.length > 0
            ? db
                  .from("profiles")
                  .select("id, email, role, is_active")
                  .in("email", candidateEmails)
            : Promise.resolve({ data: [], error: null }),
        candidateCodes.length > 0
            ? db
                  .from("classrooms")
                  .select("id, join_code")
                  .in("join_code", candidateCodes)
                  .eq("is_archived", false)
            : Promise.resolve({ data: [], error: null }),
    ]);

    if (profilesRes.error || classroomsRes.error) {
        throw new AppError("DATABASE_ERROR", "Could not validate existing accounts or classrooms.");
    }

    const profileByEmail = new Map<
        string,
        { id: string; role: string; is_active: boolean }
    >();
    for (const p of (profilesRes.data ?? []) as Array<{
        id: string;
        email: string;
        role: string;
        is_active: boolean;
    }>) {
        profileByEmail.set(p.email.toLowerCase(), p);
    }

    const classroomByCode = new Map<string, string>();
    for (const c of (classroomsRes.data ?? []) as Array<{
        id: string;
        join_code: string;
    }>) {
        classroomByCode.set(c.join_code, c.id);
    }

    const seen = new Set<string>();
    const plans = [];
    for (const [index, row] of rows.entries()) {
        let error = "";
        let userId = "";
        const parsed = createAdminUserSchema.safeParse({
            fullName: row.full_name,
            email: row.email,
            role: row.role,
        });
        const codes = [
            ...new Set(
                (row.class_codes ?? "")
                    .split(";")
                    .map((s) => s.trim())
                    .filter(Boolean)
            ),
        ];
        const classes: string[] = [];
        if (!parsed.success || !["student", "teacher"].includes(row.role ?? ""))
            error = parsed.success
                ? "Only student/teacher imports are allowed."
                : parsed.error.issues[0]?.message ?? "Invalid row.";
        if (!error && parsed.success) {
            if (seen.has(parsed.data.email)) error = "Duplicate email in CSV.";
            seen.add(parsed.data.email);
            const existing = profileByEmail.get(parsed.data.email.toLowerCase());
            if (existing) {
                userId = existing.id;
                if (existing.role !== parsed.data.role || !existing.is_active)
                    error = "Existing account has a different role or is inactive.";
            }
            if (codes.length && parsed.data.role !== "student")
                error = "Class enrollment is for students; leave teacher class_codes blank.";
            for (const code of codes) {
                const classroomId = classroomByCode.get(code);
                if (!classroomId) error = `Class code not found or archived: ${code}`;
                else classes.push(classroomId);
            }
        }
        plans.push({
            row: index + 2,
            email: row.email ?? "",
            error,
            userId,
            classes,
            parsed,
        });
    }

    // Validate the whole batch before creating any accounts or sending invitations.
    if (!execute || plans.some((p) => p.error))
        return okResult(plans.map((p) => ({
            row: p.row,
            email: p.email,
            status:
                p.error ||
                (execute
                    ? "Not imported: fix batch validation errors first."
                    : p.userId
                      ? "Ready: existing account"
                      : "Ready: new invitation"),
        })));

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
            if (plan.classes.length > 0) {
                const existingEnrollments = await db
                    .from("classroom_enrollments")
                    .select("classroom_id")
                    .eq("student_id", id)
                    .in("classroom_id", plan.classes);
                if (existingEnrollments.error)
                    throw new Error("Enrollment lookup failed; retry this row.");
                const enrolledSet = new Set(
                    ((existingEnrollments.data ?? []) as Array<{ classroom_id: string }>).map(
                        (e) => e.classroom_id
                    )
                );
                const toInsert = plan.classes
                    .filter((classroomId) => !enrolledSet.has(classroomId))
                    .map((classroomId) => ({
                        student_id: id,
                        classroom_id: classroomId,
                    }));
                if (toInsert.length > 0) {
                    const insertRes = await db
                        .from("classroom_enrollments")
                        .insert(toInsert);
                    if (insertRes.error)
                        throw new Error("Account exists; enrollment failed. Retry this row.");
                }
            }
            results.push({
                row: plan.row,
                email: plan.email,
                status: `Completed: ${plan.classes.length} class enrollments`,
            });
        } catch (error) {
            results.push({
                row: plan.row,
                email: plan.email,
                status:
                    error instanceof Error
                        ? error.message
                        : "Import failed; retry row.",
            });
        }
    }
    revalidatePath("/admin/users");
    revalidatePath("/teacher/classes");
    return okResult(results);
  } catch (error) {
    return errResult(error);
  }
}

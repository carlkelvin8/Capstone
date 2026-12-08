"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/shared/config/env";
import {
  AppError,
  errResult,
  okResult,
  type ActionResult,
} from "@/shared/errors/app-error";
import { getCurrentSession } from "@/modules/authentication/auth";
import { recordSecurityEvent } from "@/modules/system-security/service";
import {
  assertAcademicWriteAccess,
  assertAuthorizedTeacherRole,
} from "./auth";
import { getAdminDbClient } from "./db";
import { ACADEMIC_ROUTES } from "./routes";
import {
  createAdminClassroomSchema,
  createGradeLevelSchema,
  createSubjectSchema,
  createWorldSchema,
  enrollStudentSchema,
  updateAdminClassroomSchema,
  updateGradeLevelSchema,
  updateSubjectSchema,
  updateWorldSchema,
} from "./schemas";
import { assertNoAcademicDependencies } from "./service";

function ensureReady(): void {
  if (!isSupabaseConfigured()) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      "Supabase environment variables are not configured."
    );
  }
}

async function requireAdminSession() {
  ensureReady();
  const session = await getCurrentSession();
  assertAcademicWriteAccess(session?.profile.role ?? null);
  return session!;
}

// --- Grade Levels ---

export async function createGradeLevelAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const parsed = createGradeLevelSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      sortOrder: formData.get("sortOrder"),
      isActive: formData.get("isActive") !== "false",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid grade level details."
      );
    }

    const admin = await getAdminDbClient();
    const { data, error } = await admin
      .from("grade_levels")
      .insert({
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description || null,
        sort_order: parsed.data.sortOrder,
        is_active: parsed.data.isActive,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError(
        "CONFLICT",
        error?.message ?? "Failed to create grade level."
      );
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_GRADE_LEVEL_CREATED",
      resourceType: "grade_level",
      resourceId: data.id,
      metadata: { code: parsed.data.code },
    });

    revalidatePath(ACADEMIC_ROUTES.gradeLevels);
    revalidatePath(ACADEMIC_ROUTES.index);
    return okResult({ id: data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function updateGradeLevelAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const parsed = updateGradeLevelSchema.safeParse({
      id: formData.get("id"),
      code: formData.get("code"),
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      sortOrder: formData.get("sortOrder"),
      isActive: formData.get("isActive") === "true",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid grade level update."
      );
    }

    const admin = await getAdminDbClient();
    const { error } = await admin
      .from("grade_levels")
      .update({
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description || null,
        sort_order: parsed.data.sortOrder,
        is_active: parsed.data.isActive,
      })
      .eq("id", parsed.data.id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update grade level.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_GRADE_LEVEL_UPDATED",
      resourceType: "grade_level",
      resourceId: parsed.data.id,
      metadata: { isActive: parsed.data.isActive },
    });

    revalidatePath(ACADEMIC_ROUTES.gradeLevels);
    revalidatePath(ACADEMIC_ROUTES.gradeLevelDetail(parsed.data.id));
    return okResult({ id: parsed.data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function toggleGradeLevelStatusAction(
  id: string,
  nextActive: boolean
): Promise<ActionResult<{ id: string }>> {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new AppError("VALIDATION_ERROR", "Invalid grade level ID.");
    }
    const session = await requireAdminSession();
    const admin = await getAdminDbClient();
    const { error } = await admin
      .from("grade_levels")
      .update({ is_active: nextActive })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update grade level status.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: nextActive
        ? "ACADEMIC_GRADE_LEVEL_ACTIVATED"
        : "ACADEMIC_GRADE_LEVEL_DEACTIVATED",
      resourceType: "grade_level",
      resourceId: id,
      metadata: {},
    });

    revalidatePath(ACADEMIC_ROUTES.gradeLevels);
    revalidatePath(ACADEMIC_ROUTES.gradeLevelDetail(id));
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

export async function deleteGradeLevelAction(
  id: string
): Promise<ActionResult<{ id: string }>> {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new AppError("VALIDATION_ERROR", "Invalid grade level ID.");
    }
    const session = await requireAdminSession();
    await assertNoAcademicDependencies("grade_level", id);

    const admin = await getAdminDbClient();
    const { error } = await admin.from("grade_levels").delete().eq("id", id);
    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to delete grade level.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_GRADE_LEVEL_DELETED",
      resourceType: "grade_level",
      resourceId: id,
      metadata: {},
    });

    revalidatePath(ACADEMIC_ROUTES.gradeLevels);
    revalidatePath(ACADEMIC_ROUTES.index);
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

// --- Subjects ---

export async function createSubjectAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const gradeLevelIds = formData.getAll("gradeLevelIds").map(String);
    const parsed = createSubjectSchema.safeParse({
      code: formData.get("code"),
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      isActive: formData.get("isActive") !== "false",
      gradeLevelIds,
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid subject details."
      );
    }

    const admin = await getAdminDbClient();
    const { data, error } = await admin
      .from("subjects")
      .insert({
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description || null,
        is_active: parsed.data.isActive,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError("CONFLICT", error?.message ?? "Failed to create subject.");
    }

    if (parsed.data.gradeLevelIds.length > 0) {
      const { error: linkError } = await admin.from("subject_grade_levels").insert(
        parsed.data.gradeLevelIds.map((gradeLevelId) => ({
          subject_id: data.id,
          grade_level_id: gradeLevelId,
        }))
      );
      if (linkError) {
        throw new AppError("DATABASE_ERROR", "Subject created, but failed to link grade levels.");
      }
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_SUBJECT_CREATED",
      resourceType: "subject",
      resourceId: data.id,
      metadata: { code: parsed.data.code },
    });

    revalidatePath(ACADEMIC_ROUTES.subjects);
    revalidatePath(ACADEMIC_ROUTES.index);
    return okResult({ id: data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function updateSubjectAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const gradeLevelIds = formData.getAll("gradeLevelIds").map(String);
    const parsed = updateSubjectSchema.safeParse({
      id: formData.get("id"),
      code: formData.get("code"),
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      isActive: formData.get("isActive") === "true",
      gradeLevelIds,
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid subject update."
      );
    }

    const admin = await getAdminDbClient();
    const { error } = await admin
      .from("subjects")
      .update({
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description || null,
        is_active: parsed.data.isActive,
      })
      .eq("id", parsed.data.id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update subject.");
    }

    const { error: unlinkError } = await admin
      .from("subject_grade_levels")
      .delete()
      .eq("subject_id", parsed.data.id);

    if (unlinkError) {
      throw new AppError("DATABASE_ERROR", "Failed to update subject grade-level links.");
    }

    if (parsed.data.gradeLevelIds.length > 0) {
      const { error: linkError } = await admin.from("subject_grade_levels").insert(
        parsed.data.gradeLevelIds.map((gradeLevelId) => ({
          subject_id: parsed.data.id,
          grade_level_id: gradeLevelId,
        }))
      );
      if (linkError) {
        throw new AppError("DATABASE_ERROR", "Failed to save updated subject grade-level links.");
      }
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_SUBJECT_UPDATED",
      resourceType: "subject",
      resourceId: parsed.data.id,
      metadata: { isActive: parsed.data.isActive },
    });

    revalidatePath(ACADEMIC_ROUTES.subjects);
    revalidatePath(ACADEMIC_ROUTES.subjectDetail(parsed.data.id));
    return okResult({ id: parsed.data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function toggleSubjectStatusAction(
  id: string,
  nextActive: boolean
): Promise<ActionResult<{ id: string }>> {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new AppError("VALIDATION_ERROR", "Invalid subject ID.");
    }
    const session = await requireAdminSession();
    const admin = await getAdminDbClient();
    const { error } = await admin
      .from("subjects")
      .update({ is_active: nextActive })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update subject status.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: nextActive
        ? "ACADEMIC_SUBJECT_ACTIVATED"
        : "ACADEMIC_SUBJECT_DEACTIVATED",
      resourceType: "subject",
      resourceId: id,
      metadata: {},
    });

    revalidatePath(ACADEMIC_ROUTES.subjects);
    revalidatePath(ACADEMIC_ROUTES.subjectDetail(id));
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

export async function deleteSubjectAction(
  id: string
): Promise<ActionResult<{ id: string }>> {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new AppError("VALIDATION_ERROR", "Invalid subject ID.");
    }
    const session = await requireAdminSession();
    await assertNoAcademicDependencies("subject", id);

    const admin = await getAdminDbClient();
    const { error } = await admin.from("subjects").delete().eq("id", id);
    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to delete subject.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_SUBJECT_DELETED",
      resourceType: "subject",
      resourceId: id,
      metadata: {},
    });

    revalidatePath(ACADEMIC_ROUTES.subjects);
    revalidatePath(ACADEMIC_ROUTES.index);
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

// --- Classrooms ---

export async function createAdminClassroomAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const parsed = createAdminClassroomSchema.safeParse({
      name: formData.get("name"),
      joinCode: formData.get("joinCode"),
      teacherId: formData.get("teacherId"),
      gradeLevelId: formData.get("gradeLevelId"),
      subjectId: formData.get("subjectId"),
      schoolYearId: formData.get("schoolYearId"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid classroom details."
      );
    }

    const admin = await getAdminDbClient();
    const { data: teacherProfile } = await admin
      .from("profiles")
      .select("role, is_active")
      .eq("id", parsed.data.teacherId)
      .maybeSingle();

    if (!teacherProfile || !teacherProfile.is_active) {
      throw new AppError("VALIDATION_ERROR", "Selected teacher is not active.");
    }
    assertAuthorizedTeacherRole(teacherProfile.role);

    const { data, error } = await admin
      .from("classrooms")
      .insert({
        name: parsed.data.name,
        join_code: parsed.data.joinCode,
        teacher_id: parsed.data.teacherId,
        grade_level_id: parsed.data.gradeLevelId,
        subject_id: parsed.data.subjectId,
        school_year_id: parsed.data.schoolYearId,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError(
        "CONFLICT",
        error?.message ?? "Failed to create classroom."
      );
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_CLASSROOM_CREATED",
      resourceType: "classroom",
      resourceId: data.id,
      metadata: { joinCode: parsed.data.joinCode },
    });

    revalidatePath(ACADEMIC_ROUTES.classes);
    revalidatePath(ACADEMIC_ROUTES.index);
    return okResult({ id: data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function updateAdminClassroomAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const parsed = updateAdminClassroomSchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      joinCode: formData.get("joinCode"),
      teacherId: formData.get("teacherId"),
      gradeLevelId: formData.get("gradeLevelId"),
      subjectId: formData.get("subjectId"),
      schoolYearId: formData.get("schoolYearId"),
      isArchived: formData.get("isArchived") === "true",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid classroom update."
      );
    }

    const admin = await getAdminDbClient();
    const { data: teacherProfile } = await admin
      .from("profiles")
      .select("role, is_active")
      .eq("id", parsed.data.teacherId)
      .maybeSingle();

    if (!teacherProfile || !teacherProfile.is_active) {
      throw new AppError("VALIDATION_ERROR", "Selected teacher is not active.");
    }
    assertAuthorizedTeacherRole(teacherProfile.role);

    const { error } = await admin
      .from("classrooms")
      .update({
        name: parsed.data.name,
        join_code: parsed.data.joinCode,
        teacher_id: parsed.data.teacherId,
        grade_level_id: parsed.data.gradeLevelId,
        subject_id: parsed.data.subjectId,
        school_year_id: parsed.data.schoolYearId,
        is_archived: parsed.data.isArchived,
        updated_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update classroom.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_CLASSROOM_UPDATED",
      resourceType: "classroom",
      resourceId: parsed.data.id,
      metadata: { isArchived: parsed.data.isArchived },
    });

    revalidatePath(ACADEMIC_ROUTES.classes);
    revalidatePath(ACADEMIC_ROUTES.classDetail(parsed.data.id));
    return okResult({ id: parsed.data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function toggleClassroomArchiveAction(
  id: string,
  nextArchived: boolean
): Promise<ActionResult<{ id: string }>> {
  try {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new AppError("VALIDATION_ERROR", "Invalid classroom ID.");
    }
    const session = await requireAdminSession();
    const admin = await getAdminDbClient();
    const { error } = await admin
      .from("classrooms")
      .update({ is_archived: nextArchived, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update classroom status.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: nextArchived
        ? "ACADEMIC_CLASSROOM_ARCHIVED"
        : "ACADEMIC_CLASSROOM_RESTORED",
      resourceType: "classroom",
      resourceId: id,
      metadata: {},
    });

    revalidatePath(ACADEMIC_ROUTES.classes);
    revalidatePath(ACADEMIC_ROUTES.classDetail(id));
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

export async function enrollStudentAction(
  formData: FormData
): Promise<ActionResult<{ classroomId: string }>> {
  try {
    const session = await requireAdminSession();
    const parsed = enrollStudentSchema.safeParse({
      classroomId: formData.get("classroomId"),
      studentId: formData.get("studentId"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid enrollment details."
      );
    }

    const admin = await getAdminDbClient();
    const { error } = await admin.from("classroom_enrollments").insert({
      classroom_id: parsed.data.classroomId,
      student_id: parsed.data.studentId,
    });

    if (error) {
      const isDuplicate =
        (error as { code?: string }).code === "23505" ||
        error.message?.toLowerCase().includes("unique");
      if (isDuplicate) {
        throw new AppError(
          "CONFLICT",
          "Student is already enrolled in this classroom."
        );
      }
      throw new AppError("DATABASE_ERROR", "Failed to enroll student in classroom.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_STUDENT_ENROLLED",
      resourceType: "classroom",
      resourceId: parsed.data.classroomId,
      metadata: { studentId: parsed.data.studentId },
    });

    revalidatePath(ACADEMIC_ROUTES.classDetail(parsed.data.classroomId));
    return okResult({ classroomId: parsed.data.classroomId });
  } catch (error) {
    return errResult(error);
  }
}

export async function removeStudentEnrollmentAction(
  classroomId: string,
  studentId: string
): Promise<ActionResult<{ classroomId: string }>> {
  try {
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRe.test(classroomId) || !uuidRe.test(studentId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid classroom or student ID.");
    }
    const session = await requireAdminSession();
    const admin = await getAdminDbClient();
    const { error } = await admin
      .from("classroom_enrollments")
      .delete()
      .eq("classroom_id", classroomId)
      .eq("student_id", studentId);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to remove enrollment.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_STUDENT_UNENROLLED",
      resourceType: "classroom",
      resourceId: classroomId,
      metadata: { studentId },
    });

    revalidatePath(ACADEMIC_ROUTES.classDetail(classroomId));
    return okResult({ classroomId });
  } catch (error) {
    return errResult(error);
  }
}

// --- Game Worlds ---

function parseAssetsJson(raw: FormDataEntryValue | null): Record<string, unknown> {
  if (!raw || typeof raw !== "string" || !raw.trim()) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error("Assets must be a JSON object.");
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw new AppError("VALIDATION_ERROR", "World assets must be valid JSON.");
  }
}

export async function createWorldAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const rawSubject = formData.get("subjectId");
    const parsed = createWorldSchema.safeParse({
      slug: formData.get("slug"),
      title: formData.get("title"),
      description: formData.get("description") ?? "",
      subjectId: rawSubject && String(rawSubject).trim() ? String(rawSubject) : null,
      mapTemplate: formData.get("mapTemplate") || "orthogonal-2d",
      tiledMapPath: formData.get("tiledMapPath") || "/maps/starter-meadow.json",
      assetsJson: parseAssetsJson(formData.get("assetsJson")),
      spawnX: formData.get("spawnX") ?? 3,
      spawnY: formData.get("spawnY") ?? 5,
      isActive: formData.get("isActive") !== "false",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid game world details."
      );
    }

    const admin = await getAdminDbClient();
    const { data, error } = await admin
      .from("game_maps")
      .insert({
        slug: parsed.data.slug,
        title: parsed.data.title,
        description: parsed.data.description || null,
        subject_id: parsed.data.subjectId ?? null,
        map_template: parsed.data.mapTemplate,
        tiled_map_path: parsed.data.tiledMapPath,
        assets_json: parsed.data.assetsJson,
        spawn_x: parsed.data.spawnX,
        spawn_y: parsed.data.spawnY,
        is_active: parsed.data.isActive,
      })
      .select("id")
      .single();

    if (error || !data) {
      throw new AppError(
        "CONFLICT",
        error?.message ?? "Failed to create game world."
      );
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_WORLD_CREATED",
      resourceType: "game_map",
      resourceId: data.id,
      metadata: { slug: parsed.data.slug },
    });

    revalidatePath(ACADEMIC_ROUTES.worlds);
    revalidatePath(ACADEMIC_ROUTES.index);
    return okResult({ id: data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function updateWorldAction(
  formData: FormData
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const rawSubject = formData.get("subjectId");
    const parsed = updateWorldSchema.safeParse({
      id: formData.get("id"),
      slug: formData.get("slug"),
      title: formData.get("title"),
      description: formData.get("description") ?? "",
      subjectId: rawSubject && String(rawSubject).trim() ? String(rawSubject) : null,
      mapTemplate: formData.get("mapTemplate") || "orthogonal-2d",
      tiledMapPath: formData.get("tiledMapPath") || "/maps/starter-meadow.json",
      assetsJson: parseAssetsJson(formData.get("assetsJson")),
      spawnX: formData.get("spawnX") ?? 3,
      spawnY: formData.get("spawnY") ?? 5,
      isActive: formData.get("isActive") === "true",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid game world update."
      );
    }

    const admin = await getAdminDbClient();
    const { error } = await admin
      .from("game_maps")
      .update({
        slug: parsed.data.slug,
        title: parsed.data.title,
        description: parsed.data.description || null,
        subject_id: parsed.data.subjectId ?? null,
        map_template: parsed.data.mapTemplate,
        tiled_map_path: parsed.data.tiledMapPath,
        assets_json: parsed.data.assetsJson,
        spawn_x: parsed.data.spawnX,
        spawn_y: parsed.data.spawnY,
        is_active: parsed.data.isActive,
        updated_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update game world.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_WORLD_UPDATED",
      resourceType: "game_map",
      resourceId: parsed.data.id,
      metadata: { isActive: parsed.data.isActive },
    });

    revalidatePath(ACADEMIC_ROUTES.worlds);
    revalidatePath(ACADEMIC_ROUTES.worldDetail(parsed.data.id));
    return okResult({ id: parsed.data.id });
  } catch (error) {
    return errResult(error);
  }
}

export async function toggleWorldStatusAction(
  id: string,
  nextActive: boolean
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    const admin = await getAdminDbClient();
    const { error } = await admin
      .from("game_maps")
      .update({ is_active: nextActive, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to update game world status.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: nextActive
        ? "ACADEMIC_WORLD_ACTIVATED"
        : "ACADEMIC_WORLD_DEACTIVATED",
      resourceType: "game_map",
      resourceId: id,
      metadata: {},
    });

    revalidatePath(ACADEMIC_ROUTES.worlds);
    revalidatePath(ACADEMIC_ROUTES.worldDetail(id));
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

export async function deleteWorldAction(
  id: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await requireAdminSession();
    await assertNoAcademicDependencies("world", id);

    const admin = await getAdminDbClient();
    const { error } = await admin.from("game_maps").delete().eq("id", id);
    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to delete game world.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ACADEMIC_WORLD_DELETED",
      resourceType: "game_map",
      resourceId: id,
      metadata: {},
    });

    revalidatePath(ACADEMIC_ROUTES.worlds);
    revalidatePath(ACADEMIC_ROUTES.index);
    return okResult({ id });
  } catch (error) {
    return errResult(error);
  }
}

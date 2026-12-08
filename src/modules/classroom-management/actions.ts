"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/shared/config/env";
import {
  AppError,
  errResult,
  okResult,
  type ActionResult,
} from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import { getCurrentSession } from "@/modules/authentication/auth";
import { recordSecurityEvent } from "@/modules/system-security/service";
import {
  assertTeacherEnrollmentAuthorized,
  assertTeacherOwnsClassroom,
} from "./auth";
import { fetchTeacherClassroomById } from "./db";
import { CLASSROOM_ROUTES } from "./routes";
import {
  assignContentSchema,
  teacherEnrollStudentSchema,
} from "./schemas";

function ensureReady(): void {
  if (!isSupabaseConfigured()) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      "Supabase environment variables are not configured."
    );
  }
}

export async function teacherEnrollStudentAction(
  formData: FormData
): Promise<ActionResult<{ classroomId: string }>> {
  try {
    ensureReady();
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError("UNAUTHORIZED", "Authentication is required.");
    }

    const parsed = teacherEnrollStudentSchema.safeParse({
      classroomId: formData.get("classroomId"),
      studentId: formData.get("studentId"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid enrollment details."
      );
    }

    const classroom = await fetchTeacherClassroomById(parsed.data.classroomId);
    if (!classroom) {
      throw new AppError("NOT_FOUND", "Classroom not found.");
    }

    assertTeacherOwnsClassroom(
      session.userId,
      classroom.teacher_id,
      session.profile.role
    );
    assertTeacherEnrollmentAuthorized(
      classroom.allow_teacher_enrollment,
      session.profile.role
    );

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("classroom_enrollments").insert({
      classroom_id: parsed.data.classroomId,
      student_id: parsed.data.studentId,
    });

    if (error) {
      throw new AppError(
        "CONFLICT",
        "Student is already enrolled or cannot be enrolled."
      );
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "TEACHER_STUDENT_ENROLLED",
      resourceType: "classroom",
      resourceId: parsed.data.classroomId,
      metadata: { studentId: parsed.data.studentId },
    });

    revalidatePath(CLASSROOM_ROUTES.students(parsed.data.classroomId));
    return okResult({ classroomId: parsed.data.classroomId });
  } catch (error) {
    return errResult(error);
  }
}

export async function teacherRemoveStudentAction(
  classroomId: string,
  studentId: string
): Promise<ActionResult<{ classroomId: string }>> {
  try {
    ensureReady();
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRe.test(classroomId) || !uuidRe.test(studentId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid classroom or student ID.");
    }
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError("UNAUTHORIZED", "Authentication is required.");
    }

    const classroom = await fetchTeacherClassroomById(classroomId);
    if (!classroom) {
      throw new AppError("NOT_FOUND", "Classroom not found.");
    }

    assertTeacherOwnsClassroom(
      session.userId,
      classroom.teacher_id,
      session.profile.role
    );
    assertTeacherEnrollmentAuthorized(
      classroom.allow_teacher_enrollment,
      session.profile.role
    );

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("classroom_enrollments")
      .delete()
      .eq("classroom_id", classroomId)
      .eq("student_id", studentId);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to remove student.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "TEACHER_STUDENT_REMOVED",
      resourceType: "classroom",
      resourceId: classroomId,
      metadata: { studentId },
    });

    revalidatePath(CLASSROOM_ROUTES.students(classroomId));
    return okResult({ classroomId });
  } catch (error) {
    return errResult(error);
  }
}

export async function assignContentToClassroomAction(
  formData: FormData
): Promise<ActionResult<{ classroomId: string }>> {
  try {
    ensureReady();
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError("UNAUTHORIZED", "Authentication is required.");
    }

    const parsed = assignContentSchema.safeParse({
      classroomId: formData.get("classroomId"),
      targetType: formData.get("targetType"),
      targetId: formData.get("targetId"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid assignment payload."
      );
    }

    const classroom = await fetchTeacherClassroomById(parsed.data.classroomId);
    if (!classroom) {
      throw new AppError("NOT_FOUND", "Classroom not found.");
    }

    assertTeacherOwnsClassroom(
      session.userId,
      classroom.teacher_id,
      session.profile.role
    );

    const supabase = await createSupabaseServerClient();

    if (parsed.data.targetType === "module") {
      const { data: mod } = await supabase
        .from("learning_modules")
        .select("id, is_published")
        .eq("id", parsed.data.targetId)
        .maybeSingle();
      if (!mod || !mod.is_published) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Only published learning modules can be assigned."
        );
      }
    } else if (parsed.data.targetType === "quest") {
      const { data: quest } = await supabase
        .from("quests")
        .select("id, status")
        .eq("id", parsed.data.targetId)
        .maybeSingle();
      if (!quest || quest.status !== "published") {
        throw new AppError(
          "VALIDATION_ERROR",
          "Only published quests can be assigned."
        );
      }
    } else if (parsed.data.targetType === "assessment") {
      const { data: assessment } = await supabase
        .from("assessments")
        .select("id, status")
        .eq("id", parsed.data.targetId)
        .maybeSingle();
      if (!assessment || assessment.status !== "published") {
        throw new AppError(
          "VALIDATION_ERROR",
          "Only published assessments can be assigned."
        );
      }
    }

    const { error } = await supabase.from("classroom_assignments").insert({
      classroom_id: parsed.data.classroomId,
      module_id:
        parsed.data.targetType === "module" ? parsed.data.targetId : null,
      quest_id:
        parsed.data.targetType === "quest" ? parsed.data.targetId : null,
      assessment_id:
        parsed.data.targetType === "assessment" ? parsed.data.targetId : null,
      assigned_by: session.userId,
    });

    if (error) {
      throw new AppError(
        "DATABASE_ERROR",
        "Failed to assign learning content to classroom."
      );
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "TEACHER_CONTENT_ASSIGNED",
      resourceType: "classroom",
      resourceId: parsed.data.classroomId,
      metadata: {
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
      },
    });

    revalidatePath(CLASSROOM_ROUTES.assignments(parsed.data.classroomId));
    return okResult({ classroomId: parsed.data.classroomId });
  } catch (error) {
    return errResult(error);
  }
}

export async function removeClassroomAssignmentAction(
  classroomId: string,
  assignmentId: string
): Promise<ActionResult<{ classroomId: string }>> {
  try {
    ensureReady();
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRe.test(classroomId) || !uuidRe.test(assignmentId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid classroom or assignment ID.");
    }
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError("UNAUTHORIZED", "Authentication is required.");
    }

    const classroom = await fetchTeacherClassroomById(classroomId);
    if (!classroom) {
      throw new AppError("NOT_FOUND", "Classroom not found.");
    }

    assertTeacherOwnsClassroom(
      session.userId,
      classroom.teacher_id,
      session.profile.role
    );

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("classroom_assignments")
      .delete()
      .eq("id", assignmentId)
      .eq("classroom_id", classroomId);

    if (error) {
      throw new AppError("DATABASE_ERROR", "Failed to remove assignment.");
    }

    revalidatePath(CLASSROOM_ROUTES.assignments(classroomId));
    return okResult({ classroomId });
  } catch (error) {
    return errResult(error);
  }
}

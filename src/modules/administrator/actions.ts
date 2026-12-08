"use server";

import { revalidatePath } from "next/cache";
import { getClientEnv, isSupabaseConfigured } from "@/shared/config/env";
import {
  AppError,
  errResult,
  okResult,
  type ActionResult,
} from "@/shared/errors/app-error";
import { getCurrentSession } from "@/modules/authentication/auth";
import { inviteAndProvisionAccount } from "@/modules/authentication/db";
import { recordSecurityEvent } from "@/modules/system-security/service";
import { assertAdminAccess, assertNotSelfAccountAction } from "./auth";
import {
  deleteGradeLevelIfUnused,
  setAdminUserActiveStatus,
  updateAdminUserProfile,
} from "./db";
import { ADMIN_ROUTES } from "./routes";
import {
  createAdminUserSchema,
  editAdminUserSchema,
  toggleUserStatusSchema,
} from "./schemas";

function ensureReady(): void {
  if (!isSupabaseConfigured()) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      "Supabase environment variables are not configured."
    );
  }
}

export async function createAdminUserAction(
  formData: FormData
): Promise<ActionResult<{ userId: string }>> {
  try {
    ensureReady();
    const session = await getCurrentSession();
    assertAdminAccess(session?.profile.role ?? null);

    const parsed = createAdminUserSchema.safeParse({
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      role: formData.get("role"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid user details."
      );
    }

    const env = getClientEnv();
    const { invitedUserId } = await inviteAndProvisionAccount(
      session!.userId,
      parsed.data.email,
      parsed.data.fullName,
      parsed.data.role,
      `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`
    );

    await recordSecurityEvent({
      actorId: session!.userId,
      action: "ADMIN_USER_CREATED",
      resourceType: "profile",
      resourceId: invitedUserId,
      metadata: {
        email: parsed.data.email,
        role: parsed.data.role,
      },
    });

    revalidatePath(ADMIN_ROUTES.users);
    revalidatePath(ADMIN_ROUTES.overview);

    return okResult({ userId: invitedUserId });
  } catch (error) {
    return errResult(error);
  }
}

export async function editAdminUserAction(
  formData: FormData
): Promise<ActionResult<{ userId: string }>> {
  try {
    ensureReady();
    const session = await getCurrentSession();
    assertAdminAccess(session?.profile.role ?? null);

    const parsed = editAdminUserSchema.safeParse({
      userId: formData.get("userId"),
      fullName: formData.get("fullName"),
      role: formData.get("role"),
      isActive: formData.get("isActive") === "true",
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid user update payload."
      );
    }

    if (
      session!.userId === parsed.data.userId &&
      (parsed.data.role !== "admin" || !parsed.data.isActive)
    ) {
      throw new AppError(
        "FORBIDDEN",
        "You cannot demote or deactivate your own administrator account."
      );
    }

    await updateAdminUserProfile(
      parsed.data.userId,
      parsed.data.fullName,
      parsed.data.role,
      parsed.data.isActive
    );

    await recordSecurityEvent({
      actorId: session!.userId,
      action: "ADMIN_USER_UPDATED",
      resourceType: "profile",
      resourceId: parsed.data.userId,
      metadata: {
        role: parsed.data.role,
        isActive: parsed.data.isActive,
      },
    });

    revalidatePath(ADMIN_ROUTES.users);
    revalidatePath(ADMIN_ROUTES.userDetail(parsed.data.userId));
    revalidatePath(ADMIN_ROUTES.overview);

    return okResult({ userId: parsed.data.userId });
  } catch (error) {
    return errResult(error);
  }
}

export async function toggleUserStatusAction(
  userId: string,
  nextIsActive: boolean
): Promise<ActionResult<{ userId: string; isActive: boolean }>> {
  try {
    ensureReady();
    const session = await getCurrentSession();
    assertAdminAccess(session?.profile.role ?? null);

    const parsed = toggleUserStatusSchema.safeParse({
      userId,
      isActive: nextIsActive,
    });

    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid status update payload.");
    }

    if (!parsed.data.isActive) {
      assertNotSelfAccountAction(
        session!.userId,
        parsed.data.userId,
        "You cannot deactivate your own administrator account."
      );
    }

    await setAdminUserActiveStatus(parsed.data.userId, parsed.data.isActive);

    await recordSecurityEvent({
      actorId: session!.userId,
      action: parsed.data.isActive
        ? "ADMIN_USER_ACTIVATED"
        : "ADMIN_USER_DEACTIVATED",
      resourceType: "profile",
      resourceId: parsed.data.userId,
      metadata: { isActive: parsed.data.isActive },
    });

    revalidatePath(ADMIN_ROUTES.users);
    revalidatePath(ADMIN_ROUTES.userDetail(parsed.data.userId));
    revalidatePath(ADMIN_ROUTES.overview);

    return okResult({
      userId: parsed.data.userId,
      isActive: parsed.data.isActive,
    });
  } catch (error) {
    return errResult(error);
  }
}

export async function safeDeleteGradeLevelAction(
  gradeLevelId: string
): Promise<ActionResult<{ deletedId: string }>> {
  try {
    ensureReady();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(gradeLevelId)) {
      throw new AppError("VALIDATION_ERROR", "Invalid grade level ID.");
    }
    const session = await getCurrentSession();
    assertAdminAccess(session?.profile.role ?? null);

    await deleteGradeLevelIfUnused(gradeLevelId);

    await recordSecurityEvent({
      actorId: session!.userId,
      action: "ADMIN_GRADE_LEVEL_DELETED",
      resourceType: "grade_level",
      resourceId: gradeLevelId,
      metadata: {},
    });

    revalidatePath(ADMIN_ROUTES.academics);
    return okResult({ deletedId: gradeLevelId });
  } catch (error) {
    return errResult(error);
  }
}

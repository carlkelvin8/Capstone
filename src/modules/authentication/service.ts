"use server";

import { redirect } from "next/navigation";
import { getClientEnv, isSupabaseConfigured } from "@/shared/config/env";
import {
  AppError,
  errResult,
  okResult,
  type ActionResult,
} from "@/shared/errors/app-error";
import { getRoleHomeRoute } from "@/modules/system-security/auth";
import { recordSecurityEvent } from "@/modules/system-security/service";
import {
  assertAuthorizedProvisioning,
  getCurrentSession,
} from "./auth";
import {
  getProfileByUserId,
  inviteAndProvisionAccount,
  resendVerificationEmail,
  sendPasswordResetEmail,
  signInWithPassword,
  signOutSession,
  signUpWithEmail,
  updateAuthenticatedPassword,
  updateOwnProfileName,
} from "./db";
import { assertDistributedAuthRateLimit } from "./rate-limit";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  inviteAccountSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  updateOwnProfileSchema,
} from "./schemas";

function ensureSupabaseReady(): void {
  if (!isSupabaseConfigured()) {
    throw new AppError(
      "CONFIGURATION_ERROR",
      "Authentication service is not configured."
    );
  }
}

export async function loginAction(
  formData: FormData
): Promise<ActionResult<{ redirectTo: string }>> {
  try {
    ensureSupabaseReady();

    const parsed = loginSchema.safeParse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid email or password."
      );
    }

    await assertDistributedAuthRateLimit("login", parsed.data.email, {
      maxAttempts: 5,
      windowMs: 60_000,
    });

    const { data, error } = await signInWithPassword(
      parsed.data.email,
      parsed.data.password
    );

    if (error || !data.user) {
      await recordSecurityEvent({
        actorId: null,
        action: "AUTH_LOGIN_FAILED",
        resourceType: "auth",
        resourceId: null,
        metadata: { email: parsed.data.email },
      });
      throw new AppError("UNAUTHORIZED", "Invalid email or password.");
    }

    const profile = await getProfileByUserId(data.user.id);
    if (!profile || !profile.is_active) {
      await signOutSession();
      await recordSecurityEvent({
        actorId: data.user.id,
        action: "AUTH_LOGIN_BLOCKED_DISABLED",
        resourceType: "auth",
        resourceId: data.user.id,
        metadata: {},
      });
      throw new AppError(
        "FORBIDDEN",
        "Your account is currently disabled. Contact an administrator."
      );
    }

    await recordSecurityEvent({
      actorId: data.user.id,
      action: "AUTH_LOGIN_SUCCESS",
      resourceType: "auth",
      resourceId: data.user.id,
      metadata: { role: profile.role },
    });

    return okResult({ redirectTo: getRoleHomeRoute(profile.role) });
  } catch (error) {
    return errResult(error);
  }
}

export async function registerAction(
  formData: FormData
): Promise<ActionResult<{ requiresEmailVerification: boolean; email: string }>> {
  try {
    ensureSupabaseReady();

    const parsed = registerSchema.safeParse({
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      password: formData.get("password"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid registration details."
      );
    }

    await assertDistributedAuthRateLimit("register", parsed.data.email, {
      maxAttempts: 5,
      windowMs: 300_000,
    });

    const env = getClientEnv();
    const { data, error } = await signUpWithEmail(
      parsed.data.email,
      parsed.data.password,
      parsed.data.fullName,
      `${env.NEXT_PUBLIC_APP_URL}/auth/callback`
    );

    if (error) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Unable to create account with the provided details."
      );
    }

    if (data.user) {
      await recordSecurityEvent({
        actorId: data.user.id,
        action: "AUTH_REGISTER_SUCCESS",
        resourceType: "auth",
        resourceId: data.user.id,
        metadata: { assignedRole: "student" },
      });
    }

    return okResult({
      requiresEmailVerification: !data.session,
      email: parsed.data.email,
    });
  } catch (error) {
    return errResult(error);
  }
}

export async function forgotPasswordAction(
  formData: FormData
): Promise<ActionResult<{ message: string }>> {
  try {
    ensureSupabaseReady();

    const parsed = forgotPasswordSchema.safeParse({
      email: formData.get("email"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Enter a valid email address."
      );
    }

    await assertDistributedAuthRateLimit("forgot_password", parsed.data.email, {
      maxAttempts: 3,
      windowMs: 300_000,
    });

    const env = getClientEnv();
    await sendPasswordResetEmail(
      parsed.data.email,
      `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`
    );

    await recordSecurityEvent({
      actorId: null,
      action: "AUTH_PASSWORD_RESET_REQUESTED",
      resourceType: "auth",
      resourceId: null,
      metadata: { email: parsed.data.email },
    });

    return okResult({
      message:
        "If an account exists for that email, a password reset link has been sent.",
    });
  } catch (error) {
    return errResult(error);
  }
}

export async function resetPasswordAction(
  formData: FormData
): Promise<ActionResult<{ message: string }>> {
  try {
    ensureSupabaseReady();

    const session = await getCurrentSession();
    if (!session) {
      throw new AppError(
        "UNAUTHORIZED",
        "Your password recovery session has expired. Request a new reset link."
      );
    }

    const parsed = resetPasswordSchema.safeParse({
      password: formData.get("password"),
      confirmPassword: formData.get("confirmPassword"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid password."
      );
    }

    await assertDistributedAuthRateLimit("reset_password", session.userId, {
      maxAttempts: 5,
      windowMs: 300_000,
    });

    const { error } = await updateAuthenticatedPassword(parsed.data.password);
    if (error) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Unable to update password. Request a new recovery link and try again."
      );
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "AUTH_PASSWORD_RESET_COMPLETED",
      resourceType: "auth",
      resourceId: session.userId,
      metadata: {},
    });

    return okResult({ message: "Password updated. You can now sign in." });
  } catch (error) {
    return errResult(error);
  }
}

export async function resendVerificationAction(
  formData: FormData
): Promise<ActionResult<{ message: string }>> {
  try {
    ensureSupabaseReady();

    const parsed = resendVerificationSchema.safeParse({
      email: formData.get("email"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Enter a valid email address."
      );
    }

    await assertDistributedAuthRateLimit("resend_verification", parsed.data.email, {
      maxAttempts: 3,
      windowMs: 300_000,
    });

    const env = getClientEnv();
    await resendVerificationEmail(
      parsed.data.email,
      `${env.NEXT_PUBLIC_APP_URL}/auth/callback`
    );

    return okResult({
      message:
        "If your account requires verification, a new confirmation email has been sent.",
    });
  } catch (error) {
    return errResult(error);
  }
}

export async function updateOwnProfileAction(
  formData: FormData
): Promise<ActionResult<{ fullName: string }>> {
  try {
    ensureSupabaseReady();
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError("UNAUTHORIZED", "Session expired. Please sign in again.");
    }

    const parsed = updateOwnProfileSchema.safeParse({
      fullName: formData.get("fullName"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid display name."
      );
    }

    await updateOwnProfileName(session.userId, parsed.data.fullName);

    return okResult({ fullName: parsed.data.fullName });
  } catch (error) {
    return errResult(error);
  }
}

export async function changePasswordAction(
  formData: FormData
): Promise<ActionResult<{ message: string }>> {
  try {
    ensureSupabaseReady();
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError("UNAUTHORIZED", "Session expired. Please sign in again.");
    }

    await assertDistributedAuthRateLimit("change_password", session.userId, {
      maxAttempts: 5,
      windowMs: 15 * 60_000,
    });

    const parsed = changePasswordSchema.safeParse({
      currentPassword: formData.get("currentPassword"),
      password: formData.get("password"),
      confirmPassword: formData.get("confirmPassword"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid password."
      );
    }

    const { error: verifyError } = await signInWithPassword(
      session.profile.email,
      parsed.data.currentPassword
    );
    if (verifyError) {
      throw new AppError("VALIDATION_ERROR", "Current password is incorrect.");
    }

    const { error } = await updateAuthenticatedPassword(parsed.data.password);
    if (error) {
      throw new AppError("VALIDATION_ERROR", "Unable to update password.");
    }

    await recordSecurityEvent({
      actorId: session.userId,
      action: "AUTH_PASSWORD_CHANGED",
      resourceType: "auth",
      resourceId: session.userId,
      metadata: {},
    });

    return okResult({ message: "Password updated successfully." });
  } catch (error) {
    return errResult(error);
  }
}

export async function inviteAccountAction(
  formData: FormData
): Promise<ActionResult<{ invitedUserId: string }>> {
  try {
    ensureSupabaseReady();
    const session = await getCurrentSession();
    if (!session) {
      throw new AppError("UNAUTHORIZED", "Authentication is required.");
    }

    await assertDistributedAuthRateLimit("invite_account", session.userId, {
      maxAttempts: 20,
      windowMs: 15 * 60_000,
    });

    const parsed = inviteAccountSchema.safeParse({
      fullName: formData.get("fullName"),
      email: formData.get("email"),
      role: formData.get("role"),
    });

    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid invitation details."
      );
    }

    assertAuthorizedProvisioning(session.profile.role, parsed.data.role);

    const env = getClientEnv();
    const result = await inviteAndProvisionAccount(
      session.userId,
      parsed.data.email,
      parsed.data.fullName,
      parsed.data.role,
      `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`
    );

    await recordSecurityEvent({
      actorId: session.userId,
      action: "ADMIN_ACCOUNT_INVITED",
      resourceType: "profile",
      resourceId: result.invitedUserId,
      metadata: { role: parsed.data.role, email: parsed.data.email },
    });

    return okResult(result);
  } catch (error) {
    return errResult(error);
  }
}

export async function logoutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const session = await getCurrentSession();
    if (session) {
      await recordSecurityEvent({
        actorId: session.userId,
        action: "AUTH_LOGOUT",
        resourceType: "auth",
        resourceId: session.userId,
        metadata: {},
      });
    }
    await signOutSession();
  }
  redirect("/login");
}

import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/shared/config/env";
import { AppError } from "@/shared/errors/app-error";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { ProfileRow, UserRole } from "@/shared/supabase/types";
import { getRoleHomeRoute } from "@/modules/system-security/auth";
import { getProfileByUserId, signOutSession } from "./db";

export interface AuthenticatedSession {
  userId: string;
  email: string;
  profile: ProfileRow;
}

export async function getCurrentSession(): Promise<AuthenticatedSession | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) {
    return null;
  }

  const profile = await getProfileByUserId(user.id);
  if (!profile || !profile.is_active) {
    await signOutSession();
    return null;
  }

  return {
    userId: user.id,
    email: user.email,
    profile,
  };
}

export async function requireAuthenticatedSession(): Promise<AuthenticatedSession> {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login?reason=session_expired");
  }
  return session;
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<AuthenticatedSession> {
  const session = await requireAuthenticatedSession();

  if (!allowedRoles.includes(session.profile.role)) {
    redirect(getRoleHomeRoute(session.profile.role));
  }

  return session;
}

export function assertAuthenticated(
  session: AuthenticatedSession | null
): asserts session is AuthenticatedSession {
  if (!session) {
    throw new AppError("UNAUTHORIZED", "You must be signed in to continue.");
  }
}

export function assertAuthorizedProvisioning(
  actorRole: UserRole | null,
  targetRole: UserRole
): void {
  if (!actorRole) {
    throw new AppError("UNAUTHORIZED", "Authentication is required.");
  }
  if (actorRole !== "admin") {
    throw new AppError(
      "FORBIDDEN",
      `Only administrators can provision ${targetRole} accounts.`
    );
  }
}

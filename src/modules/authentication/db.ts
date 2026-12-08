import { AppError } from "@/shared/errors/app-error";
import { createSupabaseAdminClient } from "@/shared/supabase/admin";
import { createSupabaseServerClient } from "@/shared/supabase/server";
import type { ProfileRow, UserRole } from "@/shared/supabase/types";

export async function getProfileByUserId(
  userId: string
): Promise<ProfileRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, role, avatar_url, is_active, created_at, updated_at"
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to load user profile.", {
      cause: error.message,
    });
  }

  return data as ProfileRow | null;
}

export async function signInWithPassword(email: string, password: string) {
  const supabase = await createSupabaseServerClient();
  return supabase.auth.signInWithPassword({ email, password });
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName: string,
  emailRedirectTo: string
) {
  const supabase = await createSupabaseServerClient();
  return supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo,
      data: {
        full_name: fullName,
      },
    },
  });
}

export async function sendPasswordResetEmail(
  email: string,
  redirectTo: string
) {
  const supabase = await createSupabaseServerClient();
  return supabase.auth.resetPasswordForEmail(email, { redirectTo });
}

export async function updateAuthenticatedPassword(password: string) {
  const supabase = await createSupabaseServerClient();
  return supabase.auth.updateUser({ password });
}

export async function resendVerificationEmail(
  email: string,
  emailRedirectTo: string
) {
  const supabase = await createSupabaseServerClient();
  return supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo },
  });
}

export async function updateOwnProfileName(
  userId: string,
  fullName: string
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, updated_at: new Date().toISOString() })
    .eq("id", userId);

  if (error) {
    throw new AppError("DATABASE_ERROR", "Failed to update profile name.");
  }
}

export async function inviteAndProvisionAccount(
  actorId: string,
  email: string,
  fullName: string,
  role: UserRole,
  redirectTo: string
): Promise<{ invitedUserId: string }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { full_name: fullName },
  });

  if (error || !data.user) {
    throw new AppError(
      "VALIDATION_ERROR",
      error?.message ?? "Unable to invite user account."
    );
  }

  const { error: profileError } = await admin
    .from("profiles")
    .upsert({
      id: data.user.id,
      email,
      full_name: fullName,
      role,
      is_active: true,
      updated_at: new Date().toISOString(),
    });

  if (profileError) {
    throw new AppError(
      "DATABASE_ERROR",
      "Account invited, but failed to assign role profile."
    );
  }

  const { error: inviteLogError } = await admin.from("account_invitations").insert({
    email,
    full_name: fullName,
    role,
    invited_by: actorId,
  });

  if (inviteLogError) {
    console.error("[auth] Failed to record account invitation:", inviteLogError.message);
  }

  return { invitedUserId: data.user.id };
}

export async function signOutSession() {
  const supabase = await createSupabaseServerClient();
  return supabase.auth.signOut();
}

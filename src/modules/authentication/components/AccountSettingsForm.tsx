"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Badge } from "@/shared/ui/badge";
import { ErrorState } from "@/shared/ui/error-state";
import type { ProfileRow } from "@/shared/supabase/types";
import { changePasswordAction, updateOwnProfileAction } from "../service";

interface AccountSettingsFormProps {
  profile: ProfileRow;
}

export function AccountSettingsForm({ profile }: AccountSettingsFormProps) {
  const router = useRouter();
  const [isPendingProfile, startProfileTransition] = useTransition();
  const [isPendingPassword, startPasswordTransition] = useTransition();
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);

  function handleProfileSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);
    setProfileNotice(null);
    const formData = new FormData(event.currentTarget);

    startProfileTransition(async () => {
      const result = await updateOwnProfileAction(formData);
      if (!result.ok) {
        setProfileError(result.error?.message ?? "Failed to update profile.");
        return;
      }
      setProfileNotice("Display name updated.");
      router.refresh();
    });
  }

  function handlePasswordSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);
    const form = event.currentTarget;
    const formData = new FormData(form);

    startPasswordTransition(async () => {
      const result = await changePasswordAction(formData);
      if (!result.ok || !result.data) {
        setPasswordError(result.error?.message ?? "Failed to update password.");
        return;
      }
      setPasswordNotice(result.data.message);
      form.reset();
    });
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Profile Details</CardTitle>
          <CardDescription>
            Your role and activation status are managed by an administrator.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleProfileSubmit} className="space-y-4">
            {profileError ? (
              <ErrorState title="Update failed" message={profileError} />
            ) : null}
            {profileNotice ? (
              <div
                role="status"
                className="rounded-md border bg-secondary px-3 py-2 text-sm text-secondary-foreground"
              >
                {profileNotice}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="accountEmail">Email</Label>
              <Input id="accountEmail" value={profile.email} disabled />
            </div>

            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Role:</span>
              <Badge variant="secondary" className="capitalize">
                {profile.role}
              </Badge>
              <Badge variant={profile.is_active ? "outline" : "destructive"}>
                {profile.is_active ? "Active" : "Disabled"}
              </Badge>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fullName">Display name</Label>
              <Input
                id="fullName"
                name="fullName"
                defaultValue={profile.full_name}
                required
                minLength={2}
              />
            </div>

            <Button type="submit" disabled={isPendingProfile}>
              {isPendingProfile ? "Saving..." : "Save profile"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
          <CardDescription>
            Choose a strong password with at least 8 characters, letters, and numbers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            {passwordError ? (
              <ErrorState title="Password change failed" message={passwordError} />
            ) : null}
            {passwordNotice ? (
              <div
                role="status"
                className="rounded-md border bg-secondary px-3 py-2 text-sm text-secondary-foreground"
              >
                {passwordNotice}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="currentPassword">Current password</Label>
              <Input
                id="currentPassword"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">New password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm new password</Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
              />
            </div>

            <Button type="submit" disabled={isPendingPassword}>
              {isPendingPassword ? "Updating..." : "Update password"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { ErrorState } from "@/shared/ui/error-state";
import type { ProfileRow } from "@/shared/supabase/types";
import { editAdminUserAction } from "../actions";
import { ADMIN_ROUTES } from "../routes";

interface EditUserFormProps {
  user: ProfileRow;
  isSelf: boolean;
}

export function EditUserForm({ user, isSelf }: EditUserFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await editAdminUserAction(formData);
      if (!result.ok) {
        setErrorMessage(result.error?.message ?? "Failed to update user.");
        return;
      }
      router.push(ADMIN_ROUTES.userDetail(user.id));
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-lg space-y-4">
      <input type="hidden" name="userId" value={user.id} />

      {errorMessage ? (
        <ErrorState title="Update failed" message={errorMessage} />
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" value={user.email} disabled />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="fullName">Full name</Label>
        <Input
          id="fullName"
          name="fullName"
          defaultValue={user.full_name}
          required
          minLength={2}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="role">Role</Label>
        <select
          id="role"
          name="role"
          defaultValue={user.role}
          disabled={isSelf}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <option value="student">Student</option>
          <option value="teacher">Teacher</option>
          <option value="admin">Administrator</option>
        </select>
        {isSelf ? (
          <input type="hidden" name="role" value={user.role} />
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="isActive">Account status</Label>
        <select
          id="isActive"
          name="isActive"
          defaultValue={user.is_active ? "true" : "false"}
          disabled={isSelf}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        {isSelf ? (
          <input
            type="hidden"
            name="isActive"
            value={user.is_active ? "true" : "false"}
          />
        ) : null}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving changes..." : "Save changes"}
        </Button>
        <Button asChild variant="outline">
          <Link href={ADMIN_ROUTES.userDetail(user.id)}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { ErrorState } from "@/shared/ui/error-state";
import { createAdminUserAction } from "../actions";
import { ADMIN_ROUTES } from "../routes";

export function CreateUserForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await createAdminUserAction(formData);
      if (!result.ok) {
        setErrorMessage(result.error?.message ?? "Failed to create user.");
        return;
      }
      router.push(ADMIN_ROUTES.users);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-lg space-y-4">
      {errorMessage ? (
        <ErrorState title="Creation failed" message={errorMessage} />
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="fullName">Full name</Label>
        <Input
          id="fullName"
          name="fullName"
          required
          minLength={2}
          placeholder="Maria Santos"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email">Email address</Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          placeholder="teacher@school.edu"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="role">Assigned role</Label>
        <select
          id="role"
          name="role"
          defaultValue="teacher"
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="student">Student</option>
          <option value="teacher">Teacher</option>
          <option value="admin">Administrator</option>
        </select>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Creating account..." : "Create & invite user"}
        </Button>
        <Button asChild variant="outline">
          <Link href={ADMIN_ROUTES.users}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { ErrorState } from "@/shared/ui/error-state";
import { resetPasswordAction } from "../service";

export function ResetPasswordForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setNotice(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await resetPasswordAction(formData);
      if (!result.ok || !result.data) {
        setErrorMessage(result.error?.message ?? "Unable to update password.");
        return;
      }
      setNotice(result.data.message);
      setTimeout(() => {
        router.push("/login");
      }, 1000);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMessage ? (
        <ErrorState title="Password reset failed" message={errorMessage} />
      ) : null}

      {notice ? (
        <div
          role="status"
          className="rounded-md border bg-secondary px-3 py-2 text-sm text-secondary-foreground"
        >
          {notice}
        </div>
      ) : null}

      <div className="space-y-2">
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

      <div className="space-y-2">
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

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Updating password..." : "Update password"}
      </Button>
    </form>
  );
}

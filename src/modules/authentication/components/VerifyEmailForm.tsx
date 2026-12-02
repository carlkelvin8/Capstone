"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { ErrorState } from "@/shared/ui/error-state";
import { resendVerificationAction } from "../service";

interface VerifyEmailFormProps {
  defaultEmail?: string;
}

export function VerifyEmailForm({ defaultEmail = "" }: VerifyEmailFormProps) {
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setNotice(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await resendVerificationAction(formData);
      if (!result.ok || !result.data) {
        setErrorMessage(
          result.error?.message ?? "Unable to resend verification email."
        );
        return;
      }
      setNotice(result.data.message);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMessage ? (
        <ErrorState title="Resend failed" message={errorMessage} />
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
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          defaultValue={defaultEmail}
          autoComplete="email"
          required
          placeholder="you@school.edu"
        />
      </div>

      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? "Sending..." : "Resend verification email"}
      </Button>

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Return to sign in
        </Link>
      </p>
    </form>
  );
}

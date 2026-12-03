"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { registerAction } from "../service";

function scorePassword(value: string): number {
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value) || value.length >= 12) score += 1;
  return value.length === 0 ? 0 : Math.max(1, score);
}

const LEVEL_LABELS = ["", "Too weak", "Getting there", "Good", "Strong"];

export function RegisterForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const level = scorePassword(password);
  const mismatch = confirm.length > 0 && confirm !== password;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setNotice(null);

    if (password !== confirm) {
      setErrorMessage("Passwords do not match. Re-enter your password to confirm.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    formData.delete("confirmPassword");

    startTransition(async () => {
      const result = await registerAction(formData);
      if (!result.ok || !result.data) {
        setErrorMessage(result.error?.message ?? "Registration failed.");
        return;
      }

      if (result.data.requiresEmailVerification) {
        setNotice(
          "Account created. Check your email inbox to confirm your address before signing in."
        );
        return;
      }

      router.push("/student");
      router.refresh();
    });
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="auth-form">
        {errorMessage ? (
          <div role="alert" className="auth-error">
            {errorMessage}
          </div>
        ) : null}

        {notice ? (
          <div role="status" className="auth-notice auth-success">
            {notice}
          </div>
        ) : null}

        <div className="auth-field">
          <label htmlFor="fullName">Full name</label>
          <input
            id="fullName"
            name="fullName"
            type="text"
            className="auth-input"
            autoComplete="name"
            required
            minLength={2}
            placeholder="Alex Rivera"
          />
        </div>

        <div className="auth-field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            className="auth-input"
            autoComplete="email"
            required
            placeholder="student@school.edu"
          />
        </div>

        <div className="auth-field">
          <label htmlFor="password">Password</label>
          <div className="auth-input-wrap">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              className="auth-input has-toggle"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="password-hint"
            />
            <button
              type="button"
              className="auth-toggle"
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          <div className="auth-meter" data-level={level} aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          <span id="password-hint" className="auth-hint" aria-live="polite">
            {level === 0
              ? "Use at least 8 characters with a mix of letters and numbers."
              : LEVEL_LABELS[level]}
          </span>
        </div>

        <div className="auth-field">
          <label htmlFor="confirmPassword">Confirm password</label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            className="auth-input"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch ? true : undefined}
          />
          {mismatch ? (
            <span className="auth-hint bad" role="status">
              Passwords do not match yet.
            </span>
          ) : null}
        </div>

        <button type="submit" className="auth-submit" disabled={isPending}>
          {isPending ? (
            <>
              <span className="auth-spinner" aria-hidden="true" /> Creating account
            </>
          ) : (
            "Create account"
          )}
        </button>
      </form>

      <p className="auth-switch">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </>
  );
}

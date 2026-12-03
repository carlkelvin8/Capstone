"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { loginAction } from "../service";

export interface DemoAccount {
  label: string;
  email: string;
}

interface LoginFormProps {
  reasonNotice?: string | null;
  demoAccounts?: DemoAccount[];
}

const DEMO_PASSWORD = "Password123!";

export function LoginForm({ reasonNotice, demoAccounts = [] }: LoginFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await loginAction(formData);
      if (!result.ok || !result.data) {
        setErrorMessage(result.error?.message ?? "Invalid email or password.");
        return;
      }
      router.push(result.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="auth-form">
        {reasonNotice ? (
          <div role="status" className="auth-notice">
            {reasonNotice}
          </div>
        ) : null}

        {errorMessage ? (
          <div role="alert" className="auth-error">
            {errorMessage}
          </div>
        ) : null}

        <div className="auth-field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            className="auth-input"
            autoComplete="email"
            required
            placeholder="you@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={errorMessage ? true : undefined}
          />
        </div>

        <div className="auth-field">
          <div className="auth-label-row">
            <label htmlFor="password">Password</label>
            <Link href="/forgot-password">Forgot password?</Link>
          </div>
          <div className="auth-input-wrap">
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              className="auth-input has-toggle"
              autoComplete="current-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={errorMessage ? true : undefined}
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
        </div>

        <button type="submit" className="auth-submit" disabled={isPending}>
          {isPending ? (
            <>
              <span className="auth-spinner" aria-hidden="true" /> Signing in
            </>
          ) : (
            "Sign in"
          )}
        </button>
      </form>

      {demoAccounts.length > 0 ? (
        <>
          <div className="auth-divider">Local demo accounts</div>
          <div className="auth-demo">
            {demoAccounts.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword(DEMO_PASSWORD);
                  setErrorMessage(null);
                }}
              >
                {account.label}
                <small>Fill details</small>
              </button>
            ))}
          </div>
        </>
      ) : null}

      <p className="auth-switch">
        New to QuestLearn? <Link href="/register">Create a student account</Link>
      </p>
    </>
  );
}

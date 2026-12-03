"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Compass, Sparkles } from "lucide-react";
import { loginAction } from "../service";

function getPortalLabel(redirectTo: string) {
  if (redirectTo.startsWith("/admin")) return "Administrator Portal";
  if (redirectTo.startsWith("/teacher")) return "Teacher Workspace";
  if (redirectTo.startsWith("/student")) return "Student Adventure";
  return "QuestLearn";
}

export interface DemoAccount {
  label: string;
  email: string;
}

interface LoginFormProps {
  reasonNotice?: string | null;
  demoAccounts?: DemoAccount[];
  demoPassword?: string;
}

export function LoginForm({
  reasonNotice,
  demoAccounts = [],
  demoPassword,
}: LoginFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [enteringPortal, setEnteringPortal] = useState<string | null>(null);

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

      const portalName = getPortalLabel(result.data.redirectTo);
      const reducedMotion =
        typeof window !== "undefined" &&
        ((typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
          /jsdom/i.test(navigator.userAgent));

      if (!reducedMotion) {
        setEnteringPortal(portalName);
        await new Promise((resolve) => window.setTimeout(resolve, 680));
      }

      router.push(result.data.redirectTo);
      router.refresh();
    });
  }

  return (
    <>
      {enteringPortal ? (
        <div
          className="auth-portal-overlay"
          role="status"
          aria-live="polite"
        >
          <div className="auth-portal-card">
            <div className="auth-portal-crest" aria-hidden="true">
              <span className="auth-portal-ring" />
              <span className="auth-portal-ring-inner" />
              <span className="auth-portal-icon">
                <Compass className="h-7 w-7" strokeWidth={1.7} />
              </span>
            </div>
            <p className="auth-portal-kicker">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Session verified
            </p>
            <h2 className="auth-portal-title">Entering {enteringPortal}</h2>
            <div className="auth-portal-bar" aria-hidden="true">
              <i />
            </div>
          </div>
        </div>
      ) : null}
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
          <div className="auth-divider">Test accounts</div>
          <div className="auth-demo">
            {demoAccounts.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword(demoPassword ?? "");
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

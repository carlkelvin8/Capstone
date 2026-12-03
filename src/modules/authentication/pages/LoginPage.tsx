import { LoginForm, type DemoAccount } from "../components/LoginForm";
import { AuthShell } from "../components/AuthShell";

interface LoginPageProps {
  reason?: string;
}

const REASON_MESSAGES: Record<string, string> = {
  session_expired: "Your session has expired. Please sign in again.",
  disabled: "Your account is currently disabled. Contact an administrator.",
};

const LOCAL_DEMO_ACCOUNTS: DemoAccount[] = [
  { label: "Student", email: "student@questlearn.local" },
  { label: "Teacher", email: "teacher@questlearn.local" },
  { label: "Admin", email: "admin@questlearn.local" },
];

export function LoginPage({ reason }: LoginPageProps) {
  const reasonNotice = reason ? REASON_MESSAGES[reason] ?? null : null;
  // Keep quick-fill opt-in for hosted testing environments; the buttons expose
  // shared demo credentials to anyone who can load the login page.
  const showTestAccounts =
    process.env.DATABASE_PROVIDER === "sqlite" ||
    process.env.NEXT_PUBLIC_ENABLE_TEST_ACCOUNTS === "true";
  const demoAccounts =
    showTestAccounts ? LOCAL_DEMO_ACCOUNTS : [];

  return (
    <AuthShell
      mode="login"
      title="Sign in"
      subtitle="Access your administrator, teacher, or student workspace."
    >
      <LoginForm reasonNotice={reasonNotice} demoAccounts={demoAccounts} />
    </AuthShell>
  );
}

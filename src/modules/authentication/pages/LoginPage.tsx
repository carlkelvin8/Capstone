import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { LoginForm } from "../components/LoginForm";

interface LoginPageProps {
  reason?: string;
}

const REASON_MESSAGES: Record<string, string> = {
  session_expired: "Your session has expired. Please sign in again.",
  disabled: "Your account is currently disabled. Contact an administrator.",
};

export function LoginPage({ reason }: LoginPageProps) {
  const reasonNotice = reason ? REASON_MESSAGES[reason] ?? null : null;

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Sign in to QuestLearn</CardTitle>
          <CardDescription>
            Access your administrator, teacher, or student workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm reasonNotice={reasonNotice} />
        </CardContent>
      </Card>
    </div>
  );
}
